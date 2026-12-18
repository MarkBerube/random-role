# Blood on the Clocktower Grimoire & Role Drawer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a fully self-contained, offline-capable, Vercel-deployable TypeScript React SPA for running in-person *Blood on the Clocktower* games—covering all base editions and expansions, single-device pass-around role drawing, and a classic Storyteller Grimoire interface.

**Architecture:** Client-only Vite + React + TypeScript + Tailwind CSS static SPA with `vite-plugin-pwa` Service Worker precaching and zero external runtime dependencies. All ~180 official characters (TB, BMR, S&V, Carousel Experimental, Travellers, Fabled, Loric), night orders, reminders, and jinxes live in strongly typed `src/data/` modules; pure game rules live in `src/engine/`; persistent application state (`localStorage` + undo history + saved scripts library) lives in `src/state/`; responsive mobile-first Midnight Grimoire UI lives in `src/components/`.

**Tech Stack:** Vite 6, React 19, TypeScript 5, Tailwind CSS v4 (`@tailwindcss/vite`), `vite-plugin-pwa`, `lucide-react` (UI chrome icons), Vitest + `@testing-library/react` + `jsdom`, Vercel static deployment (`vercel.json`).

**Spec:** [docs/superpowers/specs/2026-12-17-botc-grimoire-design.md](file:///Users/mark/Documents/code/botc-random-role/docs/superpowers/specs/2026-12-17-botc-grimoire-design.md)

## Global Constraints

- Pure static client-side SPA on Vercel; zero backend, zero external runtime APIs, zero hotlinked images or copyrighted official artwork PNGs.
- All character emblems rendered as self-contained inline SVGs; zero required remote font fetches (use atmospheric system serif/sans fallbacks alongside local styles so cold-start offline looks crisp).
- True cold-start offline PWA caching via `vite-plugin-pwa` Service Worker precaching + Web App Manifest.
- Responsive viewport support from `375px` mobile phones up through tablets (`768px–1024px`) and desktop monitors in low-light *Midnight Grimoire* palette (`#0E0D12`, `#181620`, `#C8A253`, `#F2EAD8`, team colors `#4B8BF5`, `#3AA7A3`, `#D94848`, `#E02847`, `#9B6BFF`, `#D4AF37`, `#2E9E6B`).
- Canonical compact lowercase character IDs (`"pithag"`, `"alhadikhia"`) for export; normalize compact, snake_case, and hyphenated IDs on import, plus support inline homebrew character objects.
- Persist active session under `botc_grimoire_session_v1` and reusable script library under `botc_saved_scripts_v1`.
- Never allow accidental spoiler leaks: pass-around draw shows zero bag telemetry, and entering the Grimoire after the final draw OR returning from the Player Reference Sheet MUST pass through the GM Unlock Gate (1.5s press-and-hold or optional 4-digit PIN).
- Storyteller always retains manual override authority (arbitrary bag counts, role/alignment swaps, custom reminders, Atheist/Amnesiac rulings).

## Review Focus

- **Corrupt or inaccessible `localStorage`** (invalid JSON, missing fields, or thrown `QuotaExceededError` / Safari private-mode security error) must gracefully fall back to a clean default state without crashing on load or dispatch. *(Pinned in Task 4)*
- **Marionette when both of the Demon's neighbors drew Minions** must display a clear non-blocking warning in the Night 1 banner and let the GM swap seats or pick any seat rather than throwing or failing silently. *(Pinned in Task 3 & Task 8)*
- **High seat counts (15 base players + Travellers up to 20 seats) on compact viewports (`375px`)** must compute non-overlapping medallion scales and coordinates cleanly without NaN or clipping. *(Pinned in Task 8)*
- **Large "Mix Editions" pools (>30 characters)** must automatically scope Active Jinxes to In-Play characters (with a toggle for All) and provide search/team filtering on the Player Reference Sheet. *(Pinned in Task 2 & Task 9)*
- **Exiting the Safe Player Reference Sheet back to the Grimoire** must enforce the GM Unlock Gate (hold-to-unlock or PIN) so a player reading the script cannot swipe/tap into the live Grimoire. *(Pinned in Task 9)*

---

## File Structure

- `package.json`, `tsconfig.json`, `vite.config.ts`, `vercel.json`, `index.html`, `src/main.tsx`, `src/App.tsx`, `src/styles/theme.css` — App shell, Tailwind v4 theme tokens, PWA manifest/service worker, Vercel SPA rewrite.
- `src/types/botc.ts` — Core domain types (`Character`, `Team`, `Edition`, `ScriptDefinition`, `BagEntry`, `Seat`, `ReminderAttachment`, `NominationRecord`, `GameState`, `FlashCardPayload`, `normalizeCharacterId`).
- `src/data/tb.ts`, `src/data/bmr.ts`, `src/data/snv.ts`, `src/data/carousel.ts`, `src/data/fabledLoric.ts` — Complete self-contained character definitions across all editions and expansions.
- `src/data/jinxes.ts`, `src/data/nightOrder.ts`, `src/data/scripts.ts`, `src/data/catalog.ts` — Official pairwise jinxes, First/Other Night priority sequences, curated scripts, and unified catalog lookup/resolver.
- `src/engine/distribution.ts`, `src/engine/bagBuilder.ts`, `src/engine/nightOrder.ts`, `src/engine/scriptIO.ts` — Pure game rules: 5–15 distribution, setup modifiers & radical Carousel templates, cryptographic Fisher-Yates draw deck & substitutions, dynamic night order seat-binding, BotC JSON import/export & 25-role script roller.
- `src/state/storage.ts`, `src/state/gameReducer.ts`, `src/state/GameContext.tsx` — Versioned `localStorage` persistence, full reducer with multi-step Undo stack, and Saved Scripts CRUD.
- `src/components/icons/CharacterSigil.tsx` — Self-contained inline gothic SVG emblem renderer for all characters and teams.
- `src/components/ui/TokenMedallion.tsx`, `HoldToUnlockButton.tsx`, `ModalSheet.tsx` — Shared tactile Grimoire primitives.
- `src/components/setup/HomeScreen.tsx`, `CustomScriptBuilder.tsx`, `BagSetupScreen.tsx` — Edition/expansion selection, custom script editor, and bag builder.
- `src/components/draw/RoleDrawFlow.tsx` — Privacy interstitial, private role reveal, and GM Unlock Gate.
- `src/components/grimoire/GrimoireScreen.tsx`, `TownSquareRing.tsx`, `SeatInspectorSheet.tsx`, `NightOrderDrawer.tsx`, `FlashCardOverlay.tsx`, `NominationsDrawer.tsx`, `TravellersFabledModal.tsx`, `PlayerScriptSheet.tsx` — Full Storyteller Grimoire interface.

---

### Task 1: Project Scaffolding, Vercel/PWA Config & Core Types

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `vercel.json`, `index.html`, `public/icon.svg`
- Create: `src/styles/theme.css`, `src/main.tsx`, `src/App.tsx`, `src/types/botc.ts`
- Test: `src/types/__tests__/botc.test.ts`

**Interfaces:**
- Produces in `src/types/botc.ts`:
  - `Team = 'townsfolk' | 'outsider' | 'minion' | 'demon' | 'traveller' | 'fabled' | 'loric'`
  - `Edition = 'tb' | 'bmr' | 'snv' | 'carousel' | 'fabled' | 'loric' | 'custom'`
  - `Alignment = 'good' | 'evil'`
  - `Character` (`id`, `name`, `team`, `edition`, `ability`, `firstNight`, `firstNightReminder`, `otherNight`, `otherNightReminder`, `reminders`, `remindersGlobal?`, `setup?`, `setupNote?`, `repeatable?`)
  - `Jinx` (`id1`, `id2`, `rule`)
  - `ScriptDefinition` (`id`, `name`, `description`, `editionTag`, `characterIds`, `fabledIds?`, `customCharacters?`, `isBuiltIn?`)
  - `BagEntry` (`characterId`, `count`)
  - `SubstitutionConfig` (`drunkPerceivedId?`, `lunaticPerceivedId?`)
  - `DrawToken` (`trueCharacterId`, `shownCharacterId`, `alignment`)
  - `ReminderAttachment` (`id`, `sourceCharacterId?`, `label`, `color?`)
  - `Seat` (`index`, `name`, `characterId`, `perceivedCharacterId?`, `alignment`, `isDead`, `hasGhostVote`, `isTraveller`, `reminders`, `notes`)
  - `NominationRecord` (`id`, `day`, `nominatorIndex`, `nomineeIndex`, `voters`, `voteCount`, `votesNeeded`, `isOnTheBlock`)
  - `FlashCardPayload` (`preset`, `headline`, `subtext?`, `characterIds?`, `playerNames?`)
  - `GamePhase = 'home' | 'setup' | 'draw' | 'unlock' | 'grimoire' | 'player-script'`
  - `GameState` (full session state with `schemaVersion: 1`, `phase`, `activeScript`, `playerCount`, `seatNames`, `bag`, `substitutions`, `demonBluffs`, `activeFabledIds`, `activeLoricIds`, `gmPin`, `drawDeck`, `drawCursor`, `drawRevealed`, `seats`, `dayPhase: 'night' | 'day'`, `dayNumber`, `checkedNightIds`, `nominations`, `executedTodayIndex`, `postDrawDismissed`, `undoStack`)
  - `normalizeCharacterId(raw: string): string`

- [ ] **Step 1: Initialize git repo and scaffold Vite + React + TypeScript + Tailwind v4 + Vitest + PWA + Vercel config**

Initialize `git init`, create `package.json` with scripts (`dev`, `build`, `preview`, `test`, `typecheck`) and dependencies (`react`, `react-dom`, `lucide-react`) + devDependencies (`vite`, `@vitejs/plugin-react`, `tailwindcss`, `@tailwindcss/vite`, `vite-plugin-pwa`, `typescript`, `@types/react`, `@types/react-dom`, `vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom`), configure `vite.config.ts` with `VitePWA({ registerType: 'autoUpdate', ... })`, `vercel.json` with SPA rewrite `/(.*) -> /index.html`, `public/icon.svg`, and `src/styles/theme.css` with all Midnight Grimoire CSS custom properties from Global Constraints. Run `npm install`.

- [ ] **Step 2: Write the failing test in `src/types/__tests__/botc.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { normalizeCharacterId, defaultAlignmentForTeam } from '../botc';

describe('botc type helpers', () => {
  it('normalizes compact, snake_case, hyphenated, and punctuated IDs', () => {
    expect(normalizeCharacterId('pit_hag')).toBe('pithag');
    expect(normalizeCharacterId('Al-Hadikhia')).toBe('alhadikhia');
    expect(normalizeCharacterId("Lil' Monsta")).toBe('lilmonsta');
    expect(normalizeCharacterId('washerwoman')).toBe('washerwoman');
  });

  it('maps teams to default starting alignment', () => {
    expect(defaultAlignmentForTeam('townsfolk')).toBe('good');
    expect(defaultAlignmentForTeam('outsider')).toBe('good');
    expect(defaultAlignmentForTeam('minion')).toBe('evil');
    expect(defaultAlignmentForTeam('demon')).toBe('evil');
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run src/types/__tests__/botc.test.ts`
Expected: FAIL with module `../botc` not found.

- [ ] **Step 4: Implement `src/types/botc.ts` and minimal bootable `src/main.tsx` + `src/App.tsx`**

Define all interfaces listed in **Interfaces**, plus `normalizeCharacterId(raw: string): string` (lowercases and strips non-alphanumeric characters) and `defaultAlignmentForTeam(team: Team): Alignment`.

- [ ] **Step 5: Run tests and typecheck to verify pass**

Run: `npx vitest run src/types/__tests__/botc.test.ts && npm run typecheck`
Expected: PASS (2 tests passing, 0 TS errors).

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "chore: scaffold Vite TS Tailwind PWA app and core BotC domain types"
```

---

### Task 2: Complete Official Character, Jinx, Night Order & Curated Script Catalog

**Files:**
- Create: `src/data/tb.ts`, `src/data/bmr.ts`, `src/data/snv.ts`, `src/data/carousel.ts`, `src/data/fabledLoric.ts`
- Create: `src/data/jinxes.ts`, `src/data/nightOrder.ts`, `src/data/scripts.ts`, `src/data/catalog.ts`
- Test: `src/data/__tests__/catalog.test.ts`

**Interfaces:**
- Consumes: `Character`, `Edition`, `Jinx`, `ScriptDefinition`, `Team`, `normalizeCharacterId` from `src/types/botc.ts`.
- Produces in `src/data/catalog.ts`:
  - `ALL_CHARACTERS: Character[]`
  - `CHARACTERS_BY_ID: Record<string, Character>`
  - `resolveCharacter(id: string, customChars?: Character[]): Character | undefined`
  - `getCharactersByEditions(editions: Edition[]): Character[]`
  - `getActiveJinxes(characterIds: string[]): Jinx[]`
  - `CURATED_SCRIPTS: ScriptDefinition[]` (re-exported from `src/data/scripts.ts`)
  - `FIRST_NIGHT_ORDER: string[]` and `OTHER_NIGHT_ORDER: string[]` (re-exported from `src/data/nightOrder.ts`)

- [ ] **Step 1: Write the failing catalog integrity test in `src/data/__tests__/catalog.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import {
  ALL_CHARACTERS,
  CHARACTERS_BY_ID,
  CURATED_SCRIPTS,
  FIRST_NIGHT_ORDER,
  OTHER_NIGHT_ORDER,
  getActiveJinxes,
  getCharactersByEditions,
  resolveCharacter,
} from '../catalog';
import { JINXES } from '../jinxes';

describe('BotC character catalog integrity', () => {
  it('contains exact official counts for base editions and complete expansions', () => {
    const tbCore = ALL_CHARACTERS.filter((c) => c.edition === 'tb' && c.team !== 'traveller');
    const bmrCore = ALL_CHARACTERS.filter((c) => c.edition === 'bmr' && c.team !== 'traveller');
    const snvCore = ALL_CHARACTERS.filter((c) => c.edition === 'snv' && c.team !== 'traveller');
    const carouselCore = ALL_CHARACTERS.filter((c) => c.edition === 'carousel' && c.team !== 'traveller');
    const travellers = ALL_CHARACTERS.filter((c) => c.team === 'traveller');
    const fabled = ALL_CHARACTERS.filter((c) => c.team === 'fabled');
    const loric = ALL_CHARACTERS.filter((c) => c.team === 'loric');

    expect(tbCore).toHaveLength(22);
    expect(bmrCore).toHaveLength(25);
    expect(snvCore).toHaveLength(25);
    expect(carouselCore.length).toBeGreaterThanOrEqual(66);
    expect(travellers.length).toBeGreaterThanOrEqual(18);
    expect(fabled.length).toBeGreaterThanOrEqual(14);
    expect(loric.length).toBeGreaterThanOrEqual(10);
  });

  it('has unique normalized IDs and valid curated script references', () => {
    const ids = ALL_CHARACTERS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const script of CURATED_SCRIPTS) {
      for (const cid of script.characterIds) {
        expect(CHARACTERS_BY_ID[cid], `missing ${cid} in ${script.id}`).toBeDefined();
      }
    }
  });

  it('validates all jinxes reference real characters and resolves scoped active jinxes', () => {
    expect(JINXES.length).toBeGreaterThanOrEqual(25);
    for (const j of JINXES) {
      expect(CHARACTERS_BY_ID[j.id1], `missing jinx id1 ${j.id1}`).toBeDefined();
      expect(CHARACTERS_BY_ID[j.id2], `missing jinx id2 ${j.id2}`).toBeDefined();
    }
    const active = getActiveJinxes(['chambermaid', 'mathematician', 'washerwoman']);
    expect(active.some((j) => [j.id1, j.id2].includes('chambermaid'))).toBe(true);
    expect(getActiveJinxes(['washerwoman', 'imp'])).toHaveLength(0);
  });

  it('includes sentinel night order entries and resolves inline custom characters', () => {
    expect(FIRST_NIGHT_ORDER).toContain('dusk');
    expect(FIRST_NIGHT_ORDER).toContain('minioninfo');
    expect(FIRST_NIGHT_ORDER).toContain('demoninfo');
    expect(FIRST_NIGHT_ORDER).toContain('dawn');
    expect(OTHER_NIGHT_ORDER).toContain('dusk');
    expect(OTHER_NIGHT_ORDER).toContain('dawn');

    const homebrew = resolveCharacter('my_brew', [
      {
        id: 'mybrew',
        name: 'My Brew',
        team: 'townsfolk',
        edition: 'custom',
        ability: 'Custom test.',
        firstNight: 0,
        firstNightReminder: '',
        otherNight: 0,
        otherNightReminder: '',
        reminders: [],
      },
    ]);
    expect(homebrew?.name).toBe('My Brew');
    expect(getCharactersByEditions(['tb', 'carousel']).length).toBeGreaterThan(90);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/data/__tests__/catalog.test.ts`
Expected: FAIL with module `../catalog` not found.

- [ ] **Step 3: Author complete official data modules (`tb.ts`, `bmr.ts`, `snv.ts`, `carousel.ts`, `fabledLoric.ts`, `jinxes.ts`, `nightOrder.ts`, `scripts.ts`, `catalog.ts`)**

Populate every official character listed in Spec Section 5.1 with accurate ability text, official reminder tokens (`reminders` and `remindersGlobal`), `setup` flags + `setupNote`, `repeatable: true` on `villageidiot`, `legion`, `riot`, official `FIRST_NIGHT_ORDER` & `OTHER_NIGHT_ORDER` arrays (auto-assigning `firstNight`/`otherNight` numeric ranks in `catalog.ts` from those canonical arrays so ranks can never drift or collide), official pairwise jinxes in `jinxes.ts`, and `CURATED_SCRIPTS` containing:
1. *Trouble Brewing* (`tb`)
2. *Bad Moon Rising* (`bmr`)
3. *Sects & Violets* (`snv`)
4. *No Greater Joy* (Teensyville)
5. *Extension Cord* (Carousel)
6. *Hide & Seek* (Carousel)
7. *Laissez un Faire* (Carousel Teensyville)
8. *Trouble with Violets* (Base Cross-Mix)

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/data/__tests__/catalog.test.ts`
Expected: PASS (4 tests passing).

- [ ] **Step 5: Commit**

```bash
git add src/data/
git commit -m "feat: add complete BotC base, Carousel, Traveller, Fabled, Loric catalog and curated scripts"
```

---

### Task 3: Core Game Rules Engine (Distribution, Bag Builder, Night Order & Script I/O)

**Files:**
- Create: `src/engine/distribution.ts`, `src/engine/bagBuilder.ts`, `src/engine/nightOrder.ts`, `src/engine/scriptIO.ts`
- Test: `src/engine/__tests__/distribution.test.ts`, `src/engine/__tests__/bagBuilder.test.ts`, `src/engine/__tests__/nightOrder.test.ts`, `src/engine/__tests__/scriptIO.test.ts`

**Interfaces:**
- Consumes: Types from `src/types/botc.ts`, catalog helpers from `src/data/catalog.ts`.
- Produces:
  - `src/engine/distribution.ts`:
    - `TeamDistribution = { townsfolk: number; outsider: number; minion: number; demon: number }`
    - `getBaseDistribution(playerCount: number): TeamDistribution`
    - `isTeensyville(playerCount: number): boolean`
    - `SetupAdjustment = { sourceId: string; sourceName: string; note: string; outsiderDelta?: number; minionDelta?: number; demonDelta?: number }`
    - `computeSetupAdjustments(bag: BagEntry[], fabledIds: string[], customChars?: Character[]): SetupAdjustment[]`
  - `src/engine/bagBuilder.ts`:
    - `secureShuffle<T>(items: T[]): T[]` (Fisher-Yates using `crypto.getRandomValues`)
    - `AutoBagResult = { bag: BagEntry[]; bluffs: string[]; substitutions: SubstitutionConfig; appliedNotes: string[] }`
    - `autoBuildBalancedBag(scriptCharacterIds: string[], playerCount: number, fabledIds?: string[], customChars?: Character[]): AutoBagResult`
    - `pickDemonBluffs(scriptCharacterIds: string[], bag: BagEntry[], substitutions: SubstitutionConfig, customChars?: Character[]): string[]`
    - `buildDrawDeck(bag: BagEntry[], substitutions: SubstitutionConfig, scriptCharacterIds: string[], customChars?: Character[]): { deck: DrawToken[]; hasMarionetteInBag: boolean; hasLordOfTyphon: boolean }`
    - `PostDrawPrompt = { type: 'marionette' | 'lordoftyp'; demonSeatIndex: number; eligibleNeighborIndices: number[]; warning?: string }`
    - `detectPostDrawPrompts(seats: Seat[], hasMarionette: boolean, hasLordOfTyphon: boolean): PostDrawPrompt[]`
  - `src/engine/nightOrder.ts`:
    - `NightStep = { id: string; title: string; reminder: string; team?: Team; isMeta?: boolean; seats: Seat[]; warnings: string[] }`
    - `buildNightSteps(nightType: 'first' | 'other', scriptCharacterIds: string[], seats: Seat[], fabledIds: string[], customChars: Character[], inPlayOnly: boolean): NightStep[]`
  - `src/engine/scriptIO.ts`:
    - `ParsedScriptResult = { script: ScriptDefinition; unknownIds: string[] }`
    - `parseScriptJson(rawJson: string): ParsedScriptResult`
    - `exportScriptJson(script: ScriptDefinition): string`
    - `rollRandom25Script(editions: Edition[], name?: string): ScriptDefinition`

- [ ] **Step 1: Write failing tests across all 4 engine test files**

Write focused assertions covering:
- `distribution.test.ts`: All counts 5..15 match Spec Section 5.3 table verbatim; `isTeensyville(5)` and `(6)` are `true`, `(7)` is `false`; `Baron` (+2O), `Fang Gu` (+1O), `Vigormortis` (-1O), `Sentinel` (±1O) produce accurate `SetupAdjustment` records.
- `bagBuilder.test.ts`:
  - `autoBuildBalancedBag` on TB for 7, 10, 15 players always outputs total token count === `playerCount`, respects Baron +2O/-2T when Baron is drawn, returns 3 not-in-play Good bluffs for 7+ players and 0 bluffs for 5–6p Teensyville (unless `toymaker` in `fabledIds`).
  - Radical templates: when bag pool forces `atheist` (0 evil), `legion` (majority Legion copies), `lilmonsta` (0 demons, +1 minion), `kazali` (0 minions), `summoner` (0 demons), `villageidiot` (repeatable count >= 1), total bag count === `playerCount`.
  - `buildDrawDeck` with `drunk` replaces `drunk` in `shownCharacterId` with `substitutions.drunkPerceivedId` (alignment `'good'`) while keeping `trueCharacterId === 'drunk'`; `lunatic` shows `lunaticPerceivedId` (alignment `'evil'`) while keeping `trueCharacterId === 'lunatic'`; `marionette` substitutes an extra Good token and returns `hasMarionetteInBag: true`.
  - **Review Focus pin:** `detectPostDrawPrompts` with `hasMarionette: true` returns `eligibleNeighborIndices` containing Good Demon neighbors, and when *both* Demon neighbors are Evil Minions returns `eligibleNeighborIndices: []` plus a non-empty `warning` string.
- `nightOrder.test.ts`:
  - First Night suppresses `minioninfo` and `demoninfo` for 5–6 players unless `toymaker` is active.
  - Multiple `villageidiot` seats bind to a single `villageidiot` NightStep with `seats.length === 2`.
  - Poisoned/Drunk/Dead seat produces human-readable warning tag on its `NightStep`.
- `scriptIO.test.ts`:
  - `parseScriptJson` handles standard BotC JSON (`[{ id: "_meta", name: "Test" }, "pit_hag", { id: "al_hadikhia" }, { id: "mybrew", name: "My Brew", team: "townsfolk", ability: "Test." }]`), normalizing IDs and preserving inline custom characters.
  - `exportScriptJson` emits canonical compact IDs (`"pithag"`, `"alhadikhia"`).
  - `rollRandom25Script(['tb', 'bmr', 'snv', 'carousel'])` outputs 13T / 4O / 4M / 4D (25 unique IDs).

- [ ] **Step 2: Run engine tests to verify they fail**

Run: `npx vitest run src/engine/__tests__/`
Expected: FAIL with missing modules.

- [ ] **Step 3: Implement `distribution.ts`, `bagBuilder.ts`, `nightOrder.ts`, and `scriptIO.ts`**

Implement the exact signatures in **Interfaces**, using `crypto.getRandomValues` for `secureShuffle`, handling all standard & radical setup modifiers cleanly, and ensuring `parseScriptJson` never throws unhandled exceptions on malformed JSON (throws a clean descriptive `Error` for UI toast display).

- [ ] **Step 4: Run engine tests to verify they pass**

Run: `npx vitest run src/engine/__tests__/`
Expected: PASS (all engine test files green).

- [ ] **Step 5: Commit**

```bash
git add src/engine/
git commit -m "feat: implement BotC rules engine (distribution, bag builder, night order, script JSON I/O)"
```

---

### Task 4: Persistent Game State Store, Undo Stack & Saved Scripts Library

**Files:**
- Create: `src/state/storage.ts`, `src/state/gameReducer.ts`, `src/state/GameContext.tsx`
- Test: `src/state/__tests__/storage.test.ts`, `src/state/__tests__/gameReducer.test.ts`

**Interfaces:**
- Consumes: Types from `src/types/botc.ts`, catalog from `src/data/catalog.ts`, engine from `src/engine/*`.
- Produces:
  - `src/state/storage.ts`:
    - `SESSION_STORAGE_KEY = 'botc_grimoire_session_v1'`
    - `SCRIPTS_STORAGE_KEY = 'botc_saved_scripts_v1'`
    - `loadSession(): GameState | null`
    - `saveSession(state: GameState): void`
    - `clearSession(): void`
    - `loadSavedScripts(): ScriptDefinition[]`
    - `saveSavedScripts(scripts: ScriptDefinition[]): void`
  - `src/state/gameReducer.ts`:
    - `createInitialState(): GameState`
    - `GameAction` discriminated union covering all actions: `SELECT_SCRIPT`, `SELECT_EDITION_MIX`, `SET_PLAYER_COUNT`, `SET_SEAT_NAME`, `AUTO_BUILD_BAG`, `SET_BAG_COUNT`, `SET_SUBSTITUTION`, `SET_BLUFFS`, `TOGGLE_FABLED`, `TOGGLE_LORIC`, `SET_GM_PIN`, `START_ROLE_DRAW`, `JUMP_TO_GRIMOIRE`, `REVEAL_CURRENT_DRAW`, `HIDE_AND_ADVANCE_DRAW`, `UNLOCK_GRIMOIRE`, `OPEN_PLAYER_SCRIPT`, `TOGGLE_DEAD`, `TOGGLE_GHOST_VOTE`, `ADD_REMINDER`, `REMOVE_REMINDER`, `CHANGE_SEAT_ROLE`, `SET_PERCEIVED_ROLE`, `FLIP_ALIGNMENT`, `SET_SEAT_NOTES`, `SWAP_SEATS`, `ADD_TRAVELLER`, `REMOVE_TRAVELLER`, `ASSIGN_MARIONETTE`, `DISMISS_POST_DRAW`, `ADVANCE_PHASE`, `TOGGLE_NIGHT_CHECK`, `LOG_NOMINATION`, `EXECUTE_SEAT`, `UNDO`, `NEW_GAME`, `IMPORT_SESSION`, `GO_HOME`
    - `gameReducer(state: GameState, action: GameAction): GameState`
  - `src/state/GameContext.tsx`:
    - `GameProvider`, `useGame()` returning `{ state, dispatch, savedScripts, saveCustomScript, deleteCustomScript, clearAllData }`

- [ ] **Step 1: Write failing tests in `src/state/__tests__/storage.test.ts` and `gameReducer.test.ts`**

Pin:
- **Review Focus pin (`storage.test.ts`):** Corrupt JSON in `botc_grimoire_session_v1`, wrong `schemaVersion`, and a mocked `localStorage.setItem` throwing `QuotaExceededError` all return `null`/no-op cleanly without throwing.
- `gameReducer.test.ts`:
  - Full lifecycle: `SELECT_SCRIPT(tb)` → `SET_PLAYER_COUNT(7)` → `AUTO_BUILD_BAG` → `START_ROLE_DRAW` → 7x (`REVEAL_CURRENT_DRAW` + `HIDE_AND_ADVANCE_DRAW`) transitions `phase` from `'draw'` to `'unlock'` (never directly to `'grimoire'`).
  - `UNLOCK_GRIMOIRE` transitions `'unlock'` → `'grimoire'` with 7 populated seats.
  - `OPEN_PLAYER_SCRIPT` transitions `'grimoire'` → `'player-script'`, and returning requires `UNLOCK_GRIMOIRE`.
  - `TOGGLE_DEAD` + `ADD_REMINDER` + `UNDO` restores previous `seats` cleanly (up to 30 snapshots in `undoStack`).
  - `ASSIGN_MARIONETTE(seatIndex)` sets `characterId = 'marionette'`, preserves `perceivedCharacterId` as the drawn Good token, sets `alignment = 'evil'`, and attaches `"Is the Marionette"` reminder.
  - `NEW_GAME({ keepScript: true, keepNames: true })` preserves script and seat names while resetting draw/grimoire state.

- [ ] **Step 2: Run state tests to verify they fail**

Run: `npx vitest run src/state/__tests__/`
Expected: FAIL with missing modules.

- [ ] **Step 3: Implement `storage.ts`, `gameReducer.ts`, and `GameContext.tsx`**

Wrap all `localStorage` access in `try/catch`; strip `undoStack` beyond 30 entries when snapshotting Grimoire mutations; auto-save `state` on change in `GameProvider`; persist `savedScripts` separately under `botc_saved_scripts_v1`.

- [ ] **Step 4: Run state tests to verify they pass**

Run: `npx vitest run src/state/__tests__/`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/state/
git commit -m "feat: add persistent GameState reducer, Undo stack, and Saved Scripts storage"
```

---

### Task 5: Custom Gothic SVG Icon System & Shared UI Primitives

**Files:**
- Create: `src/components/icons/CharacterSigil.tsx`
- Create: `src/components/ui/TokenMedallion.tsx`, `src/components/ui/HoldToUnlockButton.tsx`, `src/components/ui/ModalSheet.tsx`
- Test: `src/components/ui/__tests__/HoldToUnlockButton.test.tsx`

**Interfaces:**
- Consumes: `Character`, `Team`, `Alignment` from `src/types/botc.ts`.
- Produces:
  - `CharacterSigil({ characterId, team, className }: { characterId: string; team: Team; className?: string })` — renders crisp self-contained inline SVG sigil (distinct motifs for key archetypes/roles + deterministic ornamental gothic crest fallback so every one of the ~180 characters has a unique, atmospheric, legible emblem with zero external URLs).
  - `TokenMedallion({ character, size, isDead, hasGhostVote, perceivedCharacter, alignmentOverride, isOnTheBlock, compact, onClick })` — circular Grimoire token with team border ring, shroud veil, ghost vote candle, and dual badge when perceived differs from true role.
  - `HoldToUnlockButton({ pin, onUnlock, label }: { pin?: string; onUnlock: () => void; label?: string })` — 1.5s press-and-hold radial progress ring (works with pointer/touch/mouse/keyboard Space/Enter), OR 4-digit PIN pad when `pin` is set.
  - `ModalSheet({ open, onClose, title, children, maxWidth })` — responsive bottom-sheet on mobile (`<768px`), sleek side-drawer/modal on tablet/desktop.

- [ ] **Step 1: Write failing test in `src/components/ui/__tests__/HoldToUnlockButton.test.tsx`**

Test:
- Short press (<1500ms) followed by `pointerUp` does NOT call `onUnlock`.
- Sustained press (`pointerDown` + advancing fake timers by 1550ms) calls `onUnlock` once.
- When `pin="1234"` is passed, entering `"9999"` shows error feedback and does NOT call `onUnlock`; entering `"1234"` calls `onUnlock`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/components/ui/__tests__/HoldToUnlockButton.test.tsx`
Expected: FAIL with missing module.

- [ ] **Step 3: Implement `CharacterSigil.tsx`, `TokenMedallion.tsx`, `HoldToUnlockButton.tsx`, and `ModalSheet.tsx`**

Craft high-contrast Midnight Grimoire styling with clean 44px+ touch targets, tactile gold filigree ring accents, and smooth SVG radial progress fill on `HoldToUnlockButton`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/components/ui/__tests__/HoldToUnlockButton.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/icons/ src/components/ui/
git commit -m "feat: add gothic SVG character sigils, token medallions, and GM unlock gate"
```

---

### Task 6: Home Screen, Edition Mixer, Custom Script Builder & Bag Setup

**Files:**
- Create: `src/components/setup/HomeScreen.tsx`, `src/components/setup/CustomScriptBuilder.tsx`, `src/components/setup/BagSetupScreen.tsx`
- Test: `src/components/setup/__tests__/BagSetupScreen.test.tsx`

**Interfaces:**
- Consumes: `useGame` from `src/state/GameContext.tsx`, catalog & curated scripts from `src/data/catalog.ts`, engine helpers from `src/engine/*`, UI primitives from `src/components/ui/*`.
- Produces:
  - `HomeScreen` — Resume active game banner (if session active in Grimoire/Draw), 3 Base Edition cards (*Trouble Brewing*, *Bad Moon Rising*, *Sects & Violets*), Curated Carousel Scripts grid, **"Mix Editions"** multi-checkbox launcher (TB / BMR / S&V / Carousel), Saved Custom Scripts list (launch / edit / delete), and "Build or Import Custom Script" CTA.
  - `CustomScriptBuilder` — Modal/full-screen editor with search + team/edition filters across the entire ~180-role catalog, **"Roll Random 25-Role Script"** button, BotC JSON paste/file import & export download, Fabled/Loric selector, and Save to Library / Play Now actions.
  - `BagSetupScreen` — Player count control (5–15) showing official Townsfolk/Outsider/Minion/Demon targets + Teensyville indicator; collapsible clockwise seating name list; **"Auto-Build Balanced Bag"** button with applied setup-modifier callout chips; multiset role list grouped by team with `+` / `-` count steppers (supporting multi-copy Village Idiot / Legion / Riot); Drunk & Lunatic perceived-role pickers; 3 Demon Bluffs picker; Fabled/Loric toggles; optional 4-digit GM PIN field; **"Start Pass-Around Role Draw"** primary button and **"Skip Draw → Open Grimoire"** secondary button.

- [ ] **Step 1: Write failing test in `src/components/setup/__tests__/BagSetupScreen.test.tsx`**

Render `BagSetupScreen` wrapped in `GameProvider` pre-selected with *Trouble Brewing* (8 players):
- Displays target distribution `5` Townsfolk, `1` Outsider, `1` Minion, `1` Demon.
- Clicking **"Auto-Build Balanced Bag"** populates `8` total tokens in the bag and selects `3` Demon Bluffs.
- Changing player count to `5` displays the **Teensyville** notice.
- Clicking **"Start Pass-Around Role Draw"** transitions phase to `'draw'`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/components/setup/__tests__/BagSetupScreen.test.tsx`
Expected: FAIL with missing module.

- [ ] **Step 3: Implement `HomeScreen.tsx`, `CustomScriptBuilder.tsx`, and `BagSetupScreen.tsx`**

Build atmospheric Midnight Grimoire setup screens with crisp visual hierarchy, clear non-blocking count warnings when manual overrides differ from standard distribution, and zero clutter on 375px mobile screens.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/components/setup/__tests__/BagSetupScreen.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/setup/
git commit -m "feat: add Home edition selector, Custom Script Builder, and Bag Setup screen"
```

---

### Task 7: Zero-Spoiler Pass-Around Role Draw & GM Unlock Gate

**Files:**
- Create: `src/components/draw/RoleDrawFlow.tsx`
- Test: `src/components/draw/__tests__/RoleDrawFlow.test.tsx`

**Interfaces:**
- Consumes: `useGame` from `src/state/GameContext.tsx`, `resolveCharacter` from `src/data/catalog.ts`, `TokenMedallion` & `HoldToUnlockButton` from `src/components/ui/*`.
- Produces:
  - `RoleDrawFlow` — Handles both `phase === 'draw'` and `phase === 'unlock'`:
    - **Privacy Interstitial:** Neutral velvet screen showing only `Player X of N`, current seat name (with optional quick text input if unnamed), and large **"Tap to Draw Your Role"** button. Zero script/bag counts shown.
    - **Private Role Reveal:** Gothic medallion with custom SVG sigil, character name, team & alignment badge (strictly showing `shownCharacterId` for Drunk/Lunatic), full ability text, and explicit **"I Remember My Role — Hide & Pass"** confirmation button.
    - **Completion GM Unlock Gate (`phase === 'unlock'`):** Neutral velvet screen (*"All Roles Assigned — Return Device to Storyteller"*) protected by `HoldToUnlockButton` (1.5s hold or configured 4-digit PIN).

- [ ] **Step 1: Write failing test in `src/components/draw/__tests__/RoleDrawFlow.test.tsx`**

Test:
- For a 3-seat custom draw deck containing a `drunk` whose `shownCharacterId` is `'washerwoman'`, stepping through the reveal displays `"Washerwoman"` and `"Good"`, and NEVER renders `"Drunk"` or remaining bag contents.
- After the final player clicks **"I Remember My Role — Hide & Pass"**, the screen transitions to the GM Unlock Gate (*"Return Device to Storyteller"*) rather than showing the Grimoire.
- Completing the hold-to-unlock calls `UNLOCK_GRIMOIRE` and transitions phase to `'grimoire'`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/components/draw/__tests__/RoleDrawFlow.test.tsx`
Expected: FAIL with missing module.

- [ ] **Step 3: Implement `src/components/draw/RoleDrawFlow.tsx`**

Include subtle reveal animation (CSS opacity/scale transition), clear low-light contrast, and a tiny discreet corner "Abort Draw" menu gated by confirmation in case the GM needs to restart setup.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/components/draw/__tests__/RoleDrawFlow.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/draw/
git commit -m "feat: add zero-spoiler pass-around Role Draw flow and GM Unlock Gate"
```

---

### Task 8: Live Storyteller Grimoire — Circular Town Square & Seat Inspector

**Files:**
- Create: `src/components/grimoire/TownSquareRing.tsx`, `src/components/grimoire/SeatInspectorSheet.tsx`, `src/components/grimoire/GrimoireScreen.tsx`
- Test: `src/components/grimoire/__tests__/GrimoireScreen.test.tsx`

**Interfaces:**
- Consumes: `useGame`, `resolveCharacter`, `getActiveJinxes`, `detectPostDrawPrompts`, `TokenMedallion`, `ModalSheet`, plus drawers from Task 9 (passed/wired cleanly via Grimoire toolbar state).
- Produces:
  - `computeRingLayout(seatCount: number, containerWidth: number, containerHeight: number)` exported from `TownSquareRing.tsx` — computes clockwise seat coordinates `(x, y)` starting at 12 o'clock (`-90deg`) and adaptive medallion diameter so 5–20 seats fit cleanly on `375px` mobile through desktop without NaN or overlap.
  - `TownSquareRing` — renders the circular felt Grimoire ring, orbiting reminder chips per seat, center live telemetry hub (Phase pill `Night 1`/`Day 1`, Alive count, Votes needed `ceil(alive/2)`, Good/Evil breakdown, active Fabled/Loric pills, Demon Bluffs shortcut), and Night 1 Post-Draw banner for *Marionette* (with **"Auto-Pick Demon Neighbor"** + manual tap + warning if neither neighbor is Good) and *Lord of Typhon*.
  - `SeatInspectorSheet` — full classic GM seat controls: Toggle Alive/Dead shroud, Toggle Ghost Vote, Add/Remove Reminder Tokens (grouped: In-Play Characters, Generic Statuses `Poisoned`/`Drunk`/`Protected`/`Dead`/`Mad`/`No Ability`/`Safe`/`Red Herring`, Custom Text), Change Character (script-first searchable picker + All Characters), Set Perceived Role, Flip Alignment, Swap Seat Position, Rename Player, Remove Traveller, and Private Seat Notes.
  - `GrimoireScreen` — Top bar (Script title, Phase advance, Undo, Session Menu with Export/Import/New Game/Clear All), `TownSquareRing`, and sticky bottom Storyteller Utility Dock (Night Order, Flash Cards, Nominations, Bluffs, Travellers/Fabled, Player Script).

- [ ] **Step 1: Write failing test in `src/components/grimoire/__tests__/GrimoireScreen.test.tsx`**

Test:
- **Review Focus pin:** `computeRingLayout(20, 375, 520)` returns 20 finite coordinates strictly inside `[0, 375] x [0, 520]` with positive medallion size and non-overlapping minimum center spacing.
- Clicking a seat opens `SeatInspectorSheet`, toggling **Dead** renders the dead shroud and decrements Alive count, adding `"Poisoned"` reminder displays the `"Poisoned"` chip on the seat, changing character updates the seat's displayed role, and clicking **Undo** reverts the last action.
- **Review Focus pin:** When Marionette is flagged and both Demon neighbors are Evil Minions, the Night 1 banner renders the warning text and still lets the GM tap/dismiss cleanly.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/components/grimoire/__tests__/GrimoireScreen.test.tsx`
Expected: FAIL with missing modules.

- [ ] **Step 3: Implement `TownSquareRing.tsx`, `SeatInspectorSheet.tsx`, and `GrimoireScreen.tsx`**

Ensure responsive container measurement via `ResizeObserver` (with safe fallback dimensions for jsdom/SSR), tactile felt radial gradient backdrop, and clean touch-first controls.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/components/grimoire/__tests__/GrimoireScreen.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/grimoire/TownSquareRing.tsx src/components/grimoire/SeatInspectorSheet.tsx src/components/grimoire/GrimoireScreen.tsx src/components/grimoire/__tests__/GrimoireScreen.test.tsx
git commit -m "feat: add circular Town Square Grimoire, Seat Inspector, and Storyteller workspace"
```

---

### Task 9: Night Order, Silent Flash Cards, Day Nominations, Fabled/Travellers, Player Script Sheet & Final App Wiring

**Files:**
- Create: `src/components/grimoire/NightOrderDrawer.tsx`, `src/components/grimoire/FlashCardOverlay.tsx`, `src/components/grimoire/NominationsDrawer.tsx`, `src/components/grimoire/TravellersFabledModal.tsx`, `src/components/grimoire/PlayerScriptSheet.tsx`
- Modify: `src/components/grimoire/GrimoireScreen.tsx`, `src/App.tsx`
- Test: `src/components/grimoire/__tests__/GrimoireTools.test.tsx`

**Interfaces:**
- Consumes: `useGame`, `buildNightSteps`, `getActiveJinxes`, `ALL_CHARACTERS`, `resolveCharacter`, `TokenMedallion`, `HoldToUnlockButton`, `ModalSheet`.
- Produces:
  - `NightOrderDrawer` — First Night / Other Nights tabs (auto-synced to `dayNumber`), In-Play Only vs Full Script toggle, seat badges + Dead/Poisoned/Drunk warnings, completion checkboxes, and 1-tap **"Flash Card"** launch per step.
  - `FlashCardOverlay` — Full-screen ultra-high-contrast night display with all presets from Spec Section 5.5 (Minions, Demon, Not in Play / 3 Bluffs, This Character Selected You, You Are..., This Player Is..., Make Your Choice, Custom Free-Text + 1–3 Tokens).
  - `NominationsDrawer` — Log Nominator → Nominee, tap voters or increment tally against `ceil(alive / 2)`, highlight **"On the Block"**, track already-nominated / already-voted-as-nominator today, and 1-tap **"Execute"** placing the shroud on the nominee.
  - `TravellersFabledModal` — Add late-joining Traveller at chosen seat index (Good/Evil), Exile Traveller, and toggle Fabled/Loric modifiers mid-game.
  - `PlayerScriptSheet` — Spoiler-free full-screen reference grouped by Townsfolk/Outsiders/Minions/Demons + Travellers/Fabled/Loric + Active Jinxes (automatically scoped to In-Play characters when script pool > 30, with search input & filter chips). Returning to Grimoire triggers an inline **GM Unlock Gate** modal (`HoldToUnlockButton`).
  - `src/App.tsx` — Wires `GameProvider` and phase router (`home` | `setup` | `draw` | `unlock` | `grimoire` | `player-script`).

- [ ] **Step 1: Write failing test in `src/components/grimoire/__tests__/GrimoireTools.test.tsx`**

Test:
- `NightOrderDrawer` hides `Minion Info` & `Demon Info` on a 5-player Teensyville game and shows Poisoned warning for a poisoned Washerwoman.
- `FlashCardOverlay` renders the 3 Demon Bluff names when opened with `"These characters are not in play"`.
- `NominationsDrawer` computes `votesNeeded = 4` for 7 alive players, marks nominee **On the Block** at 4 votes, and clicking **Execute** sets that seat's `isDead = true`.
- **Review Focus pin:** `PlayerScriptSheet` on a >30-character Mix Editions pool scopes displayed Jinxes to In-Play characters by default and provides search filtering; clicking **"Return to Grimoire"** opens the GM Unlock Gate instead of immediately switching `phase` to `'grimoire'`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/components/grimoire/__tests__/GrimoireTools.test.tsx`
Expected: FAIL with missing modules.

- [ ] **Step 3: Implement all 5 Grimoire tool components, wire them into `GrimoireScreen.tsx` and `src/App.tsx`**

Ensure Demon Bluffs tray inside `GrimoireScreen` allows editing bluffs and launching the *"These characters are not in play"* flash card in one tap, and `App.tsx` renders every phase cleanly.

- [ ] **Step 4: Run full test suite, typecheck, and production PWA build**

Run: `npx vitest run && npm run typecheck && npm run build`
Expected:
- All Vitest suites PASS (0 failures).
- `tsc --noEmit` exits 0.
- `vite build` exits 0 and emits `dist/index.html`, `dist/manifest.webmanifest`, and `dist/sw.js`.

- [ ] **Step 5: Commit**

```bash
git add src/components/grimoire/ src/App.tsx
git commit -m "feat: complete Night Order, Flash Cards, Nominations, Travellers/Fabled, and locked Player Script Sheet"
```
