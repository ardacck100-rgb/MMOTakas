import { defineTemplate } from "../define";

export default defineTemplate({
  key: "metin2",
  name: "Metin2",
  minLevel: 1,
  maxLevel: 120,
  partySize: 8,
  currencyName: "Yang",
  classes: [
    { key: "warrior", name: "Savaşçı", archetype: "tank", color: "red" },
    { key: "ninja", name: "Ninja", archetype: "melee_dps", color: "emerald" },
    { key: "sura", name: "Sura", archetype: "melee_dps", color: "violet" },
    { key: "shaman", name: "Şaman", archetype: "healer", color: "amber" },
    { key: "lycan", name: "Lycan", archetype: "melee_dps", color: "orange" },
  ],
  memberFields: [
    {
      key: "kingdom",
      label: "Krallık",
      type: "select",
      options: [
        { value: "shinsoo", label: "Shinsoo" },
        { value: "chunjo", label: "Chunjo" },
        { value: "jinno", label: "Jinno" },
      ],
    },
  ],
});
