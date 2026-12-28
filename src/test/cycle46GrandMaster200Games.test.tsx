import { describe, it, expect } from 'vitest';
import { CURATED_SCRIPTS, resolveCharacter } from '../data/catalog';
import { CHANGELOG_RELEASES } from '../data/changelog';
import { findMutualExclusionConflicts } from '../engine/bagBuilder';
import { buildNightSteps } from '../engine/nightOrder';
import { exportScriptJson, parseScriptJson, rollRandom25Script } from '../engine/scriptIO';
import { createInitialState, gameReducer } from '../state/gameReducer';
import { sanitizeGameState } from '../state/storage';

describe('Cycle 46: 200-Game Grand Master Cross-Edition Stress Fuzz & Changelog Sync', () => {
  it('1. 200 full multi-day games across TB, BMR, SnV, Carousel, Teensyville, Fabled & Loric maintain 100% state integrity', () => {
    const fabledMods = ['djinn', 'toymaker', 'ferryman', 'spiritofivory', 'duchess', 'sentinel'];
    const loricMods = ['pope', 'bigwig', 'godofug', 'stormcatcher', 'hindu', 'ventriloquist'];

    for (let g = 0; g < 200; g++) {
      const script =
        g < 60
          ? CURATED_SCRIPTS[g % CURATED_SCRIPTS.length]
          : rollRandom25Script(['tb', 'bmr', 'snv', 'carousel'], `GM Fuzz ${g}`);
      const isTeensyScript = script.characterIds.length <= 14;
      const playerCount = isTeensyScript ? 5 + (g % 2) : 5 + (g % 11);

      let st = createInitialState();
      st = gameReducer(st, { type: 'SELECT_SCRIPT', script });
      st = gameReducer(st, { type: 'SET_PLAYER_COUNT', count: playerCount });
      if (g % 4 === 0) {
        st = gameReducer(st, { type: 'TOGGLE_FABLED', id: fabledMods[g % fabledMods.length] });
      }
      if (g % 5 === 0) {
        st = gameReducer(st, { type: 'TOGGLE_LORIC', id: loricMods[g % loricMods.length] });
      }
      st = gameReducer(st, { type: 'AUTO_BUILD_BAG' });

      const activeBagIds = st.bag.filter((b) => b.count > 0).map((b) => b.characterId);
      expect(findMutualExclusionConflicts(activeBagIds, st.hasLilMonsta)).toHaveLength(0);

      st = gameReducer(st, { type: 'START_ROLE_DRAW' });
      expect(st.drawDeck).toHaveLength(playerCount);
      for (let p = 0; p < playerCount; p++) {
        st = gameReducer(st, { type: 'REVEAL_CURRENT_DRAW' });
        st = gameReducer(st, { type: 'HIDE_AND_ADVANCE_DRAW' });
      }
      expect(st.phase).toBe('unlock');
      st = gameReducer(st, { type: 'UNLOCK_GRIMOIRE' });
      expect(st.seats).toHaveLength(playerCount);

      // Night 1 -> Day 1 -> Night 2 -> Day 2 -> Night 3
      for (let day = 1; day <= 3; day++) {
        const nightType = day === 1 ? 'first' : 'other';
        const steps = buildNightSteps(
          nightType,
          st.activeScript!.characterIds,
          st.seats,
          [...st.activeFabledIds, ...st.activeLoricIds],
          st.activeScript!.customCharacters ?? [],
          true,
          {
            hasLilMonsta: st.hasLilMonsta,
            dayNumber: day,
            nominationDay: Math.max(1, day - 1),
            startingOutsiderCount: st.startingOutsiderCount,
            nominations: st.nominations,
            executedTodayIndex: st.executedTodayIndex,
            executedDiedToday: st.executedDiedToday,
          }
        );
        expect(steps[0].id).toBe('dusk');
        expect(steps[steps.length - 1].id).toBe('dawn');

        if (day === 3) break;

        // Advance Night -> Day
        st = gameReducer(st, { type: 'ADVANCE_PHASE' });
        expect(st.dayPhase).toBe('day');

        const nomineeIdx = (day + g) % st.seats.length;
        const voters = st.seats.slice(0, Math.ceil(st.seats.length / 2)).map((s) => s.index);
        st = gameReducer(st, {
          type: 'LOG_NOMINATION',
          nominatorIndex: 0,
          nomineeIndex: nomineeIdx,
          voters,
        });
        st = gameReducer(st, {
          type: 'EXECUTE_SEAT',
          seatIndex: nomineeIdx,
          survives: (g + day) % 6 === 0,
        });

        // Exercise out-of-bounds resilience & role swaps mid-game
        st = gameReducer(st, { type: 'EXECUTE_SEAT', seatIndex: -5, survives: false });
        if (st.seats.length >= 4 && day === 2 && g % 3 === 0) {
          st = gameReducer(st, {
            type: 'SWAP_CHARACTERS',
            seatA: 0,
            seatB: 2,
            swapAlignments: false,
            sourceCharacterId: 'barber',
          });
        }

        // Advance Day -> Next Night
        st = gameReducer(st, { type: 'ADVANCE_PHASE' });
        expect(st.dayPhase).toBe('night');
      }

      // Verify Fang Gu Jump / Imp Starpass / Undo / Storage round-trip
      const fgSeat = st.seats.find((s) => s.characterId === 'fanggu' && !s.isDead);
      const outSeat = st.seats.find(
        (s) => !s.isDead && resolveCharacter(s.characterId)?.team === 'outsider'
      );
      if (fgSeat && outSeat) {
        const jumped = gameReducer(st, {
          type: 'FANG_GU_JUMP',
          oldDemonIndex: fgSeat.index,
          newDemonIndex: outSeat.index,
        });
        expect(jumped.seats[outSeat.index].characterId).toBe('fanggu');
        st = gameReducer(jumped, { type: 'UNDO' });
      }

      const restored = sanitizeGameState(JSON.parse(JSON.stringify(st)));
      expect(restored).not.toBeNull();
      expect(restored!.seats).toHaveLength(playerCount);
      expect(restored!.seats.map((s) => s.index)).toEqual(
        Array.from({ length: playerCount }, (_, i) => i)
      );

      if (g % 25 === 0) {
        const exported = exportScriptJson(st.activeScript!);
        const reparsed = parseScriptJson(exported);
        expect(reparsed.unknownIds).toHaveLength(0);
      }
    }
  });

  it('2. Changelog lists Cycles 17–46 with accurate bugfix & rule notes', () => {
    const c1746 = CHANGELOG_RELEASES.find((r) => r.id === 'cycles-17-46-complete-audit')!;
    expect(c1746).toBeDefined();
    expect(c1746.title).toMatch(/Cycles 17–46/i);
    expect(c1746.items.some((i) => /Vigormortis/i.test(i.text))).toBe(true);
    expect(c1746.items.some((i) => /Po.*3 Attacks/i.test(i.text))).toBe(true);
    expect(c1746.items.some((i) => /Stormcaught/i.test(i.text))).toBe(true);
    expect(c1746.items.some((i) => /out-of-bounds/i.test(i.text))).toBe(true);
  });
});
