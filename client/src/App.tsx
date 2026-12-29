import { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Link, Route, Routes } from 'react-router';
import { api, ApiError, session, type User } from './api';
import { DocumentPage } from './DocumentPage';
import { HomePage } from './HomePage';
import { SignIn } from './SignIn';

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [restoring, setRestoring] = useState(session.hasToken);
  const [problem, setProblem] = useState('');

  const signOut = useCallback(() => {
    session.end();
    setUser(null);
  }, []);

  useEffect(() => {
    session.onExpired = signOut;
    if (!session.hasToken()) return;
    api
      .me()
      .then(setUser)
      .catch((error: ApiError) => setProblem(error.status === 401 ? '' : error.message))
      .finally(() => setRestoring(false));
  }, [signOut]);

  if (restoring) return <p className="center-note">Opening Draftroom…</p>;
  // The address is left alone, so signing in from a shared link lands on that document.
  if (!user) return <SignIn problem={problem} onSignIn={setUser} />;

  return (
    <BrowserRouter key={user.id}>
      <Routes>
        <Route path="/" element={<HomePage user={user} onSignOut={signOut} />} />
        <Route path="/documents/:id" element={<DocumentPage user={user} onSignOut={signOut} />} />
        <Route
          path="*"
          element={
            <div className="center-note">
              <p>There is nothing at this address.</p>
              <Link to="/">Go to your documents</Link>
            </div>
          }
        />
      </Routes>
    </BrowserRouter>
  );
}
