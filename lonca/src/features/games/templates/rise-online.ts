import { defineTemplate } from "../define";

// Not: Sınıf listesi ve level sınırı oyunun güncel sürümüne göre gözden geçirilmeli;
// şablon verisi koddan bağımsızdır, değiştirip `npm run db:seed` çalıştırmak yeterli.
export default defineTemplate({
  key: "rise-online",
  name: "Rise Online",
  minLevel: 1,
  maxLevel: 70,
  partySize: 8,
  currencyName: "Altın",
  classes: [
    { key: "warrior", name: "Savaşçı", archetype: "tank", color: "red" },
    { key: "archer", name: "Okçu", archetype: "ranged_dps", color: "green" },
    { key: "assassin", name: "Suikastçı", archetype: "melee_dps", color: "emerald" },
    { key: "mage", name: "Büyücü", archetype: "ranged_dps", color: "violet" },
    { key: "priest", name: "Rahip", archetype: "healer", color: "amber" },
  ],
});
