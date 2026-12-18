import { useEffect, useRef, useState } from 'react';
import { Lock, ShieldCheck, Delete } from 'lucide-react';

interface HoldToUnlockButtonProps {
  pin?: string;
  onUnlock: () => void;
  label?: string;
  holdDurationMs?: number;
}

export function HoldToUnlockButton({
  pin = '',
  onUnlock,
  label = 'Hold to Open Grimoire',
  holdDurationMs = 1500,
}: HoldToUnlockButtonProps) {
  const trimmedPin = pin.trim();
  const hasPin = trimmedPin.length === 4;
  const [entered, setEntered] = useState('');
  const [error, setError] = useState(false);

  const [holding, setHolding] = useState(false);
  const [progress, setProgress] = useState(0);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startTimeRef = useRef<number>(0);
  const unlockedRef = useRef(false);

  const cancelHold = () => {
    setHolding(false);
    setProgress(0);
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []);

  const beginHold = () => {
    if (unlockedRef.current || intervalRef.current) return;
    setHolding(true);
    startTimeRef.current = Date.now();
    intervalRef.current = setInterval(() => {
      const elapsed = Date.now() - startTimeRef.current;
      const pct = Math.min(1, elapsed / holdDurationMs);
      setProgress(pct);
      if (pct >= 1) {
        unlockedRef.current = true;
        cancelHold();
        onUnlock();
      }
    }, 30);
  };

  const handleDigit = (digit: string) => {
    if (unlockedRef.current) return;
    setError(false);
    const next = (entered + digit).slice(0, 4);
    setEntered(next);
    if (next.length === 4) {
      if (next === trimmedPin) {
        unlockedRef.current = true;
        onUnlock();
      } else {
        setError(true);
        setEntered('');
      }
    }
  };

  if (hasPin) {
    return (
      <div className="w-full max-w-xs mx-auto flex flex-col items-center gap-4">
        <div className="flex items-center gap-2 text-sm text-[#ABA293]">
          <Lock className="w-4 h-4 text-[#C8A253]" />
          <span>Enter Storyteller PIN</span>
        </div>

        <div className="flex gap-3" aria-label="PIN progress">
          {[0, 1, 2, 3].map((idx) => (
            <span
              key={idx}
              className={[
                'w-3.5 h-3.5 rounded-full border transition-colors duration-150',
                idx < entered.length
                  ? 'bg-[#C8A253] border-[#C8A253]'
                  : 'border-[#C8A253]/40 bg-transparent',
              ].join(' ')}
            />
          ))}
        </div>

        {error && (
          <p role="alert" className="text-sm text-[#E02847]">
            Incorrect PIN. Try again.
          </p>
        )}

        <div className="grid grid-cols-3 gap-2.5 w-full">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => handleDigit(d)}
              className="h-13 rounded-xl bg-[#181620] border border-[#C8A253]/25 text-lg font-semibold text-[#F2EAD8] tabular-nums hover:bg-[#221F2D] active:scale-95 transition-transform duration-150"
            >
              {d}
            </button>
          ))}
          <div />
          <button
            type="button"
            onClick={() => handleDigit('0')}
            className="h-13 rounded-xl bg-[#181620] border border-[#C8A253]/25 text-lg font-semibold text-[#F2EAD8] tabular-nums hover:bg-[#221F2D] active:scale-95 transition-transform duration-150"
          >
            0
          </button>
          <button
            type="button"
            aria-label="Backspace"
            onClick={() => {
              setError(false);
              setEntered((prev) => prev.slice(0, -1));
            }}
            className="h-13 rounded-xl bg-[#181620] border border-[#C8A253]/25 flex items-center justify-center text-[#ABA293] hover:text-[#F2EAD8] hover:bg-[#221F2D] active:scale-95 transition-transform duration-150"
          >
            <Delete className="w-5 h-5" />
          </button>
        </div>
      </div>
    );
  }

  const radius = 20;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  return (
    <div className="flex flex-col items-center gap-2">
      <button
        type="button"
        onContextMenu={(e) => e.preventDefault()}
        style={{ WebkitTouchCallout: 'none' }}
        onPointerDown={beginHold}
        onPointerUp={cancelHold}
        onPointerLeave={cancelHold}
        onPointerCancel={cancelHold}
        onBlur={cancelHold}
        onKeyDown={(e) => {
          if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
            e.preventDefault();
            beginHold();
          }
        }}
        onKeyUp={(e) => {
          if (e.key === ' ' || e.key === 'Enter') {
            e.preventDefault();
            cancelHold();
          }
        }}
        className={[
          'relative inline-flex items-center gap-3 px-6 py-4 rounded-2xl border select-none touch-none',
          'bg-[#181620] border-[#C8A253]/50 text-[#F2EAD8] font-semibold text-base',
          'shadow-[0_10px_30px_rgba(0,0,0,0.55)] transition-transform duration-150',
          holding ? 'scale-[0.98] border-[#C8A253]' : 'hover:border-[#C8A253]',
        ].join(' ')}
      >
        <span className="relative w-11 h-11 flex items-center justify-center">
          <svg className="w-11 h-11 -rotate-90" viewBox="0 0 48 48" aria-hidden="true">
            <circle
              cx="24"
              cy="24"
              r={radius}
              stroke="rgba(200,162,83,0.22)"
              strokeWidth="3.5"
              fill="none"
            />
            <circle
              cx="24"
              cy="24"
              r={radius}
              stroke="#C8A253"
              strokeWidth="3.5"
              strokeLinecap="round"
              fill="none"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
            />
          </svg>
          <ShieldCheck className="w-5 h-5 text-[#C8A253] absolute" />
        </span>
        <span>{label}</span>
      </button>
      <span className="text-xs text-[#ABA293]">
        Press and hold for {(holdDurationMs / 1000).toFixed(1).replace(/\.0$/, '')} seconds
      </span>
    </div>
  );
}
