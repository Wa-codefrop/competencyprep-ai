import type { DocumentPreview } from '@competencyprep/contracts';

export function DocumentText({ document }: { document: DocumentPreview }) {
  return (
    <section className="document-preview" aria-label="Extracted document text">
      <h4>Text preview</h4>
      <p>
        Line numbers match the AI passage selector. Download the original to check formatting or
        missing text.
      </p>
      <ol aria-label="Source lines" tabIndex={0}>
        {document.lines.map(({ source, text }, index) => (
          <li key={index}>
            <span>
              {index + 1} · {source}
            </span>
            {text.trim() ? <p dir="auto">{text}</p> : <em>No text on this line</em>}
          </li>
        ))}
      </ol>
    </section>
  );
}
