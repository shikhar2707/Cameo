import { useEffect, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { useGame } from '../hooks/useGame';
import { Lobby } from './Lobby';
import { Game } from './Game';

export function RoomPage() {
  const { code } = useParams<{ code: string }>();
  const { connected, joinRoom, lobby, view } = useGame();
  const joinedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!connected || !code) return;
    if (joinedRef.current === code) return;
    joinedRef.current = code;
    void joinRoom(code);
  }, [connected, code, joinRoom]);

  if (!connected) {
    return <div className="grid min-h-screen place-items-center text-white/60">Connecting…</div>;
  }

  if (!lobby) {
    return <div className="grid min-h-screen place-items-center text-white/60">Joining room {code}…</div>;
  }

  if (lobby.phase === 'in_game' && view) {
    return <Game />;
  }

  return <Lobby />;
}
