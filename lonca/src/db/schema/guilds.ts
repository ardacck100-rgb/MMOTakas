/**
 * Lonca (kiracı) ve ona bağlı her şey. Lonca verisi tutan her tabloda `guild_id` vardır ve
 * çapraz lonca ilişkileri bileşik yabancı anahtarlarla veritabanında engellenir.
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./auth";
import { gameClasses, gameTemplates } from "./games";

export const guildRole = pgEnum("guild_role", ["leader", "officer", "member"]);
export const guildVisibility = pgEnum("guild_visibility", ["private", "public"]);

export const guilds = pgTable("guilds", {
  id: uuid().primaryKey().defaultRandom(),
  slug: text().notNull().unique(),
  name: text().notNull(),
  description: text(),
  gameTemplateId: uuid()
    .notNull()
    .references(() => gameTemplates.id, { onDelete: "restrict" }),
  /** Oyun sunucusu adı (ör. "Zero", "Ares"). Serbest metin; oyunlar arası ortak değil. */
  serverName: text(),
  timezone: text().notNull().default("Europe/Istanbul"),
  visibility: guildVisibility().notNull().default("private"),
  createdBy: text().references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const guildMembers = pgTable(
  "guild_members",
  {
    id: uuid().primaryKey().defaultRandom(),
    guildId: uuid()
      .notNull()
      .references(() => guilds.id, { onDelete: "cascade" }),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: guildRole().notNull().default("member"),
    joinedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("guild_members_guild_user_uq").on(t.guildId, t.userId),
    // Bileşik FK hedefi: alt tablolar (guild_id, member_id) ile buraya bağlanır.
    unique("guild_members_guild_id_uq").on(t.guildId, t.id),
    // Bir loncada en fazla bir lider.
    uniqueIndex("guild_members_one_leader_uq").on(t.guildId).where(sql`${t.role} = 'leader'`),
    index("guild_members_user_idx").on(t.userId),
  ],
);

export const characters = pgTable(
  "characters",
  {
    id: uuid().primaryKey().defaultRandom(),
    guildId: uuid().notNull(),
    memberId: uuid().notNull(),
    name: text().notNull(),
    classId: uuid()
      .notNull()
      .references(() => gameClasses.id, { onDelete: "restrict" }),
    level: integer().notNull(),
    isMain: boolean().notNull().default(true),
    /** Şablonun `member_fields` tanımına göre doğrulanmış ek alanlar. */
    attributes: jsonb().$type<Record<string, string | number>>().notNull().default({}),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    foreignKey({
      name: "characters_member_fk",
      columns: [t.guildId, t.memberId],
      foreignColumns: [guildMembers.guildId, guildMembers.id],
    }).onDelete("cascade"),
    unique("characters_member_id_uq").on(t.memberId, t.id),
    uniqueIndex("characters_guild_name_uq").on(t.guildId, sql`lower(${t.name})`),
    uniqueIndex("characters_one_main_uq").on(t.memberId).where(sql`${t.isMain}`),
    check("characters_level_positive", sql`${t.level} >= 1`),
  ],
);

export const guildInvites = pgTable(
  "guild_invites",
  {
    id: uuid().primaryKey().defaultRandom(),
    guildId: uuid()
      .notNull()
      .references(() => guilds.id, { onDelete: "cascade" }),
    code: text().notNull().unique(),
    role: guildRole().notNull().default("member"),
    maxUses: integer(),
    useCount: integer().notNull().default(0),
    expiresAt: timestamp({ withTimezone: true }),
    revokedAt: timestamp({ withTimezone: true }),
    createdBy: text().references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("guild_invites_guild_idx").on(t.guildId),
    check("guild_invites_role_not_leader", sql`${t.role} <> 'leader'`),
    check("guild_invites_max_uses", sql`${t.maxUses} IS NULL OR ${t.maxUses} >= 1`),
  ],
);
