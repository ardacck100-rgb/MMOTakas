/**
 * Hazır oyun şablonlarını veritabanına yazar (idempotent upsert).
 * Şablon dosyasında silinen bir sınıf, kullanan karakter yoksa DB'den de silinir.
 */
import "dotenv/config";
import { seedTemplates } from "../src/features/games/seed";
import { createDb } from "../src/db";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL tanımlı değil");

const { db, client } = createDb(url, { max: 1 });
try {
  const result = await seedTemplates(db);
  for (const r of result) console.log(`✓ ${r.name}: ${r.classes} sınıf`);
} finally {
  await client.end();
}
