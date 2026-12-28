import { useEffect, useState } from 'react';
import { Check, Copy, QrCode, ShieldCheck } from 'lucide-react';
import type { ScriptDefinition } from '../../types/botc';
import { buildShareScriptUrl } from '../../engine/scriptShare';
import { ModalSheet } from '../ui/ModalSheet';

interface ShareScriptModalProps {
  open: boolean;
  onClose: () => void;
  script: ScriptDefinition;
  fabledIds: string[];
  loricIds: string[];
}

export function ShareScriptModal({
  open,
  onClose,
  script,
  fabledIds,
  loricIds,
}: ShareScriptModalProps) {
  const [qrSvg, setQrSvg] = useState<string>('');
  const [qrError, setQrError] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const shareUrl = buildShareScriptUrl(script, { fabledIds, loricIds });

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setQrError('');

    import('qrcode')
      .then((QRCode) =>
        QRCode.toString(shareUrl, {
          type: 'svg',
          margin: 2,
          width: 240,
          errorCorrectionLevel: 'M',
          color: { dark: '#0E0D12', light: '#F2EAD8' },
        })
      )
      .then((svg) => {
        if (!cancelled) setQrSvg(svg);
      })
      .catch(() => {
        if (!cancelled) setQrError('Could not render QR code — use Copy Link below instead.');
      });

    return () => {
      cancelled = true;
    };
  }, [open, shareUrl]);

  const handleCopy = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <ModalSheet open={open} onClose={onClose} title="Share Player Script (QR)" maxWidthClass="md:max-w-md">
      <div className="space-y-4 text-center">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-[#16231D] border border-[#2E9E6B]/45 px-3 py-1 text-xs font-medium text-[#2E9E6B]">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>100% Spoiler-Free Companion Link</span>
        </div>

        <p className="text-xs text-[#ABA293]">
          Have players scan this QR code with their phone camera to view <strong className="text-[#F2EAD8]">{script.name}</strong> and active Fabled/Loric rules on their own screen.
        </p>

        <div className="flex justify-center">
          {qrSvg ? (
            <div
              className="rounded-2xl bg-[#F2EAD8] p-3 border-2 border-[#C8A253]/60 shadow-lg inline-block"
              aria-label={`QR code for ${script.name}`}
              dangerouslySetInnerHTML={{ __html: qrSvg }}
            />
          ) : qrError ? (
            <div className="rounded-xl border border-[#E02847]/40 bg-[#2A1118] px-4 py-3 text-xs text-[#F2EAD8]">
              {qrError}
            </div>
          ) : (
            <div className="w-[240px] h-[240px] rounded-2xl bg-[#181620] border border-[#C8A253]/25 flex flex-col items-center justify-center gap-2 text-xs text-[#ABA293]">
              <QrCode className="w-8 h-8 text-[#C8A253]/60 animate-pulse" />
              <span>Generating QR code...</span>
            </div>
          )}
        </div>

        <div className="rounded-xl bg-[#0E0D12] border border-[#C8A253]/20 px-3 py-2 text-[11px] text-[#ABA293] break-all max-h-20 overflow-y-auto text-left font-mono">
          {shareUrl}
        </div>

        <button
          type="button"
          onClick={handleCopy}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#C8A253] text-[#0E0D12] text-sm font-semibold hover:bg-[#d8b464] transition-colors"
        >
          {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
          <span>{copied ? 'Link Copied!' : 'Copy Share Link'}</span>
        </button>

        {script.customCharacters && script.customCharacters.length > 0 && (
          <p className="text-[11px] text-[#C8A253]">
            Note: Homebrew custom character abilities are omitted from URL links to keep the QR code scannable; use JSON export for homebrew characters.
          </p>
        )}
      </div>
    </ModalSheet>
  );
}
