import { useEffect, useState, type FormEvent } from 'react';
import { api, errorMessage, type DocumentDetail, type Share, type ShareRole, type User } from './api';
import { Avatar, Dialog } from './ui';

interface Props {
  document: DocumentDetail;
  user: User;
  onClose: () => void;
  onLeft: () => void;
}

export function ShareDialog({ document, user, onClose, onLeft }: Props) {
  const isOwner = document.role === 'owner';
  const [shares, setShares] = useState<Share[]>([]);
  const [everyone, setEveryone] = useState<User[]>([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<ShareRole>('editor');
  const [error, setError] = useState('');

  useEffect(() => {
    const failed = (reason: unknown) => setError(errorMessage(reason));
    api.listShares(document.id).then(setShares, failed);
    if (isOwner) api.demoUsers().then(setEveryone, failed);
  }, [document.id, isOwner]);

  async function run(action: () => Promise<void>) {
    setError('');
    try {
      await action();
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }

  const grant = (to: string, as: ShareRole) => run(async () => setShares(await api.share(document.id, to, as)));

  function invite(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      setShares(await api.share(document.id, email, role));
      setEmail('');
    });
  }

  const remove = (userId: string) =>
    run(async () => {
      await api.unshare(document.id, userId);
      if (userId === user.id) onLeft();
      else setShares(await api.listShares(document.id));
    });

  const suggestions = everyone.filter(
    (person) => person.id !== document.owner.id && !shares.some((share) => share.id === person.id),
  );

  return (
    <Dialog title={isOwner ? 'Share this document' : 'People with access'} onClose={onClose}>
      {isOwner && (
        <>
          <form className="invite" onSubmit={invite} noValidate>
            <input
              type="email"
              aria-label="Email address"
              placeholder="Email address"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoFocus
            />
            <RoleSelect label="Access for new person" value={role} onChange={setRole} />
            <button className="primary" disabled={!email.trim()}>
              Share
            </button>
          </form>
          {suggestions.length > 0 && (
            <p className="suggestions">
              Demo accounts:{' '}
              {suggestions.map((person) => (
                <button key={person.id} className="link-button" onClick={() => setEmail(person.email)}>
                  {person.email}
                </button>
              ))}
            </p>
          )}
        </>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <ul className="people">
        <li>
          <Avatar user={document.owner} />
          <PersonName person={document.owner} isYou={document.owner.id === user.id} />
          <span className="muted">Owner</span>
        </li>
        {shares.map((share) => (
          <li key={share.id}>
            <Avatar user={share} />
            <PersonName person={share} isYou={share.id === user.id} />
            {isOwner ? (
              <RoleSelect
                label={`Access for ${share.name}`}
                value={share.role}
                onChange={(next) => grant(share.email, next)}
              />
            ) : (
              <span className="muted">{share.role === 'editor' ? 'Can edit' : 'Can view'}</span>
            )}
            {isOwner && (
              <button className="link-button" onClick={() => remove(share.id)} aria-label={`Remove ${share.name}`}>
                Remove
              </button>
            )}
            {share.id === user.id && (
              <button className="link-button" onClick={() => remove(user.id)}>
                Leave
              </button>
            )}
          </li>
        ))}
      </ul>
    </Dialog>
  );
}

function PersonName({ person, isYou }: { person: User; isYou: boolean }) {
  return (
    <span className="person">
      <strong>
        {person.name}
        {isYou && ' (you)'}
      </strong>
      <small>{person.email}</small>
    </span>
  );
}

function RoleSelect(props: { label: string; value: ShareRole; onChange: (role: ShareRole) => void }) {
  return (
    <select
      aria-label={props.label}
      value={props.value}
      onChange={(event) => props.onChange(event.target.value as ShareRole)}
    >
      <option value="editor">Can edit</option>
      <option value="viewer">Can view</option>
    </select>
  );
}
