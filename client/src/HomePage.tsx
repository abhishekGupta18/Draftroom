import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react';
import { FilePlus2, Trash2, Upload } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { IMPORT_EXTENSIONS, MAX_IMPORT_BYTES } from '@draftroom/shared';
import { api, errorMessage, type DocumentSummary, type User } from './api';
import { Account, Dialog, timeAgo } from './ui';
import { pendingSaves } from './useAutosave';

type Documents = { owned: DocumentSummary[]; shared: DocumentSummary[] };

export function HomePage({ user, onSignOut }: { user: User; onSignOut: () => void }) {
  const navigate = useNavigate();
  const fileInput = useRef<HTMLInputElement>(null);
  const [documents, setDocuments] = useState<Documents | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [deleting, setDeleting] = useState<DocumentSummary | null>(null);

  const load = useCallback(async () => {
    try {
      await pendingSaves();
      setDocuments(await api.listDocuments());
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }, []);

  useEffect(() => {
    document.title = 'Draftroom';
    void load();
    window.addEventListener('focus', load);
    return () => window.removeEventListener('focus', load);
  }, [load]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  }

  const create = () =>
    run(async () => {
      const { id } = await api.createDocument();
      await navigate(`/documents/${id}`);
    });

  const importFile = (file: File) =>
    run(async () => {
      if (file.size > MAX_IMPORT_BYTES) throw new Error(`"${file.name}" is larger than 2 MB. Import a smaller file.`);
      const { document, warnings } = await api.importDocument(file);
      await navigate(`/documents/${document.id}`, { state: { warnings } });
    });

  const remove = (target: DocumentSummary) =>
    run(async () => {
      setDeleting(null);
      await api.deleteDocument(target.id);
      await load();
    });

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file && !busy) void importFile(file);
  }

  return (
    <div
      className="home"
      onDragOver={(event) => {
        event.preventDefault();
        if (event.dataTransfer.types.includes('Files')) setDragging(true);
      }}
      onDragLeave={(event) => event.currentTarget === event.target && setDragging(false)}
      onDrop={onDrop}
    >
      <header className="home-bar">
        <h1>Draftroom</h1>
        <Account user={user} onSignOut={onSignOut} />
      </header>

      <main>
        <div className="actions">
          <button className="primary" onClick={create} disabled={busy}>
            <FilePlus2 size={18} /> New document
          </button>
          <button onClick={() => fileInput.current?.click()} disabled={busy}>
            <Upload size={18} /> Import file
          </button>
          <p>Import or drop a .txt, .md or .docx file, up to 2 MB. It opens as a new document.</p>
          <input
            ref={fileInput}
            type="file"
            hidden
            aria-label="Import file"
            accept={IMPORT_EXTENSIONS.join(',')}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) void importFile(file);
            }}
          />
        </div>

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {!documents && !error && <p className="muted">Loading your documents…</p>}
        {documents && (
          <>
            <DocumentList
              title="Your documents"
              documents={documents.owned}
              empty="Nothing here yet. Start a new document or import a file."
              onDelete={setDeleting}
            />
            <DocumentList
              title="Shared with you"
              documents={documents.shared}
              empty="When someone shares a document with you, it appears here."
            />
          </>
        )}
      </main>

      {dragging && <div className="drop-hint">Drop the file to import it</div>}

      {deleting && (
        <Dialog title="Delete this document?" onClose={() => setDeleting(null)}>
          <p>
            <strong>{deleting.title}</strong> will be deleted for good
            {deleting.sharedWith > 0 && ', and everyone it is shared with will lose access'}.
          </p>
          <div className="dialog-actions">
            <button onClick={() => setDeleting(null)}>Keep it</button>
            <button className="danger" onClick={() => remove(deleting)}>
              Delete document
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

function access(document: DocumentSummary) {
  if (document.role === 'viewer') return 'View only';
  if (document.role === 'editor') return 'Can edit';
  if (document.sharedWith === 0) return 'Only you';
  return `Shared with ${document.sharedWith} ${document.sharedWith === 1 ? 'person' : 'people'}`;
}

function DocumentList(props: {
  title: string;
  documents: DocumentSummary[];
  empty: string;
  onDelete?: (document: DocumentSummary) => void;
}) {
  return (
    <section>
      <h2>{props.title}</h2>
      {props.documents.length === 0 && <p className="empty">{props.empty}</p>}
      <ul className="sheets">
        {props.documents.map((document) => (
          <li key={document.id} style={{ '--person': document.owner.color } as React.CSSProperties}>
            <Link to={`/documents/${document.id}`}>
              <span className="sheet-title">{document.title}</span>
              <span className="sheet-owner">
                {document.role === 'owner'
                  ? access(document)
                  : `${document.owner.name}, ${access(document).toLowerCase()}`}
              </span>
              <span className="sheet-time">Edited {timeAgo(document.updatedAt)}</span>
            </Link>
            {props.onDelete && (
              <button
                className="icon-button"
                onClick={() => props.onDelete?.(document)}
                aria-label={`Delete ${document.title}`}
                title="Delete"
              >
                <Trash2 size={17} />
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
