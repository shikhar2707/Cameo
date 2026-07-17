import { useEffect } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useGame } from './hooks/useGame';
import { MusicProvider, useMusic } from './hooks/useMusic';
import { Login } from './screens/Login';
import { Home } from './screens/Home';
import { RoomPage } from './screens/RoomPage';
import { Toast } from './components/Toast';
import { MuteButton } from './components/MuteButton';

export default function App() {
  return (
    <MusicProvider>
      <AppInner />
    </MusicProvider>
  );
}

function AppInner() {
  const { session, error, clearError } = useGame();
  const { unlockAudio } = useMusic();

  // Autoplay policies require a user gesture before audio can start. This
  // covers returning sessions that skip the Login screen entirely; the
  // Login button also calls unlockAudio() directly for a fresh guest login.
  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [unlockAudio]);

  return (
    <>
      <MuteButton />
      {error && <Toast message={error} onClose={clearError} />}
      {!session ? (
        <Login />
      ) : (
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/room/:code" element={<RoomPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      )}
    </>
  );
}
