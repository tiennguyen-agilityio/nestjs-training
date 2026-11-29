import { Migration } from '@mikro-orm/migrations';

/**
 * Completes the orders that were delivered before delivery completed an order:
 * setting the shipping status to DELIVERED now also sets the order COMPLETED,
 * and the admin can no longer complete an order by hand, so a CONFIRMED order
 * that is DELIVERED would otherwise stay open for good. Only the order status
 * changes, for every payment method.
 *
 * `down()` does nothing: the data fix is not reversed.
 */
export class Migration20261129063639 extends Migration {
  override name = 'Migration20261129063639';

  override up(): void | Promise<void> {
    this.addSql(
      `update orders set status = 'COMPLETED', updated_at = now() where deleted_at is null and status = 'CONFIRMED' and shipping_status = 'DELIVERED';`,
    );
  }

  override down(): void | Promise<void> {
    // The data fix of up() is not reversed.
  }
}
