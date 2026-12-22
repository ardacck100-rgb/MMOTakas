/**
 * Hazır oyun şablonlarının tip güvenli tanımı. `defineTemplate` hatalı bir şablonu
 * (çift sınıf anahtarı, ters level aralığı…) seed sırasında değil, yüklenirken yakalar.
 */
import type { MemberFieldDefinition } from "./member-fields";

export const ARCHETYPES = ["tank", "healer", "melee_dps", "ranged_dps", "support"] as const;
export type Archetype = (typeof ARCHETYPES)[number];

export const ARCHETYPE_LABELS: Record<Archetype, string> = {
  tank: "Tank",
  healer: "Şifacı",
  melee_dps: "Yakın hasar",
  ranged_dps: "Uzak hasar",
  support: "Destek",
};

export type GameClassDefinition = {
  key: string;
  name: string;
  archetype: Archetype;
  color?: string;
};

export type GameTemplateDefinition = {
  key: string;
  name: string;
  minLevel: number;
  maxLevel: number;
  partySize: number;
  currencyName?: string;
  classes: GameClassDefinition[];
  memberFields?: MemberFieldDefinition[];
};

const KEY_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function validateTemplate(t: GameTemplateDefinition): string[] {
  const errors: string[] = [];
  if (!KEY_PATTERN.test(t.key)) errors.push(`geçersiz şablon anahtarı: "${t.key}"`);
  if (t.minLevel < 1) errors.push("minLevel en az 1 olmalı");
  if (t.maxLevel < t.minLevel) errors.push("maxLevel, minLevel'dan küçük olamaz");
  if (t.partySize < 2 || t.partySize > 50) errors.push("partySize 2-50 arası olmalı");
  if (t.classes.length === 0) errors.push("en az bir sınıf gerekli");

  const classKeys = new Set<string>();
  for (const c of t.classes) {
    if (!KEY_PATTERN.test(c.key)) errors.push(`geçersiz sınıf anahtarı: "${c.key}"`);
    if (classKeys.has(c.key)) errors.push(`tekrarlanan sınıf anahtarı: "${c.key}"`);
    classKeys.add(c.key);
  }

  const fieldKeys = new Set<string>();
  for (const f of t.memberFields ?? []) {
    if (fieldKeys.has(f.key)) errors.push(`tekrarlanan alan anahtarı: "${f.key}"`);
    fieldKeys.add(f.key);
    if (f.type === "select" && f.options.length === 0) errors.push(`"${f.key}" alanında seçenek yok`);
  }
  return errors;
}

export function defineTemplate(t: GameTemplateDefinition): GameTemplateDefinition {
  const errors = validateTemplate(t);
  if (errors.length) throw new Error(`Şablon "${t.key}" geçersiz:\n- ${errors.join("\n- ")}`);
  return t;
}
