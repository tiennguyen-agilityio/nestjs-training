import { randomUUID } from 'node:crypto';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { MikroORM, RequestContext } from '@mikro-orm/core';
import request from 'supertest';
import { App } from 'supertest/types';
import { getAuth } from '@clerk/express';
import type { Mock } from 'vitest';
import {
  DiscountType,
  ProductStatus,
  ProductUnit,
  RoastLevel,
  ShippingMethodStatus,
  UserRole,
} from '@repo/constants';
import { AppModule } from './../../src/app.module.js';
import { API_BASE_PATH } from './../utils/api-path.util.js';
import { initTestApp } from './../utils/init-test-app.util.js';
import { UserService } from './../../src/modules/user/services/user.service.js';
import { CategoryService } from './../../src/modules/category/services/category.service.js';
import { ProductService } from './../../src/modules/product/services/product.service.js';
import { ShippingMethodService } from './../../src/modules/shipping-method/services/shipping-method.service.js';

vi.mock('@clerk/express', async () => {
  const actual: object = await vi.importActual('@clerk/express');
  return { ...actual, getAuth: vi.fn() };
});

interface Summary {
  pendingOrderCount: number;
  awaitingPaymentCount: number;
  paidRevenue: number;
  paidOrderCount: number;
  activeProductCount: number;
  productCount: number;
  lowStockCount: number;
  lowStockThreshold: number;
}

interface OrderBody {
  id: string;
  totalAmount: number;
}

describe('Dashboard (e2e)', () => {
  let app: INestApplication<App>;
  let orm: MikroORM;
  let userService: UserService;
  let categoryService: CategoryService;
  let productService: ProductService;
  let shippingMethodService: ShippingMethodService;

  const SUMMARY = `${API_BASE_PATH}/dashboard/summary`;
  const ORDERS = `${API_BASE_PATH}/orders`;
  const ITEMS = `${API_BASE_PATH}/cart/items`;

  const unique = (base: string): string =>
    `${base} ${Date.now()}-${Math.random().toString(36).slice(2)}`;

  const execute = async (
    sql: string,
    params: unknown[] = [],
  ): Promise<void> => {
    await orm.em.getConnection().execute(sql, params);
  };

  const signIn = (clerkId: string | null): void => {
    (getAuth as Mock).mockReturnValue({ userId: clerkId });
  };

  const createUser = (role: UserRole = UserRole.USER): Promise<string> =>
    RequestContext.create(orm.em, async () => {
      const clerkId = `clerk-dash-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      await userService.create({
        clerkId,
        email: `${clerkId}@example.com`,
        firstName: 'Dashboard',
        lastName: 'User',
        role,
      });
      return clerkId;
    });

  /** One product with one variant per `{ stock, reserved }`; reserved set by SQL. */
  const createProduct = (
    stocks: { stock: number; reserved?: number }[],
    status: ProductStatus = ProductStatus.ACTIVE,
  ): Promise<{ productId: string; variantIds: string[] }> =>
    RequestContext.create(orm.em, async () => {
      const category = await categoryService.create({
        name: unique('Dashboard E2E Category'),
      });
      const product = await productService.create({
        categoryId: category.id,
        name: unique('Dashboard E2E Product'),
        status,
        roastLevel: RoastLevel.MEDIUM,
        description: 'A balanced coffee.',
        origin: 'Colombia',
        processingMethod: 'Washed',
        images: [
          {
            url: 'https://example.com/hero.jpg',
            isPrimary: true,
            sortOrder: 0,
          },
          { url: 'https://example.com/side.jpg', sortOrder: 1 },
        ],
        variants: stocks.map(({ stock }, index) => ({
          sku: unique(`SKU-DASH-${index}`),
          size: String(250 + index),
          unit: ProductUnit.G,
          price: '10',
          discountType: DiscountType.PERCENT,
          discountValue: '0',
          stockQuantity: stock,
        })),
      });
      const variants = product.variants
        .getItems()
        .sort((a, b) => Number(a.size) - Number(b.size));
      for (const [index, { reserved = 0 }] of stocks.entries()) {
        await execute(
          'update product_variants set reserved_quantity = ? where id = ?',
          [reserved, variants[index].id],
        );
      }
      return {
        productId: product.id,
        variantIds: variants.map(({ id }) => id),
      };
    });

  const createMethod = (): Promise<string> =>
    RequestContext.create(orm.em, async () => {
      const method = await shippingMethodService.create(
        {
          name: unique('Dashboard Express'),
          description: '1-2 business days',
          price: 12,
          status: ShippingMethodStatus.ACTIVE,
        },
        null,
      );
      return method.id;
    });

  /** A PENDING order with one PENDING COD charge, placed through the cart. */
  const placeOrder = async (): Promise<OrderBody> => {
    signIn(await createUser());
    const methodId = await createMethod();
    const {
      variantIds: [variantId],
    } = await createProduct([{ stock: 5 }]);
    await request(app.getHttpServer())
      .post(ITEMS)
      .set('Idempotency-Key', randomUUID())
      .send({ productVariantId: variantId, quantity: 2 })
      .expect(201);
    const response = await request(app.getHttpServer())
      .post(ORDERS)
      .set('Idempotency-Key', randomUUID())
      .send({
        shippingMethodId: methodId,
        paymentMethod: 'COD',
        recipientName: 'Lan Nguyen',
        recipientPhone: '0901234567',
        addressLine: '12 Le Loi',
        ward: 'Ben Nghe',
        district: 'District 1',
        city: 'Ho Chi Minh City',
        postalCode: '700000',
      })
      .expect(201);
    return (response.body as { data: OrderBody }).data;
  };

  const setCharge = (
    orderId: string,
    method: string,
    status: string,
    extra = '',
    params: unknown[] = [],
  ): Promise<void> =>
    execute(
      `update payments set method = ?, status = ?${extra} where order_id = ? and type = 'CHARGE'`,
      [method, status, ...params, orderId],
    );

  const paidCardOrder = async (): Promise<OrderBody> => {
    const order = await placeOrder();
    await setCharge(
      order.id,
      'CARD',
      'PAID',
      ', transaction_id = ?, completed_at = now()',
      [`pi_${randomUUID()}`],
    );
    await execute(`update orders set status = 'CONFIRMED' where id = ?`, [
      order.id,
    ]);
    return order;
  };

  const readSummary = async (): Promise<Summary> => {
    signIn(await createUser(UserRole.ADMIN));
    const response = await request(app.getHttpServer())
      .get(SUMMARY)
      .expect(200);
    return (response.body as { data: Summary }).data;
  };

  const cents = (amount: number): number => Math.round(amount * 100);

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = await initTestApp(moduleFixture);
    orm = app.get(MikroORM);
    userService = app.get(UserService);
    categoryService = app.get(CategoryService);
    productService = app.get(ProductService);
    shippingMethodService = app.get(ShippingMethodService);
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /dashboard/summary is admin only', async () => {
    signIn(null);
    await request(app.getHttpServer()).get(SUMMARY).expect(401);

    signIn(await createUser());
    await request(app.getHttpServer()).get(SUMMARY).expect(403);

    const summary = await readSummary();
    expect(Object.keys(summary).sort()).toEqual(
      [
        'activeProductCount',
        'awaitingPaymentCount',
        'lowStockCount',
        'lowStockThreshold',
        'paidOrderCount',
        'paidRevenue',
        'pendingOrderCount',
        'productCount',
      ].sort(),
    );
    expect(summary.lowStockThreshold).toBe(5);
  });

  it('GET /dashboard/summary counts orders and revenue', async () => {
    const before = await readSummary();

    await placeOrder();
    const sessionOrder = await placeOrder();
    await setCharge(
      sessionOrder.id,
      'CARD',
      'PENDING',
      ', checkout_session_id = ?',
      [`cs_${randomUUID()}`],
    );
    const failedOrder = await placeOrder();
    await setCharge(failedOrder.id, 'PAYPAL', 'FAILED');
    const paid = await paidCardOrder();
    const refunded = await paidCardOrder();
    await execute(
      `insert into payments (id, order_id, type, method, status, amount, currency, transaction_id, completed_at, created_at, updated_at)
       values (gen_random_uuid(), ?, 'REFUND', 'CARD', 'PAID', ?, 'USD', ?, now(), now(), now())`,
      [refunded.id, refunded.totalAmount, `re_${randomUUID()}`],
    );

    const after = await readSummary();
    expect(after.pendingOrderCount - before.pendingOrderCount).toBe(3);
    expect(after.awaitingPaymentCount - before.awaitingPaymentCount).toBe(2);
    expect(after.paidOrderCount - before.paidOrderCount).toBe(2);
    expect(cents(after.paidRevenue) - cents(before.paidRevenue)).toBe(
      cents(paid.totalAmount),
    );
  });

  it('GET /dashboard/summary counts products and low stock', async () => {
    const before = await readSummary();

    const active = await createProduct([
      { stock: 3 },
      { stock: 8, reserved: 3 },
      { stock: 20 },
      { stock: 0 },
    ]);
    await execute(
      'update product_variants set deleted_at = now() where id = ?',
      [active.variantIds[3]],
    );
    await createProduct([{ stock: 1 }], ProductStatus.ARCHIVED);
    const deleted = await createProduct([{ stock: 2 }]);
    await execute('update products set deleted_at = now() where id = ?', [
      deleted.productId,
    ]);

    const after = await readSummary();
    expect(after.activeProductCount - before.activeProductCount).toBe(1);
    expect(after.productCount - before.productCount).toBe(3);
    expect(after.lowStockCount - before.lowStockCount).toBe(3);
  });
});
