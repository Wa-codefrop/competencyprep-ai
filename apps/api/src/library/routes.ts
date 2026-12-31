import { studyDocumentSchema } from '@competencyprep/contracts';
import type { AiJobs } from '../ai/jobs.js';
import { documentStudyService } from './study.js';
import { Router, type Response } from 'express';
import { z } from 'zod';
import {
  folderInputSchema,
  documentPreviewSchema,
  recognitionSchema,
  folderEditSchema,
  libraryEditSchema,
  uploadIntentSchema,
  libraryPartSchema,
  finishUploadSchema,
  textUploadSchema,
} from '@competencyprep/contracts';
import { ApiError, type Identity } from '../domain.js';
import type { libraryService } from './service.js';

const uuid = (id: unknown) => z.string().uuid().parse(id).toLowerCase();
const noFields = z.object({}).strict().optional();
function owner(res: Response, verified = false) {
  const identity = res.locals.identity as Identity;
  if (verified && !identity.emailVerified)
    throw new ApiError(403, 'EMAIL_UNVERIFIED', 'Verify your email before uploading files.');
  return identity.uid;
}
export function libraryRoutes(service: ReturnType<typeof libraryService>, jobs?: AiJobs) {
  const r = Router();
  const reply = (res: Response, data: unknown) =>
    res.json({ data, requestId: res.locals.requestId });
  r.get('/files', async (req, res) => {
    noFields.parse(req.query);
    return reply(res, await service.list(owner(res)));
  });
  r.post('/library/folders', async (req, res) =>
    reply(
      res,
      await service.createFolder(
        owner(res),
        uuid(req.header('Idempotency-Key')),
        folderInputSchema.parse(req.body),
      ),
    ),
  );
  r.patch('/library/folders/:id', async (req, res) => {
    const { expectedRevision, ...details } = folderEditSchema.parse(req.body);
    return reply(
      res,
      await service.updateFolder(owner(res), uuid(req.params.id), details, expectedRevision),
    );
  });
  r.delete('/library/folders/:id', async (req, res) => {
    noFields.parse(req.body);
    return reply(res, await service.removeFolder(owner(res), uuid(req.params.id)));
  });
  r.post('/files/upload-intents', async (req, res) =>
    reply(
      res,
      await service.reserve(
        owner(res, true),
        uuid(req.header('Idempotency-Key')),
        uploadIntentSchema.parse(req.body),
      ),
    ),
  );
  r.post('/files/:id/parts', async (req, res) =>
    reply(
      res,
      await service.append(
        owner(res, true),
        uuid(req.params.id),
        libraryPartSchema.parse(req.body),
      ),
    ),
  );
  r.post('/files/:id/finish', async (req, res) =>
    reply(
      res,
      await service.finish(
        owner(res, true),
        uuid(req.params.id),
        finishUploadSchema.parse(req.body).sha256,
      ),
    ),
  );
  r.post('/files/:id/complete', async (req, res) =>
    reply(
      res,
      await service.complete(
        owner(res, true),
        uuid(req.params.id),
        textUploadSchema.parse(req.body).base64,
      ),
    ),
  );
  r.patch('/files/:id', async (req, res) => {
    const { expectedRevision, ...details } = libraryEditSchema.parse(req.body);
    return reply(
      res,
      await service.edit(owner(res), uuid(req.params.id), details, expectedRevision),
    );
  });
  r.post('/files/:id/preview', async (req, res) => {
    const { expectedRevision } = documentPreviewSchema.parse(req.body);
    return reply(
      res,
      await service.preview(owner(res, true), uuid(req.params.id), expectedRevision),
    );
  });
  r.post('/files/:id/recognize', async (req, res) => {
    const uid = owner(res, true);
    const { expectedRevision } = recognitionSchema.parse(req.body);
    res.set('Cache-Control', 'private, no-store');
    return reply(res, await service.recognize(uid, uuid(req.params.id), expectedRevision));
  });
  r.get('/files/:id/media', async (req, res) => {
    noFields.parse(req.query);
    const revision = z
      .string()
      .regex(/^(0|[1-9]\d{0,9})$/)
      .parse(req.header('X-Library-Revision'));
    const page = await service.media(
      owner(res, true),
      uuid(req.params.id),
      Number(revision),
      req.header('Range'),
    );
    res
      .status(206)
      .set({
        'Content-Type': page.mime,
        'Cache-Control': 'private, no-store',
        'Accept-Ranges': 'bytes',
        'Content-Range': 'bytes ' + page.start + '-' + page.end + '/' + page.size,
        'Content-Length': String(page.bytes.length),
      })
      .end(page.bytes);
  });
  r.post('/files/:id/download', async (req, res) => {
    noFields.parse(req.body);
    return reply(res, await service.download(owner(res), uuid(req.params.id)));
  });
  r.delete('/files/:id', async (req, res) => {
    noFields.parse(req.body);
    return reply(res, await service.remove(owner(res), uuid(req.params.id)));
  });
  if (jobs) {
    const study = documentStudyService(service, jobs);
    r.post('/files/:id/questions', async (req, res) =>
      reply(
        res,
        await study(
          res.locals.identity as Identity,
          uuid(req.params.id),
          req.header('Idempotency-Key'),
          req.body,
        ),
      ),
    );
  }
  return r;
}

const pathId = {
  in: 'path',
  name: 'id',
  required: true,
  schema: { type: 'string', format: 'uuid' },
};
const key = {
  in: 'header',
  name: 'Idempotency-Key',
  required: true,
  schema: { type: 'string', format: 'uuid' },
};
function op(summary: string, parameters: unknown[], body?: z.ZodType) {
  return {
    summary,
    parameters,
    ...(body
      ? {
          requestBody: {
            required: true,
            content: { 'application/json': { schema: z.toJSONSchema(body, { io: 'input' }) } },
          },
        }
      : {}),
    responses: {
      '200': { description: 'Private owner result' },
      default: { description: 'Sanitized error' },
    },
  };
}
export const libraryPaths = {
  '/files/{id}/questions': {
    post: op(
      'One-time document assistance with explicit scoped consent and checked line quotations',
      [pathId, key],
      studyDocumentSchema,
    ),
  },
  '/files': { get: op('Read owner metadata, folders and quota', []) },
  '/library/folders': { post: op('Create owner folder', [key], folderInputSchema) },
  '/library/folders/{id}': {
    patch: op('Rename or move folder', [pathId], folderEditSchema),
    delete: op('Delete empty folder', [pathId]),
  },
  '/files/upload-intents': {
    post: op('Reserve bytes for a verified owner', [key], uploadIntentSchema),
  },
  '/files/{id}/parts': {
    post: op('Stage a private file part or replay a confirmed part', [pathId], libraryPartSchema),
  },
  '/files/{id}/finish': {
    post: op(
      'Reassemble verified file parts and scan before publication',
      [pathId],
      finishUploadSchema,
    ),
  },
  '/files/{id}/complete': {
    post: op(
      'Validate content, scan and inspect before private storage',
      [pathId],
      textUploadSchema,
    ),
  },
  '/files/{id}/preview': {
    post: op(
      'Extract the verified owner document as anchored text',
      [pathId],
      documentPreviewSchema,
    ),
  },
  '/files/{id}/recognize': {
    post: op('Recognize scanned pages or speech locally with consent', [pathId], recognitionSchema),
  },
  '/files/{id}/media': {
    get: {
      summary: 'Read one verified private audio or video range up to 256 KiB',
      parameters: [
        pathId,
        ...['Range', 'X-Library-Revision'].map((name) => ({
          name,
          in: 'header',
          required: true,
          schema: { type: 'string' },
        })),
      ],
      responses: {
        '206': { description: 'Owner-only media bytes pinned to a revision and object generation' },
        '416': { description: 'Unsupported or unsatisfiable range' },
        default: { description: 'Sanitized error' },
      },
    },
  },
  '/files/{id}/download': { post: op('Return authenticated base64 file snapshot', [pathId]) },
  '/files/{id}': {
    patch: op('Change metadata at expected revision', [pathId], libraryEditSchema),
    delete: op('Cancel a reservation or delete a stored file', [pathId]),
  },
};
