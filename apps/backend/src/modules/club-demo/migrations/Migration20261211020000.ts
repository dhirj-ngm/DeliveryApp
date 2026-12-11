import { Migration } from "@medusajs/framework/mikro-orm/migrations"

export class Migration20261211020000 extends Migration {
  override async up(): Promise<void> {
    this.addSql(
      'alter table "club_demo_run" add column "group_key" text, add column "cart_id" text, add column "last_action" text;',
    )
    this.addSql(
      'create unique index "IDX_club_demo_run_group_key_unique" on "club_demo_run" ("group_key") where "deleted_at" is null;',
    )
  }

  override async down(): Promise<void> {
    this.addSql(
      'alter table "club_demo_run" drop column "group_key", drop column "cart_id", drop column "last_action";',
    )
  }
}
