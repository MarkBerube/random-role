export type Team =
  | 'townsfolk'
  | 'outsider'
  | 'minion'
  | 'demon'
  | 'traveller'
  | 'fabled'
  | 'loric';

export type Edition =
  | 'tb'
  | 'bmr'
  | 'snv'
  | 'carousel'
  | 'fabled'
  | 'loric'
  | 'custom';

export type Alignment = 'good' | 'evil';

export interface Character {
  id: string;
  name: string;
  team: Team;
  edition: Edition;
  ability: string;
  firstNight: number;
  firstNightReminder: string;
  otherNight: number;
  otherNightReminder: string;
  reminders: string[];
  remindersGlobal?: string[];
  setup?: boolean;
  setupNote?: string;
  repeatable?: boolean;
}

export interface Jinx {
  id1: string;
  id2: string;
  rule: string;
}

export interface ScriptDefinition {
  id: string;
  name: string;
  description: string;
  editionTag: string;
  characterIds: string[];
  fabledIds?: string[];
  loricIds?: string[];
  bootleggerRules?: string[];
  customCharacters?: Character[];
  isBuiltIn?: boolean;
}

export interface BagEntry {
  characterId: string;
  count: number;
}

export interface SubstitutionConfig {
  drunkPerceivedId?: string;
  lunaticPerceivedId?: string;
}

export interface DrawToken {
  trueCharacterId: string;
  shownCharacterId: string;
  alignment: Alignment;
}

export interface ReminderAttachment {
  id: string;
  sourceCharacterId?: string;
  label: string;
  color?: string;
}

export interface Seat {
  index: number;
  name: string;
  characterId: string;
  perceivedCharacterId?: string;
  madCharacterId?: string;
  abilityCharacterId?: string;
  alignment: Alignment;
  isDead: boolean;
  hasGhostVote: boolean;
  isTraveller: boolean;
  reminders: ReminderAttachment[];
  notes: string;
}

export interface NominationRecord {
  id: string;
  day: number;
  nominatorIndex: number;
  nomineeIndex: number;
  voters: number[];
  voteCount: number;
  votesNeeded: number;
  isOnTheBlock: boolean;
  demonVoted?: boolean;
  minionNominated?: boolean;
  isStorytellerTarget?: boolean;
  resolvedByExecution?: boolean;
  failedByLegion?: boolean;
  departedNominatorName?: string;
}

export type FlashCardPreset =
  | 'minions'
  | 'demon'
  | 'bluffs'
  | 'selected_you'
  | 'you_are'
  | 'this_player_is'
  | 'make_choice'
  | 'did_nominate'
  | 'did_vote'
  | 'use_ability'
  | 'pick_player'
  | 'custom';

export interface FlashCardPayload {
  preset: FlashCardPreset;
  headline: string;
  subtext?: string;
  characterIds?: string[];
  playerNames?: string[];
  pickerMax?: number;
  pickerSourceCharacterId?: string;
  pickerAliveOnly?: boolean;
  pickerDeadOnly?: boolean;
  pickerExcludeTravellers?: boolean;
  pickerExcludeSeatIndices?: number[];
  pickerExact?: boolean;
  pickerPickCharacter?: boolean;
  pickerCharacterOnly?: boolean;
  pickerCharMax?: number;
  pickerCharacterIds?: string[];
}

export type GamePhase =
  | 'home'
  | 'setup'
  | 'draw'
  | 'unlock'
  | 'grimoire'
  | 'player-script';

export interface GameLogEntry {
  id: string;
  dayPhase: 'night' | 'day';
  dayNumber: number;
  kind:
    | 'death'
    | 'revive'
    | 'execution'
    | 'exile'
    | 'role'
    | 'alignment'
    | 'phase'
    | 'traveller';
  text: string;
}

export interface GrimoireSnapshot {
  seats: Seat[];
  seatNames: string[];
  dayPhase: 'night' | 'day';
  dayNumber: number;
  checkedNightIds: string[];
  nominations: NominationRecord[];
  executedTodayIndex: number | null;
  executedDiedToday: boolean;
  startingOutsiderCount: number;
  dismissedPostDrawTypes: string[];
  demonBluffs: string[];
  activeFabledIds: string[];
  activeLoricIds: string[];
  hasPendingMarionette: boolean;
  hasPendingLordOfTyphon: boolean;
  hasLilMonsta: boolean;
  gameLog: GameLogEntry[];
}

export interface GameState {
  schemaVersion: 1;
  phase: GamePhase;
  activeScript: ScriptDefinition | null;
  playerCount: number;
  seatNames: string[];
  bag: BagEntry[];
  substitutions: SubstitutionConfig;
  demonBluffs: string[];
  activeFabledIds: string[];
  activeLoricIds: string[];
  gmPin: string;
  drawDeck: DrawToken[];
  drawCursor: number;
  drawRevealed: boolean;
  hasPendingMarionette: boolean;
  hasPendingLordOfTyphon: boolean;
  hasLilMonsta: boolean;
  seats: Seat[];
  dayPhase: 'night' | 'day';
  dayNumber: number;
  checkedNightIds: string[];
  nominations: NominationRecord[];
  executedTodayIndex: number | null;
  executedDiedToday: boolean;
  startingOutsiderCount: number;
  postDrawDismissed: boolean;
  dismissedPostDrawTypes: string[];
  gameLog: GameLogEntry[];
  undoStack: GrimoireSnapshot[];
  redoStack: GrimoireSnapshot[];
}

export interface SavedRoster {
  id: string;
  name: string;
  names: string[];
  updatedAt: number;
}

export interface ArchivedGame {
  id: string;
  archivedAt: number;
  scriptName: string;
  winner: 'good' | 'evil' | 'unset';
  dayPhase: 'night' | 'day';
  dayNumber: number;
  seats: Seat[];
  demonBluffs: string[];
  activeFabledIds: string[];
  activeLoricIds: string[];
  gameLog: GameLogEntry[];
}

export function normalizeCharacterId(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function defaultAlignmentForTeam(team: Team): Alignment {
  if (team === 'minion' || team === 'demon') return 'evil';
  return 'good';
}
