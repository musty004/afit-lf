// Storage on this phone (IndexedDB): drafts of forms, and the posts, QR tags and issue reports made here.
// Nothing here is sent anywhere. Private links stay on the phone that made them.
import { useCallback, useEffect, useRef, useState } from 'react';

export type DraftType = 'lost' | 'found' | 'issue' | 'claim';
export interface Draft<V = unknown> {
  id: string; type: DraftType; label: string; values: V; files: Blob[]; step: number;
  updatedAt: string; pending: boolean; path: string;
}
export type MineType = 'post' | 'tag' | 'issue';
export interface Mine { key: string; type: MineType; ref: string; title: string; manageUrl?: string | null; kind?: 'lost' | 'found'; createdAt: string }

const DB_NAME = 'lfhub-local';
const CHANGED = 'lf-local-changed';
let opening: Promise<IDBDatabase | null> | null = null;

function open(): Promise<IDBDatabase | null> {
  if (opening) return opening;
  opening = new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') { resolve(null); return; }
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore('drafts', { keyPath: 'id' });
        req.result.createObjectStore('mine', { keyPath: 'key' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
  return opening;
}

async function run<T>(store: 'drafts' | 'mine', mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  const db = await open();
  if (!db) return undefined;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(store, mode);
      const req = fn(tx.objectStore(store));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(undefined);
    } catch { resolve(undefined); }
  });
}

const changed = () => window.dispatchEvent(new Event(CHANGED));

export const getDraft = <V,>(id: string) => run<Draft<V>>('drafts', 'readonly', (s) => s.get(id));
export async function saveDraft(d: Draft) { await run('drafts', 'readwrite', (s) => s.put(d)); changed(); }
export async function deleteDraft(id: string) { await run('drafts', 'readwrite', (s) => s.delete(id)); changed(); }
export async function listDrafts(): Promise<Draft[]> {
  return ((await run<Draft[]>('drafts', 'readonly', (s) => s.getAll())) ?? []).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
export async function saveMine(m: Mine) { await run('mine', 'readwrite', (s) => s.put(m)); changed(); }
export async function deleteMine(key: string) { await run('mine', 'readwrite', (s) => s.delete(key)); changed(); }
export async function listMine(): Promise<Mine[]> {
  return ((await run<Mine[]>('mine', 'readonly', (s) => s.getAll())) ?? []).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Re-renders when anything saved on this phone changes. */
export function useLocalVersion() {
  const [v, setV] = useState(0);
  useEffect(() => {
    const bump = () => setV((n) => n + 1);
    window.addEventListener(CHANGED, bump);
    window.addEventListener('online', bump);
    return () => { window.removeEventListener(CHANGED, bump); window.removeEventListener('online', bump); };
  }, []);
  return v;
}

/**
 * Keeps one form's draft on this phone. restored is the saved draft found when the form opened, if any.
 * save() is debounced; flush() saves at once (before leaving or when offline).
 */
export function useDraft<V>(id: string, type: DraftType, path: string) {
  const [restored, setRestored] = useState<Draft<V> | null | undefined>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef<Draft<V> | null>(null);

  useEffect(() => {
    let alive = true;
    setRestored(undefined);
    getDraft<V>(id).then((d) => { if (alive) setRestored(d ?? null); });
    return () => { alive = false; };
  }, [id]);

  const write = useCallback(async () => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    if (latest.current) await saveDraft(latest.current as Draft);
  }, []);

  const save = useCallback((label: string, values: V, files: Blob[], step: number, pending = false) => {
    latest.current = { id, type, label, values, files, step, updatedAt: new Date().toISOString(), pending, path };
    if (timer.current) clearTimeout(timer.current);
    if (pending) { void write(); return; }
    timer.current = setTimeout(() => { void write(); }, 600);
  }, [id, type, path, write]);

  const clear = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    latest.current = null;
    await deleteDraft(id);
  }, [id]);

  useEffect(() => () => { void write(); }, [write]);
  return { restored, save, flush: write, clear };
}

export const DRAFT_WORDS: Record<DraftType, string> = { lost: 'Lost-item report', found: 'Found-item report', issue: 'Campus issue', claim: 'Claim' };
