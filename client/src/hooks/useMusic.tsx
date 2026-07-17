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
import { useGame } from './useGame';

const MENU_TRACK = '/audio/menu.mp3';
// Add more filenames here (and drop the files in client/public/audio/game/)
// to grow the random in-game playlist - no other code changes needed.
const GAME_TRACKS = ['/audio/game/track-1.mp3'];

const MENU_VOLUME = 0.35;
const GAME_VOLUME = 0.15;
const FADE_MS = 600;
const MUTE_KEY = 'cameo.music.muted';

type MusicMode = 'menu' | 'game';

interface MusicContextValue {
  muted: boolean;
  toggleMute: () => void;
  /** Must be called from a user gesture (click/keydown) to satisfy autoplay policies. */
  unlockAudio: () => void;
}

const MusicContext = createContext<MusicContextValue | null>(null);

function loadMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

function pickGameTrack(): string {
  return GAME_TRACKS[Math.floor(Math.random() * GAME_TRACKS.length)];
}

const fadeTimers = new WeakMap<HTMLAudioElement, ReturnType<typeof setInterval>>();

/** Smoothly ramp an <audio> element's volume; safe to call repeatedly. */
function fadeVolume(audio: HTMLAudioElement | null, to: number, ms: number): void {
  if (!audio) return;
  const existing = fadeTimers.get(audio);
  if (existing) clearInterval(existing);
  const from = audio.volume;
  const steps = Math.max(1, Math.round(ms / 50));
  let step = 0;
  const timer = setInterval(() => {
    step += 1;
    const t = Math.min(1, step / steps);
    audio.volume = from + (to - from) * t;
    if (step >= steps) {
      clearInterval(timer);
      fadeTimers.delete(audio);
    }
  }, 50);
  fadeTimers.set(audio, timer);
}

/** Autoplay policies reject unattended play(); missing files also reject - both are silent. */
function playSafely(audio: HTMLAudioElement | null): void {
  audio?.play().catch(() => {});
}

export function MusicProvider({ children }: { children: ReactNode }) {
  const { session, lobby } = useGame();
  const [muted, setMuted] = useState<boolean>(() => loadMuted());
  const menuRef = useRef<HTMLAudioElement | null>(null);
  const gameRef = useRef<HTMLAudioElement | null>(null);
  const unlockedRef = useRef(false);

  const mode: MusicMode = !session ? 'menu' : lobby?.phase === 'in_game' ? 'game' : 'menu';
  const modeRef = useRef<MusicMode>(mode);

  // <audio> elements default to volume 1.0 until JS sets otherwise; zero them
  // out immediately so the very first fade-in ramps up from silence instead
  // of briefly blasting full volume before the fade takes over.
  useEffect(() => {
    if (menuRef.current) menuRef.current.volume = 0;
    if (gameRef.current) gameRef.current.volume = 0;
  }, []);

  const targetVolume = useCallback(
    (m: MusicMode) => (muted ? 0 : m === 'game' ? GAME_VOLUME : MENU_VOLUME),
    [muted],
  );

  const activate = useCallback(
    (m: MusicMode) => {
      if (m === 'game') {
        if (gameRef.current) {
          gameRef.current.src = pickGameTrack();
          gameRef.current.currentTime = 0;
        }
        fadeVolume(menuRef.current, 0, FADE_MS);
        playSafely(gameRef.current);
        fadeVolume(gameRef.current, targetVolume('game'), FADE_MS);
      } else {
        fadeVolume(gameRef.current, 0, FADE_MS);
        playSafely(menuRef.current);
        fadeVolume(menuRef.current, targetVolume('menu'), FADE_MS);
      }
    },
    [targetVolume],
  );

  // Crossfade whenever the derived mode actually transitions (menu <-> game).
  // A game-track pick only happens here, so it stays fixed for the whole round.
  useEffect(() => {
    if (modeRef.current === mode) return;
    modeRef.current = mode;
    if (!unlockedRef.current) return; // wait for the first user gesture
    activate(mode);
  }, [mode, activate]);

  // Muting only rescales whichever loop is currently active; playback keeps running
  // so unmuting is instant with no restart/seek glitch.
  useEffect(() => {
    if (!unlockedRef.current) return;
    const active = modeRef.current === 'game' ? gameRef.current : menuRef.current;
    fadeVolume(active, targetVolume(modeRef.current), 200);
  }, [muted, targetVolume]);

  const unlockAudio = useCallback(() => {
    if (unlockedRef.current) return;
    unlockedRef.current = true;
    activate(modeRef.current);
  }, [activate]);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(MUTE_KEY, next ? '1' : '0');
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const value = useMemo<MusicContextValue>(
    () => ({ muted, toggleMute, unlockAudio }),
    [muted, toggleMute, unlockAudio],
  );

  return (
    <MusicContext.Provider value={value}>
      {children}
      {/* Hidden, always-mounted loops so playback survives route changes. */}
      <audio ref={menuRef} src={MENU_TRACK} loop preload="auto" />
      <audio ref={gameRef} loop preload="auto" />
    </MusicContext.Provider>
  );
}

export function useMusic(): MusicContextValue {
  const ctx = useContext(MusicContext);
  if (!ctx) throw new Error('useMusic must be used within MusicProvider');
  return ctx;
}
