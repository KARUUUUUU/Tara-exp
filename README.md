# Tara!

A working front-end for the **Tara Prototype Design** Figma file: a mobile app for joining and hosting group trips around the Philippines.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # type-check + production build into dist/
```

## Firebase setup (one time)

The app uses **Firebase Auth** (email/password) and **Cloud Firestore**. The free Spark plan is enough.

**→ Follow [FIREBASE_SETUP.md](FIREBASE_SETUP.md)**: a click-by-click guide covering the project, sign-in, the database, security rules, `.env.local` and Vercel, plus troubleshooting.

In short: create a Firebase project with a Web app, enable Email/Password sign-in, create a Firestore database, publish `firestore.rules`, and put the web app's config in `.env.local` (copied from `.env.example`) and in Vercel's environment variables.

To develop without touching the real project: `npx firebase-tools emulators:start --project demo-tara` (needs Java).

### Data model

| Path | What | Who can read / write |
|---|---|---|
| `users/{uid}` | public profile (name, handle, bio, avatar as a 256px photo ≤40 KB inline) | any signed-in user / owner |
| `users/{uid}/private/account` | email, phone, birthday, gender | owner only |
| `events/{id}` | events hosted by users (photos inline, ≤110 KB each) | any signed-in user / host |
| `joins/{eventId}_{uid}` | who joined which event | any signed-in user / that user |
| `interests/{eventId}_{uid}` | who marked which event as interested (the star) | any signed-in user / that user |
| `follows/{from}_{to}` | who follows whom; drives follower counts | any signed-in user / the follower |
| `buddyRequests/{from}_{to}` | travel buddy requests: `pending`, then `accepted`; drives Travel Buddies counts | pending: the two people only; accepted: any signed-in user. Only the receiver can accept; either person can delete (cancel, decline, or un-buddy) |
| `chats/{a}__{b}` + `/messages` | two-person chats, live | members only |

The rules in `firestore.rules` enforce this. The seed events, places and demo people in `src/data.ts` aren't stored in Firestore; the app merges them with live data.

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
| `/messages`, `/messages/:id` | *not in Figma*: inbox and chat, live via Firestore |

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
- `src/firebase.ts`: Firebase app, Auth and Firestore (with an offline cache)
- `src/store.tsx`: sign-in and app state (join, star, follow, buddy requests, hosted events), synced live from Firestore and exposed through `useStore()`
- `src/chat.ts`: Firestore-backed conversations for the Messages screens
- `src/components/`: shared UI (phone shell, bottom nav, search bar, carousel, calendar, icons)
- `src/pages/`: one file per screen group
- `public/img/`: images exported from the Figma file and resized for the web

## Notes

- **Demo people aren't accounts.** Luna, James and the others from `src/data.ts` can't sign in; messaging them gets a canned reply that isn't saved. Messages between real accounts are live.
- **Placeholder content.** The Boracay Trip, Hotel in Malay, the five Explore places and James's profile use the real Figma content. The details of the other four events (prices, highlights, inclusions) and the place descriptions are placeholder copy. Event dates were moved to July 2027 so they're upcoming.
- **Maps** are real 3D maps (tilt, terrain, 3D buildings) drawn by [MapLibre](https://maplibre.org) with free [OpenFreeMap](https://openfreemap.org) tiles and AWS terrain data, no API key. Place search uses [Photon](https://photon.komoot.io) (landmarks, buildings, businesses, towns), with OpenStreetMap's Nominatim as backup and for pin addresses. Both are free shared servers with fair-use limits (Nominatim: one request a second), so they're fine for a prototype; move to a paid provider (MapTiler, Mapbox, Stadia) before real traffic. The map code is in `src/components/Map.tsx` and loads only on pages with a map.
- **Windows Application Control.** Some Windows PCs block rolldown's native `.node` binary. On those machines, run `npm run setup:win` once after `npm install`. It installs `@rolldown/binding-wasm32-wasi` without saving it to the project, and Vite falls back to it automatically. Other machines, including Vercel, don't need it.
- **Deploying.** `vercel.json` sends every route to `index.html`, so refreshing a page such as `/events/boracay-trip` works.
