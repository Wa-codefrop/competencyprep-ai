import { signOut } from 'firebase/auth';
import type { ApiEnvelope } from '@competencyprep/contracts';
import { auth } from './firebase';

async function request<T>(
  path: string,
  options: RequestInit,
  decode: (response: Response) => Promise<T>,
): Promise<T> {
  const owner = auth.currentUser;
  const token = await owner?.getIdToken();
  if (!owner || !token) throw new Error('Please sign in again.');
  if (auth.currentUser?.uid !== owner.uid)
    throw new Error('Your session changed. Please try again.');
  const response = await fetch(`/api/v1${path}`, {
    ...options,
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...options.headers,
    },
  });
  const body = response.ok ? await decode(response) : undefined;
  const problem = response.ok
    ? undefined
    : ((await response.json()) as { error?: { message?: string } });
  // A response from the previous account cannot populate private UI state or sign
  // out a newly selected account while a request is still in flight.
  if (auth.currentUser?.uid !== owner.uid)
    throw new Error('Your session changed. Please try again.');
  if (!response.ok) {
    if (response.status === 401) await signOut(auth);
    throw new Error(problem?.error?.message ?? 'The request could not be completed.');
  }
  return body as T;
}
export function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  return request(
    path,
    options,
    async (response) => ((await response.json()) as ApiEnvelope<T>).data,
  );
}
export function mediaBytes(
  path: string,
  revision: number,
  start: number,
  end: number,
  size: number,
  mime: string,
) {
  return request(
    path,
    { headers: { Range: 'bytes=' + start + '-' + end, 'X-Library-Revision': String(revision) } },
    async (response) => {
      if (
        response.status !== 206 ||
        response.headers.get('Content-Range') !== 'bytes ' + start + '-' + end + '/' + size ||
        response.headers.get('Content-Type') !== mime ||
        Number(response.headers.get('Content-Length')) !== end - start + 1
      )
        throw new Error('Unexpected media response. Reopen the preview.');
      const bytes = await response.arrayBuffer();
      if (bytes.byteLength !== end - start + 1)
        throw new Error('Playback transfer stopped early. Reopen the preview.');
      return bytes;
    },
  );
}
