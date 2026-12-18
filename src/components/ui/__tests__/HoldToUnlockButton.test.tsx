import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { HoldToUnlockButton } from '../HoldToUnlockButton';

describe('HoldToUnlockButton', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('does not unlock on a short tap, and unlocks after holding for 1.5s', () => {
    vi.useFakeTimers();
    const onUnlock = vi.fn();
    render(<HoldToUnlockButton onUnlock={onUnlock} label="Hold to Open Grimoire" />);

    const btn = screen.getByRole('button', { name: /Hold to Open Grimoire/i });

    // Short press (< 1.5s) should NOT unlock
    fireEvent.pointerDown(btn);
    act(() => {
      vi.advanceTimersByTime(600);
    });
    fireEvent.pointerUp(btn);
    expect(onUnlock).not.toHaveBeenCalled();

    // Full press (>= 1.5s) unlocks once
    fireEvent.pointerDown(btn);
    act(() => {
      vi.advanceTimersByTime(1550);
    });
    expect(onUnlock).toHaveBeenCalledTimes(1);
  });

  it('enforces 4-digit PIN gate when a PIN is configured', () => {
    const onUnlock = vi.fn();
    render(<HoldToUnlockButton pin="1234" onUnlock={onUnlock} />);

    // Enter wrong PIN
    for (const digit of ['9', '9', '9', '9']) {
      fireEvent.click(screen.getByRole('button', { name: digit }));
    }
    expect(onUnlock).not.toHaveBeenCalled();
    expect(screen.getByText(/Incorrect PIN/i)).toBeInTheDocument();

    // Enter right PIN
    for (const digit of ['1', '2', '3', '4']) {
      fireEvent.click(screen.getByRole('button', { name: digit }));
    }
    expect(onUnlock).toHaveBeenCalledTimes(1);
  });
});
