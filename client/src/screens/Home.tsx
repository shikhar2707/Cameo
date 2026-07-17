import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGame } from '../hooks/useGame';

export function Home() {
  const { session, connected, createRoom, joinRoom, logout } = useGame();
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  const onCreate = async () => {
    setBusy(true);
    const created = await createRoom();
    setBusy(false);
    if (created) navigate(`/room/${created}`);
  };

  const onJoin = async () => {
    if (!code.trim()) return;
    setBusy(true);
    setJoinError(null);
    const res = await joinRoom(code.trim().toUpperCase());
    setBusy(false);
    if (res.ok) navigate(`/room/${code.trim().toUpperCase()}`);
    else setJoinError(res.error ?? 'Could not join');
  };

  return (
    <div className="grid min-h-screen place-items-center p-4">
      <div className="w-full max-w-md space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-black text-emerald-300">Cameo</h1>
          <div className="text-right text-sm">
            <div className="text-white/70">{session?.username}</div>
            <button className="text-white/40 hover:text-white" onClick={logout}>
              log out
            </button>
          </div>
        </div>

        {!connected && (
          <div className="rounded-lg bg-yellow-500/20 px-3 py-2 text-sm text-yellow-200">
            Connecting to server…
          </div>
        )}

        <div className="panel space-y-3">
          <h2 className="font-semibold">Create a game</h2>
          <p className="text-sm text-white/60">Start a new table and invite 2–5 friends.</p>
          <button className="btn-primary w-full" onClick={onCreate} disabled={busy || !connected}>
            Create game
          </button>
        </div>

        <div className="panel space-y-3">
          <h2 className="font-semibold">Join a game</h2>
          <div className="flex gap-2">
            <input
              className="input uppercase tracking-widest"
              placeholder="ROOM CODE"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
            />
            <button className="btn-secondary" onClick={onJoin} disabled={busy || !connected}>
              Join
            </button>
          </div>
          {joinError && <div className="text-sm text-rose-300">{joinError}</div>}
        </div>
      </div>
    </div>
  );
}
