import { useEffect, useState } from 'react';
import type { PlayerView } from '@cameo/shared';
import { rankLabel } from './Card';

interface Props {
  view: PlayerView;
  onReact: (slot: number) => void;
}

export function ReactionOverlay({ view, onReact }: Props) {
  const reaction = view.reaction;
  const [remaining, setRemaining] = useState(0);

  useEffect(() => {
    if (!reaction) return;
    const tick = () => setRemaining(Math.max(0, reaction.endsAt - Date.now()));
    tick();
    const id = setInterval(tick, 100);
    return () => clearInterval(id);
  }, [reaction?.endsAt]);

  if (!reaction) return null;

  const seconds = (remaining / 1000).toFixed(1);
  const label = rankLabel(reaction.rank);

  return (
    <div className="pointer-events-none fixed inset-0 z-40 flex items-start justify-center pt-6">
      <div className="pointer-events-auto animate-pop rounded-2xl border border-yellow-400/60 bg-black/80 px-6 py-4 text-center shadow-2xl">
        <div className="text-sm uppercase tracking-widest text-yellow-300">Reaction window</div>
        <div className="my-1 text-3xl font-black text-white">
          {label} <span className="text-yellow-300">{seconds}s</span>
        </div>
        {reaction.canReact ? (
          reaction.alreadyReacted ? (
            <div className="text-emerald-300">You reacted!</div>
          ) : (
            <div>
              <div className="mb-2 text-white/80">You hold a {label}! Throw it to shed a card:</div>
              <div className="flex justify-center gap-2">
                <button className="btn-danger" onClick={() => onReact(-1)}>
                  Throw {label}!
                </button>
              </div>
            </div>
          )
        ) : (
          <div className="text-white/60">Waiting for reactions…</div>
        )}
      </div>
    </div>
  );
}
