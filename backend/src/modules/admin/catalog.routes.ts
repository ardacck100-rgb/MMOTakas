/**
 * Katalog yönetimi: oyun, sunucu, kategori (dinamik alanlarıyla), item ve rozet.
 * Yeni bir MMORPG eklemek tamamen buradan yapılır — kod değişikliği / yeni sürüm gerekmez.
 */
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { validate, zId, zLongText, zText } from '../../lib/validate.js';
import { requireRole } from '../../middleware/auth.js';
import { conflict, notFound } from '../../lib/errors.js';
import { slugify } from '../../lib/sanitize.js';
import { fieldDefsSchema } from '../games/attributes.js';
import { audit } from './audit.js';

export const catalogRouter = Router();
const adminOnly = requireRole('ADMIN');

const zColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Renk #RRGGBB formatında olmalı');
const zUrl = z.string().url().max(500);
const zSlug = z.string().regex(/^[a-z0-9-]{2,80}$/, 'Slug yalnızca küçük harf, rakam ve - içerebilir');

// ─────────────────────────── Oyunlar ───────────────────────────

const gameBody = z.object({
  name: zText(2, 60),
  slug: zSlug.optional(),
  shortName: zText(1, 12).nullish(),
  description: zLongText(0, 1000).nullish(),
  iconUrl: zUrl.nullish(),
  coverUrl: zUrl.nullish(),
  color: zColor.optional(),
  currencyName: zText(1, 30).nullish(),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
});

catalogRouter.get('/games', async (_req, res) => {
  const items = await prisma.game.findMany({
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    include: { _count: { select: { servers: true, categories: true, items: true, listings: true } } },
  });
  res.json({ items });
});

catalogRouter.get('/games/:id', validate({ params: z.object({ id: zId }) }), async (req, res) => {
  const game = await prisma.game.findUnique({
    where: { id: req.valid!.params.id },
    include: {
      servers: { orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }], include: { _count: { select: { listings: true } } } },
      categories: { orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }], include: { _count: { select: { listings: true, items: true } } } },
    },
  });
  if (!game) throw notFound('Oyun');
  const globalCategories = await prisma.category.findMany({ where: { gameId: null }, orderBy: { sortOrder: 'asc' } });
  res.json({ ...game, globalCategories });
});

catalogRouter.post('/games', adminOnly, validate({ body: gameBody }), async (req, res) => {
  const b = req.valid!.body;
  const game = await prisma.game.create({ data: { ...b, slug: b.slug ?? slugify(b.name) } });
  await audit(req, 'game.create', 'Game', game.id, { name: game.name });
  res.status(201).json(game);
});

catalogRouter.patch('/games/:id', adminOnly, validate({ params: z.object({ id: zId }), body: gameBody.partial() }), async (req, res) => {
  const game = await prisma.game.update({ where: { id: req.valid!.params.id }, data: req.valid!.body });
  await audit(req, 'game.update', 'Game', game.id, req.valid!.body);
  res.json(game);
});

/** İlanı olan oyun silinmez, pasife alınır. */
catalogRouter.delete('/games/:id', adminOnly, validate({ params: z.object({ id: zId }) }), async (req, res) => {
  const id = req.valid!.params.id;
  const listings = await prisma.listing.count({ where: { gameId: id } });
  if (listings) {
    await prisma.game.update({ where: { id }, data: { isActive: false } });
    await audit(req, 'game.deactivate', 'Game', id);
    return res.json({ ok: true, deactivated: true });
  }
  await prisma.game.delete({ where: { id } });
  await audit(req, 'game.delete', 'Game', id);
  res.json({ ok: true, deleted: true });
});

// ─────────────────────────── Sunucular ───────────────────────────

const serverBody = z.object({
  name: zText(1, 60),
  slug: zSlug.optional(),
  region: zText(1, 30).nullish(),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
});

catalogRouter.post('/games/:id/servers', adminOnly, validate({ params: z.object({ id: zId }), body: serverBody }), async (req, res) => {
  const b = req.valid!.body;
  const server = await prisma.server.create({ data: { ...b, slug: b.slug ?? slugify(b.name), gameId: req.valid!.params.id } });
  await audit(req, 'server.create', 'Server', server.id, { name: server.name });
  res.status(201).json(server);
});

/** Toplu sunucu ekleme: her satır bir sunucu adı */
catalogRouter.post(
  '/games/:id/servers/bulk',
  adminOnly,
  validate({ params: z.object({ id: zId }), body: z.object({ names: z.array(zText(1, 60)).min(1).max(200), region: zText(1, 30).nullish() }) }),
  async (req, res) => {
    const { names, region } = req.valid!.body;
    const r = await prisma.server.createMany({
      data: names.map((name: string, i: number) => ({ name, slug: slugify(name), region, gameId: req.valid!.params.id, sortOrder: i })),
      skipDuplicates: true,
    });
    await audit(req, 'server.bulkCreate', 'Game', req.valid!.params.id, { count: r.count });
    res.status(201).json({ created: r.count });
  },
);

catalogRouter.patch('/servers/:id', adminOnly, validate({ params: z.object({ id: zId }), body: serverBody.partial() }), async (req, res) => {
  const server = await prisma.server.update({ where: { id: req.valid!.params.id }, data: req.valid!.body });
  await audit(req, 'server.update', 'Server', server.id, req.valid!.body);
  res.json(server);
});

catalogRouter.delete('/servers/:id', adminOnly, validate({ params: z.object({ id: zId }) }), async (req, res) => {
  const id = req.valid!.params.id;
  const used = await prisma.listing.count({ where: { serverId: id } });
  if (used) {
    await prisma.server.update({ where: { id }, data: { isActive: false } });
    return res.json({ ok: true, deactivated: true });
  }
  await prisma.server.delete({ where: { id } });
  await audit(req, 'server.delete', 'Server', id);
  res.json({ ok: true, deleted: true });
});

// ─────────────────────────── Kategoriler ───────────────────────────

const categoryBody = z.object({
  gameId: zId.nullish(), // null = tüm oyunlarda geçerli genel kategori
  name: zText(1, 60),
  slug: zSlug.optional(),
  kind: z.enum(['ITEM', 'CURRENCY', 'ACCOUNT', 'SERVICE', 'OTHER']).default('ITEM'),
  icon: z.string().max(60).nullish(),
  fields: fieldDefsSchema.default([]),
  hasUpgrade: z.boolean().default(false),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
});

catalogRouter.get('/categories', validate({ query: z.object({ gameId: zId.optional() }) }), async (req, res) => {
  const { gameId } = req.valid!.query;
  const items = await prisma.category.findMany({
    where: gameId ? { OR: [{ gameId }, { gameId: null }] } : {},
    orderBy: [{ gameId: 'asc' }, { sortOrder: 'asc' }],
    include: { game: { select: { name: true } }, _count: { select: { listings: true, items: true } } },
  });
  res.json({ items });
});

catalogRouter.post('/categories', adminOnly, validate({ body: categoryBody }), async (req, res) => {
  const b = req.valid!.body;
  const slug = b.slug ?? slugify(b.name);
  // Postgres'te NULL benzersizlik kısıtına takılmaz; genel kategoriler için elle kontrol
  if (!b.gameId && (await prisma.category.findFirst({ where: { gameId: null, slug } }))) throw conflict('Bu slug ile genel kategori zaten var');
  const category = await prisma.category.create({ data: { ...b, slug, gameId: b.gameId ?? null } });
  await audit(req, 'category.create', 'Category', category.id, { name: category.name });
  res.status(201).json(category);
});

catalogRouter.patch('/categories/:id', adminOnly, validate({ params: z.object({ id: zId }), body: categoryBody.partial().omit({ gameId: true }) }), async (req, res) => {
  const category = await prisma.category.update({ where: { id: req.valid!.params.id }, data: req.valid!.body });
  await audit(req, 'category.update', 'Category', category.id, req.valid!.body);
  res.json(category);
});

catalogRouter.delete('/categories/:id', adminOnly, validate({ params: z.object({ id: zId }) }), async (req, res) => {
  const id = req.valid!.params.id;
  const used = await prisma.listing.count({ where: { categoryId: id } });
  if (used) {
    await prisma.category.update({ where: { id }, data: { isActive: false } });
    return res.json({ ok: true, deactivated: true });
  }
  await prisma.category.delete({ where: { id } });
  await audit(req, 'category.delete', 'Category', id);
  res.json({ ok: true, deleted: true });
});

// ─────────────────────────── Item kataloğu ───────────────────────────

const itemBody = z.object({
  name: zText(1, 80),
  slug: zSlug.optional(),
  categoryId: zId.nullish(),
  iconUrl: zUrl.nullish(),
  rarity: z.enum(['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY', 'MYTHIC']).default('COMMON'),
  maxUpgrade: z.number().int().min(0).max(30).nullish(),
  isActive: z.boolean().optional(),
});

catalogRouter.get(
  '/games/:id/items',
  validate({ params: z.object({ id: zId }), query: z.object({ q: z.string().max(60).optional() }) }),
  async (req, res) => {
    const { q } = req.valid!.query;
    const items = await prisma.item.findMany({
      where: { gameId: req.valid!.params.id, ...(q ? { name: { contains: q, mode: 'insensitive' } } : {}) },
      orderBy: { name: 'asc' },
      take: 200,
      include: { category: { select: { name: true } }, _count: { select: { listings: true } } },
    });
    res.json({ items });
  },
);

catalogRouter.post('/games/:id/items', adminOnly, validate({ params: z.object({ id: zId }), body: itemBody }), async (req, res) => {
  const b = req.valid!.body;
  const item = await prisma.item.create({ data: { ...b, slug: b.slug ?? slugify(b.name), gameId: req.valid!.params.id } });
  await audit(req, 'item.create', 'Item', item.id, { name: item.name });
  res.status(201).json(item);
});

catalogRouter.patch('/items/:id', adminOnly, validate({ params: z.object({ id: zId }), body: itemBody.partial() }), async (req, res) => {
  const item = await prisma.item.update({ where: { id: req.valid!.params.id }, data: req.valid!.body });
  await audit(req, 'item.update', 'Item', item.id, req.valid!.body);
  res.json(item);
});

catalogRouter.delete('/items/:id', adminOnly, validate({ params: z.object({ id: zId }) }), async (req, res) => {
  await prisma.item.delete({ where: { id: req.valid!.params.id } });
  await audit(req, 'item.delete', 'Item', req.valid!.params.id);
  res.json({ ok: true });
});

// ─────────────────────────── Rozetler ───────────────────────────

const badgeBody = z.object({
  code: z.string().regex(/^[A-Z0-9_]{2,40}$/),
  name: zText(2, 40),
  description: zText(2, 200),
  icon: z.string().max(60).default('shield-star'),
  color: zColor.default('#FFC107'),
  sortOrder: z.number().int().min(0).max(9999).optional(),
});

catalogRouter.get('/badges', async (_req, res) => {
  res.json({ items: await prisma.badge.findMany({ orderBy: [{ sortOrder: 'asc' }], include: { _count: { select: { users: true } } } }) });
});

catalogRouter.post('/badges', adminOnly, validate({ body: badgeBody }), async (req, res) => {
  const badge = await prisma.badge.create({ data: { ...req.valid!.body, isAuto: false } });
  await audit(req, 'badge.create', 'Badge', badge.id, { code: badge.code });
  res.status(201).json(badge);
});

catalogRouter.patch('/badges/:id', adminOnly, validate({ params: z.object({ id: zId }), body: badgeBody.partial().omit({ code: true }) }), async (req, res) => {
  const badge = await prisma.badge.update({ where: { id: req.valid!.params.id }, data: req.valid!.body });
  await audit(req, 'badge.update', 'Badge', badge.id, req.valid!.body);
  res.json(badge);
});
