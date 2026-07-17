import { useState } from 'react';
import type { PlayerView } from '@cameo/shared';
import { Card } from './Card';

interface Props {
  view: PlayerView;
  onSubmit: (payload: { ownSlot?: number; targetPlayerId?: string; targetSlot?: number }) => void;
}

/** Shown when the active player must resolve a J/Q/K power target. */
export function PowerModal({ view, onSubmit }: Props) {
  const power = view.pendingPower;
  const [ownSlot, setOwnSlot] = useState<number | null>(null);
  const [targetPlayerId, setTargetPlayerId] = useState<string | null>(null);
  const [targetSlot, setTargetSlot] = useState<number | null>(null);

  if (!power) return null;

  const opponents = view.opponents.filter((o) => !o.forfeited);

  const title =
    power === 'J'
      ? 'Jack: peek one of your own cards'
      : power === 'Q'
        ? "Queen: peek one of an opponent's cards"
        : 'King: blind-swap one of your cards with an opponent';

  const canSubmit =
    power === 'J'
      ? ownSlot != null
      : power === 'Q'
        ? targetPlayerId != null && targetSlot != null
        : ownSlot != null && targetPlayerId != null && targetSlot != null;

  const submit = () => {
    if (!canSubmit) return;
    if (power === 'J') onSubmit({ ownSlot: ownSlot! });
    else if (power === 'Q') onSubmit({ targetPlayerId: targetPlayerId!, targetSlot: targetSlot! });
    else onSubmit({ ownSlot: ownSlot!, targetPlayerId: targetPlayerId!, targetSlot: targetSlot! });
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4">
      <div className="panel w-full max-w-2xl animate-pop">
        <h2 className="mb-1 text-xl font-bold">{title}</h2>
        <p className="mb-4 text-sm text-white/60">
          {power === 'K'
            ? 'You will not see either card — the swap is blind.'
            : 'The card will be shown only to you.'}
        </p>

        {(power === 'J' || power === 'K') && (
          <div className="mb-4">
            <div className="mb-2 text-sm font-semibold text-white/80">Your cards</div>
            <div className="flex flex-wrap gap-2">
              {view.you.hand.map((slot, i) => (
                <Card
                  key={i}
                  card={slot.card}
                  faceDown={!slot.known}
                  size="sm"
                  selected={ownSlot === i}
                  onClick={() => setOwnSlot(i)}
                  label={`#${i + 1}`}
                />
              ))}
            </div>
          </div>
        )}

        {(power === 'Q' || power === 'K') && (
          <div className="mb-4">
            <div className="mb-2 text-sm font-semibold text-white/80">Opponent</div>
            <div className="mb-3 flex flex-wrap gap-2">
              {opponents.map((o) => (
                <button
                  key={o.id}
                  className={`rounded-lg px-3 py-2 text-sm ${
                    targetPlayerId === o.id ? 'bg-emerald-500 text-emerald-950' : 'bg-white/10'
                  }`}
                  onClick={() => {
                    setTargetPlayerId(o.id);
                    setTargetSlot(null);
                  }}
                >
                  {o.name} ({o.handCount})
                </button>
              ))}
            </div>
            {targetPlayerId && (
              <div className="flex flex-wrap gap-2">
                {Array.from({
                  length: opponents.find((o) => o.id === targetPlayerId)?.handCount ?? 0,
                }).map((_, i) => (
                  <Card
                    key={i}
                    faceDown
                    size="sm"
                    selected={targetSlot === i}
                    onClick={() => setTargetSlot(i)}
                    label={`#${i + 1}`}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        <div className="flex justify-end">
          <button className="btn-primary" disabled={!canSubmit} onClick={submit}>
            Use {power} power
          </button>
        </div>
      </div>
    </div>
  );
}
