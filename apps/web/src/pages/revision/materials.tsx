import { Link } from 'react-router-dom';
import { useState, type FormEvent } from 'react';
import { Button } from '../../components/ui/button';
import {
  useRevisionAction,
  useRevisionQuery,
  type MaterialPage,
  type StudyMaterial,
} from './hooks';
import type { StudyMaterialInput } from '@competencyprep/contracts';
const empty: StudyMaterialInput = {
  kind: 'flashcard',
  title: '',
  body: '',
  subject: '',
  folder: '',
  bookmarked: false,
};
function Editor({ material, saved }: { material: StudyMaterial | null; saved: () => void }) {
  const [content, setContent] = useState<StudyMaterialInput>(
      material
        ? {
            kind: material.kind,
            title: material.title,
            body: material.body,
            subject: material.subject,
            folder: material.folder,
            bookmarked: material.bookmarked,
          }
        : empty,
    ),
    action = useRevisionAction();
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (
      await action.run(
        material ? `/study-materials/${material.id}` : '/study-materials',
        material ? 'PATCH' : 'POST',
        material ? { expectedRevision: material.revision, content } : content,
        'Your study material was saved.',
      )
    ) {
      setContent(empty);
      saved();
    }
  }
  return (
    <section className="card">
      <h2>{material ? 'Edit study material' : 'Create study material'}</h2>
      <p className="muted">
        Your own study material. Flashcard ratings and personal mistake entries do not award
        assessed mastery.
      </p>
      <form
        className="revision-form"
        onSubmit={(e) => {
          void submit(e);
        }}
      >
        <label>
          Material type
          <select
            value={content.kind}
            disabled={!!material}
            onChange={(e) =>
              setContent({ ...content, kind: e.target.value as StudyMaterialInput['kind'] })
            }
          >
            <option value="flashcard">Flashcard</option>
            <option value="note">Study note</option>
            <option value="mistake">Personal mistake / misconception</option>
          </select>
        </label>
        <label>
          {content.kind === 'flashcard' ? 'Question / front' : 'Title'}
          <input
            required
            maxLength={200}
            value={content.title}
            onChange={(e) => setContent({ ...content, title: e.target.value })}
          />
        </label>
        <label>
          {content.kind === 'flashcard' ? 'Answer / back' : 'Note / correction'}
          <textarea
            required
            rows={5}
            maxLength={8000}
            value={content.body}
            onChange={(e) => setContent({ ...content, body: e.target.value })}
          />
        </label>
        <div className="grid-two">
          <label>
            Subject
            <input
              maxLength={120}
              value={content.subject}
              onChange={(e) => setContent({ ...content, subject: e.target.value })}
            />
          </label>
          <label>
            Folder
            <input
              maxLength={120}
              value={content.folder}
              onChange={(e) => setContent({ ...content, folder: e.target.value })}
            />
          </label>
        </div>
        <label className="check-option">
          <input
            type="checkbox"
            checked={content.bookmarked}
            onChange={(e) => setContent({ ...content, bookmarked: e.target.checked })}
          />
          Bookmark this material
        </label>
        {action.error && (
          <p role="alert" className="notice error">
            {action.error}
          </p>
        )}
        {action.notice && <p role="status">{action.notice}</p>}
        <div className="stack-actions">
          <Button disabled={action.busy}>Save study material</Button>
          {material && (
            <Button type="button" variant="ghost" disabled={action.busy} onClick={saved}>
              Cancel editing
            </Button>
          )}
        </div>
      </form>
    </section>
  );
}
function MaterialRow({ material, edit }: { material: StudyMaterial; edit: () => void }) {
  const feedback = material.feedback;
  const origin = feedback
    ? 'Assessment feedback'
    : material.origin === 'ai-assisted'
      ? 'AI-assisted'
      : 'Student-authored';
  const provenance = material.generation
    ? ` · ${material.generation.providerId} / ${material.generation.model} · ${material.generation.promptVersion} · Source revision ${material.generation.sourceRevision}`
    : feedback
      ? ` · ${feedback.assistance}${feedback.model ? ` · ${feedback.providerId} / ${feedback.model}` : ''}`
      : '';
  const action = useRevisionAction(),
    [confirm, setConfirm] = useState(false);
  function download() {
    const text = `${material.title}\n${origin} ${material.kind}${provenance}\nSubject: ${material.subject}\nFolder: ${material.folder}\n\n${material.body}\n`,
      url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' })),
      a = document.createElement('a');
    a.href = url;
    a.download = 'study-material.txt';
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <article className="card revision-material">
      <h3 className="exam-text">{material.title}</h3>
      <p className="muted">
        {origin} {material.kind}
        {provenance} · {material.subject || 'No subject'} · {material.folder || 'No folder'}
        {material.bookmarked ? ' · Bookmarked' : ''}
      </p>
      <p className="exam-text">{material.body}</p>
      {feedback && (
        <Link to={`/assessments/${feedback.source.kind}/${feedback.source.id}`}>
          View original feedback
        </Link>
      )}
      {material.schedule && (
        <p>
          Next review: <time>{material.schedule.dueOn}</time> · {material.schedule.reviews}{' '}
          self-reported reviews
        </p>
      )}
      <div className="stack-actions">
        <Button type="button" variant="outline" disabled={action.busy} onClick={edit}>
          Edit
        </Button>
        <Button type="button" variant="ghost" onClick={download}>
          Export text
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={action.busy}
          onClick={() => {
            void action.run(
              `/study-materials/${material.id}`,
              'PATCH',
              {
                expectedRevision: material.revision,
                content: {
                  kind: material.kind,
                  title: material.title,
                  body: material.body,
                  subject: material.subject,
                  folder: material.folder,
                  bookmarked: !material.bookmarked,
                },
              },
              'Bookmark updated.',
            );
          }}
        >
          {material.bookmarked ? 'Remove bookmark' : 'Bookmark'}
        </Button>
        {!confirm ? (
          <Button type="button" variant="ghost" onClick={() => setConfirm(true)}>
            Delete
          </Button>
        ) : (
          <>
            <span>Delete this material? Its review metadata will remain.</span>
            <Button
              type="button"
              disabled={action.busy}
              onClick={() => {
                void action.run(
                  `/study-materials/${material.id}`,
                  'DELETE',
                  { expectedRevision: material.revision },
                  'Study material deleted.',
                );
              }}
            >
              Confirm delete
            </Button>
            <Button type="button" variant="ghost" onClick={() => setConfirm(false)}>
              Keep material
            </Button>
          </>
        )}
      </div>
      {action.error && <p role="alert">{action.error}</p>}
      {action.notice && <p role="status">{action.notice}</p>}
    </article>
  );
}
export function Materials() {
  const [kind, setKind] = useState(''),
    [q, setQ] = useState(''),
    [subject, setSubject] = useState(''),
    [folder, setFolder] = useState(''),
    [bookmarked, setBookmarked] = useState(false),
    [cursor, setCursor] = useState(''),
    [editing, setEditing] = useState<StudyMaterial | null>(null),
    query = new URLSearchParams({
      ...(kind ? { kind } : {}),
      ...(q ? { q } : {}),
      ...(subject ? { subject } : {}),
      ...(folder ? { folder } : {}),
      ...(bookmarked ? { bookmarked: 'true' } : {}),
      ...(cursor ? { cursor } : {}),
    }),
    data = useRevisionQuery<MaterialPage>(`/study-materials?${query}`);
  return (
    <>
      <Editor
        key={editing ? `${editing.id}:${editing.revision}` : 'new'}
        material={editing}
        saved={() => {
          setEditing(null);
          setCursor('');
        }}
      />
      <section className="card">
        <h2>Your materials</h2>
        <div className="revision-filters">
          <label>
            Filter type
            <select
              value={kind}
              onChange={(e) => {
                setKind(e.target.value);
                setCursor('');
              }}
            >
              <option value="">All types</option>
              <option value="flashcard">Flashcards</option>
              <option value="note">Notes</option>
              <option value="mistake">Personal mistakes</option>
            </select>
          </label>
          <label>
            Search materials
            <input
              type="search"
              maxLength={120}
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setCursor('');
              }}
            />
          </label>
          <label>
            Filter subject
            <input
              maxLength={120}
              value={subject}
              onChange={(e) => {
                setSubject(e.target.value);
                setCursor('');
              }}
            />
          </label>
          <label>
            Filter folder
            <input
              maxLength={120}
              value={folder}
              onChange={(e) => {
                setFolder(e.target.value);
                setCursor('');
              }}
            />
          </label>
          <label className="check-option">
            <input
              type="checkbox"
              checked={bookmarked}
              onChange={(e) => {
                setBookmarked(e.target.checked);
                setCursor('');
              }}
            />
            Bookmarked only
          </label>
        </div>
        {data.isPending && <p role="status">Loading study materials…</p>}
        {data.error && <p role="alert">{data.error.message}</p>}
        {data.data?.items.length === 0 && <p>No materials match these filters.</p>}
        <div className="stack-actions">
          {cursor && (
            <Button variant="ghost" onClick={() => setCursor('')}>
              First page
            </Button>
          )}
          {data.data?.nextCursor && (
            <Button variant="outline" onClick={() => setCursor(data.data!.nextCursor!)}>
              Next materials page
            </Button>
          )}
        </div>
      </section>
      {data.data?.items.map((m) => (
        <MaterialRow
          key={m.id}
          material={m}
          edit={() => {
            setEditing(m);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      ))}
    </>
  );
}
