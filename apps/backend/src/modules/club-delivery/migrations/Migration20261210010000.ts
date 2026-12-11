import { Migration } from "@medusajs/framework/mikro-orm/migrations"

export class Migration20261210010000 extends Migration {
  override async up(): Promise<void> {
    this.addSql(`
      create table "club_delivery_job" (
        "id" text primary key,
        "order_id" text not null,
        "status" text not null default 'awaiting_rider'
          check ("status" in ('awaiting_rider')),
        "packed_fingerprint" text not null,
        "packed_at" timestamptz not null,
        "packed_by" text not null,
        "created_at" timestamptz not null default now(),
        "updated_at" timestamptz not null default now(),
        "deleted_at" timestamptz null
      );
    `)
    this.addSql(
      'create unique index "IDX_club_delivery_job_order_id_unique" on "club_delivery_job" ("order_id") where "deleted_at" is null;',
    )
    this.addSql(
      'create index "IDX_club_delivery_job_deleted_at" on "club_delivery_job" ("deleted_at") where "deleted_at" is null;',
    )
  }

  override async down(): Promise<void> {
    this.addSql('drop table if exists "club_delivery_job";')
  }
}
