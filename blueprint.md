# Room 439 Office Simulator

Cozy pixel-art office sim for Room 439, Technical Computing. Original art only, no copied game assets.

## Working rules
- Never run a command before I say go. Always list the exact commands first.
- Commits are authored by me only. No Claude co-author or session lines.

## Stack
- Vite + plain JS + Phaser, deployed with GitHub Pages via GitHub Actions.
- Saves are browser-only for now. Next step: Supabase free tier for shared data plus one-time invite codes, so nobody can impersonate a teammate.

## Screens
0. Invitation code: everyone gets their own code to enter the game; the code sets their name. Codes are made with `node scripts/make-invite.mjs "Name"` and only their SHA-256 hashes live in src/invites.js. Browser-only for now; one-time codes come with Supabase.
1. Character setup: wardrobe with tabs hair, clothes, skin colour, pants, shoes, dress, accessories (hats, glasses, extras), plus an optional pixel pencil.
2. Cubicle setup: your cubicle space shown large on the left, design options on the right; the room map to claim a desk is one click away.
3. Main: action bar (Settings, Farm), profile top right, office in the middle, player list on the right, status bar at the bottom.
4. Cultivation: your own farm space (see Farm below), with the player list used to visit other farms (view only, but you can sabotage).

## Room 439 layout (top-down, from the hand sketch)
- Top wall, left to right: small window with a small cactus on the sill, computer desk, long coffee counter, fridge, two-door cabinet, door (with a small window). Right of the door: Parker's tall cubicle-and-desk unit with a chair facing it. Then 3 identical cubicles (desk + chair each).
- Left side: two parallel workstation columns facing each other.
  - Column 1: "computer" section (1 seat, on its right side), then a "work station" section (2 seats, on its right side).
  - Column 2: a "more" section (1 seat, on its left side), then a "work station" section (2 seats, on its left side).
- Right of the workstations: a tall vertical cubicle wall (partition) with a whiteboard mounted on its right face.
- Middle: round table with 4 chairs around it.
- Below the round table: a cabinet with a tall plant, then one long desk split in two, Xin's desk on the left and Ashley's on the right. Their chairs sit below the desks, facing up toward the door.
- Bottom wall, left half: window, window, TV (behind Ashley's desk, showing live weather from Open-Meteo; the city is set in Settings).
- Right half: a hallway runs between the top-right cubicles and the bottom-right cubicles.
- Bottom right: 3 identical cubicles (desk + chair each) above a long window strip.
- Real-time wall clock in the room, and the real date and time always shown in the top bar.

## Clickable things in the office
- Every claimed cubicle: your own opens the cubicle editor; anyone else's opens a view of their cubicle as it is right now (what they're doing, what's on display), with a link to their farm.
- The TV: opens the weather in detail (now, next hours, next days).

## Tuesday team meeting
Every Tuesday at 8:50 AM (local time, 30 minutes), everyone in the office (in-room statuses) gathers at the round table and the space around it. The TV shows a video call with the teammates who are working from home. Speech bubbles pass between the people talking, and the TV shows sound bars on whoever is speaking. Settings → Testing has a "Preview the Tuesday meeting" button.

## Statuses
Food break, break, coffee break, working, working from home, out of office, resolving TC issues, secret mission, bathroom break, chatting, playing, watering plants.
Where they put you: working/playing at your desk, food break eating at your desk, coffee break at the coffee counter, resolving TC issues at the workstation, chatting at the round table, watering plants by the tall plant or the window cactus; the rest are out of the room.

## Farm
- Currency is **bread** (slang for money), not coins.
- Farm space screen: action bar on top, user avatar top right, player list on the right (visit friends), and a 2x3 grid of 6 farm slots. Only "farm" starts unlocked; the other 5 show a lock and are unlocked with bread.
- The 6 slots: farm (crops planted by the real-time season), fish pond, ranch (cow, chicken, duck...), natural resources (mine etc.), and 2 wildcards. Once a wildcard is unlocked, the player picks any extra pack for it (built-in: Coffee Shop, Alien Research Center; custom packs too).
- Opening a slot shows its plot view: planting rows, a column of round buttons on the left, player list on the right. A button opens a catalog popup (e.g. seed catalog) over the background where players buy items with bread.
- Personal farms only.
- Packs each have daily chores, counted on work days only. Neglected items die.
- Players start with enough bread for the cheapest item. Harvests sell for bread, and bread ranks the leaderboard.
- Chores sometimes drop anonymous sabotage spells, limited by a daily cap and shields.
- Packs can also add cubicle decorations. The format is documented in docs/PACKS.md.
