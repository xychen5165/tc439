# Room 439 Office Simulator

Cozy pixel-art office game for Room 439, Technical Computing. Original art only, nothing copied from other games.

## Working rules
- Never run a command before I say go. Always list the exact commands first.
- Commits are authored by me only. No Claude co-author or session lines.

## Stack
- Vite + plain JS + Phaser, deployed to GitHub Pages with GitHub Actions.
- Saves are browser-only for now. Next: Supabase free tier for shared data and one-time invite codes, so nobody can pretend to be a teammate.

## Screens
0. **Invite code.** Everyone gets their own code, and it sets their name. Make codes with `node scripts/make-invite.mjs "Name"`. Only the SHA-256 hashes are in src/invites.js. Browser-only for now, one-time codes come with Supabase.
1. **Character.** Wardrobe tabs: hair, clothes, skin colour, pants, shoes, dress, accessories (hats, glasses, extras), plus an optional pixel pencil.
   - Hair: pick a length (bald, short, shoulder, long), then curls if not bald (straight, wavy, curly), then a style for shoulder and long only (down, low ponytail, high ponytail, half up, bun).
   - Eyes: big, dot, sleepy, lashes, happy, wide, wink.
   - Pants: straight, wide-leg, joggers, cargo, capris, shorts, skirt, long skirt. Shoes are one pixel tall: sneakers, loafers, boots, flats, heels, sandals.
2. **Cubicle.** Your cubicle big on the left, seen from your chair (oatmeal wall, your desk, office carpet), and things to put in it on the right. Save / back at the top.
   - The "1 · Character → 2 · Cubicle → 3 · Office" steps only show the first time, after the invite code. Later, "Change my look" and "Decorate my desk" (profile menu) open on their own with a "Back to the office" button. Your look only saves when you hit "Save my look".
   - New players pick a desk on the map first. A popup warns it's for good, only an admin can move you.
   - Cubicles start empty. 2 free picks, then decorations cost bread. Every purchase asks yes / no.
   - Decorating later has Cancel, Undo and Save at the top. Undo goes back one change at a time (moving, buying, putting away, inventing). Cancel throws out everything since you opened it (asks first, refunds bread). Save keeps it and goes back to the office.
   - Things go on the wall, the desk or the floor. Only mats go on the floor; plants, bean bags, hay bales and so on sit on the desk. Drag them around anytime, put them away and bring them back from "My stuff".
   - "Invent" lets you paint your own decoration on a 20 x 20 grid, starting from a shape (framed painting, poster, mug, plant pot, figure stand, rug).
3. **Office.** The game fills the window. Top bar, left to right: Full screen, "My farm" / "Office" (one button that switches), "Set status", then on the right 👥 Friends, bread, the clock, and your profile picture. The profile picture opens: Decorate my desk, Change my look, Weather, Settings. Friends opens the player list beside the game (the game slides over) and closes when you click anywhere else. "Set status" opens a picker with categories (All, Working, Breaks, Around the office, Away).
   - Behind everything is the view outside our building, no buildings (src/ui/scenery.js): sky, the lake with trees on the far shore, pines and leafy trees on a field, mostly on the sides (they take turns left and right so it's even).
   - It follows the real season: spring blossoms, summer green, fall colours, and winter snow, snowy pines, bare trees and a frozen lake (frozenLake: ice, drifted snow, cracks, a snowy rim, glints; at night a glassy blue lighter than the ground, with the moon reflected below the crescent on a clear night).
   - Day or night: dark sky, stars and the moon at night. On a clear night the moon shows in the lake all year: rippling streaks on open water, a calmer column on the ice (moonReflection).
   - Live weather: clear blue with the sun, a few clouds when partly cloudy, grey with no sun when cloudy, foggy, rainy or snowy, haze in fog, falling rain or snow, a few birds when it's dry (not in winter, they flew south).
   - The sun and moon sit on whichever side the office doesn't cover.
   - The office windows only show sky, with the same weather: blue or grey, clouds, rain or snow, navy with stars at night. Sunlight on the floor only on a clear day.
4. **Farm.** Your own farm (see Farm below), with the player list to visit other farms (look only, but you can sabotage).

## Room 439 layout (top-down, from the hand sketch)
- Floors: the computer workstation (left wall to its partition) is pale grey shiny vinyl tile, all the way to the bottom wall. Everything else is warm grey carpet tile, hallway too. Cubicle walls are oatmeal fabric.
- Every desk is the same size (46 x 15 room pixels; Parker's runs up and down, 18 x 46), and every chair is pulled in close.
- Top wall, left to right: small window with a cactus on the sill, a small computer desk (the AD Workstation), the long coffee counter, a small white mini fridge with the coffee machine on top, a black two-door cabinet up to the door frame, the door (small window, "439 TC" plate), then a big whiteboard on the wall. Cubicle panels are a bit taller than the desks.
- Under the whiteboard, past the door: Parker's cubicle (smaller, desk on its left side, chair facing it, low front panel with the way in on the right), then 3 identical cubicles.
- A small strip of wall between the door and Parker's cubicle.
- Left side: the computer workstation, two dark slate-grey desk columns facing each other, 3 computers each, no dividers. Left column against the wall: Windows PCs (black monitors, blue desktop, black keyboards, a tower). Right column against the partition: Macs (silver all-in-ones, white keyboards). They stop short of the coffee counter so people can stand there.
- Right of the workstation: a tall cubicle wall.
- Middle, next to that wall: the round table with 4 stools.
- Stools (no backs, dark khaki seat on a dark post) at the workstation, the round table and the AD Workstation.
- Near the bottom window: one long desk split in two, Xin's on the left and Ashley's on the right, up against the bottom-right cubicles. Chairs face the door, pulled in close (CHAIR_GAP in src/room.js).
- In front of Xin's and Ashley's desks: a long, narrow processing table against their cubicle wall, end to end, with boxes waiting to be processed (black and white laptop boxes, a shipping box, yellow "to do" tags). Placeholder for now.
- Left of Xin's desk: a small potted alocasia (big arrow-shaped dark leaves, pale veins) on a black three-drawer cabinet, lined up with the desk.
- A black carpet runner from the door down to Xin's cubicle wall.
- Bottom wall, left half: a window, then the TV behind Ashley's desk, always showing the live weather from Open-Meteo (set in src/weather.js).
- Right half: a wide hallway between the top-right and bottom-right cubicles. Top and bottom rows are the same width and mirror each other, each with its desk plus a way in just wide enough for one person. Desks are right up against their panel and side wall, no gaps.
- The bottom-right cubicles sit above a long window strip.
- All 6 right-side cubicles have a mosaic-glass sliding door (top row: way in on the right; bottom row mirrored). It's shut while the owner is working or eating at their desk, open otherwise and during the Tuesday meeting, and partly open the rest of the time. Top-row people face down at their desk, bottom-row people face up.
- Wall things go on the hallway panel, floor things beside the chair. On the map, wall things only show where the wall faces us (bottom row, Xin's and Ashley's). The top row's and Parker's face away, so you only see them by clicking the cubicle.
- On the map, Xin's, Ashley's and the bottom row's desks show all their decorations where they are in the close-up, shrunk to fit (mapPlacements / deskMapping in src/decor.js). Mats lie behind the chair. Parker's and the top row only show 2 desk things (leftmost and rightmost), beside the monitor; click to see everything.
- No names over people. Click someone (or their row in the friends list or rankings) for their card: head, name, role at TC, status, and a button to their farm. No bread on it. Your role is typed in "Change my look" (optional; demo teammates say "Demo teammate").
- A real-time wall clock, and the real date and time at the top right.

## Clickable things in the office
- Any card closes with ×, Escape, or clicking anywhere outside it. Clicking something else on the map opens that one instead (the outside click is in src/ui/dom.js).
- Yourself: your card, with ✏️ Set status.
- Your own desk: 💻 Work here (Working). Decorating is in the profile menu.
- Someone else's desk: just shows it from their chair.
- The wall clock: shows it up close, ticking, with the time and time zone. Wooden rim, minute ticks, numbers 1 to 12, a red sweeping second hand, a brass cap (clockCard in src/main.js, drawBigClock in src/room.js).
- Cubicle doors: click one to slide it open or shut. It stays that way until the owner changes status, then follows their status again. All open during the Tuesday meeting (state.doors, doorShut in src/scenes/OfficeScene.js).
- The door: 🚪 any status that takes you out (break, working from home, leave for the day, on a mission, bathroom break), and 💼 Come back in when you're out.
- The whiteboard: draw or write on its real pixels (50 x 26). Typed words use the room's pixel font. It wipes at midnight.
- The TV: the weather in detail (now, next hours, next days).
- None of this works while TC is closed. Leaving the office with the watering can puts it back. You can look at a plant's card from anywhere, but only water it (or grab the can, or make coffee) in the office.

### Places with a limit
All of these share one queue system (PLACES in src/main.js, STATION_CAP in src/state.js):
- Computer workstation: 6 stools. Work here (Working at the computer workstation).
- AD Workstation: 1 person, sitting on its stool, with a golden key over their head. Work here (Working at the AD Workstation).
- Coffee machine: 3 at the counter. Get coffee (Coffee break), then the mini game opens ("What are you making?"). While someone's in the queue, each person makes up to 2 cups (COFFEE_CUPS in src/state.js), then they go back to 💻 Working so the next one gets a turn. Nobody waiting, make as many as you want. While you're at the machine its button says Make a coffee.
- Round table: 4 stools. Sit here (At the round table). Alone you're "🪑 Chilling at the round table", with one other "💬 Chatting with (them)", with 3 or 4 "💬 Chatting with everyone at the round table", and speech bubbles go around. People who sat down get stools first, people chatting there get what's left, then 2 standing spots.
- Small window with the cactus: 1 person. Philosophize (🪟 Philosophizing life): they stand looking out with a thought cloud. The cactus is still its own click for watering.

How it works:
- Clicking one opens a small card: who's there (n/limit), the queue as a numbered list (or "Queue: nobody"), and one button: the place's own (Work here, Get coffee, Sit here, Philosophize) when there's room and nobody's waiting, Join the queue, Leave the queue, or You're here.
- When it's full you don't go. You join the queue and a notice says "⏳ The computer workstation is full. You're #1 in the queue." You keep doing what you were doing. Nobody stands in line, and your icon and card show what you're doing now. You can be in several queues; getting in or leaving one only takes you out of that one.
- When a spot opens, the first in line gets a box in the middle of the screen: "(icon) The (place) is free. Go?" It stays until they answer and the spot is held for them. Buttons: Never mind (leaves the queue) and Go (moves in; at the coffee machine the mini game opens). After Never mind, the next person gets asked.
- First come, first served. Demo teammates whose hour says one of these places only take spots nobody else wants; if there's no room they just work at their desk. Teammates you put in a queue with 🎮 Control just go when it's their turn.
- Code: player.queues, state.offers; stationLine / lineOf in src/state.js; placeOffer and stationCard in src/main.js; spots are STATIONS, AD_DESK, COFFEE_SPOTS, MEETING_SPOTS, WINDOW_SPOT in src/room.js.

## Demo teammates
TC is 9 people, one desk each, so 8 made-up teammates (DEMO in src/state.js) fill the other desks: Ashley, Parker, Pixel Pat, Byte Bea, Cache Kai, Router Rae, Kernel Kim and Docker Dee. Settings → Demo teammates hides them.
- If a real person has their desk, that demo doesn't show up. Demos without a desk (or not in DEMO anymore) get removed from saves on load. New ones get added by name.
- Their status changes every hour and covers everything (working, workstation, AD Workstation, food, coffee, phone, pondering, chats, breaks, working from home).
- Working, food, phone and pondering are always at their own desk. Only "Work at the workstation" sends someone there.
- They're in from 7 AM to 5 PM, out otherwise, unless "Keep them in the office after hours" is on (for testing).

## Testing: control anyone
Everyone else's card has 🎮 Control. It opens the status picker for them so you can put them anywhere or send them to chat. It sticks (player.statusOverride, read first by ownStatus in src/state.js) until you hit 🔄 Back to their own schedule in their picker, or Settings → Testing → 🔄 Everyone back to their own schedule. Their card says 🎮 Control (on).

## Testing: seasons and weather
Settings → Testing has two dropdowns, so you can mix any season with any weather:
- Season: 📅 Real, 🌱 Spring, ☀️ Summer, 🍂 Fall, ❄️ Winter (state.settings.seasonOverride, read by currentSeason in src/state.js). Changes the scenery and the seed catalog.
- Weather: 📅 Real, ☀️ Clear, ⛅ Partly cloudy, ☁️ Cloudy, 🌫️ Foggy, 🌦️ Drizzle, 🌧️ Rain, 🌨️ Snow, ⛈️ Thunderstorms (state.settings.weatherOverride, read by weatherNow in src/weather.js). Changes the scenery, the office windows, the sunlight and the TV. Temperature and forecast stay real.
- Rain looks different by type. Drizzle: a few slow fine dots. Rain: steady streaks. Thunderstorm: heavy, fast and blown sideways, with lightning about every 8 seconds that flashes the sky and the office.
- Office windows match (skyThroughGlass in src/room.js): drizzle is dots, rain is thin straight streaks, a storm is a darker sky with longer streaks slanting the same way as outside, plus drops running down the glass.
- Changes show within a couple of seconds. 📅 Real goes back to the real thing.

## Tuesday team meeting
Every Tuesday at 8:45 AM (local), about 15 minutes, switching every week (src/meeting.js; 15 December 2026 was a Teams week, so 22 December is room 351).
- Teams week: everyone in the office stands in front of Xin's and Ashley's desks (past the processing table) facing the TV: two rows there, then by the round table, then a back row (16 spots, TV_GATHER_SPOTS in src/room.js). Nobody stands down by the TV. The TV shows the Teams call with whoever is working from home, with sound bars on whoever's talking, and speech bubbles go between people in the room.
- Room 351 week: the office empties and the TV says "MEETING IN ROOM 351".
- A banner at the top says which meeting is on, and so does the clock. Settings → Testing can preview both.

## Statuses
Food break, break, coffee break, working, working from home, out of office, working at the computer workstation, working at the AD Workstation, on a mission, bathroom break, chatting, on my phone, pondering, at the round table, philosophizing life. Watering plants isn't a status, you just click a plant.
- Where they put you: working, phone, pondering and food at your desk; coffee break at the counter; the workstation, AD Workstation, round table and window at those places.
- 📱 On my phone: you sit still, hands off the keyboard, with a phone over your head.
- 🤔 Pondering: you sit still with a thought cloud, dots filling in . .. ...
- Everyone in the room has a little picture over their head for their status, bobbing (overhead and iconTexture in src/scenes/OfficeScene.js): 🍜 a bowl on a placemat with steam, ☕ a steaming mug, 🖥️ a computer, 🖱️ a golden key, 📱 a phone, 🤔 and 🪟 a thought cloud. None for chatting (they have bubbles), working (they're typing), anyone in a queue, during the Tuesday meeting, or while watering or making coffee. On the phone, pondering or philosophizing they stop typing.

### Chatting
- Picking 💬 Chatting asks who with: 👥 Everyone, or anyone in the game. The 💬 Chat button on someone's card does the same.
- Everyone: you sit at the round table and everyone in the office stops to join, one chat with bubbles going around.
- Someone away (working from home, out): you chat online from your desk, and they keep doing their thing ("Chatting with … (online)").
- Someone in the office: you walk over and stand next to them, facing them. They stop what they're doing (no typing or eating, no icon, their door opens; if they're standing they turn to face you), and you take turns talking, each bubble over the speaker's head. Their own status waits and comes back when the chat ends. Cards and the friends list say "Chatting with (name)".
- Chats end on their own after 5 minutes (CHAT_MINUTES in src/state.js): you go back to 💻 Working with a toast and they go back to what they were doing.
- Demo teammates who pick chatting only chat for the first 5 minutes of the hour, then work. Two or more get together at the round table. One alone walks over to someone out in the open (soloChat in src/state.js): someone in the office, not eating, not behind a shut door, not already chatting or at the round table, one pick per hour. That person stops, faces them, and both cards say "Chatting with (them)". Afterwards they go back, still keeping their spot (like at the coffee machine).

### Plants
- Three plants: the alocasia beside Xin's desk, the cactus on the small window, and a spider plant (arching striped leaves, white pot) on the round table.
- Click one (it highlights blue) for its card: watered today and by who, a 💧 Water it button (once a day each, anyone can), and "See who watered the (plant) this past week".
- You need the watering can first: a green can under the small window. Click it to pick it up (it shows in your hand, one person at a time). Put it back with 🪣 Put the can back on any plant card, or by clicking its spot (faint outline while it's out).
- Watering takes 1 second (WATERING_MS in src/main.js): you stand by the plant, the can tips, water pours, a bar fills. If you open another plant's card meanwhile it says "Still watering…" and updates when done. If you can't water, the button says why (TC closed, not in the office, still watering).
- Plants die without water, counted in work days (PLANT_CARE in src/state.js): alocasia thirsty after 2, wilting after 3, dead after 5; spider plant 3 / 5 / 8; cactus 7 / 12 / 20. On the map they go yellow, then brown and droopy, then slumped. Watering a thirsty or wilting one brings it back. A dead one costs 30 bread to replace (REPLANT_COST). Demo teammates have made-up waterings on past weekdays (never today), and those count.
- Testing: ⏭️ Skip to the next work day dries them out a day at a time. Each watering remembers its game day, so you can water again on each new day. It only moves the farm and plant day, not the clock, so it also opens the office: demos come in even after 5 PM (turns on "Keep them in the office after hours" and "Show demo teammates"), and you get checked in and set to Working if you were out.

### Coffee
- Click the counter, then Get coffee (or Make a coffee if you're already there) to open the mini game. Your character stands at the machine while you make it.
- Pick an espresso, americano or latte and make it step by step against a 12-second clock (late: −1 star). Every judged step has a small green zone that moves each time, and the meters speed up.
- Grind: hold and let go in the green. Tamp: press when the needle's in the green, twice. Shot: start and stop in the green. Then serve (espresso), pour hot water and let go in the green (americano), or steam the milk, let go in the green and pour (latte). A cup fills on the left as you go.
- 3 stars only if every step is in the green. Shows your time, best time and coffee count at the end.
- Timings and zone sizes: the T table and ZONE / NEAR at the top of src/ui/coffee.js.

## The work day
- You check in the first time you open the game each day ("✅ You've checked in today · 9:02 AM") and become 💻 Working. Until then you're out of office. If the page stays open past midnight you get checked in for the new day.
- Leave whenever (👋 Leave for the day in the profile menu, or any away status; 💼 Back to work brings you back). Otherwise you're out at 5 PM with a toast. Setting a status after 5 means you're staying late.
- First in: whoever checks in first that day gets confetti over the whole screen and "🥇 You're the first one in today!", and their card says "🥇 First one in today". Demos arrive at made-up times between 7:00 and 9:30 on weekdays, so you have to be early. Settings → Testing → 🎉 Test the first-in confetti shows it without counting (src/ui/confetti.js; checkIn / arrivalsToday in src/state.js).
- 🏆 Rankings (beside 👥 Friends) opens a side panel with three tabs: 🏆 Check-ins (days checked in), 🥇 First in (days first in), 💧 Plant care (waterings this past week). Most first, ties by name, top three get 🥇 🥈 🥉, the rest their number. Demos have made-up totals.
- TC is closed on weekends and holidays (src/holidays.js: New Year's Day, MLK Day, Memorial Day, Juneteenth, Independence Day, Labor Day, Thanksgiving and the day after, Christmas Eve, Christmas Day, New Year's Eve; a fixed date on Saturday moves to Friday, on Sunday to Monday). On a closed day nothing runs: no growing or drying out, no thirsty plants, demos stay home, no check-in, no confetti, no Tuesday meeting, you're out of office, and watering and compost are greyed out. The clock says "🔒 TC closed (Christmas Day)" and a toast explains it once. Holidays only count from 1 December 2026, so day numbers in old saves stay the same. Settings → Testing → "Keep the office open after hours, weekends and holidays" turns all this off.

## Farm
- Money is **bread**, not coins. Bread is private, you only see your own (no bread leaderboard). The friends list is alphabetical.
- You start with exactly enough bread for the cheapest crop in season.
- Farm screen: action bar on top, your avatar top right, player list on the right, and a 2x3 grid of 6 lands. Only the farm starts unlocked; the other 5 show a lock and cost bread.
- The 6 lands: farm (crops by the real season), fish pond, ranch (cow, chicken, duck...), natural resources (mine etc.), and 2 wildcards. When you unlock a wildcard you pick any extra pack for it (built-in: Supermarket, Coffee Shop, Alien Research Center; custom packs too).
- Opening a land shows its plot view: raised beds of soil (furrows, clods, straw paths), a toolbar on top, player list on the right. Toolbar: ⬅️ Back, 🛒 Seeds, one "… all" button per kind of care (💧 Water all, Compost all · N 🍞, ...), ✨ Spells, ❓ How it works, and whose land it is.
- You pick where things go: choose something in 🛒, the free spots glow, click one (asks yes / no first; Esc or leaving cancels). Clicking an empty spot first opens the catalog for that spot.
- The seed catalog only shows what's in season (the sandbox shows everything), with tabs 🥕 Vegetables | 🍓 Fruits | 🌷 Flowers (the pack's "categories"), cheapest first, and it remembers your last tab. Each row: picture, name, season icon, a few words, "Ready in 4 days · Sells for 22 🍞 · Profit +7 🍞". Multi-harvest crops show the total ("Sells for 140 🍞 (5 harvests)"); things that keep producing say "Sells for 4 🍞 every day". The button says "Buy · 15 🍞", then the free spots light up and a toast asks you to pick one.
- Care: water every plant every work day (free; something just planted needs water right away; skip it and it dies). Compost is optional, 3 🍞 per plant: for 3 work days the soil looks dark and rich and it sells for 25% more (harvest, steal and catalog prices show the boosted price). The toolbar has "Water all" and "Compost all · N 🍞" (N = 3 × plants that can take it right now); clicking a plant shows plain "Water" and "Compost" for just that one. No "do all chores" button, and no 🧺 counts on the farm screen.
- Something only grows on a work day when all its chores are done. Each toolbar care button does it for everything that needs it: a toast says what was done, what it cost and what grew, and a green ✓ with sparkles floats up. If nothing needs it, it's greyed out.
- Prices: garden crops are like Stardew Valley at about half the gold and half the days.
- Wisconsin winter crops: windowsill microgreens (8 → 14, 1 day), cold-frame spinach, winter radish, garlic, winter kale, Brussels sprouts and a shiitake log in the basement. Fall adds cranberries (Wisconsin's state fruit) and the giant pumpkin.
- Flowers: tulips and peonies (spring), zinnias (summer, a bunch every 2 days), potted mums (fall), poinsettia and amaryllis (winter, indoors).
- Fruits: strawberries (spring), raspberry canes, blueberry bush, watermelon and a Door County cherry tree (summer), cranberry bog and a Honeycrisp apple tree (fall), a potted Meyer lemon (winter, indoors). Most fruit keeps producing after the first harvest.
- Economy: a long game, not a hard one. Unlocking every land takes a few months of steady play. The garden makes about 1.5 to 2.5 bread per work day per spot (longer crops pay a bit more per day, for fewer clicks); other lands about 3 to 8 per spot. Crops that keep producing (tomatoes, berries, fruit trees, kale, zinnias, shiitake) give a set number of harvests ("times", usually 5), then free their spot. Animals, ore veins and shop counters keep going, slowly (2 to 5 weeks to pay for themselves). Examples: microgreens 8 → 11 in 2 days, carrot 15 → 22 in 4, giant pumpkin 60 → 90 in 12, cherry tree 90 → 5 × 28 after 10 days, hen 40 → 4 eggs a day, cow 150 → 12 milk every 2 days.
- Stealing: on a friend's land, click something ready to steal it (you get its price, they lose it). One steal per person per work week, so you can take one thing from everyone. A 🛡️ Shield (used to be called Lucky Charm) blocks the next steal or spell; a blocked try still counts. Their farm log says someone stole it, never who. On someone's land the visiting banner is at the bottom so it doesn't cover the toolbar, with ← My farm and 🏢 Office buttons.
- Chores sometimes drop anonymous sabotage spells, limited by a daily cap and shields.
- Personal farms only.
- Packs can add farm items and cubicle decorations. Format is in docs/PACKS.md.
- Buying anything (farm items, lands, decorations) asks yes / no first.
- Settings → Testing → Sandbox: unlimited bread, all six lands unlocked (wildcards become the Supermarket and the Coffee Shop), one of everything fully grown, any crop in any season, 3 of each spell. Turning it off puts your real bread, farm, spells and cubicle back exactly.
- Fonts: Nunito for words and numbers (easy to read, numbers line up); the pixel font Pixelify Sans only for big headings.
