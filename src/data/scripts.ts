import type { ScriptDefinition } from '../types/botc';
import { TB_CHARACTERS } from './tb';
import { BMR_CHARACTERS } from './bmr';
import { SNV_CHARACTERS } from './snv';

export const CURATED_SCRIPTS: ScriptDefinition[] = [
  {
    id: 'tb',
    name: 'Trouble Brewing',
    description: 'The iconic beginner-to-veteran base edition focused on information gathering, poisoning, and classic deception.',
    editionTag: 'Base Edition',
    characterIds: TB_CHARACTERS.filter((c) => c.team !== 'traveller').map((c) => c.id),
    isBuiltIn: true,
  },
  {
    id: 'bmr',
    name: 'Bad Moon Rising',
    description: 'A deadly base edition centered on night deaths, protection, resurrection, and execution survival.',
    editionTag: 'Base Edition',
    characterIds: BMR_CHARACTERS.filter((c) => c.team !== 'traveller').map((c) => c.id),
    isBuiltIn: true,
  },
  {
    id: 'snv',
    name: 'Sects & Violets',
    description: 'A high-octane base edition introducing madness, character-swapping, and twisted information.',
    editionTag: 'Base Edition',
    characterIds: SNV_CHARACTERS.filter((c) => c.team !== 'traveller').map((c) => c.id),
    isBuiltIn: true,
  },
  {
    id: 'nogreaterjoy',
    name: 'No Greater Joy',
    description: 'Official 5–6 player Teensyville script blending Trouble Brewing favorites with Sects & Violets.',
    editionTag: 'Teensyville',
    characterIds: [
      'clockmaker', 'investigator', 'empath', 'chambermaid', 'artist', 'sage',
      'drunk', 'klutz',
      'scarletwoman', 'baron',
      'imp',
    ],
    isBuiltIn: true,
  },
  {
    id: 'laissezunfaire',
    name: 'Laissez un Faire',
    description: 'A playful Carousel Teensyville script featuring Savant, Amnesiac, Cannibal, Fisherman, Lunatic, Goblin, Widow, and Leviathan.',
    editionTag: 'Carousel',
    characterIds: [
      'balloonist', 'savant', 'amnesiac', 'fisherman', 'artist', 'cannibal',
      'mutant', 'lunatic',
      'widow', 'goblin',
      'leviathan',
    ],
    isBuiltIn: true,
  },
  {
    id: 'extensioncord',
    name: 'Extension Cord',
    description: 'Viva La Sam\'s beloved Carousel showcase pairing No Dashii with Puppet-style twists, Marionette, Boomdandy, Pixie, Ravenkeeper, and Cannibal (with Sentinel).',
    editionTag: 'Carousel',
    characterIds: [
      'investigator', 'pixie', 'empath', 'dreamer', 'mathematician', 'oracle',
      'monk', 'artist', 'fisherman', 'huntsman', 'soldier', 'ravenkeeper', 'cannibal',
      'puzzlemaster', 'mutant', 'damsel', 'barber', 'recluse',
      'poisoner', 'spy', 'scarletwoman', 'boomdandy', 'marionette',
      'nodashii',
    ],
    fabledIds: ['sentinel'],
    isBuiltIn: true,
  },
  {
    id: 'hideandseek',
    name: 'Hide & Seek',
    description: 'High-stakes Carousel script spotlighting Damsel, Huntsman, King, Choirboy, Fearmonger, Pit-Hag, Fang Gu, and Lleech.',
    editionTag: 'Carousel',
    characterIds: [
      'noble', 'knight', 'steward', 'pixie', 'king', 'choirboy', 'huntsman',
      'balloonist', 'highpriestess', 'general', 'villageidiot', 'cannibal', 'banshee',
      'damsel', 'drunk', 'hatter', 'snitch',
      'fearmonger', 'pithag', 'harpy', 'boffin',
      'fanggu', 'lleech', 'ojo', 'yaggababble',
    ],
    isBuiltIn: true,
  },
  {
    id: 'troublewithviolets',
    name: 'Trouble with Violets',
    description: 'A classic community crossover: Trouble Brewing Townsfolk and Outsiders pitted against Sects & Violets Minions and Demons.',
    editionTag: 'Base Crossover',
    characterIds: [
      'washerwoman', 'librarian', 'investigator', 'chef', 'empath', 'fortuneteller',
      'undertaker', 'monk', 'ravenkeeper', 'virgin', 'slayer', 'soldier', 'mayor',
      'butler', 'drunk', 'recluse', 'saint',
      'eviltwin', 'witch', 'cerenovus', 'pithag',
      'fanggu', 'vigormortis', 'nodashii', 'vortox',
    ],
    isBuiltIn: true,
  },
];
