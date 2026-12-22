/**
 * Hazır şablon kaydı. Yeni oyun eklemek: bu klasöre bir dosya ekle, aşağıya kaydet,
 * `npm run db:seed` çalıştır. Uygulama kodunda başka değişiklik gerekmez.
 */
import generic from "./generic";
import knightOnline from "./knight-online";
import metin2 from "./metin2";
import riseOnline from "./rise-online";

export const builtinTemplates = [knightOnline, riseOnline, metin2, generic];
