import { useCallback, useEffect, useRef, useState } from 'react';
import type { JSONContent } from '@tiptap/react';
import { api, ApiError, errorMessage } from './api';

const TYPING_PAUSE_MS = 800;
const RETRY_MS = 5000;

export type SaveState =
  { status: 'saved' | 'unsaved' | 'saving' } | { status: 'failed' | 'conflict' | 'blocked'; message: string };

/** The save still on its way when someone leaves the editor. Pages wait for it before loading fresh data. */
let inFlight: Promise<void> = Promise.resolve();
export const pendingSaves = () => inFlight;

/**
 * Saves after a pause in typing, one request at a time, each based on the
 * version the server last confirmed. A conflict stops saving until the person
 * decides what to do, because retrying could only overwrite someone's work.
 */
export function useAutosave(id: string, initialVersion: number, getContent: () => JSONContent) {
  const [state, setState] = useState<SaveState>({ status: 'saved' });
  const version = useRef(initialVersion);
  const dirty = useRef(false);
  const saving = useRef(false);
  const stopped = useRef(false);
  const timer = useRef(0);
  const latestContent = useRef(getContent);
  latestContent.current = getContent;

  const save = useCallback(async () => {
    clearTimeout(timer.current);
    if (!dirty.current || stopped.current) return;
    dirty.current = false;
    saving.current = true;
    setState({ status: 'saving' });
    try {
      version.current = (await api.saveContent(id, latestContent.current(), version.current)).version;
      setState({ status: dirty.current ? 'unsaved' : 'saved' });
    } catch (error) {
      dirty.current = true;
      const status = error instanceof ApiError ? error.status : 0;
      const message = errorMessage(error);
      if (status === 0 || status >= 500) {
        timer.current = window.setTimeout(() => saveNow.current(), RETRY_MS);
        setState({ status: 'failed', message });
      } else {
        stopped.current = true;
        setState({ status: status === 409 ? 'conflict' : 'blocked', message });
      }
    } finally {
      saving.current = false;
    }
  }, [id]);

  // Queued behind any save already running, so requests never overlap. save() never rejects.
  const saveNow = useRef(() => inFlight);
  saveNow.current = () => (inFlight = inFlight.then(save));

  const contentChanged = useCallback(() => {
    dirty.current = true;
    if (stopped.current) return;
    if (!saving.current) setState((current) => (current.status === 'failed' ? current : { status: 'unsaved' }));
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => saveNow.current(), TYPING_PAUSE_MS);
  }, []);

  /** Call after replacing the editor content with a version loaded from the server. */
  const loadedVersion = useCallback((loaded: number) => {
    clearTimeout(timer.current);
    version.current = loaded;
    dirty.current = false;
    stopped.current = false;
    setState({ status: 'saved' });
  }, []);

  const isClean = useCallback(() => !dirty.current && !saving.current, []);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (!isClean()) event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
      if (!dirty.current) return;
      // The editor is destroyed after this, so keep its content for the final save.
      const content = latestContent.current();
      latestContent.current = () => content;
      void saveNow.current();
    };
  }, [isClean]);

  return { state, version, saveNow: () => saveNow.current(), contentChanged, loadedVersion, isClean };
}
