import type { OpponentView } from '@cameo/shared';
import { Card } from './Card';

export function OpponentSeat({ opponent }: { opponent: OpponentView }) {
  return (
    <div
      className={`flex min-w-[120px] flex-col items-center gap-1 rounded-xl px-3 py-2 transition ${
        opponent.isCurrent ? 'bg-yellow-400/20 ring-2 ring-yellow-300' : 'bg-black/20'
      } ${opponent.forfeited ? 'opacity-40' : ''}`}
    >
      <div className="flex items-center gap-1 text-sm font-semibold">
        {opponent.name}
        {opponent.isCameoCaller && <span title="Called Cameo">📣</span>}
        {!opponent.connected && <span title="Disconnected">🔌</span>}
      </div>
      <div className="flex gap-0.5">
        {Array.from({ length: opponent.handCount }).map((_, i) => (
          <Card key={i} faceDown size="sm" />
        ))}
        {opponent.handCount === 0 && (
          <span className="text-xs text-emerald-300">empty (0)</span>
        )}
      </div>
      <div className="text-[11px] text-white/50">{opponent.handCount} cards</div>
    </div>
  );
}
