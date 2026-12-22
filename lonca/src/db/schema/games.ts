/**
 * Oyun şablonları: oyuna özgü her şey (sınıflar, level aralığı, party boyutu, para birimi,
 * ek karakter alanları) burada yaşar. Uygulama kodu hiçbir oyunun adını bilmez.
 */
import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { MemberFieldDefinition } from "@/features/games/member-fields";

/** Oyundan bağımsız rol. Party dengesi sınıf adına değil buna bakar. */
export const classArchetype = pgEnum("class_archetype", [
  "tank",
  "healer",
  "melee_dps",
  "ranged_dps",
  "support",
]);

export const gameTemplates = pgTable(
  "game_templates",
  {
    id: uuid().primaryKey().defaultRandom(),
    /** Kalıcı, URL dostu anahtar: "knight-online", "metin2"… Seed upsert'i buna göre yapılır. */
    key: text().notNull().unique(),
    name: text().notNull(),
    minLevel: integer().notNull().default(1),
    maxLevel: integer().notNull(),
    partySize: integer().notNull().default(8),
    /** Kasa modülü için: "Noah", "Yang", "Altın"… */
    currencyName: text(),
    /** Şablona özel ek karakter alanları (ör. Irk, Krallık). */
    memberFields: jsonb().$type<MemberFieldDefinition[]>().notNull().default([]),
    sortOrder: integer().notNull().default(0),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    check("game_templates_level_range", sql`${t.minLevel} >= 1 AND ${t.maxLevel} >= ${t.minLevel}`),
    check("game_templates_party_size", sql`${t.partySize} BETWEEN 2 AND 50`),
  ],
);

export const gameClasses = pgTable(
  "game_classes",
  {
    id: uuid().primaryKey().defaultRandom(),
    templateId: uuid()
      .notNull()
      .references(() => gameTemplates.id, { onDelete: "cascade" }),
    key: text().notNull(),
    name: text().notNull(),
    archetype: classArchetype().notNull(),
    /** Rozet rengi (Tailwind paletinden bir ad: "red", "sky"…). */
    color: text().notNull().default("slate"),
    sortOrder: integer().notNull().default(0),
  },
  (t) => [
    uniqueIndex("game_classes_template_key_uq").on(t.templateId, t.key),
    index("game_classes_template_idx").on(t.templateId),
  ],
);
