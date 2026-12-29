import { useCallback, useEffect, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import { ArrowLeft, History, UserPlus, Users } from 'lucide-react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { editorExtensions, MAX_TITLE_LENGTH } from '@draftroom/shared';
import { api, ApiError, errorMessage, type DocumentDetail, type User } from './api';
import { HistoryDialog } from './HistoryDialog';
import { ShareDialog } from './ShareDialog';
import { Toolbar } from './Toolbar';
import { Account } from './ui';
import { pendingSaves, useAutosave, type SaveState } from './useAutosave';

const REFRESH_MS = 10_000;

interface PageProps {
  user: User;
  onSignOut: () => void;
}

export function DocumentPage(props: PageProps) {
  const { id = '' } = useParams();
  const [document, setDocument] = useState<DocumentDetail | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let current = true;
    setDocument(null);
    setError('');
    pendingSaves()
      .then(() => api.getDocument(id))
      .then(
        (loaded) => current && setDocument(loaded),
        (reason) => current && setError(errorMessage(reason)),
      );
    return () => {
      current = false;
    };
  }, [id]);

  if (error) {
    return (
      <div className="center-note">
        <p>{error}</p>
        <Link to="/">Go to your documents</Link>
        <p className="muted">
          You are signed in as {props.user.name}.{' '}
          <button className="link-button" onClick={props.onSignOut}>
            Switch account
          </button>
        </p>
      </div>
    );
  }
  if (!document) return <p className="center-note">Opening the document…</p>;
  // Changing role swaps between reading and editing, so it gets a fresh editor.
  return (
    <OpenDocument
      key={`${document.id}:${document.role}`}
      {...props}
      document={document}
      onChange={setDocument}
      onGone={setError}
    />
  );
}

interface OpenDocumentProps extends PageProps {
  document: DocumentDetail;
  onChange: (document: DocumentDetail) => void;
  onGone: (message: string) => void;
}

function OpenDocument({ user, onSignOut, document: doc, onChange, onGone }: OpenDocumentProps) {
  const navigate = useNavigate();
  const canEdit = doc.role !== 'viewer';
  const [sharing, setSharing] = useState(false);
  const [showingHistory, setShowingHistory] = useState(false);
  const [notice, setNotice] = useState<string>(
    ((useLocation().state as { warnings?: string[] } | null)?.warnings ?? []).join(' '),
  );

  const changed = useRef(() => {});
  const editor = useEditor({
    extensions: editorExtensions,
    content: doc.content,
    editable: canEdit,
    autofocus: canEdit ? 'start' : false,
    editorProps: { attributes: { 'aria-label': 'Document content', role: 'textbox', 'aria-multiline': 'true' } },
    onUpdate: () => changed.current(),
  });
  const autosave = useAutosave(doc.id, doc.version, () => editor.getJSON());
  changed.current = autosave.contentChanged;
  const { version, loadedVersion, isClean } = autosave;

  useEffect(() => {
    window.document.title = `${doc.title} | Draftroom`;
  }, [doc.title]);

  const showVersion = useCallback(
    (latest: DocumentDetail) => {
      const { from, to } = editor.state.selection;
      editor.commands.setContent(latest.content, { emitUpdate: false });
      const end = editor.state.doc.content.size;
      editor.commands.setTextSelection({ from: Math.min(from, end), to: Math.min(to, end) });
      loadedVersion(latest.version);
      onChange(latest);
    },
    [editor, loadedVersion, onChange],
  );

  // Pick up other people's saves while this copy has no unsaved changes of its own.
  useEffect(() => {
    async function refresh() {
      if (window.document.hidden || !isClean()) return;
      try {
        const latest = await api.getDocument(doc.id);
        if (!isClean()) return;
        if (latest.version > version.current) showVersion(latest);
        else if (latest.role !== doc.role || latest.title !== doc.title) onChange(latest);
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) onGone(error.message);
      }
    }
    const timer = setInterval(refresh, REFRESH_MS);
    window.addEventListener('focus', refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, [doc.id, doc.role, doc.title, isClean, onChange, onGone, showVersion, version]);

  async function attempt(action: () => Promise<void>) {
    try {
      await action();
    } catch (error) {
      setNotice(errorMessage(error));
    }
  }

  const openLatest = () => attempt(async () => showVersion(await api.getDocument(doc.id)));

  const keepMineAsCopy = () =>
    attempt(async () => {
      const copy = await api.createDocument();
      await api.saveContent(copy.id, editor.getJSON(), copy.version);
      await api.rename(copy.id, `${doc.title.slice(0, MAX_TITLE_LENGTH - 10)} (my copy)`);
      loadedVersion(version.current);
      await navigate(`/documents/${copy.id}`);
    });

  const undecided = autosave.state.status === 'conflict' || autosave.state.status === 'blocked';

  function switchAccount() {
    void autosave.saveNow().then(() => {
      if (isClean()) onSignOut();
      else setNotice('Your latest changes are not saved yet, so you are still signed in.');
    });
  }

  function openHistory() {
    void autosave.saveNow().then(() => {
      if (isClean()) setShowingHistory(true);
      else setNotice('Your latest changes are not saved yet. Open the history once they are.');
    });
  }

  function dismissNotice() {
    setNotice('');
    void navigate('.', { replace: true, state: null }); // so a refresh does not repeat an import notice
  }

  const rename = (title: string) => attempt(async () => onChange({ ...doc, ...(await api.rename(doc.id, title)) }));

  return (
    <div className="desk">
      <div className="top">
        <header className="document-bar">
          <Link
            className="icon-button"
            to="/"
            aria-label="Back to your documents"
            title="Back to your documents"
            onClick={(event) => {
              if (!undecided) return;
              event.preventDefault();
              setNotice('Choose what to do with your unsaved changes before you leave.');
            }}
          >
            <ArrowLeft size={19} />
          </Link>
          <Title key={doc.title} title={doc.title} canEdit={canEdit} onRename={rename} />
          {canEdit ? (
            <SaveStatus state={autosave.state} onRetry={autosave.saveNow} />
          ) : (
            <span className="save">View only</span>
          )}
          {canEdit && (
            <button className="icon-button" onClick={openHistory} aria-label="Version history" title="Version history">
              <History size={19} />
            </button>
          )}
          <button className={doc.role === 'owner' ? 'primary' : ''} onClick={() => setSharing(true)}>
            {doc.role === 'owner' ? <UserPlus size={17} /> : <Users size={17} />}
            <span>{doc.role === 'owner' ? 'Share' : 'People'}</span>
          </button>
          <Account user={user} onSignOut={switchAccount} />
          {canEdit && <Toolbar editor={editor} />}
        </header>

        {autosave.state.status === 'conflict' && (
          <div className="banner conflict" role="alert">
            <p>{autosave.state.message} Your latest changes are not saved yet.</p>
            <button onClick={keepMineAsCopy}>Save mine as a copy</button>
            <button onClick={openLatest}>Discard mine and open the latest</button>
          </div>
        )}
        {autosave.state.status === 'blocked' && (
          <div className="banner conflict" role="alert">
            <p>{autosave.state.message} Your latest changes are not saved.</p>
            <button onClick={keepMineAsCopy}>Save mine as a copy</button>
          </div>
        )}
        {notice && (
          <div className="banner" role="status">
            <p>{notice}</p>
            <button onClick={dismissNotice}>Dismiss</button>
          </div>
        )}
      </div>

      <main className="paper" style={{ '--person': doc.owner.color } as React.CSSProperties}>
        {doc.role !== 'owner' && <p className="paper-owner">Shared by {doc.owner.name}</p>}
        <EditorContent editor={editor} />
      </main>

      {showingHistory && (
        <HistoryDialog
          documentId={doc.id}
          baseVersion={() => version.current}
          onRestored={(restored) => {
            showVersion(restored);
            setShowingHistory(false);
          }}
          onClose={() => setShowingHistory(false)}
        />
      )}
      {sharing && (
        <ShareDialog document={doc} user={user} onClose={() => setSharing(false)} onLeft={() => void navigate('/')} />
      )}
    </div>
  );
}

function Title(props: { title: string; canEdit: boolean; onRename: (title: string) => void }) {
  const [value, setValue] = useState(props.title);
  if (!props.canEdit) return <h1 className="title">{props.title}</h1>;

  function commit() {
    const title = value.trim();
    if (!title) setValue(props.title);
    else if (title !== props.title) props.onRename(title);
  }

  return (
    <input
      className="title"
      aria-label="Document title"
      maxLength={MAX_TITLE_LENGTH}
      value={value}
      onChange={(event) => setValue(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
      }}
    />
  );
}

function SaveStatus({ state, onRetry }: { state: SaveState; onRetry: () => void }) {
  if (state.status === 'failed') {
    return (
      <span className="save failed" role="status" title={state.message}>
        Not saved, retrying.{' '}
        <button className="link-button" onClick={onRetry}>
          Retry now
        </button>
      </span>
    );
  }
  const label = {
    saved: 'All changes saved',
    unsaved: 'Unsaved changes',
    saving: 'Saving…',
    conflict: 'Not saved',
    blocked: 'Not saved',
  }[state.status];
  return (
    <span className="save" role="status">
      {label}
    </span>
  );
}
