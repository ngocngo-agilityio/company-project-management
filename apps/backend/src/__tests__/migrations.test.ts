import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Indexes Prisma cannot express in schema.prisma. `prisma migrate dev` sees them as drift and
// adds a DROP INDEX to the next migration: delete that line by hand before committing.
const HAND_WRITTEN_INDEXES = [
  "invitation_project_id_email_pending_key",
  "invitation_email_account_pending_key",
  "label_project_id_name_active_key",
];

const dir = new URL("../../prisma/migrations/", import.meta.url);
const migrations = readdirSync(dir, { withFileTypes: true })
  .filter((e) => e.isDirectory())
  .map((e) => e.name)
  .sort()
  .map((name) => ({ name, sql: readFileSync(new URL(`${name}/migration.sql`, dir), "utf8") }));

describe("hand-written indexes", () => {
  it.each(HAND_WRITTEN_INDEXES)("%s is created and never dropped", (index) => {
    expect(migrations.some((m) => m.sql.includes(`CREATE UNIQUE INDEX "${index}"`))).toBe(true);
    const dropped = migrations.filter((m) => new RegExp(`DROP INDEX[^;]*"${index}"`).test(m.sql));
    expect(dropped.map((m) => m.name)).toEqual([]);
  });
});

// CHECK constraints Prisma cannot express in schema.prisma (it ignores them, so no drift).
const HAND_WRITTEN_CHECKS = [
  "company_setting_single_row",
  "invitation_project_and_role_together",
  "label_color_allowed",
];

describe("hand-written check constraints", () => {
  it.each(HAND_WRITTEN_CHECKS)("%s is added and never dropped", (constraint) => {
    expect(migrations.some((m) => m.sql.includes(`ADD CONSTRAINT "${constraint}" CHECK`))).toBe(true);
    const dropped = migrations.filter((m) => new RegExp(`DROP CONSTRAINT[^;]*"${constraint}"`).test(m.sql));
    expect(dropped.map((m) => m.name)).toEqual([]);
  });
});

describe("add_card_and_related_tables", () => {
  const migration = migrations.find((m) => m.name.endsWith("_add_card_and_related_tables"));

  it("exists", () => {
    expect(migration).toBeDefined();
  });

  it("is additive only", () => {
    expect(migration?.sql).not.toMatch(/\bDROP\b|\bRENAME\b|ALTER\s+TABLE[^;]*ALTER\s+COLUMN/i);
  });

  it.each([
    "card",
    "card_assignee",
    "label",
    "card_label",
    "checklist_item",
    "comment",
    "activity",
    "notification",
    "deletion_log",
  ])("creates table %s", (table) => {
    expect(migration?.sql).toContain(`CREATE TABLE "${table}"`);
  });

  it.each(["card_priority", "notification_type"])("creates enum %s", (name) => {
    expect(migration?.sql).toContain(`CREATE TYPE "${name}" AS ENUM`);
  });

  it("limits card.title to 200 characters", () => {
    expect(migration?.sql).toContain('"title" VARCHAR(200) NOT NULL');
  });

  it.each([
    ["card_assignee", "card_id", "card"],
    ["card_label", "card_id", "card"],
    ["card_label", "label_id", "label"],
    ["checklist_item", "card_id", "card"],
    ["comment", "card_id", "card"],
    ["activity", "card_id", "card"],
    ["notification", "card_id", "card"],
    ["notification", "project_id", "project"],
  ])("%s.%s cascades from %s", (table, column, parent) => {
    const fk = `ALTER TABLE "${table}" ADD CONSTRAINT "${table}_${column}_fkey" FOREIGN KEY ("${column}") REFERENCES "${parent}"("id") ON DELETE CASCADE`;
    expect(migration?.sql).toContain(fk);
  });

  it.each([
    "comment_card_id_created_at_idx",
    "activity_card_id_created_at_idx",
    "deletion_log_project_id_deleted_at_idx",
  ])("creates index %s", (index) => {
    expect(migration?.sql).toContain(`CREATE INDEX "${index}"`);
  });
});
