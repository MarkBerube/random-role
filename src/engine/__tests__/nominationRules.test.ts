import { describe, expect, it } from 'vitest';
import { createInitialState } from '../../state/gameReducer';
import type { GameState, NominationRecord, Seat } from '../../types/botc';
import {
  computeExecutionAlerts,
  computeNominationTriggerAlerts,
  computeVotingRuleNotes,
  STORYTELLER_NOMINEE_VALUE,
} from '../nominationRules';

function makeSeat(index: number, characterId: string, overrides: Partial<Seat> = {}): Seat {
  return {
    index,
    name: `Player ${index + 1}`,
    characterId,
    alignment: 'good',
    isDead: false,
    hasGhostVote: true,
    isTraveller: false,
    reminders: [],
    notes: '',
    ...overrides,
  };
}

function makeState(seats: Seat[], extra: Partial<GameState> = {}): GameState {
  return {
    ...createInitialState(),
    phase: 'grimoire',
    dayNumber: 1,
    dayPhase: 'day',
    seats,
    ...extra,
  };
}

describe('nominationRules engine module', () => {
  it('computes voting rule notes for Organ Grinder + Alchemist jinx, Vortox, and Gangster alive neighbors', () => {
    const seats = [
      makeSeat(0, 'organgrinder', { alignment: 'evil' }),
      makeSeat(1, 'alchemist', { abilityCharacterId: 'organgrinder' }),
      makeSeat(2, 'gangster', { isTraveller: true }),
      makeSeat(3, 'vortox', { alignment: 'evil' }),
      makeSeat(4, 'washerwoman'),
    ];
    const state = makeState(seats);
    const notes = computeVotingRuleNotes(state, 5, false);

    expect(notes.some((n) => n.includes('Organ Grinder + Alchemist jinx'))).toBe(true);
    expect(notes.some((n) => n.includes('Vortox in play'))).toBe(true);
    expect(notes.some((n) => n.includes('Gangster in play') && n.includes('Player 2') && n.includes('Player 4'))).toBe(true);
  });

  it('computes nomination trigger alerts for Witch Cursed, Princess Day 1, Fearmonger, and Leviathan + Soldier jinx', () => {
    const seats = [
      makeSeat(0, 'princess', {
        reminders: [{ id: 'r1', sourceCharacterId: 'witch', label: 'Cursed' }],
      }),
      makeSeat(1, 'soldier'),
      makeSeat(2, 'witch', { alignment: 'evil' }),
      makeSeat(3, 'leviathan', { alignment: 'evil' }),
      makeSeat(4, 'fearmonger', { alignment: 'evil' }),
    ];
    const state = makeState(seats, { dayNumber: 1 });

    const alertsPrincess = computeNominationTriggerAlerts(state, 0, 1, 5);
    expect(alertsPrincess.some((a) => a.includes('Witch Cursed'))).toBe(true);
    expect(alertsPrincess.some((a) => a.includes('Princess (1st day)'))).toBe(true);

    const alertsLeviathan = computeNominationTriggerAlerts(state, 3, 1, 5);
    expect(alertsLeviathan.some((a) => a.includes('Leviathan + Soldier jinx'))).toBe(true);

    const alertsAtheist = computeNominationTriggerAlerts(
      makeState([makeSeat(0, 'atheist'), makeSeat(1, 'chef')]),
      1,
      STORYTELLER_NOMINEE_VALUE,
      2
    );
    expect(alertsAtheist.some((a) => a.includes('GOOD wins immediately'))).toBe(true);
  });

  it('computes execution alerts and suggestsSurvives for Tea Lady protection and Vizier/Psychopath Lil Monsta jinx', () => {
    const seats = [
      makeSeat(0, 'washerwoman', { alignment: 'good' }),
      makeSeat(1, 'tealady', { alignment: 'good' }),
      makeSeat(2, 'empath', { alignment: 'good' }),
      makeSeat(3, 'vizier', {
        alignment: 'evil',
        reminders: [{ id: 'lm', sourceCharacterId: 'lilmonsta', label: 'Is the Demon' }],
      }),
      makeSeat(4, 'imp', { alignment: 'evil' }),
    ];
    const state = makeState(seats);

    const nomProtected: NominationRecord = {
      id: 'n1',
      day: 1,
      nominatorIndex: 4,
      nomineeIndex: 0,
      voters: [1, 2, 3],
      voteCount: 3,
      votesNeeded: 3,
      isOnTheBlock: true,
    };
    const resProtected = computeExecutionAlerts(state, nomProtected);
    expect(resProtected.suggestsSurvives).toBe(true);
    expect(resProtected.alerts.some((a) => a.includes('Tea Lady protection'))).toBe(true);

    const nomVizierLM: NominationRecord = {
      id: 'n2',
      day: 1,
      nominatorIndex: 0,
      nomineeIndex: 3,
      voters: [0, 1, 2],
      voteCount: 3,
      votesNeeded: 3,
      isOnTheBlock: true,
    };
    const resVizierLM = computeExecutionAlerts(state, nomVizierLM);
    expect(resVizierLM.suggestsSurvives).toBe(false);
    expect(resVizierLM.alerts.some((a) => a.includes("Vizier + Lil' Monsta jinx"))).toBe(true);
  });
});
