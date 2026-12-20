import { and, eq, inArray, notInArray } from "drizzle-orm";
import type { Database } from "@/db";
import { characters, gameClasses, gameTemplates } from "@/db/schema";
import { builtinTemplates } from "./templates";

export async function seedTemplates(db: Database, templates = builtinTemplates) {
  const summary: { name: string; classes: number }[] = [];
  await db.transaction(async (tx) => {
    for (const [index, t] of templates.entries()) {
      const values = {
        key: t.key,
        name: t.name,
        minLevel: t.minLevel,
        maxLevel: t.maxLevel,
        partySize: t.partySize,
        currencyName: t.currencyName ?? null,
        memberFields: t.memberFields ?? [],
        sortOrder: index,
      };
      const [row] = await tx
        .insert(gameTemplates)
        .values(values)
        .onConflictDoUpdate({ target: gameTemplates.key, set: { ...values, updatedAt: new Date() } })
        .returning({ id: gameTemplates.id });

      for (const [order, c] of t.classes.entries()) {
        const classValues = {
          templateId: row!.id,
          key: c.key,
          name: c.name,
          archetype: c.archetype,
          color: c.color ?? "slate",
          sortOrder: order,
        };
        await tx
          .insert(gameClasses)
          .values(classValues)
          .onConflictDoUpdate({ target: [gameClasses.templateId, gameClasses.key], set: classValues });
      }

      // Tanımdan çıkarılmış ve hiçbir karakterin kullanmadığı sınıfları temizle.
      const keys = t.classes.map((c) => c.key);
      const stale = await tx
        .select({ id: gameClasses.id })
        .from(gameClasses)
        .where(and(eq(gameClasses.templateId, row!.id), notInArray(gameClasses.key, keys)));
      if (stale.length) {
        const ids = stale.map((s) => s.id);
        const used = await tx
          .selectDistinct({ id: characters.classId })
          .from(characters)
          .where(inArray(characters.classId, ids));
        const removable = ids.filter((id) => !used.some((u) => u.id === id));
        if (removable.length) await tx.delete(gameClasses).where(inArray(gameClasses.id, removable));
      }
      summary.push({ name: t.name, classes: t.classes.length });
    }
  });
  return summary;
}
