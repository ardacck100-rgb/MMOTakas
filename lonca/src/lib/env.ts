/**
 * Ortam değişkenleri tek yerde doğrulanır. Doğrulama ilk erişimde yapılır; böylece
 * `next build` gibi DB'ye dokunmayan adımlar eksik değişken yüzünden kırılmaz.
 */
import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.string().url("DATABASE_URL geçerli bir Postgres bağlantı adresi olmalı"),
  BETTER_AUTH_SECRET: z.string().min(32, "BETTER_AUTH_SECRET en az 32 karakter olmalı"),
  BETTER_AUTH_URL: z.string().url().default("http://localhost:3000"),
  DISCORD_CLIENT_ID: z.string().optional(),
  DISCORD_CLIENT_SECRET: z.string().optional(),
  /** Supabase "transaction pooler" (6543) kullanılıyorsa prepared statement kapatılmalı. */
  DATABASE_PREPARE: z
    .enum(["true", "false"])
    .default("true")
    .transform((v) => v === "true"),
});

export type Env = z.infer<typeof schema>;

let cached: Env | undefined;

export function env(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Ortam değişkenleri geçersiz:\n${details}\n.env.example dosyasına bakın.`);
  }
  cached = parsed.data;
  return cached;
}

export function isDiscordEnabled() {
  return Boolean(process.env.DISCORD_CLIENT_ID && process.env.DISCORD_CLIENT_SECRET);
}
