import { useEffect, useState } from 'react';
import { AlertTriangle, Check, Crosshair, Eye, Info, RotateCcw } from 'lucide-react';
import type { FlashCardPayload } from '../../types/botc';
import { resolveCharacter, sortCharactersSAO } from '../../data/catalog';
import { getBaseDistribution } from '../../engine/distribution';
import { buildNightSteps } from '../../engine/nightOrder';
import { useGame } from '../../state/GameContext';
import { isSeatDroisoned } from '../../state/gameReducer';
import { ModalSheet } from '../ui/ModalSheet';
import { TEAM_COLORS } from '../icons/CharacterSigil';

interface NightOrderDrawerProps {
  open: boolean;
  onClose: () => void;
  onLaunchFlashCard: (payload: FlashCardPayload, stepKey?: string) => void;
}

const MULTI_PICK_2 = new Set([
  'fortuneteller',
  'innkeeper',
  'shabaloth',
  'seamstress',
  'harpy',
  'chambermaid',
  'barber',
]);
const MULTI_PICK_3 = new Set(['alhadikhia', 'po']);
const EXACT_MULTI_PICK = new Set([
  'fortuneteller',
  'innkeeper',
  'shabaloth',
  'seamstress',
  'harpy',
  'chambermaid',
  'barber',
  'alhadikhia',
]);
const ALIVE_ONLY_PICKERS = new Set([
  'sailor',
  'chambermaid',
  'devilsadvocate',
  'snakecharmer',
  'huntsman',
  'lycanthrope',
  'harlot',
]);
const DEAD_ONLY_PICKERS = new Set(['professor', 'bonecollector']);
const NOT_SELF_PICKERS = new Set([
  'monk',
  'butler',
  'bureaucrat',
  'thief',
  'chambermaid',
  'dreamer',
  'seamstress',
  'ogre',
  'harlot',
]);
const NO_TRAVELLER_PICKERS = new Set(['dreamer']);
const CHARACTER_ONLY_PICKERS = new Set([
  'ojo',
  'philosopher',
  'courtier',
  'engineer',
  'hatter',
]);
const FIRST_NIGHT_NO_PICK = new Set(['godfather', 'lordoftyphon', 'summoner']);
const NON_PLAYER_PICK_DEMONS = new Set([
  'leviathan',
  'riot',
  'yaggababble',
  'legion',
]);
const PLAYER_PICKING_ROLES = new Set([
  // TB
  'poisoner',
  'monk',
  'fortuneteller',
  'ravenkeeper',
  'butler',
  'imp',
  // BMR
  'sailor',
  'innkeeper',
  'gambler',
  'exorcist',
  'professor',
  'chambermaid',
  'devilsadvocate',
  'assassin',
  'godfather',
  'zombuul',
  'pukka',
  'shabaloth',
  'po',
  'lunatic',
  // S&V
  'snakecharmer',
  'dreamer',
  'seamstress',
  'witch',
  'cerenovus',
  'pithag',
  'fanggu',
  'vigormortis',
  'nodashii',
  'vortox',
  'barber',
  // Carousel & Travellers
  'acrobat',
  'huntsman',
  'lycanthrope',
  'nightwatchman',
  'preacher',
  'villageidiot',
  'ogre',
  'fearmonger',
  'harpy',
  'summoner',
  'widow',
  'alhadikhia',
  'kazali',
  'lilmonsta',
  'lleech',
  'lordoftyphon',
  'bonecollector',
  'bureaucrat',
  'harlot',
  'thief',
]);

export function NightOrderDrawer({
  open,
  onClose,
  onLaunchFlashCard,
}: NightOrderDrawerProps) {
  const { state, dispatch } = useGame();
  const [nightTab, setNightTab] = useState<'first' | 'other'>(
    state.dayNumber === 1 ? 'first' : 'other'
  );
  const [inPlayOnly, setInPlayOnly] = useState(true);

  useEffect(() => {
    setNightTab(state.dayNumber === 1 ? 'first' : 'other');
  }, [state.dayNumber]);

  const customChars = state.activeScript?.customCharacters ?? [];
  const fabledAndLoric = [...state.activeFabledIds, ...state.activeLoricIds];
  const nominationDay =
    state.dayPhase === 'night' ? Math.max(1, state.dayNumber - 1) : state.dayNumber;

  const firstSteps = buildNightSteps(
    'first',
    state.activeScript?.characterIds ?? [],
    state.seats,
    fabledAndLoric,
    customChars,
    inPlayOnly,
    {
      hasLilMonsta: state.hasLilMonsta,
      dayNumber: 1,
      startingOutsiderCount: state.startingOutsiderCount,
      nominations: state.nominations,
      executedTodayIndex: state.executedTodayIndex,
      executedDiedToday: state.executedDiedToday,
    }
  );

  const otherSteps = buildNightSteps(
    'other',
    state.activeScript?.characterIds ?? [],
    state.seats,
    fabledAndLoric,
    customChars,
    inPlayOnly,
    {
      hasLilMonsta: state.hasLilMonsta,
      dayNumber: Math.max(2, state.dayNumber),
      nominationDay,
      startingOutsiderCount: state.startingOutsiderCount,
      nominations: state.nominations,
      executedTodayIndex: state.executedTodayIndex,
      executedDiedToday: state.executedDiedToday,
    }
  );

  const steps = nightTab === 'first' ? firstSteps : otherSteps;
  const firstDoneCount = firstSteps.filter((s) =>
    state.checkedNightIds.includes(`first:${s.id}`)
  ).length;
  const otherDoneCount = otherSteps.filter((s) =>
    state.checkedNightIds.includes(`other:${s.id}`)
  ).length;
  const activeDoneCount = nightTab === 'first' ? firstDoneCount : otherDoneCount;

  const resolveEffectiveRoleForLunatic = (stepId: string) => {
    if (stepId !== 'lunatic') return { effectiveId: stepId, char: resolveCharacter(stepId, customChars) };
    const lunaticSeat = state.seats.find((s) => s.characterId === 'lunatic');
    const perceivedId = lunaticSeat?.perceivedCharacterId;
    if (perceivedId) {
      return { effectiveId: perceivedId, char: resolveCharacter(perceivedId, customChars) };
    }
    return { effectiveId: stepId, char: resolveCharacter(stepId, customChars) };
  };

  const emitLaunch = (stepId: string, payload: FlashCardPayload) => {
    onLaunchFlashCard(payload, `${nightTab}:${stepId}`);
  };

  const launchStepCard = (stepId: string, title: string) => {
    const vizierInPlay = state.seats.some((s) => s.characterId === 'vizier');
    const magicianSeats = vizierInPlay
      ? []
      : state.seats.filter(
          (s) => s.characterId === 'magician' && !s.isDead && !isSeatDroisoned(s)
        );

    if (stepId === 'minioninfo') {
      const demonSeats = state.seats.filter(
        (s) =>
          resolveCharacter(s.characterId, customChars)?.team === 'demon' ||
          s.reminders.some((r) => r.label.toLowerCase() === 'is the demon')
      );
      const shownDemons = Array.from(new Set([...demonSeats, ...magicianSeats]));
      emitLaunch(stepId, {
        preset: 'demon',
        headline: 'This is the Demon',
        playerNames: shownDemons.length
          ? shownDemons.map((s) => `#${s.index + 1} ${s.name}`)
          : ['No Demon in play'],
      });
      return;
    }
    if (stepId === 'demoninfo') {
      const minionSeats = state.seats.filter(
        (s) =>
          resolveCharacter(s.characterId, customChars)?.team === 'minion' &&
          s.characterId !== 'marionette'
      );
      const shownMinions = Array.from(new Set([...minionSeats, ...magicianSeats]));
      emitLaunch(stepId, {
        preset: 'bluffs',
        headline: 'Demon Info — Minions & Bluffs',
        subtext:
          shownMinions.length > 0
            ? `Minions: ${shownMinions.map((s) => `#${s.index + 1} ${s.name}`).join(', ')}`
            : 'No Minions in play',
        characterIds: state.demonBluffs,
      });
      return;
    }

    if (stepId === 'pixie') {
      const pixieWithMad = state.seats.find(
        (s) => s.characterId === 'pixie' && s.madCharacterId
      );
      if (pixieWithMad?.madCharacterId) {
        emitLaunch(stepId, {
          preset: 'you_are',
          headline: 'Pixie — You are mad as',
          subtext: 'In-play Townsfolk',
          characterIds: [pixieWithMad.madCharacterId],
        });
        return;
      }
    }

    if (stepId === 'mezepheles') {
      const mezSeat = state.seats.find(
        (s) => s.characterId === 'mezepheles' && s.notes.trim()
      );
      if (mezSeat) {
        emitLaunch(stepId, {
          preset: 'custom',
          headline: 'Your secret word is',
          subtext: mezSeat.notes.trim(),
          characterIds: ['mezepheles'],
        });
        return;
      }
    }

    if (stepId === 'yaggababble') {
      const yagSeat = state.seats.find(
        (s) => s.characterId === 'yaggababble' && s.notes.trim()
      );
      if (yagSeat) {
        emitLaunch(stepId, {
          preset: 'custom',
          headline: 'Your secret phrase is',
          subtext: yagSeat.notes.trim(),
          characterIds: ['yaggababble'],
        });
        return;
      }
    }

    if (stepId === 'boffin') {
      const demonWithBoffin = state.seats.find(
        (s) =>
          (resolveCharacter(s.characterId, customChars)?.team === 'demon' ||
            s.reminders.some((r) => r.label.toLowerCase() === 'is the demon')) &&
          s.abilityCharacterId
      );
      if (demonWithBoffin?.abilityCharacterId) {
        emitLaunch(stepId, {
          preset: 'you_are',
          headline: 'Boffin — Demon has this ability',
          characterIds: [demonWithBoffin.abilityCharacterId],
        });
        return;
      }
    }

    if (stepId === 'alchemist' || stepId === 'apprentice') {
      const grantedSeat = state.seats.find(
        (s) => s.characterId === stepId && s.abilityCharacterId
      );
      if (grantedSeat?.abilityCharacterId) {
        emitLaunch(stepId, {
          preset: 'you_are',
          headline: `${title} — You have this ability`,
          characterIds: [grantedSeat.abilityCharacterId],
        });
        return;
      }
    }

    // Never expose "Lunatic" on a card shown to the Lunatic — show their perceived Demon instead!
    const { effectiveId, char } = resolveEffectiveRoleForLunatic(stepId);
    emitLaunch(stepId, {
      preset: 'make_choice',
      headline: stepId === 'lunatic' && char ? char.name : title,
      subtext: 'Make your choice / Night action',
      characterIds: [effectiveId],
    });
  };

  const launchTargetPicker = (stepId: string, team?: string) => {
    const { effectiveId, char } = resolveEffectiveRoleForLunatic(stepId);
    const effectiveTeam = char?.team ?? team;

    const scriptCharObjs = sortCharactersSAO(
      (state.activeScript?.characterIds ?? [])
        .map((id) => resolveCharacter(id, customChars))
        .filter((c): c is NonNullable<typeof c> => Boolean(c))
    );

    // Summoner + alive Poppy Grower / Alchemist-Summoner jinxes: Summoner chooses which Demon, Storyteller chooses which player
    const poppyGrowerAlive = state.seats.some(
      (s) => s.characterId === 'poppygrower' && !s.isDead && !isSeatDroisoned(s)
    );
    const alchemistSummonerOnly =
      state.seats.some(
        (s) => s.characterId === 'alchemist' && s.abilityCharacterId === 'summoner'
      ) && !state.seats.some((s) => s.characterId === 'summoner');
    if (effectiveId === 'summoner' && (poppyGrowerAlive || alchemistSummonerOnly)) {
      emitLaunch(stepId, {
        preset: 'pick_player',
        headline: alchemistSummonerOnly
          ? 'Choose which Demon to summon (Alchemist-Summoner jinx — ST picks player)'
          : 'Choose which Demon to summon (Poppy Grower jinx — ST picks player)',
        pickerSourceCharacterId: stepId,
        pickerCharacterOnly: true,
        pickerCharMax: 1,
        pickerCharacterIds: scriptCharObjs
          .filter((c) => c.team === 'demon')
          .map((c) => c.id),
      });
      return;
    }

    // Character-only silent pickers (Ojo, Philosopher, Courtier, Engineer, Hatter)
    if (CHARACTER_ONLY_PICKERS.has(effectiveId)) {
      let headline = 'Choose a character';
      let pickerCharacterIds = scriptCharObjs.map((c) => c.id);
      let pickerCharMax = 1;

      if (effectiveId === 'ojo') {
        headline = 'Choose a character to die';
      } else if (effectiveId === 'philosopher') {
        headline = 'Choose a good character to gain';
        pickerCharacterIds = scriptCharObjs
          .filter((c) => c.team === 'townsfolk' || c.team === 'outsider')
          .map((c) => c.id);
      } else if (effectiveId === 'courtier') {
        headline = 'Choose a character to make Drunk';
      } else if (effectiveId === 'engineer') {
        headline = 'Choose Minion(s) or Demon to put in play';
        pickerCharacterIds = scriptCharObjs
          .filter((c) => c.team === 'minion' || c.team === 'demon')
          .map((c) => c.id);
        pickerCharMax = 3;
      } else if (effectiveId === 'hatter') {
        headline = 'Choose a new Minion or Demon character';
        pickerCharacterIds = scriptCharObjs
          .filter((c) => c.team === 'minion' || c.team === 'demon')
          .map((c) => c.id);
      }

      emitLaunch(stepId, {
        preset: 'pick_player',
        headline,
        pickerSourceCharacterId: stepId,
        pickerCharacterOnly: true,
        pickerCharMax,
        pickerCharacterIds,
      });
      return;
    }

    const nonTravCount = state.seats.filter((s) => !s.isTraveller).length || state.seats.length;
    const kazaliMinions = Math.max(1, Math.min(3, getBaseDistribution(nonTravCount).minion));

    let pickerMax = 1;
    if (effectiveId === 'kazali' && nightTab === 'first') {
      pickerMax = kazaliMinions;
    } else if (MULTI_PICK_3.has(effectiveId)) {
      pickerMax = 3;
    } else if (MULTI_PICK_2.has(effectiveId)) {
      pickerMax = 2;
    }

    const pickerExact =
      EXACT_MULTI_PICK.has(effectiveId) ||
      (effectiveId === 'kazali' && nightTab === 'first' && pickerMax > 1);
    const pickerAliveOnly =
      ALIVE_ONLY_PICKERS.has(effectiveId) ||
      effectiveId === 'leviathan' ||
      effectiveId === 'riot';
    const pickerDeadOnly = DEAD_ONLY_PICKERS.has(effectiveId);
    const pickerExcludeTravellers = NO_TRAVELLER_PICKERS.has(effectiveId);

    // Exclude acting player's own seat for explicit "(not yourself)" abilities when uniquely seated
    let pickerExcludeSeatIndices: number[] | undefined;
    if (NOT_SELF_PICKERS.has(effectiveId)) {
      const actingSeats = state.seats.filter(
        (s) =>
          s.characterId === stepId ||
          s.abilityCharacterId === stepId ||
          ((s.characterId === 'drunk' || s.characterId === 'marionette') &&
            s.perceivedCharacterId === stepId)
      );
      if (actingSeats.length === 1) {
        pickerExcludeSeatIndices = [actingSeats[0].index];
      }
    }

    let headline = 'Choose a player';
    let pickerPickCharacter = false;
    let pickerCharacterIds: string[] | undefined;

    if (effectiveId === 'cerenovus') {
      headline = 'Choose a player & a good character';
      pickerPickCharacter = true;
      pickerCharacterIds = scriptCharObjs
        .filter((c) => c.team === 'townsfolk' || c.team === 'outsider' || c.id === 'goblin')
        .map((c) => c.id);
    } else if (effectiveId === 'pithag') {
      headline = 'Choose a player & a character they become';
      pickerPickCharacter = true;
      pickerCharacterIds = scriptCharObjs.map((c) => c.id);
    } else if (effectiveId === 'gambler') {
      headline = 'Choose a player & guess their character';
      pickerPickCharacter = true;
      pickerCharacterIds = scriptCharObjs.map((c) => c.id);
    } else if (effectiveId === 'summoner') {
      headline = 'Choose a player & the Demon they become';
      pickerPickCharacter = true;
      pickerCharacterIds = scriptCharObjs
        .filter((c) => c.team === 'demon')
        .map((c) => c.id);
    } else if (effectiveId === 'lilmonsta') {
      headline = "Choose who babysits Lil' Monsta";
    } else if (effectiveId === 'lleech' && nightTab === 'first') {
      headline = 'Choose your Lleech Host';
    } else if (effectiveId === 'professor' || effectiveId === 'bonecollector') {
      headline = 'Choose a dead player';
    } else if (effectiveId === 'ravenkeeper') {
      headline = 'Choose a player to learn their character';
    } else if (effectiveId === 'ogre') {
      headline = 'Choose a player to match alignment';
    } else if (effectiveId === 'flowergirl') {
      headline = 'Choose a player (Organ Grinder jinx — learn if they voted today)';
    } else if ((effectiveId === 'leviathan' || effectiveId === 'riot') && nightTab === 'other') {
      headline = `Choose an alive good player (${char?.name ?? effectiveId} jinx)`;
    } else if (effectiveId === 'kazali' && nightTab === 'first') {
      headline = `Choose ${pickerMax} player${pickerMax === 1 ? '' : 's'} to become Minions`;
    } else if (effectiveTeam === 'demon' && nightTab === 'other' && !NON_PLAYER_PICK_DEMONS.has(effectiveId)) {
      headline =
        pickerMax > 1
          ? pickerExact
            ? `Choose ${pickerMax} players tonight`
            : `Choose up to ${pickerMax} players tonight`
          : 'Choose who dies tonight';
    } else if (pickerMax > 1) {
      headline = pickerExact ? `Choose ${pickerMax} players` : `Choose up to ${pickerMax} players`;
    }

    emitLaunch(stepId, {
      preset: 'pick_player',
      headline,
      pickerMax,
      pickerExact,
      pickerAliveOnly,
      pickerDeadOnly,
      pickerExcludeTravellers,
      pickerExcludeSeatIndices,
      pickerSourceCharacterId: stepId,
      pickerPickCharacter,
      pickerCharacterIds,
    });
  };

  const shouldShowPickButton = (stepId: string, isMeta?: boolean): boolean => {
    if (isMeta || state.seats.length === 0) return false;
    const { effectiveId } = resolveEffectiveRoleForLunatic(stepId);
    if (nightTab === 'first' && FIRST_NIGHT_NO_PICK.has(effectiveId)) return false;
    if (effectiveId === 'flowergirl' && nightTab === 'other') {
      const ogSober = state.seats.some(
        (s) => s.characterId === 'organgrinder' && !s.isDead && !isSeatDroisoned(s)
      );
      const alcOgSober = state.seats.some(
        (s) =>
          s.characterId === 'alchemist' &&
          s.abilityCharacterId === 'organgrinder' &&
          !s.isDead &&
          !isSeatDroisoned(s)
      );
      if ((ogSober || alcOgSober) && !(ogSober && alcOgSober)) return true;
    }
    if (CHARACTER_ONLY_PICKERS.has(effectiveId)) return true;
    if (effectiveId === 'leviathan' && nightTab === 'other') {
      const ids = new Set(state.activeScript?.characterIds ?? []);
      if (ids.has('banshee') || ids.has('ravenkeeper') || ids.has('sage')) return true;
    }
    if (effectiveId === 'riot' && nightTab === 'other') {
      const ids = new Set(state.activeScript?.characterIds ?? []);
      if (ids.has('banshee') || ids.has('farmer') || ids.has('ravenkeeper') || ids.has('sage')) {
        return true;
      }
    }
    if (NON_PLAYER_PICK_DEMONS.has(effectiveId)) return false;
    return PLAYER_PICKING_ROLES.has(effectiveId);
  };

  // Only show a Card button when that step actually launches a real pre-populated Flash Card
  // (never show generic fallback cards on finger-signal roles like Chef/Empath/Clockmaker/Oracle or passive reminders)
  const shouldShowCardButton = (stepId: string): boolean => {
    if (stepId === 'minioninfo' || stepId === 'demoninfo') return true;
    if (stepId === 'pixie') {
      return state.seats.some((s) => s.characterId === 'pixie' && Boolean(s.madCharacterId));
    }
    if (stepId === 'mezepheles') {
      return state.seats.some((s) => s.characterId === 'mezepheles' && Boolean(s.notes.trim()));
    }
    if (stepId === 'yaggababble') {
      return state.seats.some((s) => s.characterId === 'yaggababble' && Boolean(s.notes.trim()));
    }
    if (stepId === 'boffin') {
      return state.seats.some(
        (s) =>
          (resolveCharacter(s.characterId, customChars)?.team === 'demon' ||
            s.reminders.some((r) => r.label.toLowerCase() === 'is the demon')) &&
          Boolean(s.abilityCharacterId)
      );
    }
    if (stepId === 'alchemist' || stepId === 'apprentice') {
      return state.seats.some((s) => s.characterId === stepId && Boolean(s.abilityCharacterId));
    }
    return false;
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={`Night Order (${nightTab === 'first' ? 'First Night' : 'Other Nights'})`}
      maxWidthClass="md:max-w-2xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-xl bg-[#0E0D12] border border-[#C8A253]/25 p-1">
            <button
              type="button"
              onClick={() => setNightTab('first')}
              className={[
                'px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors duration-150 tabular-nums',
                nightTab === 'first'
                  ? 'bg-[#C8A253] text-[#0E0D12]'
                  : 'text-[#ABA293] hover:text-[#F2EAD8]',
              ].join(' ')}
            >
              First Night ({firstDoneCount}/{firstSteps.length})
            </button>
            <button
              type="button"
              onClick={() => setNightTab('other')}
              className={[
                'px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors duration-150 tabular-nums',
                nightTab === 'other'
                  ? 'bg-[#C8A253] text-[#0E0D12]'
                  : 'text-[#ABA293] hover:text-[#F2EAD8]',
              ].join(' ')}
            >
              Other Nights ({otherDoneCount}/{otherSteps.length})
            </button>
          </div>

          <div className="flex items-center gap-3">
            {activeDoneCount > 0 && (
              <button
                type="button"
                onClick={() =>
                  dispatch({
                    type: 'CLEAR_NIGHT_CHECKS',
                    prefix: nightTab === 'first' ? 'first:' : 'other:',
                  })
                }
                className="inline-flex items-center gap-1 text-xs text-[#ABA293] hover:text-[#F2EAD8]"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Clear tab</span>
              </button>
            )}
            <label className="inline-flex items-center gap-2 text-xs text-[#F2EAD8] cursor-pointer">
              <input
                type="checkbox"
                checked={inPlayOnly}
                onChange={(e) => setInPlayOnly(e.target.checked)}
                className="accent-[#C8A253] w-4 h-4"
              />
              <span>In-play roles only</span>
            </label>
          </div>
        </div>

        <ol className="space-y-2">
          {steps.map((step) => {
            const checkKey = `${nightTab}:${step.id}`;
            const checked = state.checkedNightIds.includes(checkKey);
            const accent = step.team ? TEAM_COLORS[step.team] : '#C8A253';
            return (
              <li
                key={step.id}
                className={[
                  'rounded-xl border p-3.5 flex items-start gap-3 transition-colors duration-150',
                  checked
                    ? 'bg-[#121018] border-[#C8A253]/12 opacity-60'
                    : 'bg-[#181620] border-[#C8A253]/25',
                ].join(' ')}
              >
                <button
                  type="button"
                  aria-label={`Mark ${step.title} done`}
                  onClick={() => dispatch({ type: 'TOGGLE_NIGHT_CHECK', stepId: checkKey })}
                  className={[
                    'mt-0.5 w-6 h-6 rounded-md border flex items-center justify-center shrink-0 transition-colors duration-150',
                    checked
                      ? 'bg-[#2E9E6B] border-[#2E9E6B] text-[#0E0D12]'
                      : 'bg-[#0E0D12] border-[#C8A253]/40 text-transparent',
                  ].join(' ')}
                >
                  <Check className="w-4 h-4" />
                </button>

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="font-display text-sm font-bold"
                        style={{ color: step.isMeta ? '#C8A253' : accent }}
                      >
                        {step.title}
                      </span>
                      {step.seats.map((s) => (
                        <span
                          key={s.index}
                          className="text-xs px-2 py-0.5 rounded bg-[#0E0D12] border border-[#C8A253]/25 text-[#F2EAD8]"
                        >
                          #{s.index + 1} {s.name}
                        </span>
                      ))}
                    </div>

                    {step.id !== 'dusk' && step.id !== 'dawn' && (() => {
                      const showPick = shouldShowPickButton(step.id, step.isMeta);
                      const showCard = !showPick && shouldShowCardButton(step.id);
                      if (!showPick && !showCard) return null;
                      return (
                        <div className="flex items-center gap-1.5">
                          {showPick ? (
                            <button
                              type="button"
                              aria-label={`Pick target for ${step.title}`}
                              onClick={() => launchTargetPicker(step.id, step.team)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#0E0D12] border border-[#E02847]/40 text-[11px] text-[#F2EAD8] hover:border-[#E02847]"
                            >
                              <Crosshair className="w-3 h-3 text-[#E02847]" />
                              <span>Pick</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => launchStepCard(step.id, step.title)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#0E0D12] border border-[#C8A253]/30 text-[11px] text-[#C8A253] hover:border-[#C8A253]"
                            >
                              <Eye className="w-3 h-3" />
                              <span>Card</span>
                            </button>
                          )}
                        </div>
                      );
                    })()}
                  </div>

                  <p className="text-xs text-[#ABA293] leading-relaxed">{step.reminder}</p>

                  {step.warnings.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {step.warnings.map((w, idx) => {
                        const isRefHint = w.startsWith('ST Ref');
                        return (
                          <span
                            key={idx}
                            className={
                              isRefHint
                                ? 'inline-flex items-center gap-1 text-[11px] font-medium text-[#C8A253] bg-[#221F2D] border border-[#C8A253]/40 rounded px-2 py-0.5'
                                : 'inline-flex items-center gap-1 text-[11px] font-medium text-[#E02847] bg-[#2A1118] border border-[#E02847]/40 rounded px-2 py-0.5'
                            }
                          >
                            {isRefHint ? (
                              <Info className="w-3 h-3 shrink-0" />
                            ) : (
                              <AlertTriangle className="w-3 h-3 shrink-0" />
                            )}
                            <span>{w}</span>
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </ModalSheet>
  );
}
