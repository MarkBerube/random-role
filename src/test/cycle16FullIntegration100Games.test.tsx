import { describe, it, expect } from 'vitest';
import { CURATED_SCRIPTS, resolveCharacter } from '../data/catalog';
import { CHANGELOG_RELEASES } from '../data/changelog';
import { buildNightSteps } from '../engine/nightOrder';
import { rollRandom25Script, exportScriptJson, parseScriptJson } from '../engine/scriptIO';
import { findMutualExclusionConflicts } from '../engine/bagBuilder';
import { createInitialState, gameReducer } from '../state/gameReducer';
import { sanitizeGameState } from '../state/storage';

describe('Cycle 16 Full-Game 100-Round Cross-Edition Integration Stress Test & Changelog Sync', () => {
  it('1. 100 complete multi-day games across TB, BMR, SnV, Extension Cord & random 25-role mixes maintain every state invariant', () => {
    for (let g = 0; g < 100; g++) {
      const script =
        g < 40
          ? CURATED_SCRIPTS[g % CURATED_SCRIPTS.length]
          : rollRandom25Script(['tb', 'bmr', 'snv', 'carousel'], `E2E Mix ${g}`);
      const isTeensyScript = script.characterIds.length <= 14;
      const playerCount = isTeensyScript ? 5 + (g % 2) : 5 + (g % 11); // 5..6 for Teensy scripts, 5..15 for full scripts

      let st = createInitialState();
      st = gameReducer(st, { type: 'SELECT_SCRIPT', script });
      st = gameReducer(st, { type: 'SET_PLAYER_COUNT', count: playerCount });
      st = gameReducer(st, { type: 'AUTO_BUILD_BAG' });

      const activeBagIds = st.bag.filter((b) => b.count > 0).map((b) => b.characterId);
      expect(findMutualExclusionConflicts(activeBagIds, st.hasLilMonsta)).toHaveLength(0);

      // Start Role Draw and pass through every player without spoilers
      st = gameReducer(st, { type: 'START_ROLE_DRAW' });
      expect(st.phase).toBe('draw');
      expect(st.drawDeck).toHaveLength(playerCount);

      for (let p = 0; p < playerCount; p++) {
        st = gameReducer(st, { type: 'REVEAL_CURRENT_DRAW' });
        expect(st.drawRevealed).toBe(true);
        const tok = st.drawDeck[st.drawCursor];
        expect(tok.shownCharacterId).not.toBe('drunk');
        expect(tok.shownCharacterId).not.toBe('marionette');
        expect(tok.shownCharacterId).not.toBe('lunatic');
        st = gameReducer(st, { type: 'HIDE_AND_ADVANCE_DRAW' });
      }
      expect(st.phase).toBe('unlock');
      expect(st.seats).toHaveLength(playerCount);

      // Unlock Grimoire and run Night 1 -> Day 1 -> Night 2 -> Day 2
      st = gameReducer(st, { type: 'UNLOCK_GRIMOIRE' });
      expect(st.phase).toBe('grimoire');

      const n1 = buildNightSteps(
        'first',
        st.activeScript!.characterIds,
        st.seats,
        [...st.activeFabledIds, ...st.activeLoricIds],
        st.activeScript!.customCharacters ?? [],
        true,
        {
          hasLilMonsta: st.hasLilMonsta,
          dayNumber: 1,
          startingOutsiderCount: st.startingOutsiderCount,
        }
      );
      expect(n1[0].id).toBe('dusk');
      expect(n1[n1.length - 1].id).toBe('dawn');

      // Check off Night 1 steps
      for (const step of n1.slice(0, 3)) {
        st = gameReducer(st, { type: 'TOGGLE_NIGHT_CHECK', stepId: `first:${step.id}` });
      }

      // Advance to Day 1, run nomination & execution
      st = gameReducer(st, { type: 'ADVANCE_PHASE' });
      expect(st.dayPhase).toBe('day');
      expect(st.dayNumber).toBe(1);

      const voters = st.seats.slice(0, Math.ceil(playerCount / 2)).map((s) => s.index);
      st = gameReducer(st, {
        type: 'LOG_NOMINATION',
        nominatorIndex: 0,
        nomineeIndex: 1,
        voters,
      });
      st = gameReducer(st, { type: 'EXECUTE_SEAT', seatIndex: 1, survives: g % 7 === 0 });
      expect(st.executedTodayIndex).toBe(1);
      expect(st.executedDiedToday).toBe(g % 7 !== 0);

      // Optionally add + exile + remove a Traveller mid-game
      if (g % 5 === 0) {
        st = gameReducer(st, {
          type: 'ADD_TRAVELLER',
          characterId: 'bureaucrat',
          name: 'LateTrav',
          alignment: g % 2 === 0 ? 'good' : 'evil',
          insertAt: 2,
        });
        expect(st.seats).toHaveLength(playerCount + 1);
        st = gameReducer(st, { type: 'EXILE_TRAVELLER', seatIndex: 2 });
        expect(st.seats[2].isDead).toBe(true);
        st = gameReducer(st, { type: 'REMOVE_TRAVELLER', seatIndex: 2 });
        expect(st.seats).toHaveLength(playerCount);
      }

      // Advance to Night 2 -> First Night checks persist, Night 2 steps build cleanly
      st = gameReducer(st, { type: 'ADVANCE_PHASE' });
      expect(st.dayPhase).toBe('night');
      expect(st.dayNumber).toBe(2);
      expect(st.checkedNightIds.some((id) => id.startsWith('first:'))).toBe(true);

      const n2 = buildNightSteps(
        'other',
        st.activeScript!.characterIds,
        st.seats,
        [...st.activeFabledIds, ...st.activeLoricIds],
        st.activeScript!.customCharacters ?? [],
        true,
        {
          hasLilMonsta: st.hasLilMonsta,
          dayNumber: 2,
          nominationDay: 1,
          startingOutsiderCount: st.startingOutsiderCount,
          nominations: st.nominations,
          executedTodayIndex: st.executedTodayIndex,
          executedDiedToday: st.executedDiedToday,
        }
      );
      expect(n2[0].id).toBe('dusk');
      expect(n2[n2.length - 1].id).toBe('dawn');

      // Test Imp starpass or role change + Undo + persistence round-trip
      const impSeat = st.seats.find((s) => s.characterId === 'imp' && !s.isDead);
      const minionSeat = st.seats.find(
        (s) =>
          !s.isDead &&
          resolveCharacter(s.characterId)?.team === 'minion' &&
          s.index !== impSeat?.index
      );
      if (impSeat && minionSeat) {
        const sp = gameReducer(st, {
          type: 'IMP_STARPASS',
          oldDemonIndex: impSeat.index,
          newDemonIndex: minionSeat.index,
        });
        expect(sp.seats[impSeat.index].isDead).toBe(true);
        expect(sp.seats[minionSeat.index].characterId).toBe('imp');
        st = gameReducer(sp, { type: 'UNDO' });
        expect(st.seats[impSeat.index].isDead).toBe(false);
      }

      // Storage round-trip & script JSON round-trip
      const serialized = JSON.parse(JSON.stringify(st));
      const restored = sanitizeGameState(serialized);
      expect(restored).not.toBeNull();
      expect(restored!.seats).toHaveLength(playerCount);
      expect(restored!.dayNumber).toBe(2);

      if (g % 10 === 0) {
        const scriptJson = exportScriptJson(st.activeScript!);
        const reparsed = parseScriptJson(scriptJson);
        expect(reparsed.unknownIds).toHaveLength(0);
      }
    }
  });

  it('2. Changelog includes the Cycles 7–16 Deep Rules, Jinxes & Reliability Audit release', () => {
    const c716 = CHANGELOG_RELEASES.find((r) => r.id === 'cycles-7-16-deep-audit')!;
    expect(c716).toBeDefined();
    expect(c716.title).toMatch(/Cycles 7–16/i);
    expect(c716.items.some((i) => /Imp Starpass/i.test(i.text))).toBe(true);
    expect(c716.items.some((i) => /Magician/i.test(i.text))).toBe(true);
    expect(c716.items.some((i) => /Spirit of Ivory/i.test(i.text))).toBe(true);
    expect(c716.items.some((i) => /Bootlegger/i.test(i.text))).toBe(true);
  });
});
