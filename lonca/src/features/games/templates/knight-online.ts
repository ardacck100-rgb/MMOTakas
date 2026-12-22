import { defineTemplate } from "../define";

export default defineTemplate({
  key: "knight-online",
  name: "Knight Online",
  minLevel: 1,
  maxLevel: 83,
  partySize: 8,
  currencyName: "Noah",
  classes: [
    { key: "warrior", name: "Warrior", archetype: "tank", color: "red" },
    { key: "rogue-archer", name: "Rogue (Okçu)", archetype: "ranged_dps", color: "green" },
    { key: "rogue-assassin", name: "Rogue (Suikastçı)", archetype: "melee_dps", color: "emerald" },
    { key: "mage", name: "Mage", archetype: "ranged_dps", color: "violet" },
    { key: "priest", name: "Priest", archetype: "healer", color: "amber" },
    { key: "kurian", name: "Kurian / Porutu", archetype: "support", color: "sky" },
  ],
  memberFields: [
    {
      key: "nation",
      label: "Irk",
      type: "select",
      options: [
        { value: "el-morad", label: "El Morad" },
        { value: "karus", label: "Karus" },
      ],
    },
  ],
});
