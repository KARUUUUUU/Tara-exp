# Tara: Desktop version import (Figma plugin)

This plugin adds the desktop design to the Tara Figma file. It does two things:

1. **Renames the pages.** "Prototype" becomes **Mobile version** and "Page 2" becomes **Desktop version**.
2. **Builds 17 desktop screens (1440px wide) on Desktop version** as editable layers: frames, text, vector icons and image fills. It doesn't use screenshots. The screens are laid out in rows:
   - Login and Register
   - Events, Events (filtered), the Event page and a Place page
   - The Explore map and each selected place
   - Hosting, Messages, Chat and the two profile pages

**Prototype links** are added too, so the desktop frames work in Present mode starting from Login:

- Every link: the top nav, event cards, avatars and Host an event.
- Back buttons, using Figma's Back action.
- Log in, Sign up and Log out.
- Map pins and the place list on Explore, and the place card's close button.
- The group-size filter, and Host on a place page.

Each clickable layer is named after where it goes, for example "→ Event Page (a)".

The plugin doesn't touch the Mobile version or Components pages. You can run it again: it replaces only the frames it created on the previous run.

## Run it (Figma desktop app)

1. Open the **Tara Prototype Design** file in the Figma **desktop app**. Development plugins don't run in the browser.
2. Go to **Menu → Plugins → Development → Import plugin from manifest…** and pick `figma-plugin/manifest.json` in this folder.
3. Go to **Menu → Plugins → Development → Tara: Desktop version import**.
4. Wait about 10–30 seconds. A toast says "Done: 17 desktop screens…" and the view jumps to the new frames.

Fonts: the plugin uses **Helvetica Neue** to match the mobile frames. If Helvetica Neue isn't installed on your computer, it uses **Roboto** instead, and the final toast tells you.

## Regenerate after changing the app

The screens are captured from the running app, so they always match the code.

```sh
npm run dev                         # in the tara folder, keep it running
node figma-plugin/tools/capture.mjs # rewrites figma-plugin/ui.html
```

Then run the plugin in Figma again.

`tools/capture.mjs` drives headless Chrome at 1440×900 and signs up a demo user, "Juan Dela Cruz". It visits each screen and runs `tools/extract.js`, which reads the rendered layout (boxes, colours, borders, radii, shadows, gradients, text, icons and images). The result is embedded in `ui.html` for the plugin.
