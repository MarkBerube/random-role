export type ChangelogEntryType = 'fix' | 'feature';

export interface ChangelogItem {
  type: ChangelogEntryType;
  text: string;
}

export interface ChangelogRelease {
  id: string;
  title: string;
  date: string;
  commits?: string[];
  summary: string;
  items: ChangelogItem[];
}

export const CHANGELOG_RELEASES: ChangelogRelease[] = [
  {
    id: 'table-qol-qr-timer-rosters-history',
    title: 'In-Person Table QoL: QR Script Share, Day Timer, Rosters, History & Shortcuts',
    date: '2026-12-27',
    summary:
      'Added spoiler-free QR script sharing for players\' phones, Day Discussion countdown timer, saved player rosters, live circle rotation & chair shifting, guided Night Order auto-return, keyboard shortcuts, Past Game History archive, rule-engine modularization, and repo browser E2E checks.',
    items: [
      {
        type: 'feature',
        text: 'QR Code & Spoiler-Free Companion Script Links: share any curated or custom script (plus active Fabled/Loric rules) via a scannable QR code in Player Script Sheet or Session Menu; scanning opens a 100% spoiler-free read-only reference view on players\' phones with zero backend.',
      },
      {
        type: 'feature',
        text: 'Day Discussion Countdown Timer: live header badge & modal with 2m/3m/5m/7m/10m presets, custom durations, +1m extension, Start/Pause/Reset, and optional Web Audio chime + vibration when time expires.',
      },
      {
        type: 'feature',
        text: 'Saved Player Rosters & Live Circle Orientation: save/load/delete recurring friend groups with 1-tap Shuffle Seating in Bag Setup, plus Rotate Circle CW/CCW and Move Seat Earlier/Later in Grimoire (all undoable with automatic nomination/execution index remapping).',
      },
      {
        type: 'feature',
        text: 'Guided Night-Walkthrough Loop & Desktop Keyboard Shortcuts: closing a Flash Card or Silent Picker launched from Night Order now auto-checks that step and reopens Night Order; added Ctrl/Cmd+Z (Undo), Ctrl/Cmd+Shift+Z (Redo), N (Night Order), F (Flash Cards), V (Nominations), T (Timer), and S (Stats), strictly disabled during Flash Cards.',
      },
      {
        type: 'feature',
        text: 'Past Game History Archive: archive finished games from Post-Game Grim Reveal into a persistent History archive with Good/Evil win tallies, full seat & event log playback, and copyable recaps.',
      },
      {
        type: 'fix',
        text: 'Codebase & QA hardening: removed a duplicated triggerAlerts dead-code block inside NominationsDrawer\'s useEffect, extracted pure engine modules (nominationRules.ts and flashCardHints.ts), and promoted headless Chromium mobile/desktop visual QA into npm run test:e2e.',
      },
    ],
  },
  {
    id: 'grim-reveal-redo-log-codesplit',
    title: 'Post-Game Grim Reveal, Redo, Event Log & Performance Upgrade',
    date: '2026-12-27',
    commits: ['1aa910f'],
    summary:
      'Added Post-Game Grim Reveal with one-tap copyable recap, Night-by-Night Event Log, Redo alongside Undo, code-split production bundles, and mobile/desktop Chromium visual QA fixes.',
    items: [
      {
        type: 'feature',
        text: 'Post-Game Grim Reveal & Event Log modal (in Session menu): declare Good/Evil Winner, review every player\'s true/perceived/mad/granted roles, Demon bluffs & active modifiers, inspect the chronological Night-by-Night Event Log, and copy a formatted text recap to clipboard.',
      },
      {
        type: 'feature',
        text: 'Redo button alongside Undo in the Grimoire header (up to 30 steps) plus automatic chronological Game Event Logging for deaths, resurrections, executions, exiles, role swaps, Fang Gu jumps, Imp starpasses, alignment flips, Travellers, and phase advances.',
      },
      {
        type: 'feature',
        text: 'Route-level React.lazy code-splitting and vendor/catalog chunking cut the main JS entry bundle from 688 kB down to 123 kB (35 kB gzip) with zero Vite chunk-size warnings.',
      },
      {
        type: 'fix',
        text: 'Mobile visual QA polish (verified in headless Chromium at 390×844 and 1280×800): aligned bottom Storyteller dock icon baselines across single-line labels and prevented Grim Reveal modal title truncation on small phones.',
      },
    ],
  },
  {
    id: 'cycles-17-46-complete-audit',
    title: 'Cycles 17–46 Complete 181-Character, Fabled/Loric & State Machine Audit',
    date: '2026-12-27',
    commits: ['b947345'],
    summary:
      'Thirty targeted character-by-character audit cycles across TB, BMR, S&V, Carousel, Fabled, Loric, UI geometry, and reducer boundary hardening — verified with 200-game Grand Master E2E fuzzing.',
    items: [
      {
        type: 'feature',
        text: 'TB & BMR Audit (Cycles 17–21): Washerwoman & Investigator Night 1 ST Refs, Fortune Teller missing Red Herring check, lethal Demon protection/bounce callouts (Mayor bounce, Soldier, Sailor, Fool, Safe/Protected, Assassin protection bypass), Butler Master display in Nominations, Spy + Virgin misregistration alert, Sailor/Innkeeper/Professor ST helpers, Lunatic 5–6p Teensyville note, Pukka previous-target & Shabaloth regurgitation ST Refs, and Po one-tap "+ Charge 3 Attacks" helper.',
      },
      {
        type: 'fix',
        text: 'Sects & Violets Audit (Cycles 22–26): Fixed Vigormortis dead-Minion Townsfolk neighbor detection to properly skip non-Townsfolk (Outsiders/Minions/Travellers); added Mathematician Abnormal counter & Drunk/Lunatic/Marionette jinxes, Dreamer Spy/Recluse misregistration alert, Sage Demon & Juggler Correct ST Refs, Philosopher + Bounty Hunter jinx, dead Sweetheart missing-Drunk warning, Evil Twin Night 1 check, Deviant exile protection alert, Harlot reveal card, No Dashii Other-Night neighbor ST Ref, and Vortox + Banshee jinx.',
      },
      {
        type: 'fix',
        text: 'Carousel Good & Travellers Audit (Cycles 27–31): Added Balloonist last-Know type & Cult Leader living-neighbor ST Refs, Lycanthrope Good vs Faux Paw/Evil ST Ref, Engineer + Legion/Summoner jinxes, Farmer living Good candidates, Preacher + Legion/Organ Grinder/Summoner/Vizier jinxes & one-tap Preacher reveal card, Puzzlemaster Night 1 Dusk setup check, Plague Doctor script-jinx alerts, Cacklejack Not Me ST Ref, and Gangster living-neighbors voting note.',
      },
      {
        type: 'feature',
        text: 'Carousel Evil & Multi-Demon Audit (Cycles 32–36): Fearmonger NEW vs SAME Fear target detection with one-tap Clear Old Fear, Mezepheles Turns Evil / Widow Knows / Organ Grinder Drunk / Lleech Host ST Refs, Wraith + Magician jinx, Kazali Night 1 jinxes (Choirboy+King, Huntsman+Damsel, Bounty Hunter, Soldier/Goon), Al-Hadikhia 3-player silence helper & two-living-Al-Hadikhias Scarlet Woman jinx, and Lil\' Monsta one-tap Move "Is the Demon" transfer.',
      },
      {
        type: 'fix',
        text: 'Fabled, Loric & UI Audit (Cycles 37–41): Added Duchess Visitor Evil count & Toymaker final-night skip ST Refs, Stormcaught night-death immunity alert in Flash Card, Hindu & Ventriloquist execution alerts in Nominations, and fixed TownSquareRing to suppress false Evil-win banners in Atheist games and support granted Voudon/Banshee abilities.',
      },
      {
        type: 'fix',
        text: 'Reducer Boundary & State Machine Hardening (Cycles 42–46): Guarded all seat actions (EXECUTE_SEAT, TOGGLE_DEAD, ADD_REMINDER, CHANGE_SEAT_ROLE, FLIP_ALIGNMENT) against out-of-bounds indices and blank reminder labels; preserved Preacher "No Ability" across resurrection while clearing self-spent "No Ability" on resurrection, SWAP_CHARACTERS, IMP_STARPASS, and FANG_GU_JUMP.',
      },
    ],
  },
  {
    id: 'cycles-7-16-deep-audit',
    title: 'Cycles 7–16 Deep Wiki Rules, Jinxes & Reliability Audit',
    date: '2026-12-27',
    commits: ['25dd3c2'],
    summary:
      'Ten full audit cycles covering remaining official Djinn jinxes, Imp Starpass, nominations/executions, dead-ability ST Refs, bag setup, Seat Inspector, Travellers/Stats, and persistence hardening.',
    items: [
      {
        type: 'fix',
        text: 'Added missing official Magician + Spy, Magician + Widow, and Magician + Legion jinxes to the catalog; Vizier in play now properly disables Magician in Minion/Demon Info, while Spy/Widow warn to remove Demon & Magician tokens and poison Damsel.',
      },
      {
        type: 'fix',
        text: 'Added live jinx enforcement & callouts for Pit-Hag (blocks Heretic, warns on Evil Cult Leader/Goon/Ogre/Politician), Hatter (Leviathan Day > 5, Legion, Lil\' Monsta), Summoner (dead Zombuul, Legion, Lord of Typhon, Kazali, in-play Demon), Mastermind (Al-Hadikhia/Lleech/Vigormortis), and Vizier (Fearmonger/Investigator/Alsaahir).',
      },
      {
        type: 'fix',
        text: 'Enabled Leviathan & Riot Other-Night alive-only Pickers when Banshee/Ravenkeeper/Sage/Farmer are on script; added live jinx alerts for Cannibal (Butler/Zealot/Juggler/Poppy Grower), Boffin forbidden/no-flip abilities, Alchemist (Boffin/Spy/Widow/Wraith/Mastermind/Marionette), Ogre (Recluse/Spy), Chambermaid + Mathematician, Al-Hadikhia + Princess, and King with Leviathan/Riot.',
      },
      {
        type: 'fix',
        text: 'Nominations & Voting audit: added Vizier/Psychopath + Lil\' Monsta jinx alerts, Organ Grinder + Butler/Minstrel/Preacher jinx notes, on-the-block alerts for Klutz, Moonchild, Plague Doctor, Hatter, Barber & Zombuul, Day 5 Leviathan + Mayor / Day 3 Riot + Mayor / Day 1 Princess triggers, and granted Bureaucrat/Thief/Banshee/Voudon voting support.',
      },
      {
        type: 'fix',
        text: 'Night Order & Dead-Ability audit: added No Ability warnings for spent/Preacher-silenced seats, informative on-death ST Refs for Ravenkeeper/Sage/Farmer/Banshee/Barber/Hatter/Sweetheart/Plague Doctor/Poppy Grower/Moonchild, live ST Refs for Choirboy, Grandmother, Bounty Hunter Known status, Juggler Night 3+, and Vigormortis dead-Minion Townsfolk neighbors.',
      },
      {
        type: 'feature',
        text: 'Atomic, undoable Imp Starpass workflow in Flash Card (prioritizing Scarlet Woman when 5+ non-Travellers live), Nightwatchman one-tap reveal card, one-tap Mark Actor No Ability for once-per-game pickers, Harlot not-yourself enforcement, and Night-1 non-lethal guards for Lleech, Kazali & Pukka.',
      },
      {
        type: 'fix',
        text: 'Bag Setup & Seat Inspector audit: Atheist + Evil mutual-exclusion detection, safer Drunk/Marionette auto-perceived defaults (avoiding orphaned Huntsman/Choirboy), 6-bluff support for Marionette + Snitch, granted-ability reminders in Seat Inspector, Spirit of Ivory flip-limit warning, stale Pixie mad role & old No Ability cleanup on role change, and dead Fearmonger/Boffin Dusk cleanup.',
      },
      {
        type: 'fix',
        text: 'Travellers, Stats & Persistence audit: custom homebrew Travellers in Travellers modal, Heretic/Evil Twin/Leviathan telemetry & Active Fabled/Loric badges in Storyteller Stats (suppressing false Evil win warning in Atheist games), crash-proof customCharacter sanitization in storage, clean full-object official JSON import, and automatic Bootlegger activation for _meta.bootlegger rules.',
      },
    ],
  },
  {
    id: 'cycle-6-changelog',
    title: 'Cycle 6 Jinxes, Fang Gu Jump & In-App Changelog',
    date: '2026-12-27',
    commits: ['1e1d620'],
    summary:
      'Atomic Fang Gu Jump workflow, Organ Grinder + Flowergirl and Poppy Grower / Magician / Marionette jinxes, plus a searchable scrollable Changelog.',
    items: [
      {
        type: 'feature',
        text: 'Scrollable Changelog modal (filterable by Bug Fixes vs Features & Rules, with instant keyword search) available from the Home header and Grimoire Session menu.',
      },
      {
        type: 'feature',
        text: 'Atomic, undoable Fang Gu Jump workflow: when Fang Gu picks an Outsider, Flash Card shows a one-tap Jump button that kills the old Fang Gu (marking Once), converts the Outsider into an Evil Fang Gu, and offers a "You are Evil Fang Gu" reveal card (plus Scarlet Woman jinx notice).',
      },
      {
        type: 'fix',
        text: 'Organ Grinder + Flowergirl official jinx: enables the Flowergirl Pick button on Other Nights when eyes-closed voting is active and lists Day voters in ST Ref.',
      },
      {
        type: 'fix',
        text: 'Added live Night Order jinx warnings for Spy/Widow + Poppy Grower (no Grimoire shown), Lil\' Monsta + Poppy Grower / Magician / Scarlet Woman, and Marionette + Magician / Snitch.',
      },
      {
        type: 'fix',
        text: 'Demon Bluffs picker now tags roles held via Granted Ability (Alchemist, Philosopher, Boffin, Pixie, etc.) as "(granted)" so Storytellers do not accidentally hand them out as bluffs.',
      },
    ],
  },
  {
    id: 'cycle-5-jinx-audit',
    title: 'Cycle 5 Deep Jinx Audit',
    date: '2026-12-27',
    commits: ['4bb3b2c'],
    summary:
      'Resolved subtle multi-role jinx interactions across Alchemist, Summoner, Organ Grinder, Lunatic-Ojo, and Bone Collector.',
    items: [
      {
        type: 'fix',
        text: 'Alchemist + Summoner jinx: switches the Alchemist-Summoner Pick button to a Demon-only character picker and warns that no bluffs are given and Evil wins if the Alchemist dies early.',
      },
      {
        type: 'fix',
        text: 'Alchemist + Organ Grinder jinx: detects when both are alive and sober, flagging that both are drunk so voting remains eyes-open.',
      },
      {
        type: 'fix',
        text: 'Lunatic perceiving Ojo (character-only fake attack) now shows the fake-attack callout and a one-tap "Show Choice to Real Demon" card displaying the chosen character token.',
      },
      {
        type: 'fix',
        text: 'Bone Collector "Has Ability" now injects First-Night-Only granted abilities (e.g. Washerwoman, Chef, Noble) into Other Nights so the revived ability actually wakes.',
      },
    ],
  },
  {
    id: 'cycle-4-adversarial-audit',
    title: 'Cycle 4 Adversarial Rules & UI Audit',
    date: '2026-12-27',
    commits: ['e103f62'],
    summary:
      'Fixed self-targeting character picks, Pit-Hag jinx guardrails, Lunatic/Boffin flash cards, and Seat Inspector state resets.',
    items: [
      {
        type: 'fix',
        text: 'Ojo choosing Ojo (self-kill) and Courtier choosing Courtier (self-drunk) now resolve to themselves instead of falsely reporting "Not in play".',
      },
      {
        type: 'fix',
        text: 'Pit-Hag official jinxes: allows up to 3 Village Idiots, blocks creating a Leviathan after Day 5, and notes that the Storyteller chooses the target when creating a Damsel.',
      },
      {
        type: 'feature',
        text: 'Lunatic Night Order card adds a fake-attack callout and one-tap "Show Choice to Real Demon" flash card; Boffin Night Order card now supports Lil\' Monsta babysitters.',
      },
      {
        type: 'fix',
        text: 'Seat Inspector resets open role/swap pickers and search filters when switching directly from one seat to another.',
      },
    ],
  },
  {
    id: 'cycle-3-wiki-audit',
    title: 'Cycle 3 BotC Wiki Rules Audit',
    date: '2026-12-27',
    commits: ['00db978'],
    summary:
      'Targeted rules fixes for Barber swaps, Snake Charmer poison cleanup, Dusk dead-source cleanup, Boffin droisoning, Ojo dead-holder sinks, and Mutant execution guards.',
    items: [
      {
        type: 'fix',
        text: 'Barber swap warning now allows the Demon to swap themselves with a non-Demon, warning only when two Demons are chosen.',
      },
      {
        type: 'fix',
        text: 'Leaving Snake Charmer via swap or role change automatically clears the self-inflicted Snake Charmer Poisoned reminder.',
      },
      {
        type: 'fix',
        text: 'Dead Philosopher, Cerenovus, and Harpy now trigger Dusk cleanup for lingering Drunk, Mad, 2nd, and Mad Role badges.',
      },
      {
        type: 'fix',
        text: 'Boffin Night Order notes that the Demon\'s granted Boffin ability still works even while the Demon is drunk or poisoned.',
      },
      {
        type: 'fix',
        text: 'Summoner + Poppy Grower jinx switches Summoner Pick to Demon-only character selection.',
      },
      {
        type: 'fix',
        text: 'Added ST alerts for Ojo choosing an already-dead in-play character (kill sink), Pit-Hag Demon creation (arbitrary night deaths), Gambler disguised/Recluse misregistration, one-tap Cerenovus "Clear previous Mad", and Seat Inspector warnings for droisoned Mutant or duplicate same-day executions.',
      },
    ],
  },
  {
    id: 'cycles-1-2-madness-pickers',
    title: 'Mad Role Tracking, Granted Abilities & Cycles 1–2 Wiki Audit',
    date: '2026-12-27',
    commits: ['791ea85'],
    summary:
      'First-class Mad Role & Granted Ability tracking, Character-Only & Player+Character silent night pickers, atomic role swaps, and two full cycles of official Wiki rule fixes.',
    items: [
      {
        type: 'feature',
        text: 'Dedicated Mad Role tracking (violet "Mad: <Role>" token medallion badge) and Seat Inspector picker prioritizing in-play Townsfolk for Pixie and Cerenovus.',
      },
      {
        type: 'feature',
        text: 'Granted Ability tracking (teal "Has: <Role>" badge) with automatic Night Order waking for Alchemist, Philosopher, Boffin, Cannibal, Apprentice, and Pixie, plus one-tap Pixie "Gain Ability".',
      },
      {
        type: 'feature',
        text: 'Silent Night Character-Only pickers (Ojo, Philosopher, Courtier, Engineer, Hatter) and Player + Character pickers (Cerenovus, Pit-Hag, Gambler, Summoner), plus atomic role swaps for Barber & Snake Charmer.',
      },
      {
        type: 'fix',
        text: 'Removed erroneous Night Order Pick buttons (Pixie, Balloonist, Cult Leader, Barista, and Night-1 Godfather / Lord of Typhon / Summoner), added missing Pick buttons for Ravenkeeper & Ogre, and enforced Dead-only, Not-yourself, and No-Travellers picker rules.',
      },
      {
        type: 'fix',
        text: 'Enforced Beggar always sober & healthy, Tea Lady live neighbor execution survival detection, Witch <= 3 alive offline rule, Lleech Host & Vortox no-execution alerts, Vizier / Riot Day 3 notes, Mezepheles / Yaggababble secret phrase cards, Cannibal + Princess jinx, and stale Granted Ability cleanup on role change.',
      },
    ],
  },
  {
    id: '5-round-playtest-fixes',
    title: '5-Round Playtest Bug Fixes',
    date: '2026-12-23',
    commits: ['041426a'],
    summary:
      'Fixed Day->Night nomination indexing, Butcher/Legion voting edge cases, silent target picker safety, and corrupted state sanitization.',
    items: [
      {
        type: 'fix',
        text: 'Flowergirl & Town Crier Day->Night off-by-one bug: Night 2 now correctly inspects Day 1 nominations instead of an empty Night-2 bucket.',
      },
      {
        type: 'fix',
        text: 'Dead Courtier triggers dead-source reminder cleanup instead of continuing its 3-day countdown; Clockmaker + Summoner measures distance to the other Minion instead of 0 to itself.',
      },
      {
        type: 'fix',
        text: 'Butcher 2nd execution now succeeds after a superseded 1st-round nomination; re-executing a dead player no longer grants a free ghost vote; failed Evil-only Legion votes no longer block a lower valid vote.',
      },
      {
        type: 'fix',
        text: 'Toymaker 5–6 player toggle syncs Demon bluffs immediately; Silent Picker enforces Hold-to-Unlock, reload lock, Skip cleanup, and deduplicated reminders; hardened session storage sanitizer for corrupted scripts or nominations.',
      },
    ],
  },
  {
    id: 'live-stats-silent-picker',
    title: 'Storyteller Live Stats, First Night Persistence & Silent Target Picker',
    date: '2026-12-22',
    commits: ['ef987c3'],
    summary:
      'Added real-time town telemetry, persistent First Night checkboxes, and spoiler-free pass-the-phone night target selection.',
    items: [
      {
        type: 'feature',
        text: 'Storyteller Live Stats modal with interactive ghost vote toggles, weighted voting power, alignment & team breakdown, and active reminder summary.',
      },
      {
        type: 'feature',
        text: 'Silent Player Target Picker with spoiler-free seat grid and Hold-to-Unlock Storyteller handback screen.',
      },
      {
        type: 'fix',
        text: 'First Night checkmarks now persist across Day 2+ and unrelated Undo actions while Other Nights checkmarks reset cleanly each night.',
      },
    ],
  },
  {
    id: 'complete-wiki-audit-spoiler-fixes',
    title: 'Complete BotC Wiki Audit & Zero-Spoiler Hardening',
    date: '2026-12-18',
    commits: ['77ae191'],
    summary:
      'Aligned all 181 characters and Djinn jinxes with the official Wiki, fixed bag builder edge cases, and closed all player-facing spoiler leaks.',
    items: [
      {
        type: 'feature',
        text: 'Aligned all 181 characters, Djinn jinxes (+32 added, 23 updated), official night order, Standard Amy Order sorting, and canonical Extension Cord script.',
      },
      {
        type: 'fix',
        text: 'Bag builder fixes for Lord of Typhon, Xaan, Hermit + Huntsman, Choirboy, Village Idiot, Pope, Atheist/Legion, Summoner 5–6p bluffs, Lil\' Monsta toggle, and mutual-exclusion jinxes.',
      },
      {
        type: 'fix',
        text: 'Added Survives Execution handling, Day->Night execution retention for Undertaker / Cannibal / Zombuul, Resurrection clearing No Ability & restoring ghost vote, droison-aware voting, Undo restoring seat names, and Traveller departure preserving On-the-Block.',
      },
      {
        type: 'fix',
        text: 'Eliminated spoiler leaks in Player Script Sheet, Flash Card preset switching, Home PIN resume, Role Draw hold-to-abort, and Tor blind launch; fixed mobile Town Square ring geometry.',
      },
    ],
  },
  {
    id: 'weighted-voting-exile-wiki-rules',
    title: 'Weighted Voting, Traveller Exile & Official Wiki Mechanics',
    date: '2026-12-18',
    commits: ['9a23d33', '2a7ae5d'],
    summary:
      'Implemented weighted vote modifiers, official Traveller Exile math, Tor blind draw, Pope duplicates, Ferryman, Info Tokens, and Dusk reminder audit.',
    items: [
      {
        type: 'feature',
        text: 'Weighted voting support for Bureaucrat (x3), Thief (-1), Banshee (x2), and God of Ug (x2), plus Zombuul / Vigormortis dead-ability night notes and Organ Grinder alert.',
      },
      {
        type: 'feature',
        text: 'Official Traveller Exile voting (ceil(total/2), free for dead players, does not count as an execution), Tor blind draw, Pope duplicates, Ferryman ghost-vote restore, physical Info Tokens, and Dusk reminder cleanup audit.',
      },
    ],
  },
  {
    id: 'expansion-rules-and-launch',
    title: 'Expansion Rules Enforcement & Initial Launch',
    date: '2026-12-17',
    commits: ['f00f550', '005cd93', 'b63700d', '3f9f910'],
    summary:
      'Initial offline-capable Clocktower Grimoire & Role Drawer launch plus expansion rules hardening verified by 200-game fuzz playtests.',
    items: [
      {
        type: 'fix',
        text: 'Enforced Voudon voting rules (only dead players + Voudon vote), prevented invalid Legion + Atheist bags, and verified Trouble Brewing, Bad Moon Rising, Sects & Violets, and Carousel with 200-game fuzz tests.',
      },
      {
        type: 'feature',
        text: 'Initial launch of Clocktower Grimoire & zero-spoiler pass-around Role Drawer PWA with 181 bundled characters, Night Order, Nominations, Flash Cards, and Custom Script JSON import/builder.',
      },
    ],
  },
];
