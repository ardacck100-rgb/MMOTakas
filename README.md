# ⚔️ MMOTakas — MMORPG Takas Platformu

Oyuncuların farklı MMORPG'lerdeki **item, oyun parası ve hesaplarını** güvenle takas edebildiği platform.
Forum mantığı yok: Discord'un anlık sohbeti, Steam Market'in item odaklılığı, Sahibinden ve Marketplace'in ilan deneyimi tek uygulamada.

| Katman | Teknoloji |
|---|---|
| **Android uygulaması** (`mobile/`) | Expo SDK 54 · React Native 0.81 (New Architecture) · Expo Router · React Native Paper (Material 3) · Reanimated 4 · TanStack Query (offline önbellek) · Socket.IO · FlashList · expo-image |
| **API** (`backend/`) | Node 22 · Express 5 · TypeScript · Prisma 6 · PostgreSQL 16 · Socket.IO (+ Redis adapter) · Zod · sharp |
| **Yönetim paneli** (`admin/`) | React 18 · Vite · TanStack Query · Recharts |
| **Drop Paylaşım Zarı** (`drop-zari/`) | Rust → WebAssembly çekirdek · tek dosyalık HTML/CSS (3D zar) · [ayrıntılar](drop-zari/README.md) |
| **Altyapı** | Docker Compose · GitHub Actions (CI + APK derlemesi) · Nginx |

---

## İçindekiler
1. [Özellikler](#özellikler)
2. [Mimari](#mimari)
3. [Hızlı başlangıç (geliştirme)](#hızlı-başlangıç-geliştirme)
4. [Android APK alma](#android-apk-alma)
5. [Üretime alma](#üretime-alma)
6. [Yeni oyun / sunucu / kategori ekleme](#yeni-oyun--sunucu--kategori-ekleme)
7. [Güvenlik](#güvenlik)
8. [Performans](#performans)
9. [API özeti](#api-özeti)
10. [Yol haritası](#yol-haritası)

---

## Özellikler

**Ana sayfa** — en yeni ilanlar, öne çıkanlar, popüler oyunlar, son takaslar, trend itemler (son 7 günün ilan + görüntülenme skoru), öne çıkan satıcılar, arama çubuğu, kategori kısayolları.

**İlanlar** — oyun, sunucu, kategori, katalog item'ı, upgrade seviyesi (+0…+15), adet, fiyat (TRY/USD/EUR), takas kabulü ve takasta istenen, açıklama, 10 görsel + 1 video, durum (Aktif / Rezerve / Satıldı / Süresi doldu / Kaldırıldı / Onay bekliyor). Tür: **Satılık · Aranan · Takas**. Kategoriye özel **dinamik alanlar** (ör. Hesap → Karakter seviyesi, Sınıf, Mail değişebilir mi). Fiyat geçmişi, benzer ilanlar, yukarı taşıma (24 saatte bir), 30 gün sonra otomatik süre dolumu.

**Takas** — teklifte *vereceklerim* ve *karşı taraftan istediklerim* kalemleri (kendi ilanlarından seçme, tutar, adet), mesaj ve 1–168 saat geçerlilik süresi. Kabul et / reddet / geri çek / **karşı teklif**. Kabulde işlem başlar, ilan rezerve edilir; **iki taraf da onaylayınca** işlem tamamlanır. İptal ve **anlaşmazlık** (moderasyona dolandırıcılık raporu açar). Yarış durumlarına karşı koşullu güncelleme ile tek kabul garantisi.

**Canlı sohbet** — her ilanın herkese açık sohbet odası + kullanıcılar arası özel mesaj. Resim, dosya (PDF/ZIP), emoji, **yazıyor…** göstergesi, **okundu bilgisi** (✓ / ✓✓), çevrimiçi durumu, sohbete düşen teklif kartları ve sistem mesajları, sessize alma.

**Güven sistemi** — seviye (XP eğrisi), rozetler ve otomatik başarımlar, 0–100 **güven puanı** (doğrulamalar, işlem geçmişi, puan ortalaması, hesap yaşı, onaylı dolandırıcılık cezası — şeffaf ve test edilmiş saf fonksiyon), Onaylı Üye, telefon ve e-posta doğrulaması.

**Yorumlar** — işlem sonrası iki taraf da 5 yıldız + yorum, **dolandırıcı bildirimi**, otomatik **Güvenilir Satıcı** rozeti (10+ değerlendirme, 4.7+, temiz sicil).

**Favoriler & takip** — ilan kaydetme, satıcı takibi, oyun takibi; "Takip ettiklerim" akışı.

**Bildirimler** — yeni teklif, mesaj, fiyat değişimi (favorideki ilanda), favori ilana yorum, işlem tamamlandı, rozet, seviye. Uygulama içinde socket ile anlık kayan kart, arka planda Expo Push (FCM). Bildirime dokununca ilgili ekrana gider.

**Arama** — oyun, sunucu, item adı / serbest metin (çok kelimeli), min–maks fiyat, takasa açık, satılık / aranan / takas, sıralama; yazarken oyun / item / kullanıcı önerileri.

**Admin paneli** — istatistikler (30 günlük grafikler, çevrimiçi kullanıcı), kullanıcı yönetimi (onaylı üye, rol, askıya alma, süreli/kalıcı yasak, rozet verme, aktif oturumlar), ilan moderasyonu (onay kuyruğu, kaldırma, öne çıkarma), raporlar ve dolandırıcılık kuyruğu (onaylanırsa güven puanına işler), anlaşmazlık çözümü, **oyun / sunucu (toplu) / kategori (dinamik alan editörü) / item kataloğu / rozet** yönetimi, toplu duyuru, denetim kaydı.

---

## Mimari

```
┌──────────────┐  HTTPS (REST /api/v1)   ┌─────────────────────────┐     ┌────────────┐
│ Android app  │ ───────────────────────▶│  API (Express 5)        │────▶│ PostgreSQL │
│ (Expo / RN)  │ ◀──── WebSocket ───────▶│  ├─ modules/*  (domain) │     └────────────┘
└──────────────┘                         │  ├─ realtime (Socket.IO)│     ┌────────────┐
┌──────────────┐  same-origin (nginx)    │  ├─ jobs (zamanlayıcı)  │────▶│   Redis    │ rate-limit,
│ Admin paneli │ ───────────────────────▶│  └─ storage (yerel/S3)  │     └────────────┘ socket adapter,
└──────────────┘                         └─────────────────────────┘                    iş kilidi
```

**Backend modülleri** (`backend/src/modules`): `auth`, `users`, `games` (+ dinamik alan doğrulayıcı), `listings`, `offers`, `trades` (+ yorumlar), `chat`, `social` (favoriler), `notifications` (+ push), `reports`, `trust` (güven puanı / XP / rozet motoru), `uploads`, `home`, `admin` (+ katalog). Her modül kendi route + servisini içerir; servisler socket'e `realtime/bus.ts` üzerinden erişir (döngüsel bağımlılık yok). Redis tanımlı değilse bellek içi yedeklerle tek instance çalışır; tanımlıysa yatay ölçeklenir.

**Mobil** (`mobile/src`): `app/` (Expo Router ekranları), `components/` (cam kart, ilan kartı, güven göstergesi…), `api/` (tip güvenli istemci + React Query hook'ları), `lib/` (socket, push, offline önbellek, CAPTCHA), `store/` (oturum), `theme/` (tasarım token'ları), `i18n/` (TR + EN).

**Veri modeli**: `backend/prisma/schema.prisma` — User, Session, VerificationCode, Game, Server, Category (JSON `fields`), Item, Listing, ListingMedia, PriceHistory, TradeOffer, TradeOfferItem, Trade (escrowStatus alanı hazır), Review, Report, Ban, AuditLog, Conversation, ConversationParticipant, Message, Favorite, UserFollow, GameFollow, Notification, DeviceToken, Badge, UserBadge.

---

## Hızlı başlangıç (geliştirme)

Gerekenler: Node 22+, PostgreSQL 16 (veya Docker), isteğe bağlı Redis.

```bash
# 1) Veritabanı (Docker ile en hızlısı)
docker run -d --name mt-pg -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=mmotakas -p 5432:5432 postgres:16-alpine

# 2) API
cd backend
cp .env.example .env          # DATABASE_URL vb. düzenleyin
npm install
npx prisma migrate deploy     # tabloları oluşturur
npm run db:seed               # 7 oyun, sunucular, kategoriler, rozetler, admin + demo veriler
npm run dev                   # http://localhost:4000  (sağlık: /health)

# 3) Admin paneli
cd ../admin && npm install && npm run dev      # http://localhost:5173  (admin / Admin12345)

# 4) Mobil uygulama
cd ../mobile && npm install
cp .env.example .env          # EXPO_PUBLIC_API_URL — emülatör: http://10.0.2.2:4000, gerçek cihaz: http://<bilgisayar-IP>:4000
npx expo run:android          # geliştirme derlemesi (Android SDK gerekir)
# veya: npm run web           # tarayıcıda hızlı önizleme
```

Demo hesaplar (sadece geliştirme seed'i): `DarkKnight`, `ElmoradQueen`, `YangBaron`, `AzerothGold`, `yeni_oyuncu` — şifre `Demo12345`.
Geliştirmede e-posta / SMS doğrulama kodları API loguna yazılır (`LOG_VERIFICATION_CODES=true`).

Testler:
```bash
cd backend && npm test        # 24 entegrasyon + birim testi (gerçek PostgreSQL'e karşı; TEST_DATABASE_URL)
```

---

## Android APK alma

**Yol 1 — GitHub Actions (önerilen, bilgisayarınızda Android SDK gerekmez)**
1. GitHub'da **Actions → Android APK → Run workflow**.
2. `api_url` alanına API adresinizi girin (ör. `https://api.alanadiniz.com`).
3. İş bitince **Artifacts → mmotakas-apk** içinden APK'yı indirip telefona kurun.
   `v1.0.0` gibi bir tag push'landığında da otomatik derlenir.

Kendi imza anahtarınızı kullanmak için repo secret'ları: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`. Tanımlı değilse APK test amaçlı varsayılan anahtarla imzalanır (Play Store'a yüklenemez).

**Yol 2 — EAS Build (Expo bulutu)**
```bash
cd mobile
npx eas-cli@latest login
npx eas-cli@latest init                       # projectId'yi app.json'a yazar (push bildirimleri için de gerekli)
# eas.json → preview.env.EXPO_PUBLIC_API_URL değerini güncelleyin
npm run build:apk:eas                         # APK; Play Store için: eas build -p android --profile production (AAB)
```

**Yol 3 — Yerel**
```bash
cd mobile && EXPO_PUBLIC_API_URL=https://api.alanadiniz.com npm run build:apk
# çıktı: mobile/android/app/build/outputs/apk/release/app-release.apk
```

> `android/` klasörü Expo prebuild ile üretilir (CNG) ve repoya eklenmez; native ayarlar `app.json` ve config plugin'lerle yönetilir.

---

## Üretime alma

```bash
cp .env.example .env    # POSTGRES_PASSWORD, JWT_* (openssl rand -hex 64), SEED_ADMIN_PASSWORD, PUBLIC_URL, CORS_ORIGINS
docker compose up -d --build
docker compose exec api node dist-seed/seed.js     # ilk kurulum: oyun kataloğu + rozetler + admin
```
- Admin paneli: `http://sunucu:8080` (nginx, `/api`, `/uploads`, `/socket.io` aynı origin'den API'ye yönlenir).
- API'yi bir TLS sonlandırıcının (Caddy / Traefik / Cloudflare) arkasına koyun; `TRUST_PROXY` hop sayısını ayarlayın.
- API birden fazla replikayla çalıştırılabilir: Redis rate-limit sayaçlarını, socket olaylarını ve zamanlanmış görev kilidini paylaştırır.
- Üretimde zayıf JWT anahtarlarıyla API başlamaz (en az 64 karakter zorunlu).
- Push bildirimleri için `PUSH_ENABLED=true` ve (önerilir) `EXPO_ACCESS_TOKEN`; mobilde `eas init` ile projectId gerekir.
- E-posta/SMS: `backend/src/modules/auth/auth.service.ts → sendVerificationCode` içinde sağlayıcı (SendGrid, Netgsm, Twilio…) bağlanır.
- Dosyalar varsayılan olarak `uploads` volume'una yazılır; `lib/storage.ts` arayüzüyle S3 / R2 / MinIO eklenebilir.

---

## Yeni oyun / sunucu / kategori ekleme

**Kod değişikliği veya uygulama güncellemesi gerekmez.** Admin paneli → **Oyunlar & Sunucular**:
1. **+ Yeni oyun**: ad, kısa ad, tema rengi, para birimi adı (Gold/Yang…), ikon ve kapak görseli.
2. **Sunucular** sekmesi: tek tek veya her satıra bir ad yazarak **toplu** ekleme.
3. **Kategoriler** sekmesi: oyuna özel kategori + **dinamik alanlar** (metin / sayı (min-max) / seçim / evet-hayır, zorunlu işaretli). Genel kategoriler (Item, Oyun Parası, Hesap, Hizmet) tüm oyunlarda otomatik gelir.
4. **Item kataloğu**: nadirlik ve maksimum upgrade ile itemler (ilan formunda otomatik tamamlama, trend hesapları).

Mobil uygulama oyun listesini ve kategori şemasını API'den çeker; tanımlanan alanlar ilan formunda anında belirir ve sunucu tarafında aynı şemayla doğrulanır.

---

## Güvenlik

| Konu | Uygulama |
|---|---|
| **Kimlik doğrulama** | Kısa ömürlü JWT access token (15 dk, HS256, issuer/audience doğrulamalı) + 30 günlük opak refresh token. Refresh token **rotasyonu** ve **yeniden kullanım tespiti** (çalınan token kullanılırsa tüm oturum ailesi iptal). Refresh token'lar DB'de SHA-256 hash olarak tutulur. |
| **Şifreleme** | bcrypt (12 tur) şifre hash'i; mobilde refresh token Android Keystore destekli **SecureStore**'da; access token yalnızca bellekte. Doğrulama kodları hash'li, 10 dk geçerli, 5 deneme sınırlı. Zamanlama saldırısına karşı sabit süreli karşılaştırmalar. |
| **Rate limiting** | Genel, giriş, kod gönderme, yazma, mesaj, yükleme ve ilan oluşturma için ayrı limitler (Redis ile dağıtık). Socket başına olay flood koruması. 5 hatalı girişte hesap 15 dk kilit. |
| **Anti-spam** | Tekrarlanan mesaj tespiti, düşük güven puanlı hesaplara link yasağı, platform dışına yönlendirme / şifre isteme kalıpları filtresi, rapor spam'i engeli, çok düşük güvenli hesapların ilanları onay kuyruğuna düşer. |
| **Anti-bot / CAPTCHA** | Kayıtta görünmez honeypot alanı; Cloudflare Turnstile veya hCaptcha (kayıtta ve 2 hatalı girişten sonra zorunlu; mobilde WebView ile). |
| **SQL injection** | Tüm sorgular Prisma ile parametreli; ham SQL yalnızca tagged template ile. |
| **XSS** | Tüm kullanıcı metinleri sunucuda HTML'den arındırılır; helmet CSP; istemciler metni her zaman düz metin olarak render eder; yüklenen dosyalar `sandbox` CSP + `nosniff` ile servis edilir. |
| **CSRF** | Mobil Bearer token kullanır (CSRF'e kapalı). Web paneli: refresh token httpOnly + `SameSite=Strict` cookie, cookie ile yapılan yenileme **double-submit CSRF token** zorunlu. CORS beyaz liste. |
| **Güvenli dosya yükleme** | Tür, istemcinin söylediğine değil **sihirli baytlara** göre belirlenir; görseller sharp ile yeniden kodlanıp WebP'ye çevrilir (EXIF/GPS ve gömülü payload temizlenir, piksel bombası sınırı); boyut sınırları; rastgele dosya adları; path traversal koruması; ilan/sohbet yalnızca platforma yüklenmiş dosyalara referans verebilir. |
| **Yetkilendirme** | Rol tabanlı (USER / MODERATOR / ADMIN), sahiplik kontrolleri, yasaklı hesaplar her istekte kontrol edilir, yasakta tüm oturumlar düşürülür; admin işlemleri denetim kaydına yazılır. |
| **Gizlilik** | Herkese açık profillerde e-posta/telefon asla dönmez; loglarda token/şifre redaksiyonu. |

---

## Performans

- **Offline önbellek**: React Query + AsyncStorage persister; ana sayfa, oyun kataloğu, profil ve sohbet listesi diskte, çevrimdışıyken gösterilir (üstte uyarı bandı); bağlantı gelince otomatik yenilenir.
- **Lazy loading**: sekmeler tembel yüklenir, sonsuz kaydırma (cursor sayfalama), galeri sadece görünen medyayı oynatır, admin paneli sayfa bazlı kod bölme.
- **Hızlı açılış**: splash ekranı oturum yenilenene kadar tutulur; Hermes + New Architecture; release'te ProGuard ve kaynak küçültme.
- **Optimize görseller**: sunucu 1600px WebP + 400px küçük resim üretir; listelerde küçük resim, `expo-image` bellek+disk önbelleği ve geri dönüşüm anahtarı.
- **Düşük RAM**: FlashList, `memo`'lu kartlar, gerçek bulanıklaştırma yalnızca tab bar/girişte (kartlarda ucuz yarı saydam gradyan), grafik kütüphanesi yerine hafif View tabanlı fiyat grafiği, yalnızca işaretli sorgular diske yazılır.

---

## API özeti

Temel adres `/api/v1`. Tüm yanıtlar JSON; hatalar `{ "error": { "code", "message", "details?" } }`.

| Alan | Uç noktalar |
|---|---|
| Auth | `POST /auth/register` · `/login` · `/refresh` · `/logout` · `/logout-all` · `GET /auth/me` · `/auth/config` · `POST /auth/email/send|verify` · `/phone/send|verify` · `/password/forgot|reset|change` |
| Katalog | `GET /games` · `/games/:slug` · `/games/:id/items` · `POST|DELETE /games/:id/follow` |
| İlan | `GET /listings` (filtreler: q, gameId, gameSlug, serverId, categoryId, categorySlug, itemId, sellerId, type, acceptsTrade, minPrice, maxPrice, minUpgrade, maxUpgrade, following, sort, cursor) · `/listings/mine` · `/listings/:id` · `/:id/similar` · `/:id/price-history` · `/:id/chat` · `POST /listings` · `PATCH /:id` · `POST /:id/status` · `/:id/bump` |
| Takas | `POST /offers` · `GET /offers?box=incoming|outgoing` · `/offers/:id` · `POST /:id/accept|reject|cancel|counter` · `GET /trades` · `/trades/:id` · `POST /trades/:id/confirm|cancel|dispute|review` |
| Sohbet | `GET /conversations` · `/unread-count` · `POST /conversations/direct` · `GET|POST /conversations/:id/messages` · `POST /:id/read` · `/:id/mute` · `DELETE /conversations/messages/:id` |
| Sosyal | `POST|DELETE /favorites/:listingId` · `GET /users/:handle` · `/users/:id/reviews` · `POST|DELETE /users/:id/follow` · `PATCH /users/me` · `GET /users/me/favorites|following|stats` |
| Diğer | `GET /home` · `/home/suggest` · `GET /notifications` · `POST /notifications/read|devices` · `POST /reports` · `POST /uploads/:kind` |
| Admin | `/admin/stats` · `/admin/users` · `/admin/listings` · `/admin/reports` · `/admin/trades/:id/resolve` · `/admin/games` · `/admin/servers` · `/admin/categories` · `/admin/items` · `/admin/badges` · `/admin/broadcast` · `/admin/audit` |

**Socket.IO** (auth: `{ token }`): sunucu → `message:new`, `message:read`, `message:deleted`, `typing`, `conversation:update`, `notification:new`, `offer:update`, `trade:update`, `presence`, `session:revoked`; istemci → `conversation:join`, `conversation:leave`, `typing`.

---

## Yol haritası

Altyapısı hazırlanmış olanlar ✅ / planlananlar:

- **Escrow (emanet)** — `Trade.escrowStatus` (NONE/HELD/RELEASED/REFUNDED) alanı ve iki taraflı onay akışı hazır; ödeme sağlayıcısı (iyzico / PayTR / Stripe Connect) bağlanacak.
- **Yapay zekâ ile dolandırıcılık tespiti** — rapor, anlaşmazlık, mesaj ve fiyat verisi toplanıyor; anomali skoru `trust.service.ts`'e eklenebilir.
- **Fiyat geçmişi grafikleri / pazar analizi** — ✅ `PriceHistory` tablosu ve ilan bazlı grafik; item bazlı ortalama fiyat endeksi eklenecek.
- **Discord entegrasyonu, Steam ve Google girişi** — auth modülüne OAuth sağlayıcıları (Passport veya doğrudan OIDC).
- **Çoklu dil** — ✅ i18n altyapısı (TR + EN), cihaz dilini algılama, kullanıcı tercihi senkronizasyonu.
- **Web sürümü** — ✅ mobil kod tabanı `react-native-web` ile tarayıcıda çalışıyor (`npm run web`).
- **Açık API** — ✅ versiyonlu REST (`/api/v1`); API anahtarı ve OpenAPI dokümanı eklenecek.
- **Premium üyelik / komisyon** — rozet ve öne çıkarma (`isFeatured`) mekanizması hazır; ödeme ve plan modeli eklenecek.

---

## Proje yapısı

```
MMOTakas/
├─ backend/        Express API, Prisma şeması, seed, testler, Dockerfile
├─ admin/          React yönetim paneli, nginx.conf, Dockerfile
├─ mobile/         Expo / React Native Android uygulaması
├─ drop-zari/      Drop Paylaşım Zarı: Rust/WebAssembly parti zarı (tek dosya)
├─ docker-compose.yml
└─ .github/workflows/   ci.yml (test + build) · android-apk.yml (APK)
```
