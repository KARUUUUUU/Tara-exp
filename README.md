# Tara!

A working front-end for the **Tara Prototype Design** Figma file: a mobile app for joining and hosting group trips around the Philippines.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # type-check + production build into dist/
```

On a phone-sized window it fills the screen. On desktop it sits in a 390px phone frame.

## Screens

| Route | Figma frame |
|---|---|
| `/login`, `/register` | Login, Register |
| `/` | Landing Page / Events Tab (+ Filter sheet) |
| `/events/:id` | Event Page |
| `/explore` | Explore Page – Map / Boracay / Prisma / Secret Beach / Cagban / Tambisaan |
| `/places/:id` | Discover Page |
| `/host` (and `/host?place=…` from a place) | Hosting Page, Hosting Page (Navigation Bar) |
| `/users/:id` | Profile Page |
| `/profile` | your own profile (joined/hosted events, log out) |
| `/messages`, `/messages/:id` | *not in Figma*: a simple local inbox |

The centre **!** button in the bottom nav opens the Hosting form.

## Desktop layout

One codebase serves both. At 1024px and wider (`useDesktop()` in `src/components/ui.tsx`, matching Tailwind's `lg`) the app switches to a desktop layout:

- A top nav bar (Events, Explore, Messages, Host an event, profile) replaces the bottom tab bar.
- **Events** gets a filter sidebar that applies as you change it, next to a card grid.
- **Event and Place pages** get a photo gallery plus a sticky booking panel with Join or Host.
- **Explore** shows a list of places next to a full-height map.
- **Messages** shows the inbox and the chat side by side.
- **Login and Register** become a split screen with a photo panel.

The screens were designed at phone scale, so on desktop the content is scaled up with CSS `zoom` (`.desk-zoom`, driven by `--z` in `src/index.css`). Bars that aren't zoomed use `calc(1024px * var(--z))` so they line up with the content. Between 640px and 1023px the phone "device" frame is still shown.

## How it's built

- React 19 + TypeScript + Vite + Tailwind CSS v4 + React Router
- `src/index.css`: design tokens taken from the Figma file (brand yellow `#EBB923`, cream `#F5F3E5`, greys, fonts)
- `src/data.ts`: seed events, places and people
- `src/store.tsx`: accounts and activity (join, interested, follow, buddy requests, hosted events), saved to **localStorage**. This is the only file to replace when a real backend arrives.
- `src/components/`: shared UI (phone shell, bottom nav, search bar, carousel, calendar, icons)
- `src/pages/`: one file per screen group
- `public/img/`: images exported from the Figma file and resized for the web

## Notes

- **No backend yet.** Accounts and passwords live in the browser's localStorage, so this is for demos only.
- **Placeholder content.** The Boracay Trip, Hotel in Malay, the five Explore places and James's profile use the real Figma content. The details of the other four events (prices, highlights, inclusions) and the place descriptions are placeholder copy. Event dates were moved to July 2027 so they're upcoming.
- **No real map yet.** The map is the static Boracay image from Figma, with draggable pins. Swap in Leaflet or Google Maps when you need a real one.
- **Windows Application Control.** Some Windows PCs block rolldown's native `.node` binary. On those machines, run `npm run setup:win` once after `npm install`. It installs `@rolldown/binding-wasm32-wasi` without saving it to the project, and Vite falls back to it automatically. Other machines, including Vercel, don't need it.
- **Deploying.** `vercel.json` sends every route to `index.html`, so refreshing a page such as `/events/boracay-trip` works.
