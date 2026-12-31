import { RecognitionConsent } from './library-recognition';
import { MediaPreview, privateClip } from './library-media';
import { DocumentText } from './library-preview';
import { TextStudy } from './library-study';
import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  type LibraryDetails,
  type LibraryFile,
  type LibraryFolder,
  type LibraryView,
  type RoadmapSummary,
  libraryFileDetailsSchema,
  libraryPartBytes,
  maxLibraryBytes,
  libraryFormat,
  isLibraryImage,
  isLibraryAudio,
  isLibraryVideo,
  isLibraryMedia,
  isLibraryDocument,
  type DocumentPreview,
  libraryTypes,
  parseLibraryCsv,
} from '@competencyprep/contracts';
import { Button } from '../components/ui/button';
import { auth } from '../lib/firebase';
import { api } from '../lib/api';
import { useSession } from '../lib/session';
import './library.css';

const size = (bytes: number) =>
  bytes >= 1048576
    ? (bytes / 1048576).toLocaleString(undefined, { maximumFractionDigits: 1 }) + ' MiB'
    : bytes < 1024
      ? bytes + ' B'
      : (bytes / 1024).toLocaleString(undefined, { maximumFractionDigits: 1 }) + ' KiB';
function options(folders: LibraryFolder[], skip?: string) {
  const names = new Map(folders.map((f) => [f.id, f]));
  return (
    <>
      <option value="">Library root</option>
      {folders
        .filter((f) => f.id !== skip)
        .map((f) => {
          const path = [f.name];
          let next = f.parentId;
          while (next && path.length <= folders.length) {
            const parent = names.get(next);
            if (!parent) break;
            path.unshift(parent.name);
            next = parent.parentId;
          }
          return (
            <option key={f.id} value={f.id}>
              {path.join(' / ')}
            </option>
          );
        })}
    </>
  );
}
const submit = <T,>(
  path: string,
  body: unknown,
  method = 'POST',
  key: string = crypto.randomUUID(),
) => api<T>(path, { method, headers: { 'Idempotency-Key': key }, body: JSON.stringify(body) });
type Work = (action: () => Promise<void>, success: string) => Promise<void>;

function Folders({ folders, run, busy }: { folders: LibraryFolder[]; run: Work; busy: boolean }) {
  const [id, setId] = useState('');
  const folder = folders.find((f) => f.id === id);
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget,
      fields = new FormData(form);
    void run(async () => {
      await submit(
        '/library/folders' + (folder ? '/' + folder.id : ''),
        {
          name: fields.get('name'),
          parentId: fields.get('parent') || null,
          ...(folder ? { expectedRevision: folder.revision } : {}),
        },
        folder ? 'PATCH' : 'POST',
      );
      form.reset();
      setId('');
    }, 'Folder saved.');
  }
  return (
    <details className="card">
      <summary>Manage folders ({folders.length})</summary>
      <label>
        Folder to manage
        <select value={id} onChange={(e) => setId(e.target.value)}>
          <option value="">Create a folder</option>
          {folders.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
      </label>
      <form className="revision-form" key={folder?.id ?? 'new'} onSubmit={save}>
        <label>
          Folder name
          <input name="name" required maxLength={100} defaultValue={folder?.name} />
        </label>
        <label>
          Parent folder
          <select name="parent" defaultValue={folder?.parentId ?? ''}>
            {options(folders, folder?.id)}
          </select>
        </label>
        <div className="stack-actions">
          <Button disabled={busy}>{folder ? 'Update folder' : 'Create folder'}</Button>
          {folder && (
            <Button
              disabled={busy}
              type="button"
              variant="outline"
              onClick={() =>
                void run(async () => {
                  await submit('/library/folders/' + folder.id, {}, 'DELETE');
                  setId('');
                }, 'Empty folder removed.')
              }
            >
              Remove empty folder
            </Button>
          )}
        </div>
      </form>
    </details>
  );
}
function Metadata({
  file,
  folders,
  plans,
  save,
  busy,
}: {
  file: LibraryFile;
  folders: LibraryFolder[];
  plans: RoadmapSummary[];
  save: (data: LibraryDetails) => void;
  busy: boolean;
}) {
  return (
    <form
      className="revision-form"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const field = (key: string) => String(data.get(key) ?? '');
        save({
          name: field('name'),
          folderId: field('folder') || null,
          description: field('description'),
          tags: field('tags')
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean),
          subject: field('subject'),
          topic: field('topic'),
          roadmapId: field('roadmap') || null,
          bookmarked: data.has('bookmarked'),
        });
      }}
    >
      <div className="revision-filters">
        <label>
          File name
          <input required name="name" maxLength={100} defaultValue={file.name} />
        </label>
        <label>
          Move to
          <select name="folder" defaultValue={file.folderId ?? ''}>
            {options(folders)}
          </select>
        </label>
        <label>
          Subject
          <input name="subject" maxLength={100} defaultValue={file.subject} />
        </label>
        <label>
          Topic
          <input name="topic" maxLength={120} defaultValue={file.topic} />
        </label>
        <label>
          Attach to roadmap
          <select name="roadmap" defaultValue={file.roadmapId ?? ''}>
            <option value="">None</option>
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          Tags, separated by commas
          <input name="tags" defaultValue={file.tags.join(', ')} />
        </label>
      </div>
      <label>
        Description
        <textarea name="description" maxLength={500} defaultValue={file.description} />
      </label>
      <label className="check-option">
        <input type="checkbox" name="bookmarked" defaultChecked={file.bookmarked} />
        Bookmark file
      </label>
      <Button disabled={busy}>Save file details</Button>
    </form>
  );
}

async function payload(file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return {
    bytes,
    sha256: Array.from(hash, (b) => b.toString(16).padStart(2, '0')).join(''),
  };
}

function CsvPreview({ text }: { text: string }) {
  const rows = parseLibraryCsv(text);
  if (!rows) return <p role="alert">Table unavailable. Review the original text below.</p>;
  return (
    <div tabIndex={0} role="region" aria-label="CSV table preview" className="library-table">
      <table>
        <caption>
          {rows.length} rows · {rows[0]!.length} columns
          {rows.length > 50 ? ' · First 50 rows shown' : ''}
        </caption>
        <tbody>
          {rows.slice(0, 50).map((row, index) => (
            <tr key={index}>
              <th scope="row">{index + 1}</th>
              {row.map((cell, column) => (
                <td key={column}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function LibraryPage() {
  const { user } = useSession();
  return <OwnerLibrary key={user?.uid} />;
}
function OwnerLibrary() {
  const { user } = useSession();
  const library = useQuery({
    queryKey: ['library', user?.uid],
    queryFn: () => api<LibraryView>('/files'),
    enabled: !!user,
    retry: false,
  });
  const plans = useQuery({
    queryKey: ['library-plans', user?.uid],
    queryFn: () => api<RoadmapSummary[]>('/roadmaps'),
    enabled: !!user,
    retry: false,
  });
  const [filter, setFilter] = useState('*'),
    [search, setSearch] = useState(''),
    [sort, setSort] = useState('newest'),
    [fileType, setFileType] = useState('all'),
    [starred, setStarred] = useState(false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [editing, setEditing] = useState(''),
    [deleting, setDeleting] = useState('');
  const [transfer, setTransfer] = useState<{ confirmed: number; total: number } | null>(null);
  const [preview, setPreview] = useState<{
    id: string;
    text: string;
    document?: DocumentPreview;
    recognized?: boolean;
    clip?: Blob;
    revision: number;
  } | null>(null);
  const data = library.data;
  if (library.error) return <p role="alert">{library.error.message}</p>;
  if (!data) return <p role="status">Opening your library…</p>;
  const run: Work = async (action, success) => {
    if (busy) return;
    setBusy(true);
    setNotice('');
    setError('');
    try {
      checkOwner();
      await action();
      setNotice(success);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to complete the library change.');
    } finally {
      if (user && auth.currentUser?.uid === user.uid) await library.refetch();
      setBusy(false);
      setTransfer(null);
    }
  };
  function checkOwner() {
    if (!user || auth.currentUser?.uid !== user.uid)
      throw new Error('Session changed. Sign in again.');
  }
  async function upload(file: File, reservation?: LibraryFile) {
    checkOwner();
    const format = libraryFormat(file.name);
    if (
      !data ||
      file.size < 1 ||
      !format ||
      file.size > maxLibraryBytes(libraryTypes[format], data) ||
      !data.formats.includes(format) ||
      !libraryFileDetailsSchema.shape.name.safeParse(file.name).success ||
      (file.type &&
        file.type !== libraryTypes[format] &&
        !(format === 'm4a' && ['audio/x-m4a', 'audio/m4a'].includes(file.type)) &&
        !(format === 'wav' && ['audio/x-wav', 'audio/wave'].includes(file.type))) ||
      (reservation &&
        (reservation.mime !== libraryTypes[format] || reservation.bytes !== file.size))
    )
      throw new Error(
        'Choose a nonempty file with a supported extension and matching type within the displayed size limit.',
      );
    const { bytes, sha256 } = await payload(file);
    checkOwner();
    const item =
      reservation ??
      (await submit<LibraryFile>('/files/upload-intents', {
        name: file.name,
        mime: libraryTypes[format],
        bytes: file.size,
        sha256,
        description: '',
        subject: '',
        topic: '',
        bookmarked: false,
        tags: [],
        folderId: activeFilter === '*' || !activeFilter ? null : activeFilter,
        roadmapId: null,
      }));
    checkOwner();
    const path = '/files/' + item.id;
    const encode = (offset: number) =>
      btoa(String.fromCharCode(...bytes.subarray(offset, offset + libraryPartBytes)));
    if (file.size <= libraryPartBytes) {
      await submit(path + '/complete', { base64: encode(0) });
      return;
    }
    let offset = item.uploadedBytes ?? 0;
    setTransfer({ confirmed: offset, total: file.size });
    try {
      while (offset < file.size) {
        checkOwner();
        const result = await submit<{ uploadedBytes: number }>(path + '/parts', {
          offset,
          sha256,
          base64: encode(offset),
        });
        if (result.uploadedBytes <= offset || result.uploadedBytes > file.size)
          throw new Error('Refresh the library to check the last confirmed part.');
        offset = result.uploadedBytes;
        setTransfer({ confirmed: offset, total: file.size });
      }
      checkOwner();
      setNotice('Verifying and scanning the complete file…');
      await submit(path + '/finish', { sha256 });
    } catch (e) {
      if (e instanceof TypeError)
        throw new Error('Transfer interrupted. Reconnect and select the original file to resume.', {
          cause: e,
        });
      throw e;
    } finally {
      setTransfer(null);
    }
  }
  function recognize(file: LibraryFile) {
    void run(async () => {
      const document = await submit<DocumentPreview>('/files/' + file.id + '/recognize', {
        expectedRevision: file.revision,
        recognitionConsent: true,
      });
      checkOwner();
      setPreview({
        id: file.id,
        revision: file.revision,
        document,
        recognized: true,
        text: document.lines.map((line) => line.text).join('\n'),
      });
    }, 'Draft ready. Check the text against the original.');
  }
  function receive(file: LibraryFile, download: boolean) {
    void run(
      async () => {
        if (!download && isLibraryMedia(file.mime)) {
          const clip = await privateClip(file, checkOwner);
          checkOwner();
          setPreview({ id: file.id, revision: file.revision, text: '', clip });
          return;
        }
        if (!download && isLibraryDocument(file.mime)) {
          const document = await submit<DocumentPreview>('/files/' + file.id + '/preview', {
            expectedRevision: file.revision,
          });
          setPreview({
            id: file.id,
            revision: file.revision,
            text: document.lines.map((line) => line.text).join('\n'),
            document,
          });
          return;
        }
        const result = await submit<{ name: string; base64: string }>(
          '/files/' + file.id + '/download',
          {},
        );
        const bytes = Uint8Array.from(atob(result.base64), (c) => c.charCodeAt(0));
        if (!download) {
          setPreview({
            id: file.id,
            revision: file.revision,
            text: isLibraryImage(file.mime)
              ? 'data:' + file.mime + ';base64,' + result.base64
              : new TextDecoder().decode(bytes),
          });
          return;
        }
        const url = URL.createObjectURL(new Blob([bytes], { type: file.mime })),
          link = document.createElement('a');
        link.href = url;
        link.download = result.name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      },
      download ? 'Download started.' : 'Preview ready.',
    );
  }
  const activeFilter =
    filter !== '*' && filter && !data.folders.some((f) => f.id === filter) ? '*' : filter;
  const files = data.files
    .filter(
      (f) =>
        (activeFilter === '*' || (f.folderId ?? '') === activeFilter) &&
        (!starred || f.bookmarked) &&
        (fileType === 'all' || libraryFormat(f.name) === fileType) &&
        [f.name, f.description, f.subject, f.topic, ...f.tags]
          .join(' ')
          .toLowerCase()
          .includes(search.trim().toLowerCase()),
    )
    .sort((a, b) =>
      sort === 'name'
        ? a.name.localeCompare(b.name)
        : sort === 'size'
          ? b.bytes - a.bytes
          : b.createdAt.localeCompare(a.createdAt),
    );
  const videoFormats = data.formats.filter((format) => isLibraryVideo(libraryTypes[format]));
  const audioFormats = data.formats.filter((format) => isLibraryAudio(libraryTypes[format]));
  const imageFormats = data.formats.filter((format) => isLibraryImage(libraryTypes[format]));
  const documentFormats = data.formats.filter((format) => isLibraryDocument(libraryTypes[format]));
  const textFormats = data.formats.filter((format) => format === 'txt' || format === 'csv');
  const accepted = data.formats
    .flatMap((format) => [
      '.' + format,
      libraryTypes[format],
      ...(format === 'jpeg' ? ['.jpg'] : []),
    ])
    .join(',');
  const occupied = data.usedBytes + data.reservedBytes;
  return (
    <div className="private-library">
      <header>
        <p className="eyebrow">PRIVATE STUDY MATERIALS</p>
        <h1>Digital library</h1>
        <p className="page-intro">
          Organize your study materials and link them to your learning plan.
        </p>
      </header>
      <section className="card">
        <h2>Storage</h2>
        <progress
          value={occupied}
          max={data.allowanceBytes}
          aria-label="Storage including reservations"
        />
        <p>
          {size(data.usedBytes)} stored · {size(data.reservedBytes)} reserved ·{' '}
          {size(data.allowanceBytes)} allowance
        </p>
        {data.quotaWarning && (
          <p role="alert">
            At least 80% of your allowance is in use. Remove unneeded files or cancel unused
            reservations to free space.
          </p>
        )}
        <p>
          UTF-8 file limits ·{' '}
          {textFormats
            .map(
              (format) =>
                format.toUpperCase() + ' ' + size(maxLibraryBytes(libraryTypes[format], data)),
            )
            .join(' · ')}
          .{' '}
          {documentFormats.length > 0 && (
            <>
              Text extraction ({documentFormats.join(', ').toUpperCase()}) up to{' '}
              {size(data.maxDocumentBytes)}. Use documents without attachments or interactive
              content.{' '}
            </>
          )}
          {audioFormats.length > 0 && (
            <>
              Audio clips ({audioFormats.join(', ').toUpperCase()}) up to {size(data.maxAudioBytes)}
              . Supported profiles include{' '}
              {audioFormats
                .map((format) =>
                  format === 'wav'
                    ? '16-bit PCM WAV'
                    : format === 'm4a'
                      ? 'AAC-LC M4A'
                      : 'plain MP3',
                )
                .join(', ')}
              . Keep clips under a minute and omit artwork.{' '}
            </>
          )}
          {videoFormats.length > 0 && (
            <>
              Video clips (
              {videoFormats.map((f) => (f === 'mp4' ? 'H.264 MP4' : 'VP8 or VP9 WebM')).join(', ')})
              up to {size(data.maxVideoBytes)}, 60 seconds and 1280 × 720. Use one video track and
              at most one matching audio track.{' '}
            </>
          )}
          {((videoFormats.length > 0 && data.maxVideoBytes > libraryPartBytes) ||
            (audioFormats.length > 0 && data.maxAudioBytes > libraryPartBytes) ||
            (documentFormats.length > 0 && data.maxDocumentBytes > libraryPartBytes) ||
            (textFormats.includes('txt') && data.maxFileBytes > libraryPartBytes) ||
            (imageFormats.length > 0 && data.maxImageBytes > libraryPartBytes)) && (
            <>
              For files over {size(libraryPartBytes)}, select the original file to resume an
              interrupted upload within 24 hours.{' '}
            </>
          )}
          {imageFormats.length > 0 && (
            <>
              Static images ({imageFormats.join(', ').toUpperCase()}) can be up to{' '}
              {size(data.maxImageBytes)}, 4 megapixels and 4,096 pixels per side.{' '}
            </>
          )}{' '}
          {data.dailyRemaining} uploads and {data.scansRemaining} scan or extraction attempts left
          in the rolling 24-hour window. Files are scanned locally. Uploads require a verified
          email.
        </p>
        {documentFormats.length > 0 && (
          <details className="library-limits">
            <summary>Document preview limits</summary>
            <p>
              Each preview or AI request rechecks the original and uses one download and one
              processing attempt. Documents display as text.{' '}
              {data.recognitionFormats?.includes('pdf')
                ? 'Choose Read scanned pages for English OCR on up to three image-only pages.'
                : 'Use a text-based document. OCR is unavailable.'}
            </p>
            <ul>
              {documentFormats.includes('pdf') && (
                <li>PDF · up to 30 pages of text, without links, forms or annotations.</li>
              )}
              {documentFormats.includes('docx') && (
                <li>DOCX · up to 1,000 simple paragraphs, without tables or embedded files.</li>
              )}
              {documentFormats.includes('pptx') && (
                <li>PPTX · up to 30 visible text slides without pictures or speaker notes.</li>
              )}
              {documentFormats.includes('xlsx') && (
                <li>
                  XLSX · one visible sheet with up to 1,000 unformatted cells in columns A to Z. No
                  formulas.
                </li>
              )}
            </ul>
          </details>
        )}
        <label>
          Add files to your library
          <input
            type="file"
            multiple
            accept={accepted}
            disabled={busy}
            onChange={(e) => {
              const selected = Array.from(e.target.files ?? []);
              e.target.value = '';
              if (!selected.length) return;
              void run(async () => {
                setSearch('');
                setFileType('all');
                setStarred(false);
                for (const [index, file] of selected.entries()) {
                  setNotice(
                    'Checking and uploading file ' + (index + 1) + ' of ' + selected.length + '…',
                  );
                  await upload(file);
                }
              }, 'Upload complete.');
            }}
          />
        </label>
      </section>
      {transfer && (
        <div>
          <progress
            aria-label="Confirmed upload progress"
            value={transfer.confirmed}
            max={transfer.total}
          />
          <p>
            {size(transfer.confirmed)} of {size(transfer.total)} confirmed
          </p>
        </div>
      )}
      {notice && !error && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
      <Folders folders={data.folders} run={run} busy={busy} />
      <section className="card">
        <h2>My files</h2>
        <div className="revision-filters">
          <label>
            Search my files
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} />
          </label>
          <label>
            View and upload folder
            <select value={activeFilter} onChange={(e) => setFilter(e.target.value)}>
              <option value="*">All files · upload to root</option>
              {options(data.folders)}
            </select>
          </label>
          <label>
            File type
            <select value={fileType} onChange={(e) => setFileType(e.target.value)}>
              <option value="all">All types</option>
              {Array.from(
                new Set([...data.formats, ...data.files.map((f) => libraryFormat(f.name)!)]),
              ).map((type) => (
                <option key={type} value={type}>
                  {type.toUpperCase()}
                </option>
              ))}
            </select>
          </label>
          <label>
            Sort files
            <select value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="newest">Newest first</option>
              <option value="name">File name</option>
              <option value="size">Largest first</option>
            </select>
          </label>
          <label className="check-option">
            <input
              type="checkbox"
              checked={starred}
              onChange={(e) => setStarred(e.target.checked)}
            />
            Bookmarks only
          </label>
        </div>
        {!files.length && <p>No files in this view.</p>}
        {files.map((f) => (
          <article key={f.id} className="revision-notification">
            <h3>{f.name}</h3>
            <p>
              {size(f.bytes)} · {f.status} ·{' '}
              {data.folders.find((folder) => folder.id === f.folderId)?.name ?? 'Library root'}
              {f.bookmarked ? ' · Bookmarked' : ''}
            </p>
            {f.description && <p>{f.description}</p>}
            <p>{[f.subject, f.topic, ...f.tags].filter(Boolean).join(' · ')}</p>
            {f.uploadedBytes !== undefined && (
              <p>
                {size(f.uploadedBytes)} of {size(f.bytes)} confirmed · Resume by{' '}
                {new Date(f.expiresAt!).toLocaleString()}
              </p>
            )}
            {f.status === 'reserved' && (
              <label>
                {f.uploadedBytes !== undefined
                  ? 'Resume with original file'
                  : 'Retry with original file'}
                <input
                  type="file"
                  accept={'.' + libraryFormat(f.name) + ',' + f.mime}
                  disabled={busy}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) void run(() => upload(file, f), 'Upload complete.');
                  }}
                />
              </label>
            )}
            <div className="stack-actions">
              {f.status === 'available' && (
                <>
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => (preview?.id === f.id ? setPreview(null) : receive(f, false))}
                  >
                    {preview?.id === f.id ? 'Close preview' : 'Preview'}
                  </Button>
                  <Button variant="outline" disabled={busy} onClick={() => receive(f, true)}>
                    Download
                  </Button>
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => setEditing(editing === f.id ? '' : f.id)}
                  >
                    {editing === f.id ? 'Close editor' : 'Edit details'}
                  </Button>
                </>
              )}
              {deleting === f.id ? (
                <>
                  <Button
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        await submit('/files/' + f.id, {}, 'DELETE');
                        setDeleting('');
                        setPreview(null);
                      }, 'File removed.')
                    }
                  >
                    Confirm removal
                  </Button>
                  <Button disabled={busy} variant="ghost" onClick={() => setDeleting('')}>
                    Keep file
                  </Button>
                </>
              ) : (
                <Button disabled={busy} variant="ghost" onClick={() => setDeleting(f.id)}>
                  {f.status === 'reserved' ? 'Cancel reservation' : 'Remove file'}
                </Button>
              )}
            </div>
            {f.status === 'available' &&
              data.recognitionFormats?.some((format) => libraryTypes[format] === f.mime) &&
              !(preview?.id === f.id && preview.recognized) && (
                <RecognitionConsent
                  key={'consent-' + f.id + '-' + f.revision}
                  file={f}
                  busy={busy}
                  read={() => recognize(f)}
                />
              )}
            {preview?.id === f.id && f.status === 'available' && isLibraryImage(f.mime) && (
              <figure className="library-image">
                <img alt={'Preview of ' + f.name} src={preview.text} />
                <figcaption>{f.name} · Original image</figcaption>
              </figure>
            )}
            {preview?.id === f.id &&
              f.status === 'available' &&
              preview.clip &&
              isLibraryMedia(f.mime) &&
              (preview.revision === f.revision ? (
                <MediaPreview key={f.id} file={f} clip={preview.clip} />
              ) : (
                <p role="alert">This file changed. Reopen the preview.</p>
              ))}
            {preview?.id === f.id &&
              f.status === 'available' &&
              (!isLibraryMedia(f.mime) || preview.recognized) &&
              !isLibraryImage(f.mime) && (
                <>
                  {preview.revision !== f.revision ? (
                    <p role="alert">
                      File details changed. Reopen the preview before studying this file.
                    </p>
                  ) : (
                    <>
                      {preview.recognized && (
                        <p role="note">
                          <strong>
                            {isLibraryMedia(f.mime) ? 'Draft transcript' : 'OCR draft'}
                          </strong>{' '}
                          · Recognition can miss or change words. Compare each line with the
                          original before using or sharing it.
                        </p>
                      )}
                      <TextStudy
                        key={'study-' + f.revision + '-' + String(preview.recognized)}
                        recognized={Boolean(preview.recognized)}
                        file={f}
                        text={preview.text}
                        document={preview.document}
                      />
                      {preview.document && <DocumentText document={preview.document} />}
                      {f.mime === 'text/csv' && (
                        <>
                          <CsvPreview text={preview.text} />
                          <p>
                            Study references use lines in the original text below. A quoted cell can
                            span several lines.
                          </p>
                        </>
                      )}
                      {!preview.document && (
                        <pre tabIndex={0} role="region" aria-label="Private text preview">
                          {preview.text}
                        </pre>
                      )}
                    </>
                  )}
                </>
              )}
            {editing === f.id && f.status === 'available' && (
              <Metadata
                key={'details-' + f.revision}
                file={f}
                folders={data.folders}
                plans={plans.data ?? []}
                busy={busy}
                save={(input) =>
                  void run(async () => {
                    const parsed = libraryFileDetailsSchema.safeParse(input);
                    if (
                      !parsed.success ||
                      libraryFormat(parsed.data.name) !== libraryFormat(f.name)
                    )
                      throw new Error(
                        'Keep the file extension and check field lengths and up to eight unique tags.',
                      );
                    await submit(
                      '/files/' + f.id,
                      { ...parsed.data, expectedRevision: f.revision },
                      'PATCH',
                    );
                    setEditing('');
                  }, 'File details saved.')
                }
              />
            )}
          </article>
        ))}
      </section>
    </div>
  );
}
