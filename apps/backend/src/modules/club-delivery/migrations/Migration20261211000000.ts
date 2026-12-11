import { Migration } from "@medusajs/framework/mikro-orm/migrations"

export class Migration20261211000000 extends Migration {
  override async up(): Promise<void> {
    this.addSql(`alter table "club_delivery_job"
      drop constraint "club_delivery_job_status_check",
      add column "rider_id" text,
      add column "offer_expires_at" timestamptz,
      add column "eta_at" timestamptz,
      add column "issue_deadline_at" timestamptz,
      add column "cash_collected_at" timestamptz,
      add column "skipped_riders" jsonb,
      add column "timeline" jsonb,
      add constraint "club_delivery_job_status_check" check (
        "status" in ('awaiting_rider', 'offered', 'accepted', 'picked_up',
          'unreachable', 'returning', 'returned', 'delivered')
      );`)
    this.addSql(`create table "club_rider_shift" (
      "id" text primary key,
      "rider_day" text not null,
      "rider_id" text not null,
      "day" text not null,
      "started_at" timestamptz,
      "worked_ms" integer not null default 0,
      "pickup_minutes" integer not null default 5,
      "created_at" timestamptz not null default now(),
      "updated_at" timestamptz not null default now(),
      "deleted_at" timestamptz
    );`)
    this.addSql(
      'create unique index "IDX_club_rider_shift_rider_day_unique" on "club_rider_shift" ("rider_day") where "deleted_at" is null;',
    )
    this.addSql(
      'create index "IDX_club_rider_shift_deleted_at" on "club_rider_shift" ("deleted_at") where "deleted_at" is null;',
    )
  }

  override async down(): Promise<void> {
    this.addSql('drop table if exists "club_rider_shift";')
    this.addSql('update "club_delivery_job" set "status" = \'awaiting_rider\';')
    this.addSql(`alter table "club_delivery_job"
      drop constraint "club_delivery_job_status_check",
      drop column "rider_id", drop column "offer_expires_at", drop column "eta_at",
      drop column "issue_deadline_at", drop column "cash_collected_at",
      drop column "skipped_riders", drop column "timeline",
      add constraint "club_delivery_job_status_check" check ("status" in ('awaiting_rider'));`)
  }
}
