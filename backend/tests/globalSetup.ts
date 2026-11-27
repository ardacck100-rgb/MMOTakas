import { execSync } from 'node:child_process';

/**
 * Test veritabanını hazırlar (yıkıcı olmayan şekilde): bekleyen migration'ları uygular ve
 * idempotent seed'i çalıştırır. Testler benzersiz kullanıcı adları ürettiği için tekrar tekrar koşulabilir.
 */
export default function setup() {
  const url = process.env.TEST_DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5432/mmotakas_test?schema=public';
  const env = { ...process.env, DATABASE_URL: url, NODE_ENV: 'test' };
  execSync('npx prisma migrate deploy', { stdio: 'inherit', env });
  execSync('npx tsx prisma/seed.ts', { stdio: 'inherit', env });
}
