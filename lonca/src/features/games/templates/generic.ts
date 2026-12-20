import { defineTemplate } from "../define";

/** Listede olmayan oyunlar ve arkadaş grupları için oyundan bağımsız şablon. */
export default defineTemplate({
  key: "generic",
  name: "Diğer / Genel",
  minLevel: 1,
  maxLevel: 999,
  partySize: 5,
  currencyName: "Altın",
  classes: [
    { key: "tank", name: "Tank", archetype: "tank", color: "red" },
    { key: "healer", name: "Şifacı", archetype: "healer", color: "amber" },
    { key: "melee", name: "Yakın Hasar", archetype: "melee_dps", color: "emerald" },
    { key: "ranged", name: "Uzak Hasar", archetype: "ranged_dps", color: "violet" },
    { key: "support", name: "Destek", archetype: "support", color: "sky" },
  ],
});
