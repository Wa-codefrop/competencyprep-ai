import { useState } from 'react';
import {
  documentStudyPurposes,
  type DocumentStudyResult,
  type LibraryFile,
  type DocumentPreview,
} from '@competencyprep/contracts';
import { api } from '../lib/api';
import { Button } from '../components/ui/button';

export function TextStudy({
  file,
  text,
  document,
  recognized = false,
}: {
  recognized?: boolean;
  file: LibraryFile;
  text: string;
  document: DocumentPreview | undefined;
}) {
  const lines = text.split(/\r\n|[\n\r]/);
  const [first, setFirst] = useState('1'),
    [last, setLast] = useState(String(Math.min(20, lines.length))),
    [purpose, setPurpose] = useState<string>('Summary'),
    [question, setQuestion] = useState(''),
    [recheck, setRecheck] = useState(false),
    [consent, setConsent] = useState(false),
    [busy, setBusy] = useState(false),
    [result, setResult] = useState<DocumentStudyResult | null>(null),
    [error, setError] = useState('');
  function reset() {
    setConsent(false);
    setRecheck(false);
    setResult(null);
    setError('');
  }
  const firstLine = Number(first),
    lastLine = Number(last);
  const valid =
    Number.isInteger(firstLine) &&
    Number.isInteger(lastLine) &&
    firstLine >= 1 &&
    lastLine >= firstLine &&
    lastLine <= lines.length &&
    lastLine - firstLine < 60;
  const selected = valid
    ? lines
        .slice(firstLine - 1, lastLine)
        .map((value, i) => String(firstLine + i) + ' · ' + value)
        .join('\n')
    : '';
  async function send() {
    if (!consent || busy || !valid || (recognized && !recheck)) return;
    setBusy(true);
    reset();
    try {
      const response = await api<DocumentStudyResult>('/files/' + file.id + '/questions', {
        method: 'POST',
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: JSON.stringify({
          firstLine,
          lastLine,
          purpose,
          question,
          expectedRevision: file.revision,
          aiConsent: true,
          ...(recognized ? { recognitionConsent: true } : {}),
          ...(document ? { previewDigest: document.previewDigest } : {}),
        }),
      });
      setResult(response);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Document assistance failed.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="revision-notification">
      <summary>Study selected lines with AI</summary>
      <form
        className="revision-form"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <div className="revision-filters">
          <label>
            Study activity
            <select
              disabled={busy}
              value={purpose}
              onChange={(e) => {
                reset();
                setPurpose(e.target.value);
              }}
            >
              {documentStudyPurposes.map((option) => (
                <option key={option}>{option}</option>
              ))}
            </select>
          </label>
          <label>
            First line
            <input
              type="number"
              min={1}
              max={lines.length}
              required
              disabled={busy}
              value={first}
              onChange={(e) => {
                reset();
                setFirst(e.target.value);
              }}
            />
          </label>
          <label>
            Last line
            <input
              type="number"
              min={1}
              max={lines.length}
              required
              disabled={busy}
              value={last}
              onChange={(e) => {
                reset();
                setLast(e.target.value);
              }}
            />
          </label>
        </div>
        <p>Choose up to 60 consecutive lines. This document has {lines.length} lines.</p>
        {document && valid && (
          <p>
            Selected from {document.lines[firstLine - 1]?.source}
            {document.lines[firstLine - 1]?.source !== document.lines[lastLine - 1]?.source
              ? ' through ' + document.lines[lastLine - 1]?.source
              : ''}
            . Check the passage against the original before sharing.
          </p>
        )}
        {valid ? (
          <pre role="region" aria-label="Selected passage for AI" tabIndex={0}>
            {selected}
          </pre>
        ) : (
          <p role="alert">Check the selected line range.</p>
        )}
        <label>
          Question, topic list or study goal
          <textarea
            disabled={busy}
            maxLength={600}
            value={question}
            required={purpose === 'Question' || purpose === 'Topic comparison'}
            onChange={(e) => {
              reset();
              setQuestion(e.target.value);
            }}
          />
        </label>
        <p>
          Your selected provider receives this passage, your activity and your question. Provider
          terms and charges may apply. The app keeps usage records without saving this response.
        </p>
        {recognized && (
          <label className="check-option">
            <input
              type="checkbox"
              disabled={busy}
              checked={recheck}
              onChange={(e) => setRecheck(e.target.checked)}
            />
            I reviewed the draft and agree to run local recognition again to verify these lines.
          </label>
        )}
        <label className="check-option">
          <input
            disabled={busy}
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            type="checkbox"
          />
          I agree to send these selected lines and my question for this request.
        </label>
        <Button disabled={busy || !consent || !valid || (recognized && !recheck)}>
          {busy ? 'Checking sources…' : 'Request document assistance'}
        </Button>
      </form>
      {error && <p role="alert">{error}</p>}
      {result && (
        <section aria-label="Document study results">
          <h4>AI-generated {result.purpose.toLowerCase()}</h4>
          <p>
            {result.providerId} · {result.model}. Quotations match{' '}
            {recognized ? 'the recognized draft' : 'the source'}. Check the interpretation yourself.
          </p>
          {result.items.length === 0 && <p>The selected lines did not provide enough evidence.</p>}
          {result.items.map((item, i) => (
            <div key={i} className="revision-notification">
              <strong>{item.title}</strong>
              <p>{item.explanation}</p>
              <blockquote>“{item.quote}”</blockquote>
              <p>
                {result.sourceName} · {item.source && item.source + ' · '}Line {item.line}
              </p>
            </div>
          ))}
          <Button variant="outline" onClick={reset}>
            Clear results
          </Button>
        </section>
      )}
    </details>
  );
}
