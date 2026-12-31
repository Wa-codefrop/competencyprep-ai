import { createServer } from 'node:http';
import { startLibraryScanner, startImageFixture } from './library-scanner.js';
import { lessonReply } from './mentor.js';

if (process.env.APP_ENV !== 'test') throw new Error('Synthetic AI fixture runs only in tests.');
const images = process.env.LIBRARY_TEST_IMAGE_SOCKET
  ? startImageFixture(process.env.LIBRARY_TEST_IMAGE_SOCKET)
  : undefined;
const scanner = process.env.LIBRARY_TEST_SOCKET
  ? startLibraryScanner(process.env.LIBRARY_TEST_SOCKET)
  : undefined;
const server = createServer(async (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  if (req.url === '/health') {
    res.end('{"status":"synthetic"}');
    return;
  }
  if (req.url !== '/v1/chat/completions' || req.method !== 'POST') {
    res.writeHead(404).end('{}');
    return;
  }
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    size += Buffer.byteLength(chunk);
    if (size > 32768) {
      res.writeHead(413).end('{}');
      return;
    }
    chunks.push(Buffer.from(chunk));
  }
  const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as {
    messages?: { content?: string }[];
    max_tokens?: number;
    temperature?: number;
  };
  if (
    req.headers.authorization !== 'Bearer synthetic-browser-provider-credential' ||
    ![512, 2048, 6000].includes(body.max_tokens ?? 0)
  ) {
    res.writeHead(401).end('{"error":"synthetic rejected credential"}');
    return;
  }
  const prompt = body.messages?.[0]?.content ?? '';
  let text = 'OK';
  if (prompt.startsWith('mentor-v1\n')) {
    if (body.max_tokens !== 2048) {
      res.writeHead(400).end('{}');
      return;
    }
    const data = JSON.parse(
      prompt.split('\nDATA_JSON\n')[1]?.split('\nEND_DATA_JSON')[0] ?? '{}',
    ) as { officialCurriculum?: { topic?: { id: string } }; request?: { message?: string } };
    if (data.request?.message === 'simulate-provider-outage') {
      res.writeHead(503).end('{}');
      return;
    }
    const reply = lessonReply(
      prompt.includes('Checkpoint formative feedback')
        ? 6
        : Number(/Stage (\d)/.exec(prompt)?.[1] ?? 1),
    );
    reply.citations = [`curriculum:${data.officialCurriculum?.topic?.id}`];
    text = JSON.stringify(reply);
  } else if (
    prompt.startsWith('CHECKPOINT_RUBRIC_V1') ||
    prompt.startsWith('PRACTICE_RUBRIC_V1') ||
    prompt.startsWith('NSCT_PROMPT_EVALUATION_V1')
  ) {
    if (body.max_tokens !== 6000 || body.temperature !== 0) {
      res.writeHead(400).end('{}');
      return;
    }
    const data = JSON.parse(prompt.split('DATA_JSON\n')[1]!.split('\nEND_DATA_JSON')[0]!) as {
      response: string;
      rubric: { criteria: { id: string; indicators?: string[] }[] };
    };
    text = JSON.stringify(
      prompt.startsWith('NSCT_PROMPT')
        ? {
            criteria: data.rubric.criteria.map((c) => ({
              criterionId: c.id,
              indicators: data.response.trim()
                ? (c.indicators ?? []).map((indicatorId) => ({
                    indicatorId,
                    start: 0,
                    end: 7,
                    quote: data.response.slice(0, 7),
                  }))
                : [],
              clearTechnicalError: false,
              genericOnly: false,
              confidence: 1,
              explanation: 'Synthetic browser evidence; no real-model quality claim.',
            })),
            offTopic: false,
            examinerDirectedText: false,
          }
        : {
            ratings: data.rubric.criteria.map((c) => ({
              criterionId: c.id,
              level: data.response.trim() ? 4 : 0,
              explanation: 'Synthetic browser rubric protocol evidence.',
              evidence: data.response.trim()
                ? [{ start: 0, end: data.response.length, quote: data.response }]
                : [],
            })),
          },
    );
  } else if (prompt.startsWith('PLACEMENT_FEEDBACK_V1')) {
    const dimensions = [
      'Technical correctness',
      'Communication',
      'Reasoning',
      'Clarity',
      'Completeness',
      'Confidence cues',
    ];
    text = JSON.stringify({
      observations: dimensions.map((dimension) => ({
        dimension,
        comment: 'Explain the join grain and test customers without orders.',
      })),
      improvements: ['Practise the zero-order case.'],
    });
  } else if (prompt.startsWith('FRESH_PRACTICE_PLAN_V1')) {
    const data = JSON.parse(prompt.split('DATA_JSON\n')[1]!.split('\nEND_DATA_JSON')[0]!);
    if (
      Object.keys(data).some(
        (field) => !['programme', 'goal', 'scope', 'topics'].includes(field),
      ) ||
      !data.topics.length
    ) {
      res.writeHead(400).end('{}');
      return;
    }
    text = JSON.stringify({
      priorities: [data.topics[0].topicId],
      strategy: 'Draw a small example. Check the result with a boundary case.',
    });
  } else if (prompt.startsWith('LIBRARY_STUDY_V1')) {
    const excerpt = JSON.parse(
      prompt.split('DATA_JSON\n')[1]!.split('\nEND_DATA_JSON')[0]!,
    ).excerpt;
    if (
      excerpt.length !== 1 ||
      !(
        (excerpt[0].line === 2 && excerpt[0].text === 'First-in first-out. <b>Plain text</b>') ||
        (excerpt[0].line === 1 && excerpt[0].text === 'Queue stores data in order')
      )
    ) {
      res.writeHead(400).end('{}');
      return;
    }
    text = JSON.stringify({
      items: [
        {
          title: 'Removal order',
          explanation: 'The first entry leaves first.',
          line: excerpt[0].line,
          quote: excerpt[0].line === 1 ? 'Queue stores data in order' : 'First-in first-out.',
        },
      ],
    });
  } else if (prompt.startsWith('REVISION_GENERATION_V1')) {
    if (body.max_tokens !== 6000 || body.temperature !== 0) {
      res.writeHead(400).end('{}');
      return;
    }
    const count = Number(/Create (\d)/.exec(prompt)![1]);
    const data = JSON.parse(prompt.split('DATA_JSON\n')[1]!.split('\nEND_DATA_JSON')[0]!);
    text = JSON.stringify({
      items: Array.from({ length: count }, (_, i) => ({
        title: `Synthetic recall ${i + 1}`,
        body: `Synthetic draft based on: ${data.body}`,
      })),
    });
  } else if (prompt.startsWith('ROADMAP_PRIORITIES_V1\n')) {
    const content = prompt.split('\nDATA_JSON\n')[1]?.split('\nEND_DATA_JSON')[0];
    const data = JSON.parse(content ?? '{}') as { courses?: { id: string }[] };
    if (!data.courses?.length) {
      res.writeHead(400).end('{}');
      return;
    }
    text = JSON.stringify({
      courseOrder: data.courses.slice(0, 2).map((c) => c.id),
      explanation:
        'Begin with the suggested foundations; prerequisites and availability remain enforced by the calendar engine.',
    });
  } else if (prompt !== 'Reply with the single word OK. This is a connection test.') {
    res.writeHead(400).end('{}');
    return;
  }
  res.end(
    JSON.stringify({
      choices: [{ message: { content: text } }],
      usage: { prompt_tokens: 15, completion_tokens: 1 },
    }),
  );
});
server.listen(8181, '127.0.0.1');
for (const signal of ['SIGINT', 'SIGTERM'])
  process.on(signal, () => {
    images?.close();
    scanner?.close();
    server.close(() => process.exit(0));
  });
