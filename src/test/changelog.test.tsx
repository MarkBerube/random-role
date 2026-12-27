import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CHANGELOG_RELEASES } from '../data/changelog';
import { ChangelogModal } from '../components/ui/ChangelogModal';
import { HomeScreen } from '../components/setup/HomeScreen';
import { GrimoireScreen } from '../components/grimoire/GrimoireScreen';
import { GameProvider } from '../state/GameContext';
import { CURATED_SCRIPTS } from '../data/catalog';
import { createInitialState } from '../state/gameReducer';
import type { GameState } from '../types/botc';

const tb = CURATED_SCRIPTS.find((s) => s.id === 'tb')!;

describe('Changelog Data & Scrollable Modal', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('1. CHANGELOG_RELEASES covers full commit history newest-first with valid items', () => {
    expect(CHANGELOG_RELEASES.length).toBeGreaterThanOrEqual(9);

    for (const release of CHANGELOG_RELEASES) {
      expect(release.id).toBeTruthy();
      expect(release.title).toBeTruthy();
      expect(release.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(release.summary).toBeTruthy();
      expect(release.items.length).toBeGreaterThan(0);
      for (const item of release.items) {
        expect(['fix', 'feature']).toContain(item.type);
        expect(item.text.trim().length).toBeGreaterThan(10);
      }
    }

    // Dates should be non-increasing (newest first)
    for (let i = 1; i < CHANGELOG_RELEASES.length; i++) {
      expect(CHANGELOG_RELEASES[i - 1].date >= CHANGELOG_RELEASES[i].date).toBe(true);
    }

    // Covers key historical commits & recent cycles
    const allCommits = CHANGELOG_RELEASES.flatMap((r) => r.commits ?? []);
    expect(allCommits).toContain('4bb3b2c');
    expect(allCommits).toContain('e103f62');
    expect(allCommits).toContain('00db978');
    expect(allCommits).toContain('791ea85');
    expect(allCommits).toContain('041426a');
    expect(allCommits).toContain('ef987c3');
    expect(allCommits).toContain('77ae191');
    expect(allCommits).toContain('3f9f910');
  });

  it('2. ChangelogModal filters by Bug Fixes vs Features & Rules and supports keyword search', () => {
    render(<ChangelogModal open={true} onClose={() => {}} />);

    expect(screen.getByRole('dialog', { name: /Changelog/i })).toBeInTheDocument();
    // Recent and historical entries visible by default
    expect(screen.getAllByText(/Fang Gu Jump/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Flowergirl & Town Crier Day->Night/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Voudon voting/i).length).toBeGreaterThan(0);

    // Filter to Bug Fixes only
    fireEvent.click(screen.getByRole('button', { name: /^Bug Fixes/i }));
    expect(screen.getByText(/Flowergirl & Town Crier Day->Night/i)).toBeInTheDocument();
    expect(screen.queryByText(/Storyteller Live Stats modal/i)).not.toBeInTheDocument();

    // Filter to Features & Rules only
    fireEvent.click(screen.getByRole('button', { name: /^Features & Rules/i }));
    expect(screen.getByText(/Storyteller Live Stats modal/i)).toBeInTheDocument();
    expect(screen.queryByText(/Flowergirl & Town Crier Day->Night/i)).not.toBeInTheDocument();

    // Return to All and search by keyword
    fireEvent.click(screen.getByRole('button', { name: /^All/i }));
    const search = screen.getByPlaceholderText(/Search fixes, roles, or jinxes/i);
    fireEvent.change(search, { target: { value: 'Organ Grinder' } });
    expect(screen.getAllByText(/Organ Grinder \+ Flowergirl/i).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Demon Bluffs picker/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Enforced Voudon voting rules/i)).not.toBeInTheDocument();

    // Empty search state
    fireEvent.change(search, { target: { value: 'zzzz-no-such-character' } });
    expect(screen.getByText(/No changelog entries match/i)).toBeInTheDocument();
  });

  it('3. HomeScreen header opens and closes the scrollable Changelog modal', () => {
    render(
      <GameProvider>
        <HomeScreen />
      </GameProvider>
    );

    const btn = screen.getByRole('button', { name: /Changelog/i });
    fireEvent.click(btn);
    expect(screen.getByRole('dialog', { name: /Changelog/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Close$/i }));
    expect(screen.queryByRole('dialog', { name: /Changelog/i })).not.toBeInTheDocument();
  });

  it('4. GrimoireScreen Session Management menu opens the Changelog modal', () => {
    const initial: GameState = {
      ...createInitialState(),
      phase: 'grimoire',
      activeScript: tb,
      seats: [
        {
          index: 0,
          name: 'Alice',
          characterId: 'washerwoman',
          alignment: 'good',
          isDead: false,
          hasGhostVote: true,
          isTraveller: false,
          reminders: [],
          notes: '',
        },
        {
          index: 1,
          name: 'Bob',
          characterId: 'imp',
          alignment: 'evil',
          isDead: false,
          hasGhostVote: true,
          isTraveller: false,
          reminders: [],
          notes: '',
        },
      ],
    };

    render(
      <GameProvider initialStateOverride={initial}>
        <GrimoireScreen />
      </GameProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /Session menu/i }));
    fireEvent.click(screen.getByRole('button', { name: /Changelog/i }));
    expect(screen.getByRole('dialog', { name: /Changelog/i })).toBeInTheDocument();
    expect(screen.getAllByText(/Fang Gu Jump/i).length).toBeGreaterThan(0);
  });
});
