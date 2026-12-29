import { useEffect, useRef, type ReactNode } from 'react';
import { LogOut, X } from 'lucide-react';
import type { User } from './api';

export function Avatar({ user }: { user: User }) {
  const initials = user.name
    .split(' ')
    .map((part) => part[0])
    .join('');
  return (
    <span className="avatar" style={{ background: user.color }} title={user.name} aria-hidden="true">
      {initials}
    </span>
  );
}

export function Account({ user, onSignOut }: { user: User; onSignOut: () => void }) {
  return (
    <div className="account-bar">
      <Avatar user={user} />
      <span className="account-name">{user.name}</span>
      <button className="icon-button" onClick={onSignOut} title="Switch account" aria-label="Switch account">
        <LogOut size={17} />
      </button>
    </div>
  );
}

/** Native <dialog>: focus trapping, Escape and the backdrop come from the browser. */
export function Dialog(props: { title: string; wide?: boolean; onClose: () => void; children: ReactNode }) {
  const { title, wide, onClose, children } = props;
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={wide ? 'wide' : undefined}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => event.target === ref.current && onClose()}
    >
      <div className="dialog-body">
        <header>
          <h2>{title}</h2>
          <button className="icon-button" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

export function timeAgo(iso: string) {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return relative.format(-minutes, 'minute');
  if (minutes < 24 * 60) return relative.format(-Math.round(minutes / 60), 'hour');
  if (minutes < 7 * 24 * 60) return relative.format(-Math.round(minutes / 1440), 'day');
  return new Date(iso).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' });
}
