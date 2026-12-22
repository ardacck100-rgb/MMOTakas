/** Etkinlik takvimi ve katılım (RSVP). Zamanlar UTC saklanır. */
import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./auth";
import { characters, guildMembers, guilds } from "./guilds";

export const eventType = pgEnum("event_type", ["raid", "pvp", "boss", "dungeon", "meeting", "other"]);
export const eventStatus = pgEnum("event_status", ["scheduled", "cancelled"]);
export const attendanceStatus = pgEnum("attendance_status", ["going", "maybe", "declined"]);

export const events = pgTable(
  "events",
  {
    id: uuid().primaryKey().defaultRandom(),
    guildId: uuid()
      .notNull()
      .references(() => guilds.id, { onDelete: "cascade" }),
    title: text().notNull(),
    description: text(),
    type: eventType().notNull().default("other"),
    status: eventStatus().notNull().default("scheduled"),
    startsAt: timestamp({ withTimezone: true }).notNull(),
    endsAt: timestamp({ withTimezone: true }),
    location: text(),
    minLevel: integer(),
    capacity: integer(),
    createdBy: text().references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    unique("events_guild_id_uq").on(t.guildId, t.id),
    index("events_guild_starts_idx").on(t.guildId, t.startsAt),
    check("events_time_order", sql`${t.endsAt} IS NULL OR ${t.endsAt} > ${t.startsAt}`),
    check("events_capacity", sql`${t.capacity} IS NULL OR ${t.capacity} >= 1`),
  ],
);

export const eventAttendances = pgTable(
  "event_attendances",
  {
    guildId: uuid().notNull(),
    eventId: uuid().notNull(),
    memberId: uuid().notNull(),
    status: attendanceStatus().notNull(),
    /** Hangi karakterle geleceği (party önerisi için). Üyenin kendi karakteri olmak zorunda. */
    characterId: uuid(),
    note: text(),
    respondedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    primaryKey({ columns: [t.eventId, t.memberId] }),
    foreignKey({
      name: "event_attendances_event_fk",
      columns: [t.guildId, t.eventId],
      foreignColumns: [events.guildId, events.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "event_attendances_member_fk",
      columns: [t.guildId, t.memberId],
      foreignColumns: [guildMembers.guildId, guildMembers.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "event_attendances_character_fk",
      columns: [t.memberId, t.characterId],
      foreignColumns: [characters.memberId, characters.id],
    }).onDelete("set null"),
    index("event_attendances_member_idx").on(t.memberId),
  ],
);
