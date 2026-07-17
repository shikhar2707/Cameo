import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGame } from '../hooks/useGame';

export function Lobby() {
  const { session, lobby, setSettings, startGame, leaveRoom } = useGame();
  const navigate = useNavigate();
  const [copied, setCopied] = useState(false);

  if (!lobby) return null;
  const isHost = lobby.hostId === session?.userId;
  const shareLink = `${window.location.origin}/room/${lobby.code}`;
  const connectedCount = lobby.players.filter((p) => p.connected).length;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* ignore */
    }
  };

  const leave = () => {
    leaveRoom();
    navigate('/');
  };

  return (
    <div className="mx-auto max-w-2xl p-4">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-black text-emerald-300">Lobby</h1>
        <button className="text-sm text-white/50 hover:text-white" onClick={leave}>
          leave
        </button>
      </div>

      <div className="panel mb-4">
        <div className="mb-2 text-sm text-white/60">Room code</div>
        <div className="mb-3 flex items-center gap-3">
          <span className="rounded-lg bg-black/40 px-4 py-2 text-3xl font-black tracking-[0.3em] text-white">
            {lobby.code}
          </span>
          <button className="btn-secondary" onClick={copy}>
            {copied ? 'Copied!' : 'Copy link'}
          </button>
        </div>
        <div className="break-all text-xs text-white/40">{shareLink}</div>
      </div>

      <div className="panel mb-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-semibold">
            Players ({connectedCount}/{lobby.maxPlayers})
          </h2>
          <span className="text-xs text-white/50">Need {lobby.minPlayers}–{lobby.maxPlayers}</span>
        </div>
        <ul className="space-y-2">
          {lobby.players.map((p) => (
            <li
              key={p.id}
              className={`flex items-center justify-between rounded-lg px-3 py-2 ${
                p.connected ? 'bg-white/5' : 'bg-white/5 opacity-40'
              }`}
            >
              <span className="flex items-center gap-2">
                {p.name}
                {p.id === session?.userId && <span className="text-xs text-white/40">(you)</span>}
              </span>
              {p.isHost && (
                <span className="rounded bg-emerald-500/30 px-2 py-0.5 text-xs text-emerald-200">
                  HOST
                </span>
              )}
            </li>
          ))}
        </ul>
      </div>

      <div className="panel mb-4">
        <h2 className="mb-3 font-semibold">Settings</h2>
        <label className="flex items-center justify-between">
          <span>
            <span className="font-medium">Wrong Cameo +5 penalty</span>
            <span className="block text-xs text-white/50">
              If the caller isn&apos;t lowest, they take +5 that round.
            </span>
          </span>
          <input
            type="checkbox"
            className="h-5 w-5 accent-emerald-500"
            disabled={!isHost}
            checked={lobby.settings.wrongCameoPenalty}
            onChange={(e) => setSettings({ wrongCameoPenalty: e.target.checked })}
          />
        </label>
      </div>

      {isHost ? (
        <button
          className="btn-primary w-full py-3 text-lg"
          disabled={!lobby.canStart}
          onClick={startGame}
        >
          {lobby.canStart ? 'Start game' : `Waiting for players (${connectedCount}/${lobby.minPlayers})`}
        </button>
      ) : (
        <div className="rounded-lg bg-black/30 py-3 text-center text-white/60">
          Waiting for host to start…
        </div>
      )}
    </div>
  );
}
