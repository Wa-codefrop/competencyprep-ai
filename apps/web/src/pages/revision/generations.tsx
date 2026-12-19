import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import type { RevisionGeneration, StudyMaterial } from '@competencyprep/contracts';
import { Button } from '../../components/ui/button';
import { useRevisionQuery, useRevisionAction, type MaterialPage } from './hooks';

function GenerateForm({ source }: { source: StudyMaterial }) {
  const [format, setFormat] = useState<'flashcards' | 'summary'>('flashcards'),
    [count, setCount] = useState(3),
    [consent, setConsent] = useState(false),
    action = useRevisionAction();
  async function submit(e: FormEvent) {
    e.preventDefault();
    await action.run(
      '/revision-generations',
      'POST',
      {
        sourceId: source.id,
        expectedRevision: source.revision,
        format,
        count: format === 'summary' ? 1 : count,
        aiConsent: consent,
      },
      'Drafts generated. Review them below before saving.',
    );
  }
  return (
    <form
      className="revision-form"
      onSubmit={(e) => {
        void submit(e);
      }}
    >
      <h3>Source: {source.title}</h3>
      <p className="exam-text">{source.body}</p>
      <label>
        Generate
        <select value={format} onChange={(e) => setFormat(e.target.value as typeof format)}>
          <option value="flashcards">Flashcards</option>
          <option value="summary">Topic summary</option>
        </select>
      </label>
      {format === 'flashcards' && (
        <label>
          Number of cards
          <input
            type="number"
            min={1}
            max={5}
            required
            value={count}
            onChange={(e) => setCount(e.target.valueAsNumber)}
          />
        </label>
      )}
      <label className="check-option">
        <input
          type="checkbox"
          required
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
        />
        I consent to send this material’s title, body and subject to my selected AI provider.
      </label>
      <p className="muted">
        Generation uses your saved AI connection and shared daily limits. Private drafts and AI job
        results are retained; deleting a saved card does not erase its draft or cached AI result. AI
        can make mistakes. Check every draft against your source.
      </p>
      <Button disabled={action.busy || !consent}>
        {action.busy ? 'Generating…' : 'Generate drafts'}
      </Button>
      {action.error && <p role="alert">{action.error}</p>}
      {action.notice && <p role="status">{action.notice}</p>}
    </form>
  );
}
function Draft({ draft }: { draft: RevisionGeneration }) {
  const [selected, setSelected] = useState<number[]>([]),
    action = useRevisionAction();
  return (
    <article className="card">
      <h3>
        {draft.format === 'summary' ? 'Summary draft' : 'Flashcard drafts'} from {draft.sourceTitle}
      </h3>
      <p className="muted">
        AI-assisted · {draft.providerId} / {draft.model} · {draft.promptVersion} · Source revision{' '}
        {draft.sourceRevision}
      </p>
      {draft.items.map((item, index) => (
        <div key={index} className="revision-notification">
          <h4 className="exam-text">{item.title}</h4>
          <p className="exam-text">{item.body}</p>
          {draft.status === 'draft' && (
            <label className="check-option">
              <input
                type="checkbox"
                checked={selected.includes(index)}
                disabled={action.busy}
                onChange={(e) =>
                  setSelected((old) =>
                    e.target.checked ? [...old, index] : old.filter((i) => i !== index),
                  )
                }
              />
              Save draft {index + 1}
            </label>
          )}
        </div>
      ))}
      {draft.status === 'draft' ? (
        <>
          <p>
            Select the drafts you have checked. Saving finishes this review; unselected drafts are
            not added to your materials.
          </p>
          <Button
            disabled={action.busy || selected.length === 0}
            onClick={() => {
              void action.run(
                `/revision-generations/${draft.id}/apply`,
                'POST',
                { expectedRevision: 0, selected: [...selected].sort((a, b) => a - b) },
                'Reviewed drafts saved to study materials.',
              );
            }}
          >
            Save selected drafts
          </Button>
        </>
      ) : (
        <p role="status">Reviewed and saved · {draft.appliedIds.length} materials</p>
      )}
      {action.error && <p role="alert">{action.error}</p>}
    </article>
  );
}
export function Generations() {
  const [cursor, setCursor] = useState(''),
    [sourceId, setSourceId] = useState(''),
    [draftCursor, setDraftCursor] = useState(''),
    materials = useRevisionQuery<MaterialPage>(
      `/study-materials${cursor ? `?cursor=${cursor}` : ''}`,
    ),
    drafts = useRevisionQuery<{ items: RevisionGeneration[]; nextCursor: string | null }>(
      `/revision-generations${draftCursor ? `?cursor=${draftCursor}` : ''}`,
    ),
    source = materials.data?.items.find((m) => m.id === sourceId);
  return (
    <>
      <section className="card">
        <h2>Generate study materials</h2>
        <p>
          Choose a saved material as context. Summaries are based on that material, rather than a
          whole curriculum or document library.
        </p>
        <p>
          <Link to="/settings/ai">Manage AI connection</Link>
        </p>
        {materials.isPending && <p role="status">Loading saved sources…</p>}
        {materials.error && <p role="alert">{materials.error.message}</p>}
        <label>
          Saved source
          <select value={sourceId} onChange={(e) => setSourceId(e.target.value)}>
            <option value="">Choose a material</option>
            {materials.data?.items.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title}
              </option>
            ))}
          </select>
        </label>
        {materials.data?.items.length === 0 && (
          <p>Save a note, flashcard or personal correction in Study materials first.</p>
        )}
        <div className="stack-actions">
          {cursor && (
            <Button
              variant="ghost"
              onClick={() => {
                setCursor('');
                setSourceId('');
              }}
            >
              First source page
            </Button>
          )}
          {materials.data?.nextCursor && (
            <Button
              variant="outline"
              onClick={() => {
                setCursor(materials.data!.nextCursor!);
                setSourceId('');
              }}
            >
              Next source page
            </Button>
          )}
        </div>
        {source && <GenerateForm key={`${source.id}:${source.revision}`} source={source} />}
      </section>
      <section className="card">
        <h2>Review generated drafts</h2>
        <p>
          Up to 100 retained requests per account, shown 30 per page. Saved AI materials remain
          editable and labelled AI-assisted. Practice cannot grant mastery.
        </p>
        {drafts.isPending && <p role="status">Loading drafts…</p>}
        {drafts.error && <p role="alert">{drafts.error.message}</p>}
        {drafts.data?.items.length === 0 && <p>No generated drafts yet.</p>}
        <div className="stack-actions">
          {draftCursor && (
            <Button variant="ghost" onClick={() => setDraftCursor('')}>
              First draft page
            </Button>
          )}
          {drafts.data?.nextCursor && (
            <Button variant="outline" onClick={() => setDraftCursor(drafts.data!.nextCursor!)}>
              Next draft page
            </Button>
          )}
        </div>
      </section>
      {drafts.data?.items.map((draft) => (
        <Draft key={`${draft.id}:${draft.revision}`} draft={draft} />
      ))}
    </>
  );
}
