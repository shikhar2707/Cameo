import { useState } from 'react';
import { useGame } from '../hooks/useGame';
import { useMusic } from '../hooks/useMusic';

export function Login() {
  const { login } = useGame();
  const { unlockAudio } = useMusic();
  const [username, setUsername] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || busy) return;
    // This click is a user gesture, so it's a reliable place to unlock
    // autoplay-restricted audio before the menu theme starts.
    unlockAudio();
    setBusy(true);
    try {
      await login(username.trim());
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-screen place-items-center p-4">
      <div className="panel w-full max-w-sm text-center">
        <h1 className="mb-1 text-4xl font-black tracking-tight text-emerald-300">Cameo</h1>
        <p className="mb-6 text-sm text-white/60">
          Minimize your hand. Trade, react, and call Cameo at the perfect moment.
        </p>
        <form onSubmit={submit} className="space-y-3">
          <input
            className="input text-center"
            placeholder="Choose a guest username"
            maxLength={20}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoFocus
          />
          <button className="btn-primary w-full" disabled={!username.trim() || busy}>
            {busy ? 'Entering…' : 'Play as guest'}
          </button>
        </form>
      </div>
    </div>
  );
}
