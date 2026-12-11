import { Migration } from "@medusajs/framework/mikro-orm/migrations"

export class Migration20261211010000 extends Migration {
  override async up(): Promise<void> {
    this.addSql(`
      create table "club_demo_run" (
        "id" text primary key,
        "owner_id" text not null,
        "human_role" text not null check (
          "human_role" in ('member', 'groceries', 'kitchen', 'packing', 'rider', 'dispatch')
        ),
        "scenario" text not null check ("scenario" in ('prepaid', 'cash', 'unreachable')),
        "order_id" text null,
        "created_at" timestamptz not null default now(),
        "updated_at" timestamptz not null default now(),
        "deleted_at" timestamptz null
      );
    `)
    this.addSql(
      'create index "IDX_club_demo_run_owner_id" on "club_demo_run" ("owner_id") where "deleted_at" is null;',
    )
    this.addSql(
      'create unique index "IDX_club_demo_run_order_id_unique" on "club_demo_run" ("order_id") where "deleted_at" is null;',
    )
    this.addSql(
      'create index "IDX_club_demo_run_deleted_at" on "club_demo_run" ("deleted_at") where "deleted_at" is null;',
    )
  }

  override async down(): Promise<void> {
    this.addSql('drop table if exists "club_demo_run";')
  }
}
