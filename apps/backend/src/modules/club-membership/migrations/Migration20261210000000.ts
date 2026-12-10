import { Migration } from "@medusajs/framework/mikro-orm/migrations"

export class Migration20261210000000 extends Migration {
  override async up(): Promise<void> {
    this.addSql(`
      create table "club_membership" (
        "id" text primary key,
        "membership_number" text not null,
        "customer_id" text not null,
        "cardholder_name" text not null,
        "status" text not null default 'pending'
          check ("status" in ('pending', 'approved', 'suspended')),
        "expires_at" timestamptz not null,
        "reviewed_by" text null,
        "reviewed_at" timestamptz null,
        "created_at" timestamptz not null default now(),
        "updated_at" timestamptz not null default now(),
        "deleted_at" timestamptz null
      );
    `)
    this.addSql('create unique index "IDX_club_membership_membership_number_unique" on "club_membership" ("membership_number") where "deleted_at" is null;')
    this.addSql('create unique index "IDX_club_membership_customer_id_unique" on "club_membership" ("customer_id") where "deleted_at" is null;')
    this.addSql('create index "IDX_club_membership_deleted_at" on "club_membership" ("deleted_at") where "deleted_at" is null;')
  }

  override async down(): Promise<void> {
    this.addSql('drop table if exists "club_membership";')
  }
}
