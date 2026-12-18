# Clocktower Grimoire (`random-role`)

A self-hosted, offline-capable **Blood on the Clocktower** companion web app built with React, TypeScript, Vite, and Tailwind CSS, deployed on Vercel.

**Live App:** https://random-role.vercel.app

Designed for in-person game nights from a single phone or tablet, the app replaces both the **physical role bag** (walk-around random role drawer with zero spoiler leaks) and the **physical Storyteller Grimoire** (circular Town Square, shrouds, ghost votes, reminder tokens, night order checklists, and silent night flash cards)—with zero reliance on external servers, APIs, or hosted artwork.

---

## Features

### 1. Complete Self-Contained Catalog (181 Characters)
All rules text, night order priorities, reminder tokens, setup modifiers, jinxes, and custom inline SVG emblems are bundled directly in the repository:
- **Base Game Editions:**
  - *Trouble Brewing* (22 core roles + 5 Travellers)
  - *Bad Moon Rising* (25 core roles + 5 Travellers)
  - *Sects & Violets* (25 core roles + 5 Travellers)
- **The Carousel (Experimental Expansion):** 66 experimental Townsfolk, Outsiders, Minions, and Demons + 3 Experimental Travellers
- **Storyteller Modifiers:** 14 Fabled and 11 Loric characters
- **Curated Scripts:** *Trouble Brewing*, *Bad Moon Rising*, *Sects & Violets*, *No Greater Joy* (Teensyville), *Laissez un Faire*, *Extension Cord*, *Hide & Seek*, and *Trouble with Violets*
- **Mix Editions & Custom Script Builder:** Combine any subset of editions into a shared session pool, roll a balanced 25-role script (`13T / 4O / 4M / 4D`), save favorite custom scripts locally across sessions, or import/export standard BotC script JSON (including inline homebrew roles).

### 2. Setup & Bag Builder
- Official **5–15 player** role distribution table with automatic **Teensyville** (5–6 player) detection
- **Auto-Build Balanced Bag:** Applies standard setup modifiers (*Baron*, *Fang Gu*, *Vigormortis*, *Godfather*, *Huntsman* + *Damsel*, *Choirboy* + *King*, *Sentinel*, etc.) and radical Carousel templates (*Atheist*, *Legion*, *Lil' Monsta*, *Kazali*, *Summoner*, *Lord of Typhon*)
- **Multiset Bag Counts:** Supports multi-copy characters (*Village Idiot*, *Legion*, *Riot*) and unrestricted Storyteller overrides
- **Secret Identity Handling:**
  - *Drunk* & *Lunatic*: Swap in a fake Townsfolk/Demon token during role draw while the Grimoire records both true and perceived identities
  - *Marionette*: Deals an extra non-bluff Good token into the bag, then prompts the Storyteller on Night 1 to assign one of the Demon's Good neighbors (or any seat via the Seat Inspector)
- Automatic selection and manual editing of **3 Demon Bluffs** (never colliding with in-play or Marionette tokens)

### 3. Zero-Spoiler Pass-Around Role Draw
- Walk a single device clockwise around the circle
- Neutral privacy interstitial (*"Pass the device to [Player]"*) with optional inline player name entry and zero bag telemetry
- Cryptographically unbiased Fisher-Yates shuffle (`crypto.getRandomValues`)
- Private reveal medallion showing the player's perceived role, team, alignment, and full ability text
- Mandatory **GM Unlock Gate** after the final player finishes (1.5-second press-and-hold radial button or optional 4-digit Storyteller PIN)

### 4. Classic Storyteller Grimoire
- **Circular Town Square:** Responsive clockwise seating layout supporting up to 20 seats (15 base + late-joining Travellers), alive/dead shrouds, ghost vote candles, orbiting reminder chips, and center phase/vote telemetry
- **Seat Inspector:** Toggle Dead/Alive, toggle Ghost Vote, attach/remove in-play/generic/custom reminder tokens, swap characters mid-game (Imp star-pass, Pit-Hag, Barber, Fang Gu), set perceived role, flip alignment, swap seat positions, rename players, exile Travellers, and keep private GM notes
- **Night Order Drawer:** Official First Night and Other Nights order (auto-synced to night number), In-Play vs. Full Script toggle, multi-seat bindings, Teensyville evil-info suppression (unless *Toymaker* is active), Dead/Poisoned/Drunk/Marionette warnings, step checkmarks, and one-tap Flash Card launches
- **Silent Night Flash Cards:** Full-screen high-contrast cards (*These are your Minions*, *This is the Demon*, *These characters are not in play*, *This character selected you*, *You are...*, *This player is...*, *Make your choice*, plus custom text + token cards)
- **Day Nominations & Vote Counter:** Tracks nominators, nominees, voters, automatic majority (`ceil(alive / 2)`), tie-breaking, *On the Block* indicator, ghost vote spending, and one-tap Execution
- **Spoiler-Free Player Script Sheet:** Hand the device to players to read the script and active jinxes; returning to the Grimoire requires passing through the **GM Unlock Gate**
- **Durability & Backups:** Automatic `localStorage` persistence with schema sanitization, 30-step Undo history, session JSON export/import, and cold-start offline PWA caching (`vite-plugin-pwa`)

---

## Local Development

**Requirements:** Node.js 20+ and npm.

```bash
# Install dependencies
npm install

# Start local dev server
npm run dev

# Run full Vitest test suite (65 tests across 17 files, including wiki-rule, E2E UI, & 200+ game playtests)
npm test

# Type-check with TypeScript strict mode
npm run typecheck

# Build production + PWA bundle into dist/
npm run build

# Preview production build locally
npm run preview
```

---

## How to Run a Game Night

1. **Choose a Script or Edition Mix:** On the Home screen, pick a base edition, a curated Carousel script, check multiple editions under **Combine editions and expansions**, or build/import a custom script.
2. **Configure the Bag:** Set player count (5–15), optionally enter seating names and a 4-digit GM PIN, click **Auto-Build Balanced Bag** (or hand-pick roles with `+`/`-`), verify Demon Bluffs, and tap **Start Pass-Around Role Draw**.
3. **Walk the Circle:** Hand the device to each player in clockwise order. Each player taps to view their role privately and taps **I Remember My Role, Hide and Pass**.
4. **Unlock the Grimoire:** After the last player finishes, take the device back and hold the unlock button (or enter your PIN) to open the live Grimoire.
5. **Run Night & Day:** Use the bottom Storyteller dock for **Night Order**, **Flash Cards**, **Nominate**, **Travellers/Fabled/Loric**, and the locked **Script** sheet. Tap any seat on the ring to place shrouds, reminder tokens, or handle mid-game role changes.

---

## Script JSON Format

Import and export follow the standard Blood on the Clocktower script JSON array format:
- Accepts compact official IDs (`"pithag"`, `"alhadikhia"`), `snake_case` (`"pit_hag"`), or hyphenated names (`"Al-Hadikhia"`)
- Supports inline custom/homebrew character objects:

```json
[
  { "id": "_meta", "name": "House Script", "author": "Storyteller" },
  "washerwoman",
  "pithag",
  {
    "id": "clockguard",
    "name": "Clock Guard",
    "team": "townsfolk",
    "ability": "Each night, learn if the clock struck twelve.",
    "firstNightReminder": "Show yes or no.",
    "otherNightReminder": "Show yes or no.",
    "reminders": ["Twelve"]
  },
  "imp"
]
```

---

## Project Architecture

| Path | Responsibility |
| :--- | :--- |
| `src/types/botc.ts` | Core TypeScript domain models (`Character`, `ScriptDefinition`, `GameState`, `Seat`, etc.) and ID normalization |
| `src/data/` | Bundled official character rosters (`tb.ts`, `bmr.ts`, `snv.ts`, `carousel.ts`, `fabledLoric.ts`), `jinxes.ts`, `nightOrder.ts`, `scripts.ts`, and unified `catalog.ts` resolver |
| `src/engine/` | Pure game rules: `distribution.ts`, `bagBuilder.ts`, `nightOrder.ts`, `scriptIO.ts` |
| `src/state/` | Versioned `localStorage` persistence & sanitization (`storage.ts`), `gameReducer.ts` with 30-step Undo stack, and `GameContext.tsx` |
| `src/components/icons/` | Self-contained gothic inline SVG emblem renderer (`CharacterSigil.tsx`) |
| `src/components/ui/` | Shared Grimoire primitives (`TokenMedallion`, `HoldToUnlockButton`, `ModalSheet`) |
| `src/components/setup/` | `HomeScreen`, `CustomScriptBuilder`, `BagSetupScreen` |
| `src/components/draw/` | `RoleDrawFlow` (privacy cover, private reveal, GM Unlock Gate) |
| `src/components/grimoire/` | `GrimoireScreen`, `TownSquareRing`, `SeatInspectorSheet`, `NightOrderDrawer`, `FlashCardOverlay`, `NominationsDrawer`, `TravellersFabledModal`, `PlayerScriptSheet` |
| `docs/superpowers/` | Design specification and implementation plan |

### Local Storage Keys
- `botc_grimoire_session_v1` — Active session state (automatically sanitized on load)
- `botc_saved_scripts_v1` — Persistent library of custom and imported scripts

---

## Deployment (Vercel)

The repository is configured for zero-config static deployment on Vercel:
- **Framework Preset:** Vite
- **Build Command:** `npm run build` (`tsc --noEmit && vite build`)
- **Output Directory:** `dist`
- **SPA Routing:** Configured in `vercel.json`
- **Offline PWA:** Configured in `vite.config.ts` via `vite-plugin-pwa` (emits `dist/manifest.webmanifest` and `dist/sw.js`)

Deploy manually anytime with:

```bash
vercel --prod
```

---

## Disclaimer

This is an independent, self-hosted companion tool built for in-person tabletop play. It uses original inline SVG iconography and contains no external runtime dependencies or copyrighted official artwork. *Blood on the Clocktower* is created by Steven Medway and The Pandemonium Institute.
