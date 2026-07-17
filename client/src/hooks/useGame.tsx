import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Socket } from 'socket.io-client';
import type { Action, LobbyView, PlayerView, RevealPayload } from '@cameo/shared';
import {
  clearSession,
  loadSession,
  login as apiLogin,
  type Session,
} from '../api';
import { disconnectSocket, getSocket } from '../socket';

interface GameContextValue {
  session: Session | null;
  connected: boolean;
  lobby: LobbyView | null;
  view: PlayerView | null;
  reveal: RevealPayload | null;
  error: string | null;
  login: (username: string) => Promise<void>;
  logout: () => void;
  createRoom: () => Promise<string | null>;
  joinRoom: (code: string) => Promise<{ ok: boolean; error?: string }>;
  setSettings: (settings: { wrongCameoPenalty: boolean }) => void;
  startGame: () => void;
  nextRound: () => void;
  sendAction: (action: Partial<Action>) => void;
  leaveRoom: () => void;
  clearReveal: () => void;
  clearError: () => void;
}

const GameContext = createContext<GameContextValue | null>(null);

export function GameProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(() => loadSession());
  const [connected, setConnected] = useState(false);
  const [lobby, setLobby] = useState<LobbyView | null>(null);
  const [view, setView] = useState<PlayerView | null>(null);
  const [reveal, setReveal] = useState<RevealPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    if (!session) return;
    const socket = getSocket(session.token);
    socketRef.current = socket;

    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);
    const onLobby = (v: LobbyView) => setLobby(v);
    const onView = (v: PlayerView) => setView(v);
    const onReveal = (r: RevealPayload) => setReveal(r);
    const onError = (e: { message: string }) => setError(e.message);

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('room:update', onLobby);
    socket.on('game:view', onView);
    socket.on('game:reveal', onReveal);
    socket.on('game:error', onError);
    if (socket.connected) setConnected(true);

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('room:update', onLobby);
      socket.off('game:view', onView);
      socket.off('game:reveal', onReveal);
      socket.off('game:error', onError);
    };
  }, [session]);

  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => setError(null), 3500);
    return () => clearTimeout(t);
  }, [error]);

  const login = useCallback(async (username: string) => {
    const s = await apiLogin(username);
    setSession(s);
  }, []);

  const logout = useCallback(() => {
    disconnectSocket();
    clearSession();
    setSession(null);
    setLobby(null);
    setView(null);
  }, []);

  const createRoom = useCallback(async () => {
    const socket = socketRef.current;
    if (!socket) return null;
    return new Promise<string | null>((resolve) => {
      socket.emit('room:create', {}, (res: { ok: boolean; code?: string }) => {
        resolve(res?.ok ? res.code ?? null : null);
      });
    });
  }, []);

  const joinRoom = useCallback(async (code: string) => {
    const socket = socketRef.current;
    if (!socket) return { ok: false, error: 'Not connected' };
    return new Promise<{ ok: boolean; error?: string }>((resolve) => {
      socket.emit('room:join', { code }, (res: { ok: boolean; error?: string }) => {
        resolve(res ?? { ok: false, error: 'No response' });
      });
    });
  }, []);

  const setSettings = useCallback((settings: { wrongCameoPenalty: boolean }) => {
    socketRef.current?.emit('room:setSettings', settings);
  }, []);

  const startGame = useCallback(() => socketRef.current?.emit('game:start'), []);
  const nextRound = useCallback(() => socketRef.current?.emit('game:next'), []);
  const sendAction = useCallback((action: Partial<Action>) => {
    socketRef.current?.emit('game:action', { action });
  }, []);
  const leaveRoom = useCallback(() => {
    socketRef.current?.emit('room:leave');
    setLobby(null);
    setView(null);
  }, []);
  const clearReveal = useCallback(() => setReveal(null), []);
  const clearError = useCallback(() => setError(null), []);

  const value = useMemo<GameContextValue>(
    () => ({
      session,
      connected,
      lobby,
      view,
      reveal,
      error,
      login,
      logout,
      createRoom,
      joinRoom,
      setSettings,
      startGame,
      nextRound,
      sendAction,
      leaveRoom,
      clearReveal,
      clearError,
    }),
    [
      session,
      connected,
      lobby,
      view,
      reveal,
      error,
      login,
      logout,
      createRoom,
      joinRoom,
      setSettings,
      startGame,
      nextRound,
      sendAction,
      leaveRoom,
      clearReveal,
      clearError,
    ],
  );

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

export function useGame(): GameContextValue {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGame must be used within GameProvider');
  return ctx;
}
