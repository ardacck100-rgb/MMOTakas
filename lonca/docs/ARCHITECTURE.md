# Lonca Paneli — Mimari

Bu doküman üç şeyi anlatır: **veri modeli**, **klasör yapısı** ve **önemli kararlar**.
Kod tek bir oyuna bağlı değildir; oyuna özgü her şey bir **oyun şablonundan** gelir.

---

## 1. Veritabanı şeması

```
                      ┌──────────────────┐
                      │  game_templates  │  oyun başına 1 satır (KO, Rise, Metin2, Genel…)
                      │  key, min/max_lv │  party_size, currency_name, member_fields(jsonb)
                      └───────┬──────────┘
                    1..n      │      1..n
          ┌───────────────────┼──────────────────────┐
          ▼                   ▼                      │
 ┌────────────────┐   ┌───────────────┐              │
 │  game_classes  │   │    guilds     │──────────────┘ game_template_id (RESTRICT)
 │ key, name,     │   │ slug, name,   │
 │ archetype      │   │ server_name,  │
 └──────┬─────────┘   │ timezone,     │
        │             │ visibility    │
        │             └──┬─────┬───┬──┘
        │        1..n    │     │   │ 1..n
        │   ┌────────────┘     │   └──────────────┐
        │   ▼                  ▼                  ▼
        │ ┌───────────────┐ ┌──────────────┐ ┌──────────────┐
        │ │ guild_members │ │ guild_invites│ │    events    │
        │ │ user_id, role │ │ code, role,  │ │ type, title, │
        │ └──┬────────┬───┘ │ max_uses,    │ │ starts_at…   │
        │    │ 1..n   │     │ expires_at   │ └──────┬───────┘
        │    ▼        │     └──────────────┘        │ 1..n
        │ ┌──────────────┐  │                       ▼
        └▶│  characters  │  │ 1..n      ┌────────────────────┐
          │ name, level, │◀─┼───────────│ event_attendances  │
          │ is_main,     │  └──────────▶│ status, note       │
          │ attributes   │              └────────────────────┘
          └──────────────┘

 users ─┬─ sessions / accounts / verifications   (Better Auth tabloları)
        └─ guild_members.user_id                 (bir kullanıcı N loncada olabilir)
```

### Tablolar (MVP — migration'da var)

| Tablo | Amaç | Önemli alanlar / kısıtlar |
|---|---|---|
| `users`, `sessions`, `accounts`, `verifications` | Kimlik (Better Auth yönetir) | `accounts.provider_id = 'discord'` + `account_id` → Discord kullanıcı kimliği (ileride bot için) |
| `game_templates` | Oyun şablonu | `key` benzersiz, `min_level ≤ max_level`, `party_size`, `currency_name`, `member_fields jsonb` |
| `game_classes` | Şablonun sınıfları | `(template_id, key)` benzersiz, **`archetype`**: tank / healer / melee_dps / ranged_dps / support |
| `guilds` | Lonca (kiracı) | `slug` benzersiz, `visibility` (private/public), `timezone` |
| `guild_members` | Kullanıcı ↔ lonca üyeliği | `(guild_id, user_id)` benzersiz, `role` (leader/officer/member), **loncada en fazla 1 lider** (kısmi benzersiz indeks) |
| `characters` | Oyun içi karakter | `(guild_id, lower(name))` benzersiz, üye başına tek `is_main`, `attributes jsonb` (şablonun ek alanları) |
| `guild_invites` | Davet linkleri | `code` benzersiz, `role`, `max_uses`, `use_count`, `expires_at`, `revoked_at` |
| `events` | Takvim etkinliği | `type` (raid/pvp/boss/dungeon/meeting/other), `starts_at`/`ends_at` (UTC), `status`, `min_level`, `capacity` |
| `event_attendances` | Katılım (RSVP) | PK `(event_id, member_id)`, `status` (going/maybe/declined), opsiyonel `character_id` |

### Oyun şablonları nasıl tutuluyor?

- **Tanım kodda, çalışma anında veritabanında.** Hazır şablonlar `src/features/games/templates/*.ts`
  dosyalarında tip güvenli olarak yazılır; `npm run db:seed` bunları `game_templates` + `game_classes`
  tablolarına **upsert** eder. Uygulama her zaman veritabanını okur.
- Böylece: yeni oyun eklemek = tek dosya + seed; sınıflar FK ile bağlanır (yetim sınıf olmaz);
  ileride kullanıcıların kendi şablonunu oluşturması (DB'ye doğrudan yazma) mümkün.
- **Oyundan bağımsız kalmanın anahtarı `archetype`'tır.** "Rahip", "Şaman", "Priest" farklı isimler ama
  hepsi `healer`. Party önerisi isimlere değil arketiplere bakar.
- **Oyuna özel ek alanlar** (`member_fields`): ör. Knight Online için *Irk (El Morad / Karus)*,
  Metin2 için *Krallık (Shinsoo / Chunjo / Jinno)*. Şablon alanı tanımlar, değer
  `characters.attributes` içinde saklanır, form otomatik çizilir ve Zod ile doğrulanır.

### Kiracı izolasyonu (multi-tenant)

- Lonca verisi tutan **her tabloda `guild_id`** vardır.
- Çapraz lonca sızıntısı **veritabanı seviyesinde** engellenir: `characters (guild_id, member_id)` ve
  `event_attendances (guild_id, event_id)` / `(guild_id, member_id)` **bileşik yabancı anahtarlarla**
  aynı loncaya ait satırlara bağlıdır. Başka loncanın etkinliğine üye yazmak FK hatası verir.
- Uygulama tarafında tüm lonca sorguları `requireGuildAccess(slug, izin)` üzerinden geçer.
- Supabase'e taşınırsa aynı kurala **RLS politikası** eklenebilir (`guild_id IN (üyesi olduğum loncalar)`).

### Sonraki aşamalar için hazır kancalar

Bu tablolar **henüz oluşturulmadı** (kullanılmayan tablo migration'a girmez), ama mevcut şema onları
değişiklik gerektirmeden kabul eder:

| Özellik | Eklenecek tablolar | MVP'de hazır olan |
|---|---|---|
| Otomatik party önerisi | `parties (id, guild_id, event_id, name)`, `party_slots (party_id, guild_id, character_id, archetype)` | `game_classes.archetype`, `game_templates.party_size`, `event_attendances.character_id`, `characters.level` |
| Lonca kasası | `treasury_entries (id, guild_id, amount bigint, direction in/out, member_id, reason, created_by, created_at)` — append-only defter, bakiye = toplam | `game_templates.currency_name` (Noah / Yang / Altın) |
| Loot dağıtımı | `loot_entries (id, guild_id, event_id?, item_name, quantity, recipient_member_id, value?, note, created_by)` | `events`, `guild_members` |
| Discord botu | `guild_integrations (guild_id, provider, external_guild_id, channel_id, settings jsonb)`, `event_reminders (event_id, guild_id, remind_at, sent_at)` | `accounts` içindeki Discord kimliği, `events.starts_at` (UTC), `guilds.timezone` |
| Herkese açık çok loncalı | `guild_join_requests (guild_id, user_id, status)` | `guilds.slug`, `guilds.visibility`, her tabloda `guild_id` |

---

## 2. Klasör yapısı

```
lonca/
├─ docs/ARCHITECTURE.md          ← bu dosya
├─ drizzle/                      ← üretilen SQL migration'ları (drizzle-kit)
├─ scripts/seed.ts               ← oyun şablonlarını DB'ye yazar
├─ tests/
│  ├─ unit/                      ← saf mantık (izinler, şablon doğrulama, saat dilimi)
│  └─ e2e/                       ← Playwright ile uçtan uca akış
└─ src/
   ├─ app/                       ← SADECE yönlendirme + sayfa kompozisyonu (ince)
   │  ├─ (auth)/giris, kayit
   │  ├─ (panel)/loncalar, loncalar/yeni
   │  ├─ (panel)/lonca/[slug]/   ← özet, uyeler, etkinlikler, ayarlar
   │  ├─ davet/[code]/
   │  └─ api/auth/[...all]/      ← Better Auth handler
   ├─ db/
   │  ├─ index.ts                ← bağlantı (postgres.js + drizzle)
   │  └─ schema/                 ← auth.ts, games.ts, guilds.ts, events.ts
   ├─ features/                  ← dikey dilimler: her özellik kendi kodunu taşır
   │  ├─ auth/                   ← oturum DAL'ı, giriş/kayıt formları
   │  ├─ games/                  ← şablon tanımları, ek alan doğrulayıcısı
   │  ├─ guilds/                 ← erişim kontrolü, izinler, oluşturma
   │  ├─ members/                ← üye listesi, karakter, rol
   │  ├─ invites/                ← davet linkleri
   │  └─ events/                 ← takvim, katılım
   │     ├─ queries.ts           ← okuma (server-only)
   │     ├─ actions.ts           ← Server Action'lar (yazma + yetki kontrolü)
   │     ├─ schemas.ts           ← Zod (istemci + sunucu ortak)
   │     └─ components/          ← özelliğe ait UI
   ├─ components/ui/             ← tasarım sistemi (Button, Input, Card…)
   ├─ lib/                       ← auth yapılandırması, env, tarih/saat yardımcıları
   └─ proxy.ts                   ← oturum çerezi yoksa korunan sayfalardan yönlendirme
```

---

## 3. Önemli kararlar

1. **Drizzle ORM + düz PostgreSQL** — Supabase dahil her Postgres'te çalışır, şema TypeScript'te,
   migration'lar okunabilir SQL. Supabase'e bağımlı kalmadan yerelde test edilebilir.
2. **Better Auth** — e-posta/şifre + Discord OAuth tek yapılandırmada; tablolar bizim şemamızda
   (Drizzle adaptörü). Auth.js'in bakım moduna geçmesi sonrası yeni projeler için önerilen yol.
   Magic link istenirse tek eklenti.
3. **Üyelik ≠ karakter** — rol üyeliğe, sınıf/level karaktere ait. Bir oyuncunun alt karakterleri
   olabilir; party önerisi karakter üzerinden çalışır. MVP arayüzü sadece ana karakteri düzenler.
4. **Şablon lonca oluşturulduktan sonra değişmez** — sınıflar şablona bağlı; oyun değiştirmek tüm
   karakterleri geçersiz kılar. Yeni oyun = yeni lonca.
5. **Zamanlar UTC saklanır**, lonca saat dilimiyle (`Europe/Istanbul` varsayılan) gösterilir.
6. **Yetki tek yerde** — `features/guilds/permissions.ts` saf fonksiyon; birim testli. UI sadece
   gizler, asıl kontrol her Server Action'da tekrar yapılır.
7. **Next.js 16 Cache Components** — oturum okuyan her içerik `<Suspense>` içinde akar; sayfa kabuğu
   anında gelir. Mobilde hissedilir hız farkı yaratır.
