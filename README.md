# tc439

A cozy pixel office game for Room 439 Technical Computing. See who's in, set your status, decorate your desk, and grow your own farm.

## What's in it

### Getting in
- Everyone gets their own invite code. The code sets your name, so nobody can pretend to be someone else.
- Make a code with `node scripts/make-invite.mjs "Name"` (see [src/invites.js](src/invites.js)).

### Your character
- Pick your hair (length, curls, style), eyes, skin colour, clothes, pants, shoes, dress and accessories.
- There's a pixel pencil if you want to fix single pixels.

### Your cubicle
- Pick a desk in Room 439. It's yours for good, only an admin can move you.
- Your cubicle starts empty. You get 2 free picks, then things cost bread. It always asks before you buy.
- Drag things around whenever, put them away, or paint your own (a Van Gogh, a photo, a mug from home).

### The office
- Room 439 laid out like the real one: the computer workstation, the AD Workstation, the coffee counter, the round table, everyone's cubicles, the TV, the whiteboard and a clock that keeps real time.
- Click someone's cubicle to see it from their chair. Click yours to decorate it.
- Click the TV for the weather, the whiteboard to draw on it (it wipes at midnight), and the clock to see it up close.
- Click someone for their card: name, role, status and a button to their farm.

### Statuses
- Hit **Set status**: working, food break, break, coffee break, working from home, out of office, computer workstation, AD Workstation, on a mission, bathroom break, chatting, on my phone, pondering, round table and philosophizing life.
- Your character moves to match.
- Some places have a limit: the computer workstation (6), the AD Workstation (1), the coffee machine (3), the round table (4) and the small window (1). Click one to see who's there and who's in line.
- When it's full you join the queue and keep doing what you're doing. When it's your turn you get a "Go?" box: Never mind or Go. You can be in more than one queue.
- Chatting asks who with. If they're in the office you walk over and they stop to talk. If they're away you chat online from your desk. Chats end after 5 minutes.

### The work day
- You check in the first time you open the game each day. First one in gets confetti.
- Leave with 👋 Leave for the day, or you're out at 5 PM. Set a status after 5 to stay late.
- TC is closed on weekends and holidays, so nothing happens then.
- 🏆 Rankings: days checked in, days first in, and plant waterings this week. Top 3 get 🥇 🥈 🥉.

### Tuesday meeting
- Every Tuesday at 8:45 AM, 15 minutes, switching every week.
- Teams week: everyone gathers by the TV, which shows whoever is working from home.
- Other weeks: everyone's in room 351 and the TV says so.

### Plants and coffee
- Grab the watering can from under the small window, then click a plant to water it. Each plant once a day.
- Forget them and they go thirsty, then wilt, then die. A dead one costs bread to replace.
- Click the coffee counter, then make an espresso, americano or latte in a quick mini game.

### The farm
- Six lands: a farm, a fish pond, a ranch, natural resources and two wildcards (supermarket, coffee shop or alien lab). Only the farm starts unlocked.
- Buy seeds in 🛒, then click a glowing spot to plant.
- Water every work day. Compost is optional, costs 3 🍞 and makes the plant sell for 25% more.
- Crops follow the real season, even Wisconsin winter (microgreens, kale, Brussels sprouts, a shiitake log).
- It's a long game: unlocking everything takes a few months.
- Visit a friend's farm and steal one ready thing a week, unless they have a 🛡️ Shield. Chores sometimes drop sabotage spells too.
- Bread is private. You only see your own.
- Want to try everything? Settings → Testing → Sandbox gives you unlimited bread and every land grown. Turn it off and your real farm comes back.

## Make your own pack

Packs add new farm stuff and desk decorations. They're just JSON, with the pixel art typed out as text. See **[docs/PACKS.md](docs/PACKS.md)**.

## Run it locally

You need [Node.js](https://nodejs.org) 20 or newer.

```sh
npm install
npm run dev      # then open http://localhost:5173
npm run build    # builds to dist/
```

## Deploying

Every push to `main` builds the site and puts it on GitHub Pages (`.github/workflows/deploy.yml`).
First time only: in the repo, go to **Settings → Pages** and set **Source** to **GitHub Actions**.
The site is at `https://xychen5165.github.io/tc439/`.

## Where it's at

- Everything saves **in your own browser** for now, so everyone has their own copy. There are a few demo teammates so it doesn't feel empty. You can hide them in Settings.
- Invite codes are checked in the browser for now. **Next:** a shared database (Supabase) so everyone sees the same room and farms, and each code only works once.
- The TV weather comes from [Open-Meteo](https://open-meteo.com). The location is set in `src/weather.js`.

All the art is drawn in code in this repo. It's all original, nothing from other games.
