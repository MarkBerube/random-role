import { describe, expect, it, vi, afterEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { DayTimerModal, formatTimerMMSS } from '../components/grimoire/DayTimerModal';

describe('Day Discussion Countdown Timer', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('formats remaining seconds cleanly as MM:SS', () => {
    expect(formatTimerMMSS(300)).toBe('05:00');
    expect(formatTimerMMSS(65)).toBe('01:05');
    expect(formatTimerMMSS(0)).toBe('00:00');
  });

  it('renders presets, start/pause, +1m, and reset actions cleanly', () => {
    const onSelectPreset = vi.fn();
    const onToggleRunning = vi.fn();
    const onAddMinute = vi.fn();
    const onReset = vi.fn();

    render(
      <DayTimerModal
        open={true}
        onClose={() => {}}
        remainingSeconds={180}
        totalSeconds={300}
        isRunning={false}
        soundEnabled={true}
        onToggleSound={() => {}}
        onSelectPreset={onSelectPreset}
        onToggleRunning={onToggleRunning}
        onAddMinute={onAddMinute}
        onReset={onReset}
      />
    );

    expect(screen.getByText('03:00')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '5m' }));
    expect(onSelectPreset).toHaveBeenCalledWith(300);

    fireEvent.click(screen.getByRole('button', { name: /Start/i }));
    expect(onToggleRunning).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /\+1m/i }));
    expect(onAddMinute).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Reset/i }));
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it('shows Time Up alert banner when remainingSeconds reaches 0', () => {
    render(
      <DayTimerModal
        open={true}
        onClose={() => {}}
        remainingSeconds={0}
        totalSeconds={300}
        isRunning={false}
        soundEnabled={true}
        onToggleSound={() => {}}
        onSelectPreset={() => {}}
        onToggleRunning={() => {}}
        onAddMinute={() => {}}
        onReset={() => {}}
      />
    );

    expect(screen.getByText(/Time is up/i)).toBeInTheDocument();
  });
});
