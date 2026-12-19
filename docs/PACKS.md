# Making a pack

A **pack** adds new stuff to Room 439:

- **Farm items**: crops, animals, fish, ore, or anything you can draw. Each one has its own daily chores.
- **Cubicle decorations**: things for your desk, your wall, or a mat for the floor.

A pack is one JSON file. It's just data, no code, so it's safe to share. The art is typed out as text, one character per pixel.

Two ways to add one:

1. **Just for you:** go to **⚙️ Settings → Packs**, paste the JSON and click **Check and add pack**. If something's wrong it tells you exactly what (which item, which row of a sprite).
2. **For everyone:** put the file in [`src/packs/`](../src/packs) and open a pull request. Every `.json` in that folder loads on its own.

Copy from the built-in packs, they're good examples:
[`garden.json`](../src/packs/garden.json), [`pond.json`](../src/packs/pond.json), [`ranch.json`](../src/packs/ranch.json),
[`mine.json`](../src/packs/mine.json), [`supermarket.json`](../src/packs/supermarket.json), [`coffee-shop.json`](../src/packs/coffee-shop.json), [`alien-lab.json`](../src/packs/alien-lab.json)
and [`desk-basics.json`](../src/packs/desk-basics.json) (decorations only).

### Where farm packs go

Every farm has six lands in a 3 × 2 grid. Money is called **bread**.

| Land | Pack | Unlock cost |
|---|---|---|
| Farm | `garden` | free (everyone starts with it) |
| Fish pond | `pond` | 120 bread |
| Ranch | `ranch` | 250 bread |
| Natural resources | `mine` | 400 bread |
| Wildcard 1 | any other farm pack | 650 bread |
| Wildcard 2 | any other farm pack | 1000 bread |

So a new farm pack you make goes on a **wildcard** land. Players pick which pack goes there when they unlock it.

---

## 1. The smallest pack

This one adds one desk decoration:

```json
{
  "id": "my-first-pack",
  "name": "My First Pack",
  "decorations": [
    {
      "id": "plant",
      "name": "Tiny plant",
      "cost": 5,
      "slot": "desk",
      "sprite": {
        "palette": { "g": "#5fae4e", "p": "#c46a46" },
        "rows": [
          ".g.g.",
          "ggggg",
          ".ggg.",
          ".ppp.",
          ".ppp."
        ]
      }
    }
  ]
}
```

---

## 2. Sprites (the pixel art)

Every picture is a **sprite** with two parts:

| Field | What it is |
|---|---|
| `palette` | One character → one colour. Colours have to be `#rrggbb`. |
| `rows` | The picture, top to bottom. Each string is a row, each character is a pixel. |

- `.` (or a space) is see-through.
- Every other character has to be in `palette`.
- Biggest size is **24 × 24**. Most things look best 8 to 16 pixels wide.
- **No outline needed.** The game adds a dark outline for you.
- Rows can be different lengths. Short ones get padded on the right.
- Farm items show at **2×**. Decorations and the office are 1×, same as the characters (16 × 24).

Tips:

- Use 2 or 3 shades per colour (base, shadow, maybe a highlight). Light comes from the top left.
- Use a different letter per shade, like `g` for green and `G` for dark green.
- Draw animals and fish facing **left**. The game flips them when they turn.

---

## 3. Every field

### Pack (top level)

| Field | Required | Type | What it does |
|---|---|---|---|
| `id` | yes | text | Unique id: lowercase letters, numbers and dashes, up to 32 characters. Don't change it later, saved farms use it. |
| `name` | yes | text | The name in the game (up to 40 characters). |
| `version` | no | number | Your own version number. |
| `author` | no | text | Who made it. |
| `description` | no | text | A sentence or two, shown when someone picks a pack for their land. |
| `categories` | no | list | Shop tabs, each `{ "id": "fruit", "name": "Fruits", "icon": "🍓" }`, in this order. Items with no `category` go last under "Other". |
| `catalogName` | no | text | The shop's title, like `"Seed catalog"`. Default is the pack name + "catalog". |
| `layout` | if it has items | text | What kind of land it uses. See [Layouts](#layouts). |
| `lossText` | no | text | Finishes "Your carrot …" when something's neglected, like `"wilted"` or `"ran off to a better-run farm"`. Default `"died"`. |
| `spellChance` | no | number | Chance (0 to 0.5) a chore drops a sabotage spell. Default `0.15`. |
| `chores` | if it has items | object | The chores its items need. See [Chores](#chores). |
| `items` | no* | list | Things you grow, raise or mine. See [Items](#items). |
| `decorations` | no* | list | Cubicle decorations. See [Decorations](#decorations). |

\* You need at least one item **or** one decoration.

### Layouts

The layout is what the land looks like and how many things fit. One pack per land.

| `layout` | Looks like | Spots |
|---|---|---|
| `plots` | Six rows of soil | 18 |
| `pond` | A pond with a dock and lily pads | 6 |
| `pasture` | A fenced field with a barn and trough | 6 |
| `cave` | A cliff with a mine and a cart | 6 |
| `shop` | A little shop with two counters | 6 |
| `lab` | A lab with glowing pads | 6 |

Land-wide chores show on the land when they're late: tall grass on a pasture, murky pond water, rubble in a cave, coffee grounds in a shop, dim lights in a lab, dry clumps on soil.

### Chores

`chores` is an object. Each key is a chore id:

```json
"chores": {
  "water": { "label": "Water", "every": 1, "dieAfter": 2, "scope": "item", "icon": { ...sprite... } },
  "compost": { "label": "Compost", "every": 3, "scope": "item", "cost": 3, "optional": true, "bonus": 25, "icon": { ...sprite... } }
}
```

Each chore gets an "… all" button on the land's toolbar ("Water all", "Compost all · 12 🍞") and a plain one on each item's card ("Water", "Compost").

| Field | Required | What it does |
|---|---|---|
| `label` | yes | Button text, like `"Feed"` or `"Mow the lawn"`. |
| `every` | yes | How often, in **work days** (1 to 14). `1` is every day. |
| `dieAfter` | yes (not for optional) | Work days without it before the item is lost. Has to be bigger than `every`. With `every: 1, dieAfter: 2`, skip one whole work day and it's gone. |
| `scope` | no | `"item"` (default): each thing needs it, like watering. `"zone"`: once covers the whole land, like mowing. |
| `icon` | yes | A small sprite (about 8 × 8) for the bubble over things that need it, and its toolbar button. |
| `cost` | no | Bread each time, for stuff like compost or feed. A `"zone"` chore is paid once for the land. |
| `optional` | no | `true` makes it a boost, not a need: no `dieAfter`, things live without it. It keeps the item (or the whole land, with `"zone"`) boosted for `every` work days, and the soil looks dark and rich. |
| `bonus` | no | For an optional chore: how much more a boosted item sells for, in percent, like `25`. Counts for stolen harvests too. |

### Items

```json
{
  "id": "carrot",
  "name": "Carrot",
  "desc": "Sweet and crunchy. Cool weather makes them sweeter.",
  "cost": 15,
  "growDays": 4,
  "chores": ["water", "compost"],
  "motion": "sway",
  "harvest": { "mode": "once", "name": "carrot", "sell": 22, "icon": { ...sprite... } },
  "sprites": { "stages": [ { ...sprite... }, { ...sprite... } ], "ready": { ...sprite... } }
}
```

| Field | Required | What it does |
|---|---|---|
| `id` | yes | Unique in the pack. |
| `name` | yes | Shown in the shop and on cards. |
| `category` | no | One of the pack's `categories` ids, like `"vegetable"`, `"fruit"` or `"flower"`. |
| `desc` | no | A few words for the shop: what it is and why you'd get it (max 200 characters, but keep it short). |
| `cost` | yes | Price in bread. Everyone starts with **40 bread**, so have at least one item at 40 or less (in every season, if you use `seasons`). It's a long game, unlocking every land should take a few months, not a week. For reference, the built-in packs make about **1.5 to 2.5 bread per work day per spot** in the garden (18 spots: microgreens 8 → 11 in 2 days, giant pumpkin 60 → 90 in 12) and **3 to 8 per spot** on the other lands (6 spots: a hen 40 → 4 eggs a day, a cow 150 → 12 milk every 2 days). Things that keep producing should pay for themselves in 2 to 5 weeks. |
| `growDays` | yes | **Cared-for** work days until the first harvest (1 to 60). |
| `seasons` | no | Any of `"spring"`, `"summer"`, `"fall"`, `"winter"`. It can only be planted then. Seasons follow the real date (northern hemisphere, spring is March to May). Leave it out for any season. |
| `chores` | yes | Chore ids from this pack's `chores`. |
| `harvest` | yes | See below. |
| `sprites` | yes | See below. |
| `motion` | no | `"sway"`, `"swim"` (side to side), `"wander"` (walks around) or `"none"`. Leave it out and the layout picks: pond things swim, pasture things wander, everything else sways. |

**`harvest`**

| Field | Required | What it does |
|---|---|---|
| `mode` | yes | `"once"`: harvesting sells it and frees the spot (crops, big fish). `"repeat"`: it stays and makes more (eggs, milk, ore). |
| `every` | for repeat | Cared-for work days between harvests after the first. |
| `times` | no | For repeat: how many harvests before it's done and frees the spot (like a tomato vine's 5). Leave it out for things that keep going (a hen, a cow). |
| `sell` | yes | Bread per harvest. |
| `name` | no | What you collect, like `"eggs"`. |
| `icon` | no | A small sprite for the bubble when it's ready. |

**`sprites`**

| Field | Required | What it does |
|---|---|---|
| `stages` | yes | One or more sprites while it grows, first to last, spread evenly over `growDays`. |
| `ready` | yes | Shown when it's ready, and after that for repeat items (a grown cow stays a grown cow). |
| `dead` | no | Shown when it's lost. Leave it out and the last sprite shows in grey. |

### Decorations

| Field | Required | What it does |
|---|---|---|
| `id` | yes | Unique in the pack. |
| `name` | yes | Shown in the cubicle screen. |
| `cost` | yes | Bread. Everyone also gets 2 free picks to start. |
| `slot` | yes | `"desk"`, `"wall"` or `"floor"`. Floor is mats only, so 10 rows tall max. Plants, bean bags and stuff like that go on the desk. Players can drag it anywhere in its area. |
| `sprite` | yes | The picture up close from the chair (the close-up is 200 × 130). Desk things look best 10 to 16 pixels tall, wall things 12 to 18, floor things up to 24 wide. The office map shows them at half size. |

---

## 4. Farm rules

Same for every pack, so it stays fair.

- **Work days only.** TC is closed on weekends and holidays (list in `src/holidays.js`). On a closed day nothing grows, dries out or dies, and you can't do chores.
- **Planting.** Pick something in the catalog, then click a glowing free spot. The layout decides how many spots there are.
- **First care.** Something you just planted needs its `"item"` chores right away to get going.
- **A cared-for day** is a work day where none of its chores are late. Each one adds a day of growth. Planting day counts once the first care is done.
- **Losing things.** If a chore goes `dieAfter` work days without being done, it's gone. Days count from when it was planted, so a land chore skipped before that doesn't count. Its card warns you the day before.
- **Selling.** Harvesting gives bread right away. Bread is private, you only see your own.
- **Unlocking.** New lands cost bread (table at the top), so you choose: save up or spend.
- **Spells.** Each chore has a `spellChance` of dropping one:
  - 🌿 **Weed Whirl** covers one of someone's things in weeds. It stops growing until they pull them.
  - 💤 **Drowsy Dust** sets one thing back a day.
  - 🌵 **Thirsty Hex** undoes today's chores on one thing.
  - 🛡️ **Shield** blocks the next spell or theft on your farm.

  To cast one, visit someone's farm from the player list and click one of their things. They see that *someone* did it, never who.
- **Stealing.** On someone's farm, click something ready to harvest to steal it. You get its `sell` bread and it's gone from their farm (a `"repeat"` item stays, it just loses that harvest). One steal per person per work week, so you can take one thing from everyone. A Shield stops it (the try still counts). They see that *someone* stole it.

---

## 5. Checklist before you share

- [ ] The JSON is valid. Paste it in **Settings → Packs** and fix whatever it lists.
- [ ] Every chore an item uses is in `chores`.
- [ ] At least one item costs 40 bread or less, so new players can start.
- [ ] Sprites are 24 × 24 or smaller, and every character is in the palette.
- [ ] The art is yours. Please don't copy sprites from other games.
