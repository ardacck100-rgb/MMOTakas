/**
 * Başlangıç verisi: rozetler, oyunlar, sunucular, kategoriler, item kataloğu ve
 * (sadece development) demo kullanıcılar + ilanlar.
 *
 *   npm run db:seed
 *
 * Idempotent'tir: tekrar çalıştırıldığında var olan kayıtları günceller.
 */
import { PrismaClient, type CategoryKind, type ListingType, type Rarity, type User } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();
const isProd = process.env.NODE_ENV === 'production';

const BADGES = [
  { code: 'FIRST_TRADE', name: 'İlk Takas', description: 'İlk işlemini başarıyla tamamladı', icon: 'handshake', color: '#4FC3F7', isAuto: true, sortOrder: 1 },
  { code: 'TRADER_10', name: 'Tüccar', description: '10 başarılı işlem', icon: 'swap-horizontal-bold', color: '#81C784', isAuto: true, sortOrder: 2 },
  { code: 'TRADER_50', name: 'Usta Tüccar', description: '50 başarılı işlem', icon: 'sword-cross', color: '#BA68C8', isAuto: true, sortOrder: 3 },
  { code: 'TRADER_100', name: 'Efsane Tüccar', description: '100 başarılı işlem', icon: 'crown', color: '#FFD54F', isAuto: true, sortOrder: 4 },
  { code: 'TRUSTED_SELLER', name: 'Güvenilir Satıcı', description: '10+ değerlendirme, 4.7+ ortalama, temiz sicil', icon: 'shield-check', color: '#00E676', isAuto: true, sortOrder: 5 },
  { code: 'TOP_RATED', name: 'Yıldız Satıcı', description: '25+ değerlendirme, 4.9+ ortalama', icon: 'star-circle', color: '#FFC400', isAuto: true, sortOrder: 6 },
  { code: 'VERIFIED_MEMBER', name: 'Onaylı Üye', description: 'Kimliği yönetim tarafından onaylandı', icon: 'check-decagram', color: '#448AFF', isAuto: true, sortOrder: 7 },
  { code: 'PHONE_VERIFIED', name: 'Telefon Onaylı', description: 'Telefon numarasını doğruladı', icon: 'cellphone-check', color: '#26C6DA', isAuto: true, sortOrder: 8 },
  { code: 'VETERAN', name: 'Kıdemli', description: '1 yıldan uzun süredir üye', icon: 'medal', color: '#FF8A65', isAuto: true, sortOrder: 9 },
  { code: 'LEVEL_10', name: 'Seviye 10', description: '10. seviyeye ulaştı', icon: 'arrow-up-bold-hexagon-outline', color: '#7C4DFF', isAuto: true, sortOrder: 10 },
  { code: 'EARLY_ADOPTER', name: 'Öncü', description: 'Platformun ilk üyelerinden', icon: 'rocket-launch', color: '#FF4081', isAuto: false, sortOrder: 20 },
  { code: 'STAFF', name: 'Ekip', description: 'MMOTakas ekibi', icon: 'shield-crown', color: '#E040FB', isAuto: false, sortOrder: 21 },
];

/** Tüm oyunlarda geçerli genel kategoriler ve dinamik alanları */
const GLOBAL_CATEGORIES: { slug: string; name: string; kind: CategoryKind; icon: string; hasUpgrade?: boolean; fields: unknown[] }[] = [
  {
    slug: 'item',
    name: 'Item / Ekipman',
    kind: 'ITEM',
    icon: 'sword',
    hasUpgrade: true,
    fields: [
      { key: 'bonus', label: 'Efsun / Bonus', type: 'text', required: false },
      { key: 'tradable', label: 'Ticarete açık', type: 'boolean', required: false },
    ],
  },
  {
    slug: 'oyun-parasi',
    name: 'Oyun Parası',
    kind: 'CURRENCY',
    icon: 'cash-multiple',
    fields: [{ key: 'deliveryMethod', label: 'Teslimat', type: 'select', options: ['Yüz yüze (oyun içi)', 'Mail / Posta', 'Pazar (AH)'], required: true }],
  },
  {
    slug: 'hesap',
    name: 'Hesap',
    kind: 'ACCOUNT',
    icon: 'account-key',
    fields: [
      { key: 'charLevel', label: 'Karakter Seviyesi', type: 'number', min: 1, max: 999, required: true, filterable: true },
      { key: 'charClass', label: 'Sınıf', type: 'text', required: false },
      { key: 'mailChangeable', label: 'Mail değişebilir', type: 'boolean', required: false },
      { key: 'originalOwner', label: 'İlk sahibi', type: 'boolean', required: false },
    ],
  },
  {
    slug: 'hizmet',
    name: 'Hizmet (Boost / Görev)',
    kind: 'SERVICE',
    icon: 'account-hard-hat',
    fields: [{ key: 'duration', label: 'Tahmini süre (saat)', type: 'number', min: 1, max: 720 }],
  },
];

const GAMES: {
  slug: string;
  name: string;
  shortName: string;
  color: string;
  currencyName: string;
  description: string;
  servers: string[];
  region?: string;
  categories?: { slug: string; name: string; kind: CategoryKind; icon: string; hasUpgrade?: boolean; fields: unknown[] }[];
  items: { name: string; rarity: Rarity; maxUpgrade?: number; category?: string }[];
}[] = [
  {
    slug: 'knight-online',
    name: 'Knight Online',
    shortName: 'KO',
    color: '#E53935',
    currencyName: 'Noah / GB',
    description: 'Karus ve El Morad arasındaki efsanevi savaş.',
    servers: ['Zero', 'Pandora', 'Agartha', 'Felis', 'Dryads', 'Oreads', 'Destan', 'Minark'],
    region: 'TR',
    categories: [
      { slug: 'premium', name: 'Premium / Knight Cash', kind: 'OTHER', icon: 'diamond-stone', fields: [{ key: 'days', label: 'Gün', type: 'number', min: 1, max: 365 }] },
    ],
    items: [
      { name: 'Raptor', rarity: 'LEGENDARY', maxUpgrade: 10, category: 'item' },
      { name: 'Iron Bow', rarity: 'EPIC', maxUpgrade: 10, category: 'item' },
      { name: 'Shard', rarity: 'RARE', maxUpgrade: 10, category: 'item' },
      { name: 'Krowaz Set', rarity: 'EPIC', maxUpgrade: 10, category: 'item' },
      { name: 'Dark Vane', rarity: 'LEGENDARY', maxUpgrade: 10, category: 'item' },
      { name: 'Elysian Web', rarity: 'MYTHIC', maxUpgrade: 10, category: 'item' },
    ],
  },
  {
    slug: 'metin2',
    name: 'Metin2',
    shortName: 'MT2',
    color: '#FF6F00',
    currencyName: 'Yang / Won',
    description: 'Shinsoo, Chunjo ve Jinno krallıklarının dövüş sanatları dünyası.',
    servers: ['Marmara', 'Ezel', 'Bagjanamu', 'Dandanaqan', 'Lucifer', 'Germania'],
    region: 'TR',
    items: [
      { name: 'Zehir Kılıcı', rarity: 'RARE', maxUpgrade: 9, category: 'item' },
      { name: 'Ejderha Yelpazesi', rarity: 'EPIC', maxUpgrade: 9, category: 'item' },
      { name: 'Dolunay Kılıcı', rarity: 'RARE', maxUpgrade: 9, category: 'item' },
      { name: 'Dragon Taşı', rarity: 'LEGENDARY', category: 'item' },
      { name: 'Kırmızı Kostüm', rarity: 'UNCOMMON', category: 'item' },
    ],
  },
  {
    slug: 'world-of-warcraft',
    name: 'World of Warcraft',
    shortName: 'WoW',
    color: '#1E88E5',
    currencyName: 'Gold',
    description: "Azeroth'un efsanevi diyarı.",
    servers: ['Silvermoon', 'Draenor', 'Kazzak', 'Ravencrest', 'Tarren Mill', 'Argent Dawn'],
    region: 'EU',
    categories: [
      { slug: 'mount', name: 'Mount', kind: 'ITEM', icon: 'horse-variant', fields: [{ key: 'flying', label: 'Uçan', type: 'boolean' }] },
    ],
    items: [
      { name: 'Invincible', rarity: 'LEGENDARY', category: 'mount' },
      { name: 'Ashes of Al\'ar', rarity: 'LEGENDARY', category: 'mount' },
      { name: 'Thunderfury', rarity: 'LEGENDARY', category: 'item' },
    ],
  },
  {
    slug: 'black-desert-online',
    name: 'Black Desert Online',
    shortName: 'BDO',
    color: '#8E24AA',
    currencyName: 'Silver',
    description: 'Aksiyon dolu savaşlar ve derin yaşam içerikleri.',
    servers: ['Velia', 'Calpheon', 'Mediah', 'Valencia', 'Kamasylvia', 'Season'],
    region: 'EU',
    items: [
      { name: 'Kzarka Longsword', rarity: 'EPIC', maxUpgrade: 20, category: 'item' },
      { name: 'Blackstar Main Weapon', rarity: 'LEGENDARY', maxUpgrade: 20, category: 'item' },
      { name: 'Tungrad Earring', rarity: 'EPIC', maxUpgrade: 5, category: 'item' },
    ],
  },
  {
    slug: 'runescape',
    name: 'RuneScape',
    shortName: 'RS',
    color: '#43A047',
    currencyName: 'GP',
    description: "Gielinor'da 20 yılı aşkın macera.",
    servers: ['World 1', 'World 2', 'World 84 (Legacy)', 'OSRS Main', 'OSRS Ironman'],
    items: [
      { name: 'Twisted Bow', rarity: 'MYTHIC', category: 'item' },
      { name: 'Abyssal Whip', rarity: 'EPIC', category: 'item' },
      { name: 'Party Hat', rarity: 'LEGENDARY', category: 'item' },
    ],
  },
  {
    slug: 'albion-online',
    name: 'Albion Online',
    shortName: 'AO',
    color: '#FDD835',
    currencyName: 'Silver',
    description: 'Oyuncu güdümlü ekonomi ve sandbox PvP.',
    servers: ['Albion West', 'Albion East', 'Albion Europe'],
    items: [
      { name: 'Claymore 8.3', rarity: 'LEGENDARY', category: 'item' },
      { name: 'Spirithunter', rarity: 'EPIC', category: 'item' },
    ],
  },
  {
    slug: 'lineage-2',
    name: 'Lineage II',
    shortName: 'L2',
    color: '#00ACC1',
    currencyName: 'Adena',
    description: 'Klasik Kore MMORPG efsanesi.',
    servers: ['Giran', 'Aden', 'Gludio', 'Dion', 'Oren'],
    items: [
      { name: 'Draconic Bow', rarity: 'LEGENDARY', maxUpgrade: 16, category: 'item' },
      { name: 'Angel Slayer', rarity: 'LEGENDARY', maxUpgrade: 16, category: 'item' },
      { name: 'Tallum Plate', rarity: 'EPIC', maxUpgrade: 16, category: 'item' },
    ],
  },
];

const slugify = (s: string) =>
  s.toLowerCase().replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c').normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

async function main() {
  console.log('🌱 Seed başlıyor…');

  for (const b of BADGES) await prisma.badge.upsert({ where: { code: b.code }, create: b, update: b });

  for (const [i, c] of GLOBAL_CATEGORIES.entries()) {
    const existing = await prisma.category.findFirst({ where: { gameId: null, slug: c.slug } });
    const data = { ...c, fields: c.fields as object[], hasUpgrade: c.hasUpgrade ?? false, sortOrder: i };
    if (existing) await prisma.category.update({ where: { id: existing.id }, data });
    else await prisma.category.create({ data });
  }
  const globalCats = await prisma.category.findMany({ where: { gameId: null } });

  for (const [gi, g] of GAMES.entries()) {
    const game = await prisma.game.upsert({
      where: { slug: g.slug },
      create: { slug: g.slug, name: g.name, shortName: g.shortName, color: g.color, currencyName: g.currencyName, description: g.description, sortOrder: gi },
      update: { name: g.name, shortName: g.shortName, color: g.color, currencyName: g.currencyName, description: g.description },
    });
    for (const [si, s] of g.servers.entries()) {
      await prisma.server.upsert({
        where: { gameId_slug: { gameId: game.id, slug: slugify(s) } },
        create: { gameId: game.id, name: s, slug: slugify(s), region: g.region, sortOrder: si },
        update: { name: s },
      });
    }
    for (const [ci, c] of (g.categories ?? []).entries()) {
      await prisma.category.upsert({
        where: { gameId_slug: { gameId: game.id, slug: c.slug } },
        create: { ...c, fields: c.fields as object[], hasUpgrade: c.hasUpgrade ?? false, gameId: game.id, sortOrder: 10 + ci },
        update: { name: c.name, fields: c.fields as object[] },
      });
    }
    const gameCats = await prisma.category.findMany({ where: { gameId: game.id } });
    for (const it of g.items) {
      const cat = [...gameCats, ...globalCats].find((c) => c.slug === it.category);
      await prisma.item.upsert({
        where: { gameId_slug: { gameId: game.id, slug: slugify(it.name) } },
        create: { gameId: game.id, name: it.name, slug: slugify(it.name), rarity: it.rarity, maxUpgrade: it.maxUpgrade, categoryId: cat?.id },
        update: { rarity: it.rarity, maxUpgrade: it.maxUpgrade, categoryId: cat?.id },
      });
    }
  }

  // ── Admin hesabı ──
  const adminEmail = process.env.SEED_ADMIN_EMAIL ?? 'admin@mmotakas.local';
  const adminPass = process.env.SEED_ADMIN_PASSWORD ?? (isProd ? undefined : 'Admin12345');
  if (!adminPass) {
    console.warn('⚠️  SEED_ADMIN_PASSWORD verilmediği için admin oluşturulmadı.');
  } else {
    const admin = await prisma.user.upsert({
      where: { email: adminEmail },
      create: {
        username: 'admin',
        usernameLower: 'admin',
        email: adminEmail,
        displayName: 'MMOTakas Admin',
        passwordHash: await bcrypt.hash(adminPass, 12),
        role: 'ADMIN',
        emailVerifiedAt: new Date(),
        isVerified: true,
        trustScore: 80,
      },
      update: { role: 'ADMIN' },
    });
    const staff = await prisma.badge.findUnique({ where: { code: 'STAFF' } });
    if (staff) await prisma.userBadge.upsert({ where: { userId_badgeId: { userId: admin.id, badgeId: staff.id } }, create: { userId: admin.id, badgeId: staff.id }, update: {} });
    console.log(`👑 Admin: ${adminEmail}${isProd ? '' : ` / ${adminPass}`}`);
  }

  if (!isProd) await seedDemo();
  console.log('✅ Seed tamamlandı');
}

async function seedDemo() {
  if ((await prisma.listing.count()) > 0) return;
  const pass = await bcrypt.hash('Demo12345', 10);
  const people = [
    { username: 'DarkKnight', displayName: 'Dark Knight', trust: 86, rating: 4.9, ratingCount: 42, trades: 57, xp: 4200, verified: true },
    { username: 'ElmoradQueen', displayName: 'Elmorad Queen', trust: 72, rating: 4.7, ratingCount: 18, trades: 21, xp: 1900, verified: false },
    { username: 'YangBaron', displayName: 'Yang Baronu', trust: 64, rating: 4.5, ratingCount: 9, trades: 11, xp: 900, verified: false },
    { username: 'AzerothGold', displayName: 'Azeroth Gold', trust: 91, rating: 5, ratingCount: 120, trades: 133, xp: 9800, verified: true },
    { username: 'yeni_oyuncu', displayName: 'Yeni Oyuncu', trust: 20, rating: 0, ratingCount: 0, trades: 0, xp: 40, verified: false },
  ];
  const users: User[] = [];
  for (const p of people) {
    users.push(
      await prisma.user.create({
        data: {
          username: p.username,
          usernameLower: p.username.toLowerCase(),
          email: `${p.username.toLowerCase()}@demo.local`,
          displayName: p.displayName,
          passwordHash: pass,
          emailVerifiedAt: new Date(),
          phoneVerifiedAt: p.trust > 60 ? new Date() : null,
          isVerified: p.verified,
          trustScore: p.trust,
          ratingAvg: p.rating,
          ratingCount: p.ratingCount,
          completedTrades: p.trades,
          xp: p.xp,
          level: Math.floor(Math.sqrt(p.xp / 50)) + 1,
          createdAt: new Date(Date.now() - Math.random() * 400 * 86_400_000),
          lastSeenAt: new Date(),
        },
      }),
    );
  }
  const badgeMap = Object.fromEntries((await prisma.badge.findMany()).map((b) => [b.code, b.id]));
  const award = (i: number, codes: string[]) =>
    prisma.userBadge.createMany({ data: codes.filter((c) => badgeMap[c]).map((c) => ({ userId: users[i]!.id, badgeId: badgeMap[c]! })), skipDuplicates: true });
  await award(0, ['FIRST_TRADE', 'TRADER_10', 'TRADER_50', 'TRUSTED_SELLER', 'VERIFIED_MEMBER', 'PHONE_VERIFIED']);
  await award(1, ['FIRST_TRADE', 'TRADER_10', 'TRUSTED_SELLER']);
  await award(2, ['FIRST_TRADE', 'TRADER_10']);
  await award(3, ['FIRST_TRADE', 'TRADER_10', 'TRADER_50', 'TRADER_100', 'TRUSTED_SELLER', 'TOP_RATED', 'VERIFIED_MEMBER', 'EARLY_ADOPTER']);

  const games = await prisma.game.findMany({ include: { servers: true, items: true, categories: true } });
  const globalCats = await prisma.category.findMany({ where: { gameId: null } });
  const cat = (slug: string) => globalCats.find((c) => c.slug === slug)!;

  type Tpl = { title: string; categoryId: string; itemId?: string; upgradeLevel?: number; price?: number; type: ListingType; acceptsTrade?: boolean; tradeWants?: string; quantity?: number; attributes?: Record<string, string | number | boolean> };
  const templates: ((g: (typeof games)[number]) => Tpl)[] = [
    (g: (typeof games)[number]) => ({ title: `${g.items[0]?.name ?? 'Efsane item'} +8 temiz`, categoryId: cat('item').id, itemId: g.items[0]?.id, upgradeLevel: 8, price: 1250, type: 'SELL' as const, acceptsTrade: true, tradeWants: 'Aynı seviye zırh seti olur' }),
    (g: (typeof games)[number]) => ({ title: `100M ${g.currencyName?.split(' ')[0] ?? 'Gold'} hızlı teslim`, categoryId: cat('oyun-parasi').id, price: 340, type: 'SELL' as const, quantity: 100_000_000, attributes: { deliveryMethod: 'Yüz yüze (oyun içi)' } }),
    (g: (typeof games)[number]) => ({ title: `${g.shortName} 83 lvl full set hesap`, categoryId: cat('hesap').id, price: 4800, type: 'SELL' as const, attributes: { charLevel: 83, charClass: 'Warrior', mailChangeable: true, originalOwner: true } }),
    (g: (typeof games)[number]) => ({ title: `${g.items[1]?.name ?? 'Nadir item'} arıyorum`, categoryId: cat('item').id, itemId: g.items[1]?.id, upgradeLevel: 7, price: 900, type: 'BUY' as const }),
    (g: (typeof games)[number]) => ({ title: `${g.items[2]?.name ?? 'Item'} ↔ takas`, categoryId: cat('item').id, itemId: g.items[2]?.id, upgradeLevel: 6, type: 'TRADE' as const, acceptsTrade: true, tradeWants: 'Oyun parası + item' }),
  ];

  let n = 0;
  for (const g of games) {
    for (const [ti, t] of templates.entries()) {
      const seller = users[(n + ti) % 4]!;
      const base = t(g);
      await prisma.listing.create({
        data: {
          sellerId: seller.id,
          gameId: g.id,
          serverId: g.servers[ti % g.servers.length]?.id,
          description: 'Demo ilan. Teslimat oyun içinde yüz yüze yapılır. Ciddi alıcılar mesaj atsın.',
          quantity: 1,
          currency: 'TRY',
          acceptsTrade: false,
          attributes: {},
          ...base,
          upgradeLevel: base.upgradeLevel && g.items.find((i) => i.id === base.itemId)?.maxUpgrade ? base.upgradeLevel : null,
          viewCount: Math.floor(Math.random() * 400),
          favoriteCount: Math.floor(Math.random() * 30),
          isFeatured: ti === 0 && n % 2 === 0,
          bumpedAt: new Date(Date.now() - Math.random() * 5 * 86_400_000),
          expiresAt: new Date(Date.now() + 30 * 86_400_000),
          priceHistory: base.price ? { create: [{ price: base.price * 1.15, createdAt: new Date(Date.now() - 6 * 86_400_000) }, { price: base.price }] } : undefined,
        },
      });
    }
    await prisma.game.update({ where: { id: g.id }, data: { listingCount: templates.length } });
    n++;
  }

  // Ana sayfadaki "Son yapılan takaslar" için örnek tamamlanmış işlemler
  const someListings = await prisma.listing.findMany({ take: 4, where: { type: 'SELL' } });
  for (const [i, l] of someListings.entries()) {
    const buyer = users[(i + 1) % 4]!;
    if (buyer.id === l.sellerId) continue;
    const offer = await prisma.tradeOffer.create({
      data: {
        listingId: l.id,
        fromUserId: buyer.id,
        toUserId: l.sellerId,
        status: 'ACCEPTED',
        expiresAt: new Date(),
        items: { create: [{ side: 'GIVE', description: 'Nakit', quantity: 1, amount: l.price }, { side: 'WANT', description: l.title, quantity: 1, listingId: l.id }] },
      },
    });
    await prisma.trade.create({
      data: { offerId: offer.id, listingId: l.id, partyAId: buyer.id, partyBId: l.sellerId, status: 'COMPLETED', partyAConfirmed: true, partyBConfirmed: true, completedAt: new Date(Date.now() - i * 3_600_000) },
    });
  }
  console.log('🎮 Demo kullanıcılar (şifre: Demo12345): ' + people.map((p) => p.username).join(', '));
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
