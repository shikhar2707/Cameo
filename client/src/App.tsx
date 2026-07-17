import { Routes, Route, Navigate } from 'react-router-dom';
import { useGame } from './hooks/useGame';
import { Login } from './screens/Login';
import { Home } from './screens/Home';
import { RoomPage } from './screens/RoomPage';
import { Toast } from './components/Toast';

export default function App() {
  const { session, error, clearError } = useGame();

  return (
    <>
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
