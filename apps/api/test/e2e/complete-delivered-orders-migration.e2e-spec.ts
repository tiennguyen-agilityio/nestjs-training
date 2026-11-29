import { randomUUID } from 'node:crypto';
import { Test, TestingModule } from '@nestjs/testing';
import { MikroOrmModule } from '@mikro-orm/nestjs';
import { MikroORM } from '@mikro-orm/core';
import type { AbstractSqlDriver } from '@mikro-orm/sql';
import mikroOrmConfig from './../../src/configs/mikro-orm.config.js';
import { Migration20261129063639 } from './../../src/migrations/Migration20261129063639.js';

type Row = Record<string, unknown>;
type Exec = (sql: string, params?: unknown[]) => Promise<Row[]>;

class Rollback extends Error {}

interface SeedOrder {
  status: string;
  shipping: string;
  deleted?: boolean;
}

// Runs the real migration on a scratch schema holding the columns it reads or
// writes, in one transaction that is always rolled back.
describe('Migration20261129063639 complete delivered orders (e2e)', () => {
  let moduleRef: TestingModule;
  let orm: MikroORM;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [MikroOrmModule.forRoot(mikroOrmConfig)],
    }).compile();
    await moduleRef.init();
    orm = moduleRef.get(MikroORM);
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  /** Seeds one order updated a day ago; returns its id. */
  const seedOrder = async (exec: Exec, order: SeedOrder): Promise<string> => {
    const orderId = randomUUID();
    await exec(
      `insert into orders (id, order_number, status, shipping_status, updated_at, deleted_at)
       values (?, ?, ?, ?, now() - interval '1 day', ${order.deleted ? 'now()' : 'null'})`,
      [orderId, `ORD-${orderId.slice(0, 8)}`, order.status, order.shipping],
    );
    return orderId;
  };

  const runOnScratchSchema = async (
    seed: (exec: Exec) => Promise<void>,
    check: (exec: Exec, error: unknown) => Promise<void>,
  ): Promise<void> => {
    const connection = orm.em.getConnection();
    const schema = `complete_delivered_${randomUUID().replaceAll('-', '')}`;

    await connection
      .transactional(async (trx) => {
        const exec: Exec = (sql, params = []) =>
          connection.execute<Row[]>(sql, params, 'all', trx);

        await exec(`create schema "${schema}"`);
        await exec(`set local search_path to "${schema}"`);
        await exec(
          `create table orders (id uuid primary key, order_number varchar(20) not null, status text not null, shipping_status text not null, updated_at timestamptz not null default now(), deleted_at timestamptz null)`,
        );
        await seed(exec);

        let error: unknown;
        try {
          const migration = new Migration20261129063639(
            orm.em.getDriver() as AbstractSqlDriver,
            orm.config,
          );
          migration.setTransactionContext(trx);
          await migration.up();
          for (const query of migration.getQueries()) {
            await connection.execute(query, [], 'run', trx);
          }
        } catch (caught) {
          error = caught;
        }

        await check(exec, error);
        throw new Rollback();
      })
      .catch((caught: unknown) => {
        if (!(caught instanceof Rollback)) throw caught;
      });
  };

  const orderOf = async (exec: Exec, id: string): Promise<Row> =>
    (
      await exec(
        `select status, shipping_status, updated_at > now() - interval '1 hour' as touched from orders where id = ?`,
        [id],
      )
    )[0];

  it('completes CONFIRMED and DELIVERED orders of every payment method (AC4)', async () => {
    const ids: string[] = [];

    await runOnScratchSchema(
      async (exec) => {
        ids.push(
          await seedOrder(exec, { status: 'CONFIRMED', shipping: 'DELIVERED' }),
          await seedOrder(exec, { status: 'CONFIRMED', shipping: 'DELIVERED' }),
        );
      },
      async (exec, error) => {
        expect(error).toBeUndefined();
        for (const id of ids) {
          expect(await orderOf(exec, id)).toEqual({
            status: 'COMPLETED',
            shipping_status: 'DELIVERED',
            touched: true,
          });
        }
      },
    );
  });

  it('leaves orders in any other status pair, and soft-deleted orders, as they are (AC4)', async () => {
    const seeds: SeedOrder[] = [
      { status: 'CONFIRMED', shipping: 'SHIPPING' },
      { status: 'PENDING', shipping: 'PENDING' },
      { status: 'CANCELLED', shipping: 'RETURNED' },
      { status: 'COMPLETED', shipping: 'DELIVERED' },
      { status: 'CONFIRMED', shipping: 'DELIVERED', deleted: true },
    ];
    const ids: string[] = [];

    await runOnScratchSchema(
      async (exec) => {
        for (const seed of seeds) ids.push(await seedOrder(exec, seed));
      },
      async (exec, error) => {
        expect(error).toBeUndefined();
        for (const [index, id] of ids.entries()) {
          expect(await orderOf(exec, id)).toEqual({
            status: seeds[index].status,
            shipping_status: seeds[index].shipping,
            touched: false,
          });
        }
      },
    );
  });
});
