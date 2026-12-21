import { Link } from 'react-router-dom';
import { Button } from '../../components/ui/button';
import { useRevisionAction } from './hooks';
import type { MistakeSourceRef } from '@competencyprep/contracts';
export function MistakeImport({ source }: { source: MistakeSourceRef }) {
  const action = useRevisionAction();
  return (
    <section className="card">
      <h2>Revisit missed questions</h2>
      <p>
        {source.kind === 'mentor'
          ? 'Copy missed questions from your submitted formative checkpoints into your private notebook. The copies remain there if you delete the lesson.'
          : 'Add incorrect and unanswered objective questions to your private notebook. New practice retries keep this assessment result unchanged.'}
      </p>
      <div className="stack-actions">
        <Button
          disabled={action.busy}
          onClick={() => {
            void action.run(
              '/mistake-imports',
              'POST',
              { source },
              'Missed objective questions are available in the notebook. Existing entries were kept without duplicates.',
            );
          }}
        >
          Add missed questions to notebook
        </Button>
        <Link to="/revision?section=mistakes">Open mistake notebook</Link>
      </div>
      {action.error && <p role="alert">{action.error}</p>}
      {action.notice && <p role="status">{action.notice}</p>}
    </section>
  );
}
