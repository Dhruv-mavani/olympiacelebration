# Olympia Celebration

Sample website for a private party room in Pandesara, Surat. Plain HTML, CSS and JavaScript with no build step.

| File | What to edit |
|---|---|
| `data.js` | Phone, links, packages, occasions and sign colours, add-ons, photos |
| `i18n.js` | All text in English, Hinglish and Gujarati |
| `index.html`, `styles.css`, `app.js` | Layout, design, behaviour |
| `index.html` (reviews section) | Google review cards. Add only real reviews, and update the count in `i18n.js` and the facts list |
| `images/` | Photos. Overwrite a file with the same name to swap it |
| `BUSINESS-INFO.md` | Collected details, sources and open questions |

Wacko Studios branding (header, hero, ribbon, booking, studio card, footer) is in `index.html` and the "Wacko Studios branding" block of `styles.css`. Logos in `images/wacko-*.svg` come from wackostudios.in.

Design: "your name in neon". The visitor's name and occasion light up on the opening sign and carry into the booking message. Further down, scrolling walks through the room: each corner opens through an arch-shaped doorway (photos and captions are in the `walk` section of `index.html`).

Prices also appear in `index.html` (fallback text and meta description) and `hero_hint` in `i18n.js`, so update those too.

**Run locally:** `python3 -m http.server 4173`, then open http://localhost:4173

**Deploy:** `vercel deploy --prod`

Before launch: confirm the details in `BUSINESS-INFO.md`, replace the placeholder photos, and remove the `noindex` tag in `index.html`.
