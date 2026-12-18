# Blood on the Clocktower — Self-Hosted Grimoire & Role Drawer Design

**Date:** 2026-12-17
**Status:** Draft (Pending User Approval)
**Target Platform:** Static TypeScript Web App deployed on Vercel

---

## 1. Intent & Why

The user and their playgroup want their own fully self-contained, self-hosted *Blood on the Clocktower* companion app deployed on Vercel so they can continue running in-person games using everything they already know and own—with zero reliance on The Pandemonium Institute's servers, official app, or external hosted assets.

At the table, the app replaces two physical artifacts:
1. **The Role Bag:** The Storyteller (GM) configures a session from any official edition or expansion, then walks a single phone or tablet around the circle so each player taps a button to privately draw their random role from the session pool.
2. **The Physical Grimoire:** Once every player has drawn, the app transitions (behind a GM unlock gate) into an authentic Storyteller Grimoire interface mirroring the classic physical and digital Grimoire workflow—circular seating layout, alive/dead shrouds, ghost votes, reminder tokens, Demon bluffs, night order checklists, and silent night flash cards.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- **Complete Self-Containment:** All character definitions, abilities, setup rules, night orders, reminder tokens, jinxes, and SVG icons are bundled directly in the TypeScript codebase. Zero external runtime APIs or hotlinked images.
- **All Available Editions & Expansions Included:** Full support for the 3 base editions (*Trouble Brewing*, *Bad Moon Rising*, *Sects & Violets*), **The Carousel** (all official experimental Townsfolk, Outsiders, Minions, and Demons), all official **Travellers**, **Fabled**, and **Loric** characters, plus curated expansion scripts and free-mix custom script building (including BotC-format JSON script import/export).
- **Zero-Spoiler Pass-Around Role Draw:** Walk a single device around the circle without leaking roles to the previous or next player, accurately handling hidden-identity roles (e.g., *Drunk* draws a fake Townsfolk token; *Lunatic* draws a fake Demon token; *Marionette* draws a Good token while the Grimoire marks them as the Marionette).
- **Authentic Classic Grimoire Ergonomics:** Fast, tactile, one-handed or two-handed operation on phones, tablets, and desktops for every standard Storyteller action during Night and Day phases.
- **Session Durability:** Automatic `localStorage` persistence on every state change so an accidental refresh, tab switch, or phone screen lock mid-game never loses the Grimoire.
- **One-Click Vercel Deployment:** Standard static Vite build with SPA routing (`vercel.json`) and clean TypeScript compilation.

### Non-Goals
- **Online / Multi-Device Networking:** No backend, no WebSockets, no user accounts, no remote player lobbies. This is built specifically for in-person games run from the Storyteller's device.
- **Automated Rule Enforcement Engine:** Like the physical Grimoire, the Storyteller is the ultimate arbiter. The app tracks state, suggests setup counts, surfaces night order steps, and highlights jinxes/modifiers, but never blocks the GM from making manual overrides (e.g., arbitrary role swaps, custom reminder tokens, atypical outsider counts, Atheist/Amnesiac rulings).
- **Official Copyrighted Artwork Redistribution:** Do not scrape or bundle copyrighted official illustration PNGs. Use crisp, original, self-contained gothic SVG iconography styled by character team and theme.

### Anti-Goals (What Would Make This Fail)
- **Accidental Spoiler Leaks:** Transitioning straight from the last player's role draw into the open Grimoire without a privacy gate, or showing the remaining bag contents during pass-around.
- **Cluttered / Unusable Mobile Grimoire:** Tiny un-tappable seat tokens or cramped drag-only canvas interactions that break on a phone screen held in a dimly lit room.
- **Stiff Rule Locks:** Preventing the GM from fixing a mistake, swapping a dead Demon via Imp star-pass, changing a player's alignment, or running an unconventional custom bag.

---

## 3. Constraints

- **Stack:** TypeScript, React, Vite, Tailwind CSS — pure static client-side SPA deployed on Vercel.
- **Offline Tolerance (PWA):** True cold-start offline support via Service Worker precaching (`vite-plugin-pwa`) and a Web App Manifest so the app can be installed to a phone/tablet Home Screen and survives iOS Safari tab suspension/reloads between nights without internet access *(builder/architect call)*.
- **Viewport Range:** Must work cleanly from compact mobile phones (`375px` width, used while walking around the circle) up through tablets (`768px–1024px`, ideal Storyteller Grimoire device) and desktop monitors.
- **Low-Light Readability:** In-person Night phases happen in dim rooms. High-contrast dark gothic surfaces ("Grimoire velvet" + legible warm ivory text) prevent blinding glare when showing info cards to players at night.

---

## 4. Approaches Considered

| Approach | Summary | Tradeoffs | Decision |
| :--- | :--- | :--- | :--- |
| **1. Vite + React + TypeScript + Tailwind (Static SPA, Structured Ring Grimoire)** | Pure client-side SPA deployed as static assets on Vercel. Responsive CSS/SVG circular seat ring with tap-to-edit drawers for tokens, shrouds, and reminders. | Best touch ergonomics on phones and tablets; zero backend maintenance; instant load & offline resilience. No server-side multi-device sync out of the box. | **Selected by user** |
| **2. Next.js (App Router) + TypeScript + Tailwind** | Fullstack-ready Next.js deployment on Vercel with client-side game state. | Easy future path to QR-shared Player Script pages or cloud storage, but unnecessary framework overhead for a self-contained single-device tool. | Not selected |
| **3. Vite + React + Freeform Pan/Zoom Felt Canvas** | HTML5 Canvas / freeform drag-anywhere board mimicking the physical felt box literally. | Closest to physical felt on a large iPad, but fiddly to operate one-handed on a phone while walking around a circle. | Not selected |

---

## 5. Product & Functional Design

### 5.1 Complete Character & Expansion Catalog

All characters are stored in structured, strongly typed TypeScript modules under `src/data/` with a unified `Character` schema:
- `id`: canonical compact lowercase ID matching official BotC Script Tool / Clocktower Online format (e.g. `"washerwoman"`, `"pithag"`, `"alhadikhia"`). Script JSON import normalizes both compact (`"pithag"`) and snake_case/hyphenated (`"pit_hag"`, `"pit-hag"`) IDs; export emits standard compact IDs *(builder/architect call)*.
- `name`: display name
- `team`: `'townsfolk' | 'outsider' | 'minion' | 'demon' | 'traveller' | 'fabled' | 'loric'`
- `edition`: `'tb' | 'bmr' | 'snv' | 'carousel' | 'fabled' | 'loric'`
- `ability`: concise official ability rules text
- `firstNight`: numeric priority (`0` if does not wake Night 1) + `firstNightReminder` text
- `otherNight`: numeric priority (`0` if does not wake Other Nights) + `otherNightReminder` text
- `reminders`: array of official reminder token labels (e.g., `["Poisoned"]`, `["Red Herring"]`, `["Townsfolk", "Wrong"]`)
- `remindersGlobal`: optional global reminders placed even when the character token isn't physically drawn (e.g., *Drunk*'s `"Is the Drunk"`, *Marionette*'s `"Is the Marionette"`, *Lil' Monsta*'s `"Is the Demon"`)
- `setup`: boolean flag indicating the character modifies bag setup (e.g., Baron, Godfather, Fang Gu, Vigormortis, Kazali, Lord of Typhon, Balloonist, Huntsman, Choirboy, Bounty Hunter, Village Idiot, Hermit, Legion, Riot, Atheist, Xaan, Sentinel) + human-readable `setupNote`
- `jinxes`: array of `{ withId: string; rule: string }` for notable character interactions shown automatically when both characters appear on the active script

#### Dataset Authoring & Verification Strategy *(builder/architect call)*
Because the app must have zero external runtime dependencies, the complete character catalog (~180 characters across Base, Carousel, Travellers, Fabled, and Loric, plus official pairwise jinxes and exact First Night / Other Nights order arrays) is authored directly into modular TypeScript files (`src/data/tb.ts`, `bmr.ts`, `snv.ts`, `carousel.ts`, `travellers.ts`, `fabled.ts`, `loric.ts`, `jinxes.ts`, `nightOrder.ts`) verified against official BotC rules, with automated Vitest integrity tests asserting complete ID uniqueness, valid jinx references, non-conflicting night order ranks, and exact base-edition character counts.

#### Included Content Packs
1. **Base Game — Trouble Brewing (TB):** All 22 core characters (13 Townsfolk, 4 Outsiders, 4 Minions, 1 Demon) + 5 TB Travellers (Scapegoat, Gunslinger, Beggar, Bureaucrat, Thief).
2. **Base Game — Bad Moon Rising (BMR):** All 25 core characters (13 Townsfolk, 4 Outsiders, 4 Minions, 4 Demons) + 5 BMR Travellers (Apprentice, Matron, Judge, Bishop, Voudon).
3. **Base Game — Sects & Violets (S&V):** All 25 core characters (13 Townsfolk, 4 Outsiders, 4 Minions, 4 Demons) + 5 S&V Travellers (Butcher, Bone Collector, Harlot, Barista, Deviant).
4. **The Carousel (Experimental Expansion):** All official experimental characters released across the Carousel roster:
   - Experimental Townsfolk (Acrobat, Alchemist, Alsaahir, Amnesiac, Atheist, Balloonist, Banshee, Bounty Hunter, Cannibal, Choirboy, Cult Leader, Engineer, Farmer, Fisherman, General, High Priestess, Huntsman, King, Knight, Lycanthrope, Magician, Nightwatchman, Noble, Pixie, Poppy Grower, Preacher, Princess, Shugenja, Steward, Village Idiot)
   - Experimental Outsiders (Damsel, Golem, Hatter, Heretic, Hermit, Ogre, Plague Doctor, Politician, Puzzlemaster, Snitch, Zealot)
   - Experimental Minions (Boffin, Boomdandy, Fearmonger, Goblin, Harpy, Marionette, Mezepheles, Organ Grinder, Psychopath, Summoner, Vizier, Widow, Wizard, Wraith, Xaan)
   - Experimental Demons (Al-Hadikhia, Kazali, Legion, Leviathan, Lil' Monsta, Lleech, Lord of Typhon, Ojo, Riot, Yaggababble)
   - Experimental Travellers (Gangster, Gnome, Cacklejack)
5. **Fabled & Loric Modifiers:**
   - All official Fabled (Angel, Buddhist, Deus ex Fiasco, Djinn, Doomsayer, Duchess, Ferryman, Fibbin, Fiddler, Hell's Librarian, Revolutionary, Sentinel, Spirit of Ivory, Toymaker)
   - All official Loric (Big Wig, Bootlegger, Gardener, God of Ug, Hindu, Knaves, Pope, Storm Catcher, Tor, Ventriloquist, Zenomancer)
6. **Curated Scripts & Free-Mix Mode:**
   - The 3 official Base Scripts: *Trouble Brewing*, *Bad Moon Rising*, *Sects & Violets*
   - Curated Carousel / Expansion Scripts (e.g., *No Greater Joy* for 5–6 player Teensyville, *Extension Cord*, *Hide & Seek*, *Laissez un Faire*, *Trouble with Violets*)
   - **All Editions / Expansion Mix Presets:** One-tap checkboxes to combine any subset of TB + BMR + S&V + Carousel as the active session pool (the union of checked editions). When the active pool exceeds 30 characters, the Player Reference Sheet defaults to searchable/filterable tabs and active Jinxes automatically scope to **In-Play Characters** so the UI never dumps dozens of irrelevant jinxes *(builder/architect call)*. Also includes a one-tap **"Roll Random 25-Role Script"** generator inside the Custom Script Builder for groups that prefer a standard 25-character script from mixed expansions.
   - **Custom Script Builder, Saved Scripts Library & JSON Import/Export:** Search/filter the entire catalog by team/edition to assemble custom scripts, save/rename/delete favorite scripts in a persistent local **Saved Scripts Library** across games, and import/export standard BotC script JSON arrays. Import accepts both catalog character IDs and **inline custom/homebrew character objects** (`{ id, name, team, ability, ... }`), merging per-session custom definitions cleanly through a unified character resolver *(builder/architect call)*.

---

### 5.2 Application Phases & User Flows

The app operates as a clean state machine with persistent resume capability:

```
[Home / Script Selection]
        │
        ▼
[Session Setup & Bag Builder]
        │
        ▼
[Pass-Around Role Draw] ──► (repeat for Seats 1..N)
        │
        ▼
[GM Unlock Gate]
        │
        ▼
[Live Storyteller Grimoire] ◄──► [Night Order] / [Flash Cards] / [Player Script Sheet]
```

*(Returning GMs can also skip Role Draw via "Jump Straight to Grimoire" if they want to assign roles manually, or resume an active saved session immediately from the Home screen.)*

---

### 5.3 Phase 1: Script Selection & Session Setup

1. **Choose Edition / Script / Expansions:**
   - Select one of the 3 Base Editions, a Curated Expansion Script, **"Mix Editions"** (checkboxes for TB, BMR, S&V, Carousel), or **"Custom Script"** (pick individual roles or paste/upload BotC script JSON).
   - Optionally attach active **Fabled** or **Loric** tokens for the session (e.g., *Sentinel* for flexible Outsider count, *Toymaker* for Teensyville, *Djinn* when jinxes are active).
2. **Players & Seating Order:**
   - Set base player count (**5 to 15** players; extra players beyond 15 or late joiners can be added as **Travellers** during setup or mid-game).
   - Automatically displays the **Official Role Distribution** for the selected count:
     - 5p: 3T / 0O / 1M / 1D (*Teensyville* banner shown: Minions & Demon don't learn each other; no Demon bluffs unless Toymaker active)
     - 6p: 3T / 1O / 1M / 1D (*Teensyville*)
     - 7p: 5T / 0O / 1M / 1D | 8p: 5T / 1O / 1M / 1D | 9p: 5T / 2O / 1M / 1D
     - 10p: 7T / 0O / 2M / 1D | 11p: 7T / 1O / 2M / 1D | 12p: 7T / 2O / 2M / 1D
     - 13p: 9T / 0O / 3M / 1D | 14p: 9T / 1O / 3M / 1D | 15p: 9T / 2O / 3M / 1D
   - Optional player names in clockwise seating order (defaults to `Seat 1`..`Seat N`, editable anytime—or players can type their own name when drawing).
3. **Bag Builder (Auto-Randomize or Manual Multiset Pick):**
   - **Multiset Bag Model *(builder/architect call)*:** The bag tracks character counts (`{ characterId: string; count: number }[]` / instance entries) rather than a simple boolean set, supporting multi-copy roles (*Village Idiot* 1–3x, *Legion*, *Riot*) and arbitrary GM overrides with `+` / `-` count steppers. Night Order rows bind to *all* seated players holding that character.
   - **"Auto-Build Balanced Bag"** button:
     - Randomly selects a valid Demon, Minions, Outsiders, and Townsfolk from the active script/pool matching the official player-count distribution.
     - **Setup-Modifier & Radical-Role Aware *(builder/architect call)*:**
       - Automatically applies standard Outsider/paired-role modifiers (*Baron* +2O, *Fang Gu* +1O, *Vigormortis* -1O, *Godfather* ±1O, *Balloonist* +0/+1O, *Huntsman* adds *Damsel*, *Choirboy* adds *King*, *Sentinel* ±1O, *Xaan* X Outsiders) and displays a callout badge for each applied modifier.
       - Supports dedicated auto-build templates for radical bag-restructuring Carousel roles (*Legion* majority copies + good players, *Lil' Monsta* 0 Demons / +1 Minion, *Kazali* 0 Minions, *Summoner* 0 Demons, *Atheist* 0 Evil, *Riot* 1–3 copies, *Village Idiot* 1–3 copies, *Lord of Typhon* +1 Minion), while always letting the GM adjust manually.
     - Automatically selects **3 Demon Bluffs** (not-in-play Good characters from the active script, skipped in 5–6p Teensyville unless overridden).
   - **Manual Override:** GM can add/remove/adjust counts of any character in the bag, ignore count warnings freely, and swap the 3 Demon Bluffs.
   - **Secret Token Substitutions & Seat-Dependent Roles *(builder/architect call)*:**
     - **Drunk & Lunatic (Bag Substitution):** If *Drunk* is in the bag, the GM picks (or auto-selects) a not-in-play Townsfolk token placed into the draw bag instead; the player who draws it sees that Townsfolk role, while the Grimoire records them as *Drunk* with `perceivedRole = <Townsfolk>` and attaches `"Is the Drunk"`. Same flow for *Lunatic* (sees a Demon token).
     - **Marionette & Lord of Typhon (Post-Draw Grimoire Assignment — Mirrors Physical Box):** Rather than breaking pure random bag draws by forcing pre-solved seating, *Marionette* puts an extra Good token into the bag during draw. Once the Grimoire opens, a prominent Night 1 banner prompts the GM to tap one of the Demon's Good neighbors (or click **"Auto-Pick Demon Neighbor"**) to convert them into the Marionette (`perceivedRole` preserved as the Good token they drew, `"Is the Marionette"` reminder attached; warns if neither neighbor is Good so the GM can swap seats or adjust). Similarly, *Lord of Typhon* prompts the GM in the Grimoire to verify/arrange contiguous Evil neighbors.
4. **Optional GM Lock PIN:**
   - Before starting the pass-around draw, GM can optionally set a 4-digit PIN (default: **Hold-for-2-Seconds** unlock button so there's zero friction unless the group wants PIN protection).

---

### 5.4 Phase 2: Pass-Around Role Draw

Designed specifically for walking a single device around the circle:

1. **Privacy Interstitial Screen (Before Each Draw):**
   - Shows only: *"Pass the device to **[Player Name / Seat #]**"* and progress (`Player 3 of 10`).
   - Zero spoilers: never displays the script's remaining bag, team counts, or previous player info.
   - Optional inline name input if the player's name wasn't pre-filled during setup.
   - Large, thumb-friendly primary CTA: **"Tap to Draw Your Role"**.
2. **Private Role Reveal Screen:**
   - Randomly pops one remaining token from the shuffled session bag (cryptographically unbiased Fisher-Yates shuffle using `crypto.getRandomValues`).
   - Displays a dramatic gothic medallion with:
     - Character icon, name, and team badge (Townsfolk / Outsider / Minion / Demon)
     - Full ability text
     - Alignment indicator (Good / Evil) — respecting perceived identity for *Drunk* / *Lunatic* (and since *Marionette* draws an extra Good token and is assigned post-draw in the Grimoire, the Marionette naturally draws a Good token)!
   - Large button: **"I Remember My Role — Hide & Pass"** (requires explicit tap so an accidental bump doesn't dismiss it early; also includes a quick "Show Again" only before pressing Hide).
3. **Completion & GM Unlock Gate:**
   - After the final player taps **"Hide & Pass"**, the screen locks onto a neutral velvet cover: **"All Roles Assigned — Return Device to Storyteller"**.
   - **Unlock Control:** Either press-and-hold **"Hold to Open Grimoire"** (1.5s progress ring) or enter the optional 4-digit PIN. This guarantees the last player cannot accidentally glimpse the full Grimoire.

---

### 5.5 Phase 3: Classic Storyteller Grimoire Interface

Modeled directly on the physical Grimoire and classic digital Grimoire workflow, adapted for responsive touch and desktop play:

#### 1. Circular Town Square (Main Viewport)
- Players are arranged clockwise in a circle/oval matching physical table seating (`Seat 1` at 12 o'clock, progressing clockwise).
- Each seat medallion displays:
  - Character icon + name (or `Drunk (Washerwoman)` dual badge if perceived role differs from true role)
  - Team-colored border ring (Blue = Townsfolk, Teal = Outsider, Crimson = Minion, Deep Red = Demon, Purple/Gold = Traveller)
  - Player name label & seat number
  - **Dead Shroud** visual overlay (dark crimson/charcoal veil + skull/shroud icon) when dead
  - **Ghost Vote indicator** (white candle/token badge) when dead and ghost vote is still unused; dimmed when spent
  - **Attached Reminder Tokens** orbiting cleanly around the inner edge of the seat token (compact color-coded chips with short labels, tappable to inspect/remove)
  - **"On the Block"** execution marker badge if currently nominated with leading votes
- Center of the circle shows compact live game telemetry:
  - Phase indicator (`Night 1`, `Day 1`, `Night 2`, ...) with tap-to-advance
  - Alive count (`Alive: 8 / 10`), Votes to Execute (`Need: 4`), Good/Evil summary (GM-only), active Fabled/Loric chips, and quick **"Demon Bluffs"** pill.

#### 2. Seat Inspector Sheet (Tap Any Seat)
Opens a non-intrusive bottom sheet (mobile) or side panel (tablet/desktop) with all classic GM controls:
- **Toggle Alive / Dead** (places or lifts the shroud)
- **Toggle Ghost Vote** (available / used — shown when dead)
- **Add / Remove Reminder Tokens** (grouped into: *In-Play Character Reminders*, *Generic Statuses* like `Poisoned`, `Drunk`, `Protected`, `Mad`, `No Ability`, `Safe`, and *Custom Reminder Text*)
- **Change Character** (handles Imp star-pass, Pit-Hag, Barber, Fang Gu jump, Snake Charmer swap, Cannibal, etc. — searchable picker showing script characters first, plus "All Characters")
- **Set Perceived Role** (for Drunk / Lunatic / Marionette / Pixie)
- **Flip Alignment** (Good ↔ Evil override independent of character team, e.g., Goon, Mezepheles, Bounty Hunter, Politician, Cult Leader)
- **Swap Seat Position / Rename Player / Remove or Convert to Traveller**
- **Private Seat Notes** (quick GM scratchpad per player, e.g., *"Claimed Empath, got 1 on N1"*)

#### 3. Top / Bottom Storyteller Utility Bar
Always one tap away:
- **Night Order Drawer:**
  - Switch between **First Night** and **Other Nights** (auto-selected based on current phase).
  - Sorted strictly by official BotC night order priority, including **Dusk**, **Minion Info**, **Demon Info** (suppressed automatically on 5–6p Teensyville unless Toymaker is active), all waking characters, and **Dawn**.
  - Filter toggle: **"In-Play Only"** (default, highlights exact players seated in that role + flags if they are dead or poisoned/drunk!) vs. **"Full Script"**.
  - Tap checkboxes to track progress through the night; reset automatically when advancing to the next night.
  - Each row shows the concise official night prompt and a quick **"Show Flash Card"** shortcut.
- **Storyteller Flash Cards (Silent Night Communication):**
  - Full-screen, ultra-high-contrast display designed to hold up silently to a player at night without speaking:
    - *"These are your Minions"* (shows Minion player names/seats)
    - *"This is the Demon"* (shows Demon player name/seat)
    - *"These characters are not in play"* (displays the 3 Demon Bluff character tokens & icons)
    - *"This character selected you"* (pick any character token)
    - *"You are..."* (pick any character token — for Pit-Hag / Fang Gu / Barber / Cerenovus madness / Pixie)
    - *"This player is..."* (player + character token — for Washerwoman / Librarian / Investigator / Dreamer / Grandmother)
    - *"Make your choice"* / *"Use your ability?"*
    - **Custom Card:** Free-text message + optional 1–3 character tokens
  - Dismiss via a clear **"Tap Anywhere / Done"** control returning directly to the Grimoire.
- **Demon Bluffs Panel:** View/edit the 3 not-in-play Good bluffs and launch the *"These characters are not in play"* flash card in one tap.
- **Day Nominations & Vote Counter:**
  - Quick helper to log a nomination (`Nominator → Nominee`), tap players who raise hands (or increment vote tally), automatically compares against `ceil(alive / 2)`, marks the current player **"On the Block"**, tracks who has already nominated / been nominated today (reset on Night advance), and offers a one-tap **"Execute"** button that places the shroud on the executed player.
- **Add Traveller / Manage Fabled & Loric:** Add a late-joining Traveller into any seat position (assigning Good or Evil alignment), exile a Traveller, or toggle Fabled/Loric modifiers mid-game.
- **Safe Player Reference Sheet ("Show Script to Players"):**
  - Opens a clean, spoiler-free reference view listing every character on the current script grouped by Townsfolk / Outsiders / Minions / Demons (plus Travellers, Fabled/Loric, and active Jinxes) with ability text and night-order icons.
  - Returning to the Grimoire from this view goes through the **GM Unlock Gate** so a player handed the phone to read the script cannot peek at the Grimoire!
- **Grimoire Undo & Session Management:**
  - Multi-step **Undo** stack (e.g., undo accidental shroud, token removal, or role change).
  - **Session Menu:** Save/Export session JSON, Import session JSON, Start New Game (keeping current script & player names for fast round-2 setup!), or Clear All Data.

---

### 5.6 Data Persistence & Architecture

- **State Management & Storage Schema *(builder/architect call)*:**
  - Single typed reducer/store persisted automatically to `localStorage` under two independent versioned keys:
    - `botc_grimoire_session_v1` — active game session (phase, seats, bag, night progress, nominations, bluffs, active Fabled/Loric, inline custom characters, undo history).
    - `botc_saved_scripts_v1` — persistent user library of custom and imported scripts so switching editions never erases saved custom scripts.
  - "Start New Game" clears only the active session (optionally keeping seating names and script); "Clear All Data" explicitly prompts whether to also clear saved custom scripts.
- **Pure Domain Logic Modules (`src/engine/`):**
  - `distribution.ts` — official 5–15 player counts, Teensyville detection, setup modifier adjustments
  - `bagBuilder.ts` — balanced bag generator, Demon bluff picker, secret substitution resolver (Drunk/Lunatic/Marionette), Fisher-Yates shuffle using `crypto.getRandomValues`
  - `nightOrder.ts` — computes sorted First Night / Other Nights step lists with live seat bindings and Poisoned/Drunk/Dead warnings
  - `scriptIO.ts` — parses and exports standard BotC script JSON files and validates character IDs against the bundled catalog
- **Self-Contained Icon System (`src/components/icons/`):**
  - Custom gothic SVG emblem renderer mapping every character (and fallback team sigil) to crisp, legible, self-contained inline SVG artwork—zero external URLs.

---

### 5.7 Visual Design Direction

- **Aesthetic:** *Midnight Grimoire* — deep velvet charcoal (`#0E0D12`), aged iron & slate cards (`#181620`), antique brass/gold accents (`#C8A253`), parchment cream typography (`#F2EAD8`), and rich team coding:
  - Townsfolk: Celestial Blue (`#4B8BF5`)
  - Outsider: Muted Cyan/Teal (`#3AA7A3`)
  - Minion: Crimson (`#D94848`)
  - Demon: Blood Scarlet (`#9E1B32` / `#E02847`)
  - Traveller: Split Royal Blue / Crimson or Amethyst (`#9B6BFF`)
  - Fabled: Antique Gold (`#D4AF37`)
  - Loric: Emerald (`#2E9E6B`)
- **Typography:** Atmospheric serif display headings (e.g., Cinzel / Cormorant Garamond with clean system serif fallbacks) paired with crisp high-legibility sans-serif body text for ability descriptions and controls in dim light.

---

## 6. What Is Left to the Builder

The builder has full autonomy over:
- Exact repository file/folder structure, React component decomposition, and state management library choice (React Context + `useReducer` vs. Zustand).
- Exact Tailwind CSS v4/v3 configuration, fonts (bundled or clean CSS font stacks—note: keep zero required external font fetches or provide crisp local fallbacks so offline mode still looks polished), and micro-animations (e.g., card flip / reveal animation during pass-around).
- Detailed SVG icon design for characters and UI chrome.
- Exact curated Carousel expansion script selections (include at least 4 well-known balanced Carousel scripts alongside the 3 official Base editions and the Free-Mix / Custom Builder).
- Comprehensive unit test setup (Vitest) covering player distribution math, setup modifiers, bag randomization, Drunk/Lunatic/Marionette substitutions, night order sorting, and BotC JSON import/export.
- Vercel deployment configuration (`vercel.json` with SPA fallback rewrite) and production build verification.
