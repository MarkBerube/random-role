import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface ModalSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  maxWidthClass?: string;
  zIndexClass?: string;
}

export function ModalSheet({
  open,
  onClose,
  title,
  children,
  maxWidthClass = 'md:max-w-xl',
  zIndexClass = 'z-50',
}: ModalSheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className={`fixed inset-0 ${zIndexClass} flex items-end md:items-center justify-center bg-black/75 backdrop-blur-xs`}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={[
          'w-full max-h-[88dvh] flex flex-col bg-[#14121B] border-t md:border border-[#C8A253]/30',
          'rounded-t-2xl md:rounded-2xl shadow-[0_20px_60px_rgba(0,0,0,0.85)] overflow-hidden',
          maxWidthClass,
        ].join(' ')}
      >
        <header className="flex items-center justify-between px-5 py-3.5 border-b border-[#C8A253]/20 bg-[#181620]">
          <h2 className="font-display text-lg font-semibold text-[#F2EAD8] truncate pr-3">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[#ABA293] hover:text-[#F2EAD8] hover:bg-[#221F2D] transition-colors duration-150"
          >
            <X className="w-5 h-5" />
          </button>
        </header>
        <div className="overflow-y-auto p-5 flex-1">{children}</div>
      </div>
    </div>
  );
}
