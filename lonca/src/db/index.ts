import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "@/lib/env";
import * as schema from "./schema";

export type Database = PostgresJsDatabase<typeof schema>;

export function createDb(url: string, options: { prepare?: boolean; max?: number } = {}) {
  const client = postgres(url, { prepare: options.prepare ?? true, max: options.max ?? 10 });
  return { db: drizzle({ client, schema, casing: "snake_case" }), client };
}

// Geliştirmede HMR her yeniden yüklemede yeni havuz açmasın diye global'de tutulur.
const globalForDb = globalThis as unknown as { __loncaDb?: Database };

function getDb(): Database {
  if (!globalForDb.__loncaDb) {
    const { DATABASE_URL, DATABASE_PREPARE } = env();
    globalForDb.__loncaDb = createDb(DATABASE_URL, { prepare: DATABASE_PREPARE }).db;
  }
  return globalForDb.__loncaDb;
}

/** Tembel bağlantı: modül içe aktarıldığında değil, ilk sorguda bağlanır. */
export const db: Database = new Proxy({} as Database, {
  get(_target, prop, receiver) {
    return Reflect.get(getDb(), prop, receiver);
  },
});

export { schema };
