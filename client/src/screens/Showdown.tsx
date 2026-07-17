import { useGame } from '../hooks/useGame';
import { Card } from '../components/Card';

export function Showdown() {
  const { view, lobby, session, nextRound } = useGame();
  if (!view?.showdown) return null;
  const { showdown } = view;
  const isHost = lobby?.hostId === session?.userId;

  const winnerNames = showdown.players
    .filter((p) => p.winner)
    .map((p) => (p.id === view.you.id ? 'You' : p.name));

  const ordered = [...showdown.players].sort((a, b) => a.finalTotal - b.finalTotal);
  const leaderboard = [...(lobby?.wins ?? [])].sort((a, b) => b.wins - a.wins);

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/80 p-4">
      <div className="mx-auto max-w-3xl">
        <div className="panel my-6">
          <h1 className="mb-1 text-center text-3xl font-black text-emerald-300">Showdown</h1>
          <p className="mb-6 text-center text-lg">
            {winnerNames.length > 1 ? 'Shared win: ' : 'Winner: '}
            <span className="font-bold text-yellow-300">{winnerNames.join(' & ')}</span>
          </p>

          <div className="space-y-3">
            {ordered.map((p) => (
              <div
                key={p.id}
                className={`rounded-xl p-3 ${
                  p.winner ? 'bg-emerald-500/20 ring-2 ring-emerald-400' : 'bg-black/30'
                } ${p.forfeited ? 'opacity-40' : ''}`}
              >
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-semibold">
                    {p.id === view.you.id ? 'You' : p.name}
                    {p.forfeited && <span className="ml-2 text-xs text-rose-300">(forfeited)</span>}
                  </span>
                  <span className="text-sm">
                    Total <span className="font-black text-white">{p.finalTotal}</span>
                    {p.penalty > 0 && (
                      <span className="ml-1 text-rose-300">(+{p.penalty} penalty)</span>
                    )}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {p.hand.map((card, i) => (
                    <Card key={i} card={card} size="sm" />
                  ))}
                  {p.hand.length === 0 && <span className="text-sm text-emerald-300">empty (0)</span>}
                </div>
              </div>
            ))}
          </div>

          <div className="mt-6">
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-white/60">
              Session wins
            </h2>
            <div className="flex flex-wrap gap-2">
              {leaderboard.map((w) => (
                <span key={w.id} className="rounded-lg bg-white/10 px-3 py-1 text-sm">
                  {w.id === session?.userId ? 'You' : w.name}: <b>{w.wins}</b>
                </span>
              ))}
            </div>
          </div>

          <div className="mt-6 text-center">
            {isHost ? (
              <button className="btn-primary px-8 py-3 text-lg" onClick={nextRound}>
                Next round
              </button>
            ) : (
              <div className="text-white/60">Waiting for host to start the next round…</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
