import { useState } from 'react';
import { isLibraryMedia, type LibraryFile } from '@competencyprep/contracts';
import { Button } from '../components/ui/button';

export function RecognitionConsent({
  file,
  busy,
  read,
}: {
  file: LibraryFile;
  busy: boolean;
  read: () => void;
}) {
  const [accepted, setAccepted] = useState(false);
  const speech = isLibraryMedia(file.mime);
  return (
    <details
      className="recognition-consent"
      onToggle={(event) => {
        if (!event.currentTarget.open) setAccepted(false);
      }}
    >
      <summary>{speech ? 'Transcribe speech' : 'Read scanned pages'}</summary>
      <p>
        {speech
          ? 'Use a 0.5–15 second English clip with one continuous audio track. Times are approximate.'
          : 'English OCR reads up to three image-only pages. Pages with embedded text keep that text.'}
      </p>
      <p>
        The local worker uses one download and one processing attempt. The draft stays in this
        preview. No file or text goes to an external provider during this step.
      </p>
      <label className="check-option">
        <input
          type="checkbox"
          checked={accepted}
          disabled={busy}
          onChange={(e) => setAccepted(e.target.checked)}
        />
        I agree to {speech ? 'transcribe this clip' : 'run OCR on this PDF'} locally once.
      </label>
      <Button
        disabled={!accepted || busy}
        onClick={() => {
          setAccepted(false);
          read();
        }}
      >
        {speech ? 'Create draft transcript' : 'Read with OCR'}
      </Button>
    </details>
  );
}
