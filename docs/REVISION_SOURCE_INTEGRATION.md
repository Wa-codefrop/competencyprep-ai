# Revision sources and rapid-fire practice

Students can copy missed questions from their submitted mentor checkpoints into the mistake
notebook. The import uses the owner's saved current and previous submitted checkpoints,
limited to the latest 20 per lesson. Each entry preserves the topic and curriculum version,
the question, the student's choice and the formative explanation. A stable occurrence
identifier avoids duplicates when a checkpoint moves into lesson history after reteaching.
The copied question carries mentor formative provenance and has no assessed grade or graduate
attribute. The existing saved retry workflow grades selections against the issued options.
Copies remain in the private notebook if a lesson is cleared or deleted. The import screen
discloses that retention. Only an existing saved result can be imported.

Students can save criterion explanations from practical practice, approved checkpoint
evaluations and prompt writing evaluations into editable revision notes. They select a
specific evaluated question, a specific independent provider observation or the saved human
moderation. The backend resolves the record through the existing owner-scoped readers.
Notes keep the source link, assistance type and available provider provenance. The copy
contains criterion explanations. Original evidence quotes, submitted responses, reviewer
identity and marks remain in the source result. Notes that exceed 8,000 characters show
where to read the rest. The existing 300-material and 20,000-operation limits apply.
The write uses a content-bound UUID receipt without copied text.

Exam rapid-fire is available from the mistake notebook. Choose a reviewed bank and one to
ten questions. The round has a total of 60 seconds per requested question and zero negative
marking. The topic priorities can also focus the round on a pinned curriculum course and
topic. The server filters to reviewed objective entries, rejects a mismatched bank version
or insufficient eligible questions, and issues a normal owner-bound saved paper with server
timing and private keys. Results enter assessment history as practice. All three workflows
reuse existing data and require no provider egress. Sources, practice and study material
records remain separate from M03 assessed evidence.

| API | Behavior |
| --- | --- |
| POST /api/v1/mistake-imports | Existing request additionally accepts source kind mentor and a saved lesson UUID |
| POST /api/v1/revision-feedback | Save a note from an owner's source kind, source UUID and exact evaluated item. Requires Idempotency-Key |
| POST /api/v1/assessment-attempts | Existing request additionally accepts mode rapid-fire, bank version, question count and optional exact topic reference |
