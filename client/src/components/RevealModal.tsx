import type { RevealPayload } from '@cameo/shared';
import { Card } from './Card';
import type { CardView } from '@cameo/shared';

interface Props {
  reveal: RevealPayload;
  onClose: () => void;
}

export function RevealModal({ reveal, onClose }: Props) {
  const title = reveal.power === 'J' ? 'Your card' : "Opponent's card";
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4" onClick={onClose}>
      <div className="panel animate-pop text-center" onClick={(e) => e.stopPropagation()}>
        <h2 className="mb-4 text-xl font-bold">{title}</h2>
        <div className="mb-4 flex justify-center gap-3">
          {reveal.reveals.map((r, i) => (
            <div key={i} className="text-center">
              <Card card={r.card as CardView} size="lg" />
              <div className="mt-2 text-sm text-white/70">
                {r.ownerName} · slot {r.slot + 1}
              </div>
            </div>
          ))}
        </div>
        <p className="mb-4 text-sm text-white/50">Remember it — this is private and shown only once.</p>
        <button className="btn-primary" onClick={onClose}>
          Got it
        </button>
      </div>
    </div>
  );
}
