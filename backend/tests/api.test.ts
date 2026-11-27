import { describe, expect, it, beforeAll } from 'vitest';
import { api, loginAdmin, registerUser } from './helpers.js';

describe('kimlik doğrulama', () => {
  it('kayıt + giriş + /me', async () => {
    const u = await registerUser('auth');
    expect(u.user).not.toHaveProperty('passwordHash');
    const login = await api().post('/api/v1/auth/login').send({ login: u.username, password: 'Sifre1234' });
    expect(login.status).toBe(200);
    const me = await api().get('/api/v1/auth/me').set({ Authorization: `Bearer ${login.body.accessToken}` });
    expect(me.body.user.username).toBe(u.username);
  });

  it('zayıf şifre ve honeypot reddedilir', async () => {
    const weak = await api().post('/api/v1/auth/register').send({ username: 'zayif1', email: 'z@t.local', password: '12345678', acceptTerms: true });
    expect(weak.status).toBe(400);
    const bot = await api().post('/api/v1/auth/register').send({ username: 'botuser', email: 'b@t.local', password: 'Sifre1234', acceptTerms: true, website: 'spam.com' });
    expect(bot.status).toBe(400);
  });

  it('refresh token rotasyonu: eski token tekrar kullanılırsa tüm aile iptal edilir', async () => {
    const u = await registerUser('rot');
    const r1 = await api().post('/api/v1/auth/refresh').send({ refreshToken: u.refreshToken });
    expect(r1.status).toBe(200);
    const reuse = await api().post('/api/v1/auth/refresh').send({ refreshToken: u.refreshToken });
    expect(reuse.status).toBe(401);
    const r2 = await api().post('/api/v1/auth/refresh').send({ refreshToken: r1.body.refreshToken });
    expect(r2.status).toBe(401); // aile iptal edildiği için yeni token da geçersiz
  });

  it('web istemcisinde cookie ile yenileme CSRF token ister', async () => {
    const u = await registerUser('web');
    const login = await api().post('/api/v1/auth/login').set('X-Client', 'web').send({ login: u.username, password: 'Sifre1234' });
    expect(login.body.refreshToken).toBeUndefined();
    const cookies = login.headers['set-cookie'] as unknown as string[];
    const noCsrf = await api().post('/api/v1/auth/refresh').set('Cookie', cookies);
    expect(noCsrf.status).toBe(403);
    const ok = await api().post('/api/v1/auth/refresh').set('X-Client', 'web').set('Cookie', cookies).set('X-CSRF-Token', login.body.csrfToken);
    expect(ok.status).toBe(200);
  });

  it('e-posta doğrulama kodu ile doğrulama', async () => {
    const u = await registerUser('mail');
    const send = await api().post('/api/v1/auth/email/send').set(u.auth);
    expect(send.body.code).toMatch(/^\d{6}$/);
    const wrong = await api().post('/api/v1/auth/email/verify').set(u.auth).send({ code: '000000' === send.body.code ? '111111' : '000000' });
    expect(wrong.status).toBe(400);
    const ok = await api().post('/api/v1/auth/email/verify').set(u.auth).send({ code: send.body.code });
    expect(ok.status).toBe(200);
    const me = await api().get('/api/v1/auth/me').set(u.auth);
    expect(me.body.user.emailVerified).toBe(true);
  });
});

describe('katalog, ilan, takas akışı', () => {
  let seller: Awaited<ReturnType<typeof registerUser>>;
  let buyer: Awaited<ReturnType<typeof registerUser>>;
  let game: { id: string; servers: { id: string }[]; categories: { id: string; slug: string }[] };
  let listingId: string;

  beforeAll(async () => {
    seller = await registerUser('seller');
    buyer = await registerUser('buyer');
    const games = await api().get('/api/v1/games');
    expect(games.body.items.length).toBeGreaterThanOrEqual(7);
    const detail = await api().get(`/api/v1/games/${games.body.items[0].slug}`);
    game = detail.body;
  });

  it('ilan oluşturur, HTML temizlenir, dinamik alanlar doğrulanır', async () => {
    const hesap = game.categories.find((c) => c.slug === 'hesap')!;
    const bad = await api().post('/api/v1/listings').set(seller.auth).send({
      gameId: game.id, categoryId: hesap.id, type: 'SELL', title: 'Hesap', quantity: 1, price: 100, attributes: {},
    });
    expect(bad.status).toBe(400); // charLevel zorunlu

    const res = await api().post('/api/v1/listings').set(seller.auth).send({
      gameId: game.id,
      serverId: game.servers[0]!.id,
      categoryId: hesap.id,
      type: 'SELL',
      title: '<script>x</script>Süper hesap 83 lvl',
      description: 'Temiz <b>hesap</b>',
      quantity: 1,
      price: 1500,
      acceptsTrade: true,
      attributes: { charLevel: 83, mailChangeable: true },
    });
    expect(res.status).toBe(201);
    expect(res.body.title).toBe('Süper hesap 83 lvl');
    expect(res.body.description).toBe('Temiz hesap');
    listingId = res.body.id;
  });

  it('harici medya URL\'lerini reddeder', async () => {
    const res = await api().post('/api/v1/listings').set(seller.auth).send({
      gameId: game.id, type: 'SELL', title: 'Test ilan', quantity: 1, price: 10, media: [{ url: 'https://evil.example/x.png', type: 'IMAGE' }],
    });
    expect(res.status).toBe(400);
  });

  it('arama ve filtreler', async () => {
    const res = await api().get('/api/v1/listings').query({ q: 'süper hesap', gameId: game.id, minPrice: 1000, maxPrice: 2000 });
    expect(res.body.items.some((l: { id: string }) => l.id === listingId)).toBe(true);
    const none = await api().get('/api/v1/listings').query({ q: 'süper hesap', maxPrice: 100 });
    expect(none.body.items.some((l: { id: string }) => l.id === listingId)).toBe(false);
  });

  it('favori + fiyat değişimi bildirimi', async () => {
    await api().post(`/api/v1/favorites/${listingId}`).set(buyer.auth).expect(200);
    await api().patch(`/api/v1/listings/${listingId}`).set(seller.auth).send({ price: 1200 }).expect(200);
    await new Promise((r) => setTimeout(r, 200));
    const n = await api().get('/api/v1/notifications').set(buyer.auth);
    expect(n.body.items.some((x: { type: string }) => x.type === 'PRICE_CHANGE')).toBe(true);
    const ph = await api().get(`/api/v1/listings/${listingId}/price-history`);
    expect(ph.body.items.length).toBe(2);
  });

  it('kendi ilanına teklif veremez; teklif → kabul → iki taraf onayı → yorum', async () => {
    const self = await api().post('/api/v1/offers').set(seller.auth).send({ listingId, give: [{ description: 'para', quantity: 1, amount: 1 }] });
    expect(self.status).toBe(400);

    const offer = await api()
      .post('/api/v1/offers')
      .set(buyer.auth)
      .send({ listingId, give: [{ description: '1100 TL', quantity: 1, amount: 1100 }], want: [{ listingId, description: 'Hesap', quantity: 1 }], message: 'Son fiyat?', expiresInHours: 24 });
    expect(offer.status).toBe(201);

    const incoming = await api().get('/api/v1/offers').query({ box: 'incoming', status: 'PENDING' }).set(seller.auth);
    expect(incoming.body.items[0].id).toBe(offer.body.id);

    const notMine = await api().post(`/api/v1/offers/${offer.body.id}/accept`).set(buyer.auth);
    expect(notMine.status).toBe(403);

    const accepted = await api().post(`/api/v1/offers/${offer.body.id}/accept`).set(seller.auth);
    expect(accepted.status).toBe(200);
    const tradeId = accepted.body.id;

    const again = await api().post(`/api/v1/offers/${offer.body.id}/accept`).set(seller.auth);
    expect(again.status).toBe(409);

    const listing = await api().get(`/api/v1/listings/${listingId}`);
    expect(listing.body.status).toBe('RESERVED');

    const early = await api().post(`/api/v1/trades/${tradeId}/review`).set(buyer.auth).send({ rating: 5 });
    expect(early.status).toBe(400);

    await api().post(`/api/v1/trades/${tradeId}/confirm`).set(buyer.auth).expect(200);
    const done = await api().post(`/api/v1/trades/${tradeId}/confirm`).set(seller.auth);
    expect(done.body.status).toBe('COMPLETED');

    const review = await api().post(`/api/v1/trades/${tradeId}/review`).set(buyer.auth).send({ rating: 5, comment: 'Harika satıcı' });
    expect(review.status).toBe(201);
    const dup = await api().post(`/api/v1/trades/${tradeId}/review`).set(buyer.auth).send({ rating: 1 });
    expect(dup.status).toBe(409);

    const profile = await api().get(`/api/v1/users/${seller.username}`);
    expect(profile.body.ratingAvg).toBe(5);
    expect(profile.body.completedTrades).toBe(1);
    expect(profile.body).not.toHaveProperty('email');

    const sold = await api().get(`/api/v1/listings/${listingId}`);
    expect(sold.body.status).toBe('SOLD');
  });

  it('özel mesaj, okundu bilgisi ve anti-spam', async () => {
    const conv = await api().post('/api/v1/conversations/direct').set(buyer.auth).send({ userId: seller.user.id });
    expect(conv.status).toBe(201);
    const id = conv.body.id;
    const m = await api().post(`/api/v1/conversations/${id}/messages`).set(buyer.auth).send({ body: 'Selam <i>dostum</i>' });
    expect(m.body.body).toBe('Selam dostum');

    const outsider = await registerUser('outsider');
    const forbidden = await api().get(`/api/v1/conversations/${id}/messages`).set(outsider.auth);
    expect(forbidden.status).toBe(403);

    const list = await api().get('/api/v1/conversations').set(seller.auth);
    const c = list.body.items.find((x: { id: string }) => x.id === id);
    expect(c.unread).toBeGreaterThan(0);
    await api().post(`/api/v1/conversations/${id}/read`).set(seller.auth).expect(200);
    const list2 = await api().get('/api/v1/conversations').set(seller.auth);
    expect(list2.body.items.find((x: { id: string }) => x.id === id).unread).toBe(0);

    const scam = await api().post(`/api/v1/conversations/${id}/messages`).set(buyer.auth).send({ body: 'gel discord.gg/abc123 konuşalım' });
    expect(scam.status).toBe(400);
    const link = await api().post(`/api/v1/conversations/${id}/messages`).set(buyer.auth).send({ body: 'bak https://example.com' });
    expect(link.status).toBe(400); // düşük güven puanı ile link paylaşılamaz
  });

  it('ilanın herkese açık sohbeti', async () => {
    const room = await api().get(`/api/v1/listings/${listingId}/chat`);
    expect(room.body.type).toBe('LISTING_PUBLIC');
    const anon = await api().get(`/api/v1/conversations/${room.body.id}/messages`);
    expect(anon.status).toBe(200);
    const post = await api().post(`/api/v1/conversations/${room.body.id}/messages`).set(buyer.auth).send({ body: 'Hâlâ satılık mı?' });
    expect(post.status).toBe(201);
  });

  it('ana sayfa verisi', async () => {
    const home = await api().get('/api/v1/home');
    expect(home.status).toBe(200);
    expect(home.body).toHaveProperty('latest');
    expect(home.body).toHaveProperty('popularGames');
    expect(home.body).toHaveProperty('recentTrades');
    expect(home.body).toHaveProperty('trendingItems');
    expect(home.body).toHaveProperty('featuredSellers');
  });
});

describe('güvenli dosya yükleme', () => {
  it('uzantısı png olan sahte dosyayı reddeder, gerçek görseli webp\'ye çevirir', async () => {
    const u = await registerUser('upl');
    const fake = await api().post('/api/v1/uploads/listing-image').set(u.auth).attach('file', Buffer.from('<?php echo 1; ?>'), 'shell.png');
    expect(fake.status).toBe(400);

    const sharp = (await import('sharp')).default;
    const png = await sharp({ create: { width: 64, height: 64, channels: 3, background: '#7c4dff' } }).png().toBuffer();
    const ok = await api().post('/api/v1/uploads/listing-image').set(u.auth).attach('file', png, 'item.png');
    expect(ok.status).toBe(201);
    expect(ok.body.mime).toBe('image/webp');
    expect(ok.body.url).toMatch(/^http:\/\/localhost:4000\/uploads\//);
  });
});

describe('admin paneli', () => {
  it('normal kullanıcı admin uçlarına erişemez', async () => {
    const u = await registerUser('norm');
    const res = await api().get('/api/v1/admin/stats').set(u.auth);
    expect(res.status).toBe(403);
  });

  it('oyun + sunucu + dinamik alanlı kategori ekleme (kod değişikliği olmadan)', async () => {
    const admin = await loginAdmin();
    const name = `Throne and Liberty ${Date.now().toString(36)}`;
    const g = await api().post('/api/v1/admin/games').set(admin.auth).send({ name, shortName: 'TL', color: '#123456' });
    expect(g.status).toBe(201);
    expect(g.body.slug).toMatch(/^throne-and-liberty-/);
    await api().post(`/api/v1/admin/games/${g.body.id}/servers/bulk`).set(admin.auth).send({ names: ['Akidu', 'Carnage', 'Ivory'] }).expect(201);
    const cat = await api()
      .post('/api/v1/admin/categories')
      .set(admin.auth)
      .send({ gameId: g.body.id, name: 'Lithograph', kind: 'ITEM', fields: [{ key: 'weaponType', label: 'Silah', type: 'select', options: ['Bow', 'Staff'], required: true }] });
    expect(cat.status).toBe(201);
    const pub = await api().get(`/api/v1/games/${g.body.slug}`);
    expect(pub.body.servers).toHaveLength(3);
    expect(pub.body.categories.some((c: { slug: string }) => c.slug === 'lithograph')).toBe(true);
  });

  it('yasaklama: oturumlar iptal edilir, giriş engellenir', async () => {
    const admin = await loginAdmin();
    const u = await registerUser('banme');
    await api().post(`/api/v1/admin/users/${u.user.id}/ban`).set(admin.auth).send({ reason: 'Dolandırıcılık', days: 7 }).expect(200);
    const login = await api().post('/api/v1/auth/login').send({ login: u.username, password: 'Sifre1234' });
    expect(login.status).toBe(403);
    const refresh = await api().post('/api/v1/auth/refresh').send({ refreshToken: u.refreshToken });
    expect(refresh.status).toBe(401);
    const stats = await api().get('/api/v1/admin/stats').set(admin.auth);
    expect(stats.body.totals.banned).toBeGreaterThanOrEqual(1);
    expect(stats.body.series).toHaveLength(30);
  });
});
