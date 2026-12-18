import type { Team } from '../../types/botc';

export const TEAM_COLORS: Record<Team, string> = {
  townsfolk: '#4B8BF5',
  outsider: '#3AA7A3',
  minion: '#D94848',
  demon: '#E02847',
  traveller: '#9B6BFF',
  fabled: '#D4AF37',
  loric: '#2E9E6B',
};

export const TEAM_LABELS: Record<Team, string> = {
  townsfolk: 'Townsfolk',
  outsider: 'Outsider',
  minion: 'Minion',
  demon: 'Demon',
  traveller: 'Traveller',
  fabled: 'Fabled',
  loric: 'Loric',
};

type Motif =
  | 'eye'
  | 'crown'
  | 'dagger'
  | 'chalice'
  | 'moon'
  | 'clock'
  | 'flame'
  | 'raven'
  | 'key'
  | 'mask'
  | 'shield'
  | 'book'
  | 'skull'
  | 'star'
  | 'scales'
  | 'compass';

const ROLE_MOTIFS: Record<string, Motif> = {
  imp: 'flame',
  zombuul: 'skull',
  pukka: 'chalice',
  shabaloth: 'skull',
  po: 'moon',
  fanggu: 'flame',
  vigormortis: 'skull',
  nodashii: 'eye',
  vortox: 'star',
  alhadikhia: 'scales',
  kazali: 'crown',
  legion: 'mask',
  leviathan: 'clock',
  lilmonsta: 'star',
  lleech: 'chalice',
  lordoftyphon: 'flame',
  ojo: 'eye',
  riot: 'dagger',
  yaggababble: 'mask',
  poisoner: 'chalice',
  spy: 'eye',
  scarletwoman: 'crown',
  baron: 'crown',
  godfather: 'dagger',
  devilsadvocate: 'scales',
  assassin: 'dagger',
  mastermind: 'clock',
  eviltwin: 'mask',
  witch: 'moon',
  cerenovus: 'mask',
  pithag: 'chalice',
  marionette: 'mask',
  widow: 'eye',
  fearmonger: 'skull',
  goblin: 'dagger',
  harpy: 'raven',
  mezepheles: 'book',
  psychopath: 'dagger',
  summoner: 'star',
  vizier: 'crown',
  wizard: 'star',
  wraith: 'eye',
  xaan: 'clock',
  boffin: 'book',
  boomdandy: 'flame',
  organgrinder: 'clock',
  washerwoman: 'star',
  librarian: 'book',
  investigator: 'eye',
  chef: 'scales',
  empath: 'eye',
  fortuneteller: 'moon',
  undertaker: 'skull',
  monk: 'shield',
  ravenkeeper: 'raven',
  virgin: 'crown',
  slayer: 'dagger',
  soldier: 'shield',
  mayor: 'key',
  grandmother: 'key',
  sailor: 'compass',
  chambermaid: 'key',
  exorcist: 'star',
  innkeeper: 'shield',
  gambler: 'scales',
  gossip: 'mask',
  courtier: 'chalice',
  professor: 'book',
  minstrel: 'star',
  tealady: 'chalice',
  pacifist: 'shield',
  fool: 'mask',
  clockmaker: 'clock',
  dreamer: 'moon',
  snakecharmer: 'star',
  mathematician: 'scales',
  flowergirl: 'star',
  towncrier: 'compass',
  oracle: 'eye',
  savant: 'book',
  seamstress: 'key',
  philosopher: 'book',
  artist: 'star',
  juggler: 'mask',
  sage: 'eye',
  butler: 'key',
  drunk: 'chalice',
  recluse: 'moon',
  saint: 'shield',
  goon: 'mask',
  lunatic: 'moon',
  tinker: 'clock',
  moonchild: 'moon',
  mutant: 'mask',
  sweetheart: 'chalice',
  barber: 'dagger',
  klutz: 'scales',
  king: 'crown',
  choirboy: 'crown',
  knight: 'shield',
  noble: 'crown',
  steward: 'key',
  shugenja: 'compass',
  balloonist: 'compass',
  bountyhunter: 'dagger',
  cannibal: 'skull',
  huntsman: 'dagger',
  damsel: 'crown',
  banshee: 'raven',
  lycanthrope: 'moon',
  magician: 'star',
  nightwatchman: 'moon',
  pixie: 'star',
  poppygrower: 'moon',
  preacher: 'book',
  princess: 'crown',
  villageidiot: 'mask',
  amnesiac: 'eye',
  atheist: 'scales',
  highpriestess: 'eye',
  general: 'shield',
  fisherman: 'compass',
  farmer: 'star',
  engineer: 'clock',
  cultleader: 'star',
  acrobat: 'scales',
  alchemist: 'chalice',
  alsaahir: 'eye',
};

const MOTIF_LIST: Motif[] = [
  'eye',
  'crown',
  'dagger',
  'chalice',
  'moon',
  'clock',
  'flame',
  'raven',
  'key',
  'mask',
  'shield',
  'book',
  'skull',
  'star',
  'scales',
  'compass',
];

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function getMotif(characterId: string): Motif {
  if (ROLE_MOTIFS[characterId]) return ROLE_MOTIFS[characterId];
  return MOTIF_LIST[hashString(characterId) % MOTIF_LIST.length];
}

interface CharacterSigilProps {
  characterId: string;
  team: Team;
  className?: string;
}

export function CharacterSigil({ characterId, team, className = 'w-7 h-7' }: CharacterSigilProps) {
  const stroke = TEAM_COLORS[team] ?? '#C8A253';
  const motif = getMotif(characterId);

  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <circle cx="24" cy="24" r="21" stroke={stroke} strokeOpacity="0.28" strokeWidth="1.2" />
      {motif === 'eye' && (
        <>
          <path d="M8 24C12.5 16 18 13 24 13C30 13 35.5 16 40 24C35.5 32 30 35 24 35C18 35 12.5 32 8 24Z" stroke={stroke} strokeWidth="2.2" />
          <circle cx="24" cy="24" r="6" stroke={stroke} strokeWidth="2" />
          <circle cx="24" cy="24" r="2.2" fill={stroke} />
        </>
      )}
      {motif === 'crown' && (
        <>
          <path d="M10 33L13 17L20 24L24 14L28 24L35 17L38 33H10Z" stroke={stroke} strokeWidth="2.2" strokeLinejoin="round" />
          <line x1="12" y1="36" x2="36" y2="36" stroke={stroke} strokeWidth="2" strokeLinecap="round" />
        </>
      )}
      {motif === 'dagger' && (
        <>
          <path d="M24 9L28 26H20L24 9Z" stroke={stroke} strokeWidth="2.2" strokeLinejoin="round" />
          <line x1="16" y1="28" x2="32" y2="28" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
          <line x1="24" y1="28" x2="24" y2="38" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="24" cy="39" r="2" fill={stroke} />
        </>
      )}
      {motif === 'chalice' && (
        <>
          <path d="M15 12H33V19C33 24.5 29 28 24 28C19 28 15 24.5 15 19V12Z" stroke={stroke} strokeWidth="2.2" />
          <line x1="24" y1="28" x2="24" y2="36" stroke={stroke} strokeWidth="2.2" />
          <line x1="17" y1="36" x2="31" y2="36" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
        </>
      )}
      {motif === 'moon' && (
        <>
          <path d="M29 12C21.5 13 16 18.5 16 25.5C16 32.5 22 37 29.5 36C24.5 34.5 22 30 22 25C22 19.5 25 14.5 29 12Z" stroke={stroke} strokeWidth="2.2" strokeLinejoin="round" />
          <circle cx="33" cy="18" r="1.8" fill={stroke} />
        </>
      )}
      {motif === 'clock' && (
        <>
          <circle cx="24" cy="24" r="13" stroke={stroke} strokeWidth="2.2" />
          <line x1="24" y1="24" x2="24" y2="15" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
          <line x1="24" y1="24" x2="31" y2="27" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="24" cy="24" r="2" fill={stroke} />
        </>
      )}
      {motif === 'flame' && (
        <>
          <path d="M24 9C29 16 34 20.5 34 27C34 32.8 29.5 37 24 37C18.5 37 14 32.8 14 27C14 21 19 16.5 24 9Z" stroke={stroke} strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M24 21C26.5 24.5 28 26.5 28 29.5C28 32 26.2 34 24 34C21.8 34 20 32 20 29.5C20 26.5 21.5 24.5 24 21Z" stroke={stroke} strokeWidth="1.6" />
        </>
      )}
      {motif === 'raven' && (
        <>
          <path d="M12 31C16 20 23 14 35 14C31 19 30 25 32 32L24 28L12 31Z" stroke={stroke} strokeWidth="2.2" strokeLinejoin="round" />
          <circle cx="28" cy="19" r="1.5" fill={stroke} />
        </>
      )}
      {motif === 'key' && (
        <>
          <circle cx="19" cy="20" r="6" stroke={stroke} strokeWidth="2.2" />
          <path d="M23.5 24.5L35 36M31 32L35 28M28 29L31 26" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
        </>
      )}
      {motif === 'mask' && (
        <>
          <path d="M12 16C16 14 20 14 24 16C28 14 32 14 36 16V24C36 31 30.5 35 24 37C17.5 35 12 31 12 24V16Z" stroke={stroke} strokeWidth="2.2" strokeLinejoin="round" />
          <circle cx="19" cy="23" r="2" fill={stroke} />
          <circle cx="29" cy="23" r="2" fill={stroke} />
        </>
      )}
      {motif === 'shield' && (
        <>
          <path d="M24 10L36 15V24C36 31.5 30.5 36 24 38C17.5 36 12 31.5 12 24V15L24 10Z" stroke={stroke} strokeWidth="2.2" strokeLinejoin="round" />
          <line x1="24" y1="15" x2="24" y2="33" stroke={stroke} strokeWidth="1.6" />
        </>
      )}
      {motif === 'book' && (
        <>
          <path d="M11 15C16 13.5 20 14 24 17C28 14 32 13.5 37 15V34C32 32.5 28 33 24 36C20 33 16 32.5 11 34V15Z" stroke={stroke} strokeWidth="2.2" strokeLinejoin="round" />
          <line x1="24" y1="17" x2="24" y2="36" stroke={stroke} strokeWidth="1.8" />
        </>
      )}
      {motif === 'skull' && (
        <>
          <path d="M14 23C14 16.5 18.5 12 24 12C29.5 12 34 16.5 34 23C34 27 32 29.5 30 31V35H18V31C16 29.5 14 27 14 23Z" stroke={stroke} strokeWidth="2.2" strokeLinejoin="round" />
          <circle cx="20" cy="23" r="2.2" fill={stroke} />
          <circle cx="28" cy="23" r="2.2" fill={stroke} />
          <line x1="22" y1="31" x2="22" y2="35" stroke={stroke} strokeWidth="1.6" />
          <line x1="26" y1="31" x2="26" y2="35" stroke={stroke} strokeWidth="1.6" />
        </>
      )}
      {motif === 'star' && (
        <path d="M24 10L27.5 19.5L37.5 20L29.5 26L32.5 36L24 30L15.5 36L18.5 26L10.5 20L20.5 19.5L24 10Z" stroke={stroke} strokeWidth="2.1" strokeLinejoin="round" />
      )}
      {motif === 'scales' && (
        <>
          <line x1="24" y1="11" x2="24" y2="36" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
          <line x1="13" y1="17" x2="35" y2="17" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
          <path d="M13 17L10 26H16L13 17Z" stroke={stroke} strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M35 17L32 26H38L35 17Z" stroke={stroke} strokeWidth="1.8" strokeLinejoin="round" />
          <line x1="18" y1="36" x2="30" y2="36" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
        </>
      )}
      {motif === 'compass' && (
        <>
          <circle cx="24" cy="24" r="13" stroke={stroke} strokeWidth="2" />
          <path d="M24 13L27.5 24L24 35L20.5 24L24 13Z" stroke={stroke} strokeWidth="2" strokeLinejoin="round" />
          <circle cx="24" cy="24" r="2" fill={stroke} />
        </>
      )}
    </svg>
  );
}
