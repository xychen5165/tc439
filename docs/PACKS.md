# Making a pack

A **pack** adds new things to Room 439. A pack can add:

- **Farm items**: crops, animals, fish, ore veins, or anything else you can draw. Each comes with its own daily chores.
- **Cubicle decorations**: things for your desk, your wall or partition, or the floor next to your chair.

A pack is a single JSON file. It holds only data, no code, so anyone can share one safely. All art is drawn as text, one character per pixel.

There are two ways to add a pack:

1. **For yourself, right now:** open **⚙️ Settings → Packs**, paste the JSON, and click **Check and add pack**. If something is wrong, the game lists every problem it finds, such as which item and which row of a sprite.
2. **For everyone:** add the file to [`src/packs/`](../src/packs) and open a pull request. Every `.json` file in that folder loads automatically.

The built-in packs make good examples to copy from:
[`garden.json`](../src/packs/garden.json), [`pond.json`](../src/packs/pond.json), [`ranch.json`](../src/packs/ranch.json),
[`mine.json`](../src/packs/mine.json), [`coffee-shop.json`](../src/packs/coffee-shop.json), [`alien-lab.json`](../src/packs/alien-lab.json)
and [`desk-basics.json`](../src/packs/desk-basics.json) (decorations only).

### Where farm packs go

Every farm has six lands, shown as a 3 × 2 grid on the farm space. Money in the game is called **bread**.

| Land | Pack | Unlock cost |
|---|---|---|
| Farm | `garden` | free (everyone starts with it) |
| Fish pond | `pond` | 120 bread |
| Ranch | `ranch` | 250 bread |
| Natural resources | `mine` | 400 bread |
| Wildcard 1 | any other farm pack | 650 bread |
| Wildcard 2 | any other farm pack | 1000 bread |

So a new farm pack you make, like a supermarket, goes on a **wildcard** land. Once a player unlocks a wildcard land, they pick which pack goes there.

---

## 1. The smallest possible pack

This pack adds one desk decoration:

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

## 2. Sprites: how pixel art is written

Every picture in a pack is a **sprite** with two parts:

| Field | What it is |
|---|---|
| `palette` | Maps one character to one colour. Colours must be `#rrggbb`. |
| `rows` | The picture, top to bottom. Each string is one row of pixels. Each character is one pixel. |

- `.` (or a space) is a transparent pixel.
- Any other character must appear in `palette`.
- The largest size is **24 × 24** pixels. Most things look best at 8 to 16 pixels wide.
- You **don't need to draw an outline**. The game adds a dark outline around every sprite so it reads well on any background.
- Rows can have different lengths. Short rows are padded with transparent pixels on the right.
- Farm items are drawn at **2×** size. Decorations and the office are drawn at 1×, the same scale as the characters (16 × 24 pixels).

Tips:

- Use 2 or 3 shades of each colour (a base, a darker shadow, and sometimes a highlight). Light comes from the top left.
- Use a different letter for each shade, for example `g` for green and `G` for dark green.
- Draw animals and fish facing **left**. The game flips them when they turn around.

---

## 3. Every field

### Pack (top level)

| Field | Required | Type | Meaning |
|---|---|---|---|
| `id` | yes | text | Unique id: lowercase letters, numbers and dashes, up to 32 characters. Don't change it later, because saved farms refer to it. |
| `name` | yes | text | Name shown in the game (up to 40 characters). |
| `version` | no | number | Your own version number. |
| `author` | no | text | Who made it. |
| `description` | no | text | One or two sentences shown when someone chooses a pack for their land. |
| `catalogName` | no | text | Title of the shop popup, like `"Seed catalog"`. Defaults to the pack name plus "catalog". |
| `layout` | if it has items | text | Which kind of land the pack uses. See [Layouts](#layouts). |
| `lossText` | no | text | What happens when something is neglected, finishing the sentence "Your carrot …". For example `"wilted"` or `"ran off to a better-run farm"`. Defaults to `"died"`. |
| `spellChance` | no | number | The chance (0 to 0.5) that doing one chore drops a sabotage spell. Defaults to `0.15`. |
| `chores` | if it has items | object | The chores this pack's items need. See [Chores](#chores). |
| `items` | no* | list | Things you can grow, raise or mine. See [Items](#items). |
| `decorations` | no* | list | Cubicle decorations. See [Decorations](#decorations). |

\* A pack needs at least one item **or** one decoration.

### Layouts

The layout decides what the land looks like and how many things fit on it. Each land holds one pack.

| `layout` | Looks like | Spots |
|---|---|---|
| `plots` | Six rows of tilled soil | 18 |
| `pond` | A pond with a dock and lily pads | 6 |
| `pasture` | A fenced field with a barn and trough | 6 |
| `cave` | A cliff with a mine entrance and cart | 6 |
| `shop` | A little shop with two counters | 6 |
| `lab` | A lab with glowing pads | 6 |

Land-wide chores also show on the land when they're overdue: tall grass on a pasture, murky water in a pond, rubble in a cave, coffee grounds in a shop, dimmed lights in a lab, and dry clumps on soil.

### Chores

`chores` is an object. Each key is a chore id, and each value describes the chore:

```json
"chores": {
  "water": { "label": "Water", "every": 1, "dieAfter": 2, "scope": "item", "icon": { ...sprite... } },
  "compost": { "label": "Add compost", "every": 3, "dieAfter": 6, "scope": "zone", "icon": { ...sprite... } }
}
```

| Field | Required | Meaning |
|---|---|---|
| `label` | yes | The button text, like `"Feed"` or `"Mow the lawn"`. |
| `every` | yes | How often it must be done, in **work days** (1 to 14). `1` means every day. |
| `dieAfter` | yes | After this many work days without the chore, the item is lost. It must be bigger than `every`. With `every: 1, dieAfter: 2`, skipping one whole work day loses the item. |
| `scope` | no | `"item"` (the default) means each item needs it separately, like watering each plant. `"zone"` means doing it once covers the whole plot, like mowing a pasture. |
| `icon` | yes | A small sprite (about 8 × 8) shown in the bubble above things that need this chore. |

### Items

```json
{
  "id": "carrot",
  "name": "Carrot",
  "cost": 10,
  "growDays": 2,
  "chores": ["water", "compost"],
  "motion": "sway",
  "harvest": { "mode": "once", "name": "carrot", "sell": 24, "icon": { ...sprite... } },
  "sprites": { "stages": [ { ...sprite... }, { ...sprite... } ], "ready": { ...sprite... } }
}
```

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Unique within the pack. |
| `name` | yes | Shown in the shop and on cards. |
| `cost` | yes | Price in bread. Everyone starts with **40 bread**, so keep at least one item at 40 or less (in every season, if you use `seasons`). |
| `growDays` | yes | How many **cared-for** work days until the first harvest (1 to 60). |
| `seasons` | no | A list of `"spring"`, `"summer"`, `"fall"`, `"winter"`. The item can only be planted in those seasons, which follow the real date (northern hemisphere: spring is March to May). Leave it out to allow any season. |
| `chores` | yes | A list of chore ids from this pack's `chores`. |
| `harvest` | yes | See below. |
| `sprites` | yes | See below. |
| `motion` | no | `"sway"` (plants gently breathe), `"swim"` (glides side to side), `"wander"` (walks around), or `"none"`. If you leave it out, the layout decides: pond things swim, pasture things wander, everything else sways. |

**`harvest`**

| Field | Required | Meaning |
|---|---|---|
| `mode` | yes | `"once"`: harvesting sells the item and frees the spot (crops, big fish). `"repeat"`: the item stays and produces again (eggs, milk, ore). |
| `every` | for repeat | Cared-for work days between harvests after the first one. |
| `sell` | yes | Bread earned per harvest. |
| `name` | no | What you collect, like `"eggs"`. |
| `icon` | no | A small sprite shown in the bubble when it's ready. |

**`sprites`**

| Field | Required | Meaning |
|---|---|---|
| `stages` | yes | One or more sprites shown while it grows, from first to last. They are spread evenly over `growDays`. |
| `ready` | yes | Shown when it's ready, and afterwards for repeat items (so a grown cow stays a grown cow). |
| `dead` | no | Shown when it's lost. If you leave it out, the last sprite is shown in grey. |

### Decorations

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Unique within the pack. |
| `name` | yes | Shown in the cubicle screen. |
| `cost` | yes | Bread. `0` means everyone gets it for free. |
| `slot` | yes | `"desk"` (two spots on top of the desk), `"wall"` (pinned to the wall or cubicle panel), or `"floor"` (next to the chair). |
| `sprite` | yes | The picture. Desk items look best about 8 to 12 pixels tall, because the people are 24 pixels tall. |

---

## 4. How the farm rules work

These rules are the same for every pack, so the game stays fair.

- **Work days only.** Days count Monday to Friday. Weekends don't count, so nothing dies over the weekend.
- **A cared-for day** is a work day on which none of an item's chores are overdue. Each cared-for day adds one day of growth. Planting counts as the first one.
- **Losing things.** If any chore goes `dieAfter` work days without being done, the item is lost. The item's card shows a warning the day before.
- **Selling.** Harvesting gives bread right away. The player list is ranked by bread.
- **Unlocking.** New lands cost bread (see the table at the top), so there's a choice between saving up and spending.
- **Spells.** Each chore has a `spellChance` of dropping a sabotage spell:
  - 🌿 **Weed Whirl** covers one of someone's things in weeds. It stops growing until they pull them.
  - 💤 **Drowsy Dust** sets one thing back by a day of growth.
  - 🌵 **Thirsty Hex** undoes today's chores on one thing.
  - 🍀 **Lucky Charm** protects your own farm from the next spell.

  To cast one, visit someone's farm from the player list and click one of their things. They see that *someone* did it, never who.

---

## 5. Checklist before you share a pack

- [ ] The JSON is valid. Paste it into **Settings → Packs** and fix anything it lists.
- [ ] Every chore used in an item is defined in `chores`.
- [ ] At least one item costs 40 bread or less, so new players can start.
- [ ] Sprites are 24 × 24 or smaller, and every character is in the palette.
- [ ] The art is your own. Please don't copy sprites from existing games.
