import { Injectable } from '@nestjs/common';
import type {
  EntityName,
  EntityRepository,
  FilterQuery,
} from '@mikro-orm/core';
import { ChangeSetType, LockMode, raw, RequestContext } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { BaseEntity } from '../entities/base.entity.js';
import type { AuditableEntity } from '../entities/auditable.entity.js';
import { type ActorId, stampAudit } from '../utils/audit.util.js';
import {
  FindOptions,
  Criteria,
  ListOptions,
  OrderByOptions,
  SearchOptions,
} from '../interfaces/repository-options.interface.js';
import { PaginatedResult } from '../dto/pagination.dto.js';
import { QueryParams } from '../dto/query-params.dto.js';
import { escapeLikePattern } from '../utils/like-pattern.util.js';

/**
 * The open transaction, as the persistence library's own handle (Kysely's
 * `Transaction` under MikroORM). Opaque to everyone but the code that hands it
 * to a store written for that library, such as `Outbox.add()`.
 */
export type TransactionHandle = unknown;

/** A split search uses at most this many words, so a long term cannot build a huge query. */
const MAX_SEARCH_WORDS = 10;

function isAuditable(entity: object): entity is AuditableEntity {
  return 'updatedBy' in entity;
}

/**
 * The only place that knows the persistence library. Module repositories
 * declare their `entity` and build on the ORM-agnostic operations below.
 */
@Injectable()
export abstract class BaseRepository<T extends BaseEntity> {
  protected abstract readonly entity: EntityName<T>;

  constructor(private readonly em: EntityManager) {}

  private get repository(): EntityRepository<T> {
    return this.em.getRepository(this.entity) as EntityRepository<T>;
  }

  findById(id: string, options?: FindOptions): Promise<T | null> {
    return this.findOneBy({ id } as Criteria<T>, options);
  }

  async save(entity: T, actorId: ActorId): Promise<void> {
    this.em.persist(entity);
    this.stampAudit(entity, actorId);
    await this.em.flush();
  }

  private stampAudit(saved: T, actorId: ActorId): void {
    if (!actorId) return;

    const unitOfWork = this.em.getUnitOfWork();
    unitOfWork.computeChangeSets();

    const stamped = new Set<object>();
    for (const changeSet of unitOfWork.getChangeSets()) {
      const { entity, type } = changeSet;
      if (!isAuditable(entity)) continue;
      if (type !== ChangeSetType.CREATE && type !== ChangeSetType.UPDATE) {
        continue;
      }

      const previousDeletedAt =
        (changeSet.originalEntity as { deletedAt?: Date | null } | undefined)
          ?.deletedAt ?? null;
      stampAudit(
        entity,
        type === ChangeSetType.CREATE ? 'create' : 'update',
        actorId,
        previousDeletedAt,
      );
      stamped.add(entity);
    }

    if (isAuditable(saved) && !stamped.has(saved)) {
      stampAudit(saved, 'update', actorId, saved.deletedAt);
    }
  }

  transactional<R>(callback: () => Promise<R>): Promise<R> {
    return this.em.transactional(() => callback());
  }

  /**
   * Runs `work` in one transaction and hands it the transaction's handle, for
   * writes that must commit or roll back with this repository's (an outbox
   * message). Entity writes inside `work` join the same transaction.
   */
  protected inTransaction<R>(
    work: (tx: TransactionHandle) => Promise<R>,
  ): Promise<R> {
    return this.em.transactional((em) => work(em.getKysely()));
  }

  /**
   * Runs `work` in a persistence context of its own, for code that runs
   * outside an HTTP request (an outbox handler), where none exists.
   */
  protected inOwnContext<R>(work: () => Promise<R>): Promise<R> {
    return RequestContext.create(this.em, work);
  }

  async softDelete(entity: T, actorId: ActorId): Promise<void> {
    entity.deletedAt = new Date();
    await this.save(entity, actorId);
  }

  async restore(entity: T, actorId: ActorId): Promise<void> {
    entity.deletedAt = null;
    await this.save(entity, actorId);
  }

  protected findOneBy(
    where: Criteria<T>,
    options?: FindOptions & Pick<ListOptions<T>, 'relations'>,
  ): Promise<T | null> {
    return this.repository.findOne(
      where as FilterQuery<T>,
      this.buildFindOptions(options),
    );
  }

  protected findOneForUpdate(
    where: Criteria<T>,
    options?: Pick<ListOptions<T>, 'relations'>,
  ): Promise<T | null> {
    return this.repository.findOne(where as FilterQuery<T>, {
      ...this.buildFindOptions(options),
      lockMode: LockMode.PESSIMISTIC_WRITE,
    });
  }

  protected async insertIgnoringConflict(
    data: Record<string, unknown>,
    conflictFields: (keyof T & string)[],
  ): Promise<void> {
    await this.em.upsert(this.entity, data as never, {
      onConflictFields: conflictFields as never,
      onConflictAction: 'ignore',
      disableIdentityMap: true,
    });
  }

  protected async incrementGuarded(
    id: string,
    field: keyof T & string,
    by: number,
    guardSql: string,
    guardParams: unknown[],
    actorId: ActorId,
  ): Promise<boolean> {
    const meta = this.em.getMetadata().get(this.entity);
    const properties = meta.properties as Record<
      string,
      { fieldNames: string[] }
    >;
    const column = properties[field].fieldNames[0];
    const stampActor = actorId !== null && 'updatedBy' in properties;
    const result = await this.em
      .getConnection()
      .execute<{ affectedRows: number }>(
        `update "${meta.tableName}" set "${column}" = "${column}" + ?, "updated_at" = now()${stampActor ? ', "updated_by" = ?' : ''} where "id" = ? and (${guardSql})`,
        [by, ...(stampActor ? [actorId] : []), id, ...guardParams],
        'run',
        this.em.getTransactionContext(),
      );

    return result.affectedRows === 1;
  }

  /**
   * The `id` column of the rows a hand-written query returns, for a filter the
   * criteria cannot express (a value worked out from child rows). Runs in the
   * open transaction, if any.
   */
  protected async selectIds(sql: string, params: unknown[]): Promise<string[]> {
    const rows = await this.em
      .getConnection()
      .execute<{ id: string }[]>(
        sql,
        params,
        'all',
        this.em.getTransactionContext(),
      );

    return rows.map(({ id }) => id);
  }

  /**
   * The first row of a hand-written query, for an aggregate the criteria
   * cannot express (several counts over different tables in one statement).
   * Runs in the open transaction, if any.
   */
  protected async selectRow<R>(sql: string, params: unknown[]): Promise<R> {
    const [row] = await this.em
      .getConnection()
      .execute<R[]>(sql, params, 'all', this.em.getTransactionContext());

    return row;
  }

  protected async reloadEntity(entity: T): Promise<T | null> {
    return await this.em.refresh(entity, {
      filters: { softDelete: false },
    });
  }

  protected findOneForShare(where: Criteria<T>): Promise<T | null> {
    return this.repository.findOne(where as FilterQuery<T>, {
      ...this.buildFindOptions(),
      lockMode: LockMode.PESSIMISTIC_READ,
    });
  }

  protected deleteWhere(where: Criteria<T>): Promise<number> {
    return this.em.nativeDelete(this.entity, where as FilterQuery<T>);
  }

  protected countOf<R extends BaseEntity>(
    entity: EntityName<R>,
    where: Criteria<R>,
  ): Promise<number> {
    return this.em.count(entity, where as FilterQuery<R>);
  }

  protected findMany(options: ListOptions<T> = {}): Promise<T[]> {
    return this.repository.find(this.buildWhere(options), {
      ...this.buildFindOptions(options),
      ...this.buildOrderBy(options),
    });
  }

  protected async paginate(
    query: QueryParams,
    options: ListOptions<T> = {},
  ): Promise<PaginatedResult<T>> {
    const { page, limit } = query;
    const [data, totalCount] = await this.repository.findAndCount(
      this.buildWhere(options),
      {
        limit,
        offset: (page - 1) * limit,
        ...this.buildFindOptions(options),
        orderBy: [
          this.buildOrderBy(options).orderBy ?? { createdAt: 'DESC' },
          { id: 'ASC' },
        ] as never,
      },
    );

    return this.toPaginatedResult(data, totalCount, query);
  }

  protected async paginateOf<R extends object>(
    entity: EntityName<R>,
    query: QueryParams,
    options: {
      where: Criteria<R>;
      relations?: string[];
      orderBy: OrderByOptions<R>;
      includeDeleted?: boolean;
    },
  ): Promise<PaginatedResult<R>> {
    const { page, limit } = query;
    const [data, totalCount] = await this.em.findAndCount(
      entity,
      options.where as never,
      {
        limit,
        offset: (page - 1) * limit,
        filters: { softDelete: !options.includeDeleted },
        ...(options.relations && { populate: options.relations as never }),
        orderBy: [
          { [options.orderBy.field]: options.orderBy.direction },
          { id: 'ASC' },
        ] as never,
      },
    );

    return {
      data,
      meta: {
        limit,
        currentPage: page,
        pageCount: Math.ceil(totalCount / limit),
        totalCount,
      },
    };
  }

  protected toPaginatedResult(
    data: T[],
    totalCount: number,
    { page, limit }: QueryParams,
  ): PaginatedResult<T> {
    return {
      data,
      meta: {
        limit,
        currentPage: page,
        pageCount: Math.ceil(totalCount / limit),
        totalCount,
      },
    };
  }

  /**
   * Creates a row of another entity, by its entity name, in this repository's
   * persistence context; the next flush (`save`) inserts it. For child rows
   * that have no repository of their own (an `InventoryMovement`).
   */
  /** Persists a related row (flushed with the next save) and returns it. */
  protected createRelated<R = unknown>(
    entityName: string,
    data: Record<string, unknown>,
  ): R {
    const entity = this.em.create(entityName as never, data as never);
    this.em.persist(entity);
    return entity as R;
  }

  protected async createAndSave(
    data: Record<string, unknown>,
    actorId: ActorId,
  ): Promise<T> {
    const entity = this.repository.create(data as never);
    await this.save(entity, actorId);

    return entity;
  }

  private buildWhere({
    where,
    search,
    excludeId,
  }: ListOptions<T>): FilterQuery<T> {
    const conditions: Record<string, unknown> = { ...where };
    if (search?.term) {
      const words = this.searchWordsOf(search);
      if (words.length === 1) {
        conditions.$or = this.searchFieldsMatch(search, words[0]);
      } else if (words.length > 1) {
        conditions.$and = words.map((word) => ({
          $or: this.searchFieldsMatch(search, word),
        }));
      }
    }
    if (excludeId) conditions.id = { $ne: excludeId };

    return conditions as FilterQuery<T>;
  }

  private searchWordsOf({ term = '', splitWords }: SearchOptions<T>): string[] {
    if (!splitWords) return [term];

    return term
      .trim()
      .replace(/^#/, '')
      .split(/\s+/)
      .filter((word) => word.length > 0)
      .slice(0, MAX_SEARCH_WORDS);
  }

  /** One condition per field: the field contains the word (LIKE characters escaped). */
  private searchFieldsMatch(
    { fields, ignoreAccents }: SearchOptions<T>,
    word: string,
  ): Record<string, unknown>[] {
    const pattern = `%${escapeLikePattern(word)}%`;

    return fields.map((field) => {
      const [first, nested] = field.split('.') as [string, string?];
      const property = nested ?? first;
      const match = ignoreAccents
        ? this.unaccentMatch(nested ? first : null, property, pattern)
        : { [property]: { $ilike: pattern } };

      return nested ? { [first]: match } : match;
    });
  }

  /** `unaccent(<alias>.<column>) ilike unaccent(?)` on this entity or one relation. */
  private unaccentMatch(
    relation: string | null,
    property: string,
    pattern: string,
  ): Record<string, unknown> {
    let meta = this.em.getMetadata().get(this.entity);
    if (relation) {
      // Discovery sets `targetMeta` on every relation property.
      meta = (
        meta.properties[relation as never] as unknown as {
          targetMeta: typeof meta;
        }
      ).targetMeta;
    }
    const properties = meta.properties as Record<
      string,
      { fieldNames: string[] }
    >;
    const column = properties[property].fieldNames[0];

    return {
      [raw(
        (alias: string) => `unaccent(${alias}."${column}") ilike unaccent(?)`,
        [pattern],
      )]: [],
    };
  }

  private buildFindOptions(
    options?: FindOptions & Pick<ListOptions<T>, 'relations'>,
  ) {
    return {
      filters: { softDelete: !options?.includeDeleted },
      ...(options?.relations && { populate: options.relations as never }),
    };
  }

  private buildOrderBy({ orderBy }: ListOptions<T>) {
    return orderBy
      ? { orderBy: { [orderBy.field]: orderBy.direction } as never }
      : {};
  }
}
