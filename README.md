# tc439

A cozy pixel office simulator for Room 439 Technical Computing. See who's in, set your status, and tend your own farm!

## What's in it

0. **Invitation code.** Everyone gets their own code to enter the game. The code sets your name, so nobody can pose as a teammate. Make codes with `node scripts/make-invite.mjs "Name"` (see [src/invites.js](src/invites.js)).
1. **Wardrobe.** Make your character: hair, clothes, skin colour, pants, shoes, dress and accessories. A pixel pencil lets you touch up single pixels.
2. **Cubicle.** Claim a desk in Room 439, then design your own cubicle space: things on the desk, on the wall, and on the floor.
3. **Office.** Room 439, laid out like the real one: a window with a small cactus, the computer desk, coffee counter, fridge, cabinet and door along the top; Parker's desk and three cubicles by the door; two workstation columns and a cubicle wall with a whiteboard on the left; the round table; the cabinet with a tall plant beside Xin's and Ashley's desks; the TV showing live weather; the hallway; three window cubicles; and a wall clock that keeps real time. Click any cubicle to visit it and see what that person is up to (click your own to edit it), and click the TV for the full weather.
   Every Tuesday at 8:50 AM, everyone in the office gathers around the round table for the team meeting, and the TV switches to a video call with whoever is working from home, with speech bubbles and sound bars showing who's talking.
4. **Farm.** Everyone has a farm space with six lands: a farm (crops follow the real season), a fish pond, a ranch, natural resources, and two wildcards (like a coffee shop or an alien research center). Only the farm starts unlocked; the rest cost bread. Each land has round buttons for its catalog, chores and spells. The player list ranks everyone by bread. Chores sometimes drop sabotage spells you can secretly cast on someone else's farm.

Statuses: working, food break, break, coffee break, working from home, out of office, resolving TC issues, secret mission, bathroom break, chatting, playing, and watering plants. Your character moves to match: at your desk, eating, at the coffee counter, at the workstation, at the round table, or by the plants.

## Make your own pack

Packs add new things to farm and new cubicle decorations. They're plain JSON, with pixel art written as text. See **[docs/PACKS.md](docs/PACKS.md)** for the full format and examples.

## Run it locally

You need [Node.js](https://nodejs.org) 20 or newer.

```sh
npm install
npm run dev      # open the printed http://localhost:5173 link
npm run build    # production build in dist/
```

## Deploying

Every push to `main` builds the site and publishes it to GitHub Pages using `.github/workflows/deploy.yml`.
One-time setup: in the repo, go to **Settings → Pages** and set **Source** to **GitHub Actions**.
The site will then be at `https://xychen5165.github.io/tc439/`.

## Status of this version

- Everything is saved **in your own browser** (localStorage). Each person sees their own copy, with a few demo teammates to show how it works. You can turn the demo teammates off in Settings.
- Invite codes are checked in the browser for now, which keeps casual visitors out. **Next:** a shared database (Supabase) so everyone sees the same room and farms, with invite codes checked by the server so each one can only be used once.
- The TV weather comes from [Open-Meteo](https://open-meteo.com) once a city is set in Settings.

All art is drawn in code in this repo. It's original and doesn't use assets from any other game.
