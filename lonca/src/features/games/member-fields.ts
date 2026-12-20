/**
 * Şablona özel ek karakter alanları. Şablon alanı tanımlar; form bu tanımdan çizilir
 * ve değerler buradan üretilen Zod şemasıyla doğrulanır. Yeni alan tipi eklemek için
 * sadece bu dosyaya dokunmak yeterlidir.
 */
import { z } from "zod";

type BaseField = {
  /** `characters.attributes` içindeki anahtar. Değiştirilmemeli. */
  key: string;
  label: string;
  required?: boolean;
};

export type SelectField = BaseField & {
  type: "select";
  options: { value: string; label: string }[];
};
export type TextField = BaseField & { type: "text"; maxLength?: number };
export type NumberField = BaseField & { type: "number"; min?: number; max?: number };

export type MemberFieldDefinition = SelectField | TextField | NumberField;

export type CharacterAttributes = Record<string, string | number>;

function fieldSchema(field: MemberFieldDefinition): z.ZodType<string | number | undefined> {
  switch (field.type) {
    case "select": {
      const values = field.options.map((o) => o.value) as [string, ...string[]];
      return z.enum(values, { message: `${field.label} için geçerli bir seçim yapın` });
    }
    case "text":
      return z
        .string()
        .trim()
        .max(field.maxLength ?? 64, `${field.label} en fazla ${field.maxLength ?? 64} karakter olabilir`);
    case "number": {
      let n = z.coerce.number({ message: `${field.label} sayı olmalı` }).int(`${field.label} tam sayı olmalı`);
      if (field.min !== undefined) n = n.min(field.min, `${field.label} en az ${field.min} olmalı`);
      if (field.max !== undefined) n = n.max(field.max, `${field.label} en fazla ${field.max} olmalı`);
      return n;
    }
  }
}

/**
 * Form verisinden (boş string = alan doldurulmadı) temizlenmiş bir attributes nesnesi üretir.
 * Tanımda olmayan anahtarlar atılır; böylece istemci rastgele veri yazamaz.
 */
export function buildAttributesSchema(fields: MemberFieldDefinition[]) {
  return z.record(z.string(), z.unknown()).transform((input, ctx) => {
    const out: CharacterAttributes = {};
    for (const field of fields) {
      const raw = input[field.key];
      const empty = raw === undefined || raw === null || raw === "";
      if (empty) {
        if (field.required) {
          ctx.addIssue({ code: "custom", path: [field.key], message: `${field.label} zorunlu` });
        }
        continue;
      }
      const parsed = fieldSchema(field).safeParse(raw);
      if (!parsed.success) {
        ctx.addIssue({ code: "custom", path: [field.key], message: parsed.error.issues[0]!.message });
        continue;
      }
      if (parsed.data !== undefined && parsed.data !== "") out[field.key] = parsed.data;
    }
    return out;
  });
}

/** Gösterim için: kayıtlı değeri okunur etikete çevirir (select için option label). */
export function formatAttribute(field: MemberFieldDefinition, value: string | number | undefined) {
  if (value === undefined) return null;
  if (field.type === "select") return field.options.find((o) => o.value === value)?.label ?? String(value);
  return String(value);
}
