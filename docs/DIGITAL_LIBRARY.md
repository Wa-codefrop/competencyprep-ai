# Private digital library

The local workspace offers a Digital library page at /library. It supports verified
email uploads of small, single-extension UTF-8 TXT and CSV documents. An optional local worker also checks static PNG, JPEG and WebP images. Select one or more files,
choose a folder, and follow progress by file. A retry requires the original bytes.
Edit details to rename, move, bookmark, tag and associate a subject, topic or owned
roadmap. Search matches names, tags, descriptions, subjects and topics. Sort by name,
size or upload date. Preview renders escaped text. Downloads preserve original bytes.

## Upload and retention

1. The client declares a name, matching MIME, size, SHA-256 digest and descriptive
   metadata. The server takes the owner from a verified identity. It checks the
   parent, roadmap and byte limits inside a Firestore transaction. A UUID and request
   digest guard repeated creates. An interrupted reservation expires after 24 hours.
2. The server accepts only a canonical base64 body within the JSON request limit.
   It checks byte count and digest. Text inputs must pass strict UTF-8, control
   character and non-text signature checks. Images require matching headers and
   separate inspection after scanning. Plain text has no universal magic number. A separate local
   ClamAV daemon receives bytes over a Unix socket before an object is created.
   A malformed, incomplete, oversized or unavailable scan cannot publish a file.
3. A two-minute upload lease and unique object name keep competing attempts apart.
   Only scanned bytes reach the private Storage emulator. The service verifies the
   returned size, type, generation and bytes, then rechecks the lease before making
   the file available. File data stays out of Firestore. The storage path uses opaque
   IDs. Direct client reads and writes remain denied.
4. Each preview or download rechecks ownership and availability. It verifies the
   saved generation, size and digest before returning bytes. No public link is
   issued. Deleting a file first prevents further reads. Usage remains charged
   until Storage confirms removal. Loading the library reconciles expired reservations
   and retries up to three outstanding deletions or expired upload leases. The local
   maintenance process also handles these tasks without waiting for the student.
5. The private library document retains metadata and counters. Separate create
   receipts contain request digests only. Deleting a folder requires it to be empty.
   Closing a preview discards the browser's rendered text. Copies downloaded by the
   student are outside library deletion.

## Pilot limits

| Limit | Local default |
| --- | --- |
| LIBRARY_TEXT_FORMATS | txt,csv. Select either or both for new uploads |
| LIBRARY_IMAGE_FORMATS and LIBRARY_IMAGE_SOCKET | Disabled until both are set as described in IMAGE_INSPECTION |
| LIBRARY_MAX_IMAGE_BYTES | 32,768 bytes, configurable downwards |
| LIBRARY_DAILY_SCANS | 60 scan attempts per rolling 24 hours, including retries |
| LIBRARY_MAX_TEXT_BYTES | 32,768 bytes, also the current hard per-file ceiling |
| LIBRARY_ALLOWANCE_BYTES | 1 MiB per student, including active reservations |
| LIBRARY_DAILY_UPLOADS | 30 new reservations per rolling 24 hours |
| Other limits | 10 new reservations per hour, 5 downloads per minute, 30 metadata mutations per minute |
| Metadata | 100 files including reservations, 50 folders, eight tags per file |

The storage meter warns at 80% of configured bytes. An additional opt-in notice
appears through the study reminder check, at most once per 14 days. It contains
no filename or document text. Expired reservations are excluded.

See [image inspection](IMAGE_INSPECTION.md) for accepted image profiles, local
setup and worker limitations. Cloud access, PDF and Office documents, audio,
video, resumable chunk transfer, conversion, OCR, transcription
and independent orphan reconciliation are pending. External document assistance requires
a separate action and explicit consent for the selected text. See M07_IMPLEMENTATION_PLAN for the remaining requirements.

## CSV handling

The extension and MIME must match at reservation, in the stored metadata and
when retrieving the object. Renaming cannot change a file's type. Removing a
format from the allowlist prevents new reservations and unfinished uploads of
that format. Students can still download or delete accepted files.

Use comma separators, LF or CRLF record endings and two to 64 columns. Each row
needs the same width. The profile accepts up to 1,000 rows with at most 4,096
UTF-16 units in a field. Quoted commas, doubled quotes, empty cells and quoted
line breaks are supported. The parser rejects formula-like prefixes including
common Unicode variants and checks alternate delimiters within a field. Simple
signed decimal numbers are allowed. Conservative checks can reject ordinary
prose. The preview renders the first 50 rows as plain cells and the original
text below them. Downloads preserve bytes. Use care opening any sheet with
external software. AI references count physical source lines, even when a
quoted field spans multiple lines.

## Expiry and recovery

Reservation, transfer and deletion transactions maintain an owner task with
only the earliest due time. The local development API checks up to ten due
accounts on startup and every minute, skipping overlapping runs. Each task
gets a five-minute claim so another process can resume after a crash. Only
the expected owner path can trigger cleanup. The normal owner transaction
rechecks the current file state before removing expired reservations, handling
expired transfer leases and retrying pending object removals. Failed cleanup
preserves the quota charge. The task disappears when no work remains. One
scan attempt is charged before contacting the daemon, including outages.
Replaying an already successful upload does not start another scan.

The timer requires a running development API. Production scheduling, orphan
inventory reconciliation and recovery of untracked late object writes remain
open. No background process parses documents or contacts AI providers.

## Study selected text with AI

Preview an available text file, choose the study activity, first and last lines,
and review what will be shared. The student can request a summary, answer, quiz,
flashcards, definitions, notes, concepts, syllabus analysis, study plan or topic
comparison. These are temporary suggestions. They do not create a graded quiz or
change a saved roadmap. A question or topic comparison needs an explicit prompt.
Changing the selection, purpose or question clears consent.

The API accepts one through sixty consecutive lines and a question up to 600
characters. Serialized excerpt and request data must fit 16,000 UTF-8 bytes.
The selected provider receives the activity, question, numbered text and study
instructions. File names, account details, tags and other lines are excluded.
The student can select an entire short document. Each request consumes a private
download and uses the existing owner and global AI budgets. Part B restrictions
and verified email requirements apply.

The service checks ownership, availability and metadata revision before reading,
before sending and after generation. The model has no tool or database permissions.
The server verifies each returned line number and exact quotation against the
selected passage. A missing match rejects the response. The file name is attached
locally. An empty list signals insufficient evidence. Matching quotations prove
where the quoted words occur. Students still need to check the interpretation.

The browser can clear the generated response. The one-time AI job retains a
digest, timestamps, usage and delivery status without caching the response text.
A consumed request ID cannot resend the same operation. After a lost connection
another request requires new consent and may incur further charges. Information
already sent is subject to the chosen provider's terms. Deleting a file cannot
recall data already transmitted. Live provider behavior remains unverified.
