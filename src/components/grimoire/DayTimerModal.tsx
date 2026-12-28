import { useState } from 'react';
import { Bell, BellOff, Pause, Play, Plus, RotateCcw, Timer } from 'lucide-react';
import { ModalSheet } from '../ui/ModalSheet';

export function formatTimerMMSS(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function playTimerChime(): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([180, 90, 180]);
    }
    const AudioCtx =
      typeof window !== 'undefined'
        ? window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        : undefined;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [523.25, 659.25];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.22);
      gain.gain.setValueAtTime(0.001, now + i * 0.22);
      gain.gain.exponentialRampToValueAtTime(0.14, now + i * 0.22 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.22 + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.22);
      osc.stop(now + i * 0.22 + 0.5);
    });
    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1200);
  } catch {
    // Ignore audio context restrictions
  }
}

const PRESETS_MIN = [2, 3, 5, 7, 10];

interface DayTimerModalProps {
  open: boolean;
  onClose: () => void;
  remainingSeconds: number;
  totalSeconds: number;
  isRunning: boolean;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onSelectPreset: (seconds: number) => void;
  onToggleRunning: () => void;
  onAddMinute: () => void;
  onReset: () => void;
}

export function DayTimerModal({
  open,
  onClose,
  remainingSeconds,
  totalSeconds,
  isRunning,
  soundEnabled,
  onToggleSound,
  onSelectPreset,
  onToggleRunning,
  onAddMinute,
  onReset,
}: DayTimerModalProps) {
  const [customMin, setCustomMin] = useState('4');

  const progress = totalSeconds > 0 ? Math.max(0, Math.min(1, remainingSeconds / totalSeconds)) : 0;
  const isTimeUp = remainingSeconds === 0 && totalSeconds > 0;

  const handleApplyCustom = () => {
    const parsed = parseFloat(customMin);
    if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 60) return;
    onSelectPreset(Math.round(parsed * 60));
  };

  return (
    <ModalSheet open={open} onClose={onClose} title="Day Discussion Timer" maxWidthClass="md:max-w-md">
      <div className="space-y-5">
        {/* Big countdown display */}
        <div
          className={[
            'rounded-2xl border p-6 text-center space-y-3',
            isTimeUp
              ? 'border-[#E02847]/70 bg-[#2A1118]'
              : isRunning
                ? 'border-[#C8A253]/60 bg-[#181620]'
                : 'border-[#C8A253]/25 bg-[#12101A]',
          ].join(' ')}
        >
          <div className="inline-flex items-center gap-1.5 text-xs uppercase tracking-wider text-[#ABA293]">
            <Timer className="w-3.5 h-3.5 text-[#C8A253]" />
            <span>{isTimeUp ? 'Time is up — call nominations!' : isRunning ? 'Discussion running' : 'Paused'}</span>
          </div>

          <div
            className={[
              'font-display text-5xl sm:text-6xl font-bold tabular-nums tracking-tight',
              isTimeUp ? 'text-[#E02847]' : 'text-[#F2EAD8]',
            ].join(' ')}
          >
            {formatTimerMMSS(remainingSeconds)}
          </div>

          <div className="h-2 rounded-full bg-[#0E0D12] overflow-hidden border border-[#C8A253]/20">
            <div
              className="h-full transition-all duration-300"
              style={{
                width: `${progress * 100}%`,
                backgroundColor: isTimeUp ? '#E02847' : remainingSeconds <= 30 ? '#E88A38' : '#C8A253',
              }}
            />
          </div>
        </div>

        {/* Primary controls */}
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={onToggleRunning}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-3 rounded-xl bg-[#C8A253] text-[#0E0D12] text-sm font-semibold hover:bg-[#d8b464] transition-colors"
          >
            {isRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
            <span>{isRunning ? 'Pause' : 'Start'}</span>
          </button>

          <button
            type="button"
            onClick={onAddMinute}
            className="inline-flex items-center justify-center gap-1 px-3 py-3 rounded-xl bg-[#181620] border border-[#C8A253]/35 text-sm font-semibold text-[#F2EAD8] hover:border-[#C8A253] transition-colors"
          >
            <Plus className="w-4 h-4 text-[#C8A253]" />
            <span>+1m</span>
          </button>

          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-3 rounded-xl bg-[#181620] border border-[#C8A253]/25 text-sm font-semibold text-[#ABA293] hover:text-[#F2EAD8] hover:border-[#C8A253] transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset</span>
          </button>
        </div>

        {/* Presets */}
        <div className="space-y-2">
          <div className="text-xs font-medium text-[#ABA293]">Quick presets</div>
          <div className="grid grid-cols-5 gap-1.5">
            {PRESETS_MIN.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onSelectPreset(m * 60)}
                className={[
                  'py-2 rounded-lg border text-xs font-semibold transition-colors',
                  totalSeconds === m * 60
                    ? 'bg-[#C8A253]/20 border-[#C8A253] text-[#C8A253]'
                    : 'bg-[#181620] border-[#C8A253]/20 text-[#F2EAD8] hover:border-[#C8A253]/60',
                ].join(' ')}
              >
                {m}m
              </button>
            ))}
          </div>
        </div>

        {/* Custom duration & sound alert */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#C8A253]/15">
          <div className="flex items-center gap-2">
            <label htmlFor="custom-timer-min" className="text-xs text-[#ABA293]">
              Custom (min):
            </label>
            <input
              id="custom-timer-min"
              type="number"
              min={0.5}
              max={60}
              step={0.5}
              value={customMin}
              onChange={(e) => setCustomMin(e.target.value)}
              className="w-16 rounded-lg bg-[#0E0D12] border border-[#C8A253]/25 px-2 py-1.5 text-xs text-[#F2EAD8] tabular-nums"
            />
            <button
              type="button"
              onClick={handleApplyCustom}
              className="px-2.5 py-1.5 rounded-lg bg-[#181620] border border-[#C8A253]/35 text-xs font-medium text-[#C8A253] hover:border-[#C8A253]"
            >
              Set
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleSound}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#181620] border border-[#C8A253]/25 text-xs text-[#F2EAD8] hover:border-[#C8A253]"
          >
            {soundEnabled ? (
              <Bell className="w-3.5 h-3.5 text-[#C8A253]" />
            ) : (
              <BellOff className="w-3.5 h-3.5 text-[#ABA293]" />
            )}
            <span>{soundEnabled ? 'Chime On' : 'Muted'}</span>
          </button>
        </div>
      </div>
    </ModalSheet>
  );
}
