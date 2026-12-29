import { useEffect, useState } from 'react';
import { api, errorMessage, session, type User } from './api';
import { Avatar } from './ui';

export function SignIn({ problem, onSignIn }: { problem: string; onSignIn: (user: User) => void }) {
  const [users, setUsers] = useState<User[]>([]);
  const [error, setError] = useState(problem);

  useEffect(() => {
    api.demoUsers().then(setUsers, (reason) => setError(errorMessage(reason)));
  }, []);

  async function signIn(userId: string) {
    try {
      const { token, user } = await api.login(userId);
      session.start(token);
      onSignIn(user);
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }

  return (
    <main className="sign-in">
      <h1>Draftroom</h1>
      <p>
        Write together in one place. This is a demo, so pick an account to continue. Each browser tab keeps its own
        account: open a second tab to see sharing from both sides.
      </p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <ul>
        {users.map((user) => (
          <li key={user.id}>
            <button
              className="account"
              style={{ '--person': user.color } as React.CSSProperties}
              onClick={() => signIn(user.id)}
            >
              <Avatar user={user} />
              <span>
                <strong>{user.name}</strong>
                <small>{user.email}</small>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </main>
  );
}
