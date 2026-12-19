import { Link } from 'react-router-dom';
import type { RevisionFeedbackInput } from '@competencyprep/contracts';
import { Button } from '../../components/ui/button';
import { useRevisionAction } from './hooks';

export function FeedbackSave({ source }: { source: RevisionFeedbackInput }) {
  const action = useRevisionAction();
  return (
    <div className="stack-actions">
      <Button
        variant="outline"
        disabled={action.busy || !!action.notice}
        onClick={() => {
          void action.run(
            '/revision-feedback',
            'POST',
            source,
            'Feedback saved to study materials.',
          );
        }}
      >
        Save feedback to revision
      </Button>
      {action.error && <p role="alert">{action.error}</p>}
      {action.notice && (
        <>
          <p role="status">{action.notice}</p>
          <Link to="/revision?section=materials">Open study materials</Link>
        </>
      )}
    </div>
  );
}
