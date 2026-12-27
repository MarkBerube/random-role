import type { Alignment, Character } from '../../types/botc';
import { CharacterSigil, TEAM_COLORS } from '../icons/CharacterSigil';
import { Flame, Skull } from 'lucide-react';

interface TokenMedallionProps {
  character?: Character;
  perceivedCharacter?: Character;
  madCharacter?: Character;
  abilityCharacter?: Character;
  alignmentOverride?: Alignment;
  size?: number;
  isDead?: boolean;
  hasGhostVote?: boolean;
  isOnTheBlock?: boolean;
  subtitle?: string;
  onClick?: () => void;
  ariaLabel?: string;
}

export function TokenMedallion({
  character,
  perceivedCharacter,
  madCharacter,
  abilityCharacter,
  alignmentOverride,
  size = 76,
  isDead = false,
  hasGhostVote = true,
  isOnTheBlock = false,
  subtitle,
  onClick,
  ariaLabel,
}: TokenMedallionProps) {
  const team = character?.team ?? 'townsfolk';
  const baseColor = TEAM_COLORS[team];
  const ringColor =
    alignmentOverride === 'evil' && (team === 'townsfolk' || team === 'outsider')
      ? '#D94848'
      : alignmentOverride === 'good' && (team === 'minion' || team === 'demon')
        ? '#4B8BF5'
        : baseColor;

  const sigilPx = Math.max(20, Math.round(size * 0.4));
  const compact = size < 66;
  const showPerceived = Boolean(perceivedCharacter && size >= 48);
  const showMad = Boolean(madCharacter && size >= 44);
  const showAbility = Boolean(abilityCharacter && size >= 44);
  const showAlignmentPip =
    alignmentOverride !== undefined &&
    (team === 'traveller' ||
      (alignmentOverride === 'evil' && (team === 'townsfolk' || team === 'outsider')) ||
      (alignmentOverride === 'good' && (team === 'minion' || team === 'demon')));

  const Wrapper = onClick ? 'button' : 'div';

  return (
    <Wrapper
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      aria-label={ariaLabel ?? character?.name ?? 'Character token'}
      style={{ width: size, height: size, borderColor: ringColor }}
      className={[
        'relative rounded-full border-2 flex flex-col items-center justify-center select-none',
        'bg-[#181620] shadow-[0_6px_20px_rgba(0,0,0,0.65)]',
        onClick ? 'cursor-pointer transition-transform duration-150 hover:scale-105 active:scale-95 focus:outline-none focus:ring-2 focus:ring-[#C8A253]' : '',
        isOnTheBlock ? 'ring-2 ring-[#E02847] ring-offset-2 ring-offset-[#0E0D12]' : '',
      ].join(' ')}
    >
      {/* Inner brass hairline */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-[3px] rounded-full border border-[#C8A253]/25"
      />

      {/* Character Sigil */}
      <div
        className={isDead ? 'opacity-40 grayscale transition-opacity duration-150' : 'transition-opacity duration-150'}
        style={{ width: sigilPx, height: sigilPx }}
      >
        <CharacterSigil
          characterId={character?.id ?? 'unknown'}
          team={team}
          className="w-full h-full"
        />
      </div>

      {/* Character Name */}
      <span
        className={[
          'px-1 text-center font-semibold leading-tight text-[#F2EAD8] truncate max-w-full',
          compact ? 'text-[9px]' : 'text-[11px]',
          isDead ? 'opacity-65' : '',
        ].join(' ')}
      >
        {character?.name ?? 'Unknown'}
      </span>

      {/* Perceived role sub-label (Drunk / Lunatic / Marionette) */}
      {showPerceived && perceivedCharacter && (
        <span
          className={[
            'px-1 leading-none text-[#C8A253] truncate max-w-[92%]',
            compact ? 'text-[8px]' : 'text-[9px]',
          ].join(' ')}
        >
          ({perceivedCharacter.name})
        </span>
      )}

      {/* Mad role sub-label (Pixie / Cerenovus) */}
      {showMad && madCharacter && (
        <span
          title={`Mad as ${madCharacter.name}`}
          className={[
            'px-1 leading-none text-[#D8B4FE] font-medium truncate max-w-[92%]',
            compact ? 'text-[8px]' : 'text-[9px]',
          ].join(' ')}
        >
          Mad: {madCharacter.name}
        </span>
      )}

      {/* Granted ability sub-label (Alchemist / Philosopher / Boffin / Cannibal / Apprentice / Pixie) */}
      {showAbility && abilityCharacter && (
        <span
          title={`Has ${abilityCharacter.name} ability`}
          className={[
            'px-1 leading-none text-[#38BDF8] font-medium truncate max-w-[92%]',
            compact ? 'text-[8px]' : 'text-[9px]',
          ].join(' ')}
        >
          Has: {abilityCharacter.name}
        </span>
      )}

      {subtitle && !perceivedCharacter && !madCharacter && !abilityCharacter && !compact && (
        <span className="px-1 text-[9px] leading-none text-[#ABA293] truncate max-w-[90%]">
          {subtitle}
        </span>
      )}

      {/* Traveller & Flipped-Alignment Pip */}
      {showAlignmentPip && (
        <span
          title={alignmentOverride === 'evil' ? 'Evil alignment' : 'Good alignment'}
          className={[
            'absolute -top-1 -right-1 w-4 h-4 rounded-full border text-[9px] font-bold flex items-center justify-center shadow',
            alignmentOverride === 'evil'
              ? 'bg-[#E02847] border-[#0E0D12] text-white'
              : 'bg-[#4B8BF5] border-[#0E0D12] text-white',
          ].join(' ')}
        >
          {alignmentOverride === 'evil' ? 'E' : 'G'}
        </span>
      )}

      {/* Dead Shroud Ribbon */}
      {isDead && (
        <span
          title="Dead"
          className="absolute -top-1.5 left-1/2 -translate-x-1/2 bg-[#2A1118] border border-[#E02847]/70 text-[#F2EAD8] rounded-b-md px-1.5 py-0.5 flex items-center justify-center shadow"
        >
          <Skull className="w-3 h-3 text-[#E02847]" />
        </span>
      )}

      {/* Ghost Vote Indicator */}
      {isDead && (
        <span
          title={hasGhostVote ? 'Ghost vote available' : 'Ghost vote spent'}
          className={[
            'absolute -bottom-1 -right-1 w-5 h-5 rounded-full border flex items-center justify-center shadow',
            hasGhostVote
              ? 'bg-[#F2EAD8] border-[#C8A253] text-[#0E0D12]'
              : 'bg-[#181620] border-[#ABA293]/30 text-[#ABA293]/40',
          ].join(' ')}
        >
          <Flame className="w-3 h-3" />
        </span>
      )}
    </Wrapper>
  );
}
