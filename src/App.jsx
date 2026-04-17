import { useEffect, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import AuthPage from './pages/AuthPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import { apiRequest } from './lib/api.js';

const TOKEN_KEY = 'shajara-token';

function BootSplash() {
  return (
    <div className="flex min-h-screen items-center justify-center px-6">
      <div className="panel max-w-md p-8 text-center">
        <div className="mx-auto mb-4 h-12 w-12 animate-pulse rounded-full bg-teal-500/20" />
        <p className="text-lg font-semibold text-slate-900">
          Shajara ishga tushmoqda...
        </p>
      </div>
    </div>
  );
}

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY) || '');
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(true);

  useEffect(() => {
    async function bootstrap() {
      if (!token) {
        setUser(null);
        setBooting(false);
        return;
      }

      try {
        const data = await apiRequest('/api/auth/me', { token });
        setUser(data.user);
      } catch {
        localStorage.removeItem(TOKEN_KEY);
        setToken('');
        setUser(null);
      } finally {
        setBooting(false);
      }
    }

    bootstrap();
  }, [token]);

  function handleAuthenticated(payload) {
    localStorage.setItem(TOKEN_KEY, payload.token);
    setToken(payload.token);
    setUser(payload.user);
  }

  function handleLogout() {
    localStorage.removeItem(TOKEN_KEY);
    setToken('');
    setUser(null);
  }

  return (
    <Routes>
      <Route
        path="/"
        element={
          booting ? (
            <BootSplash />
          ) : (
            <Navigate to={user ? '/app' : '/auth'} replace />
          )
        }
      />
      <Route
        path="/auth"
        element={
          booting ? (
            <BootSplash />
          ) : user ? (
            <Navigate to="/app" replace />
          ) : (
            <AuthPage onAuthenticated={handleAuthenticated} />
          )
        }
      />
      <Route
        path="/app"
        element={
          <ProtectedRoute user={user} loading={booting}>
            <DashboardPage
              token={token}
              user={user}
              onLogout={handleLogout}
              onUserUpdate={setUser}
            />
          </ProtectedRoute>
        }
      />
      <Route
        path="*"
        element={
          booting ? <BootSplash /> : <Navigate to={user ? '/app' : '/auth'} replace />
        }
      />
    </Routes>
  );
}
