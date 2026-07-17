import { useMusic } from '../hooks/useMusic';

export function MuteButton() {
  const { muted, toggleMute } = useMusic();

  return (
    <button
      type="button"
      onClick={toggleMute}
      title={muted ? 'Unmute music' : 'Mute music'}
      aria-label={muted ? 'Unmute music' : 'Mute music'}
      className="fixed bottom-4 right-4 z-50 grid h-10 w-10 place-items-center rounded-full border border-white/15 bg-black/40 text-lg text-white/80 shadow-lg backdrop-blur transition hover:bg-black/60 hover:text-white"
    >
      {muted ? '\u{1F507}' : '\u{1F50A}'}
    </button>
  );
}
