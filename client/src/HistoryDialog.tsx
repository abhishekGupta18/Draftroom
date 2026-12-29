import { useEffect, useState } from 'react';
import { EditorContent, useEditor, type JSONContent } from '@tiptap/react';
import { editorExtensions } from '@draftroom/shared';
import { api, errorMessage, type DocumentDetail, type VersionSummary } from './api';
import { Avatar, Dialog } from './ui';

interface Props {
  documentId: string;
  /** Read at the moment of restoring, because a teammate's save can arrive while this is open. */
  baseVersion: () => number;
  onRestored: (document: DocumentDetail) => void;
  onClose: () => void;
}

const savedAt = (iso: string) =>
  new Date(iso).toLocaleString('en', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export function HistoryDialog({ documentId, baseVersion, onRestored, onClose }: Props) {
  const [versions, setVersions] = useState<VersionSummary[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [content, setContent] = useState<JSONContent | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.listVersions(documentId).then(
      (loaded) => {
        setVersions(loaded);
        setSelected(loaded[0]?.version ?? null);
      },
      (reason) => setError(errorMessage(reason)),
    );
  }, [documentId]);

  useEffect(() => {
    if (selected === null) return;
    let current = true;
    setContent(null);
    setError('');
    api.getVersion(documentId, selected).then(
      (loaded) => current && setContent(loaded.content),
      (reason) => current && setError(errorMessage(reason)),
    );
    return () => {
      current = false;
    };
  }, [documentId, selected]);

  async function restore(version: number) {
    setRestoring(true);
    try {
      onRestored(await api.restoreVersion(documentId, version, baseVersion()));
    } catch (reason) {
      setError(errorMessage(reason));
      setRestoring(false);
    }
  }

  return (
    <Dialog title="Version history" wide onClose={onClose}>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="history">
        <ul>
          {versions.map((entry, index) => (
            <li key={entry.version}>
              <button aria-pressed={entry.version === selected} onClick={() => setSelected(entry.version)}>
                <Avatar user={entry.savedBy} />
                <span>
                  <strong>{savedAt(entry.savedAt)}</strong>
                  <small>
                    {entry.savedBy.name}
                    {index === 0 && ', current'}
                    {entry.restoredFrom !== null && ', restored'}
                  </small>
                </span>
              </button>
            </li>
          ))}
        </ul>
        <div className="history-preview">{content && <Preview key={selected} content={content} />}</div>
      </div>
      <div className="dialog-actions">
        <p className="muted">Restoring keeps every version, so you can always go back.</p>
        <button
          className="primary"
          disabled={!content || restoring || selected === versions[0]?.version}
          onClick={() => selected !== null && restore(selected)}
        >
          Restore this version
        </button>
      </div>
    </Dialog>
  );
}

function Preview({ content }: { content: JSONContent }) {
  const editor = useEditor({
    extensions: editorExtensions,
    content,
    editable: false,
    editorProps: { attributes: { 'aria-label': 'Version preview' } },
  });
  return <EditorContent editor={editor} />;
}
