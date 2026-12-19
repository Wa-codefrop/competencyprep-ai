import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  StudyMaterial,
  RevisionSettings,
  RevisionNotification,
} from '@competencyprep/contracts';
import { api } from '../../lib/api';
import { useSession } from '../../lib/session';
export type MaterialPage = { items: StudyMaterial[]; nextCursor: string | null };
export type RevisionQueue = {
  today: string;
  timeZone: string;
  dueCount: number;
  items: StudyMaterial[];
};
export function useRevisionQuery<T>(path: string) {
  const { user } = useSession();
  return useQuery({
    queryKey: ['revision', user?.uid, path],
    queryFn: () => api<T>(path),
    enabled: !!user,
    retry: false,
  });
}
export function useRevisionAction() {
  const client = useQueryClient(),
    { user } = useSession(),
    pending = useRef<{ signature: string; key: string } | null>(null),
    running = useRef(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [notice, setNotice] = useState('');
  async function run(
    path: string,
    method: string,
    body: unknown,
    success: string,
  ): Promise<boolean> {
    if (running.current) return false;
    running.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    const signature = JSON.stringify([user?.uid, path, method, body]);
    if (pending.current?.signature !== signature)
      pending.current = { signature, key: crypto.randomUUID() };
    try {
      await api(path, {
        method,
        headers: { 'Idempotency-Key': pending.current.key },
        body: JSON.stringify(body),
      });
      pending.current = null;
      await client.invalidateQueries({ queryKey: ['revision', user?.uid] });
      setNotice(success);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The request could not be completed.');
      return false;
    } finally {
      running.current = false;
      setBusy(false);
    }
  }
  return { run, busy, error, notice };
}
export type { StudyMaterial, RevisionSettings, RevisionNotification };
