# Private digital library

The local workspace offers a Digital library page at /library. It supports verified
email uploads of single-extension UTF-8 TXT and CSV documents. An optional local worker
also checks static PNG, JPEG and WebP images and extracts text from supported
PDF, DOCX, PPTX and XLSX documents. Select one or more files,
choose a folder, and follow progress by file and confirmed bytes. A retry requires the original bytes.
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
   character and non-text signature checks. Images and documents require matching headers and
   separate inspection after scanning. Plain text has no universal magic number. A separate local
   ClamAV daemon receives the assembled bytes over a Unix socket before an original is saved.
   A malformed, incomplete, oversized or unavailable scan cannot publish a file.
3. A two-minute upload lease and unique object name keep competing attempts apart.
   Only scanned bytes can become available. The service verifies the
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

## Resuming document and image uploads

Supported files larger than 32 KiB use two to eight parts. After an interruption,
return to the library, find the reservation and select **Resume with original
file** before the displayed deadline. The browser computes the whole-file
digest again and sends only the remaining bytes. A fully transferred file can
also retry scanning this way. Cancel a reservation to discard its parts.
The 24-hour deadline starts when the server reserves space. Retries leave it
unchanged. Browser storage keeps no document or transfer credential.

Each verified request carries a multiple of 32 KiB as its offset. The final
part can be shorter. A transaction checks ownership, format, size, file digest
and offset before assigning a fresh opaque name and a two-minute write lease.
Each part is stored privately as application/octet-stream under quarantine.
The API checks the object's generation, size and digest before acknowledging
the offset. Firestore stores only bounded metadata. Replaying an identical
part returns the latest offset. Different bytes at a confirmed offset fail.

Finalization locks the reservation and charges a processing attempt. The API
checks and joins the private parts, verifies the whole digest and validates
UTF-8 or the expected binary signature before scanning. An image requires
a successful decoder verdict. PDF and Office files require a valid text preview. A temporary scanner outage preserves the
parts. A rejected file is retired. Only after the verified original is stored,
temporary objects removed and the lease rechecked can the file be read.
During this handoff local physical storage can briefly use twice the reserved
size. Quota counts the logical file once. A cleanup failure blocks access
and keeps the charge. The maximum document fits in bounded API memory.
Larger media will need a separately tested streaming worker path.

## Pilot limits

| Limit | Local default |
| --- | --- |
| LIBRARY_TEXT_FORMATS | txt,csv. Select either or both for new uploads |
| LIBRARY_IMAGE_FORMATS and LIBRARY_IMAGE_SOCKET | Disabled until both are set as described in IMAGE_INSPECTION |
| LIBRARY_MAX_IMAGE_BYTES | 32,768 bytes by default. Select up to 262,144 with the updated local inspector |
| LIBRARY_DOCUMENT_FORMATS and LIBRARY_DOCUMENT_SOCKET | Disabled until both are set as described in DOCUMENT_EXTRACTION |
| LIBRARY_AUDIO_FORMATS and LIBRARY_AUDIO_SOCKET | Disabled until both are set as described in AUDIO_INSPECTION |
| LIBRARY_MAX_AUDIO_BYTES | 262,144 bytes maximum for opt-in WAV, MP3 and M4A clips |
| LIBRARY_VIDEO_FORMATS and LIBRARY_VIDEO_SOCKET | Disabled until both are set as described in MEDIA_INSPECTION |
| LIBRARY_MAX_VIDEO_BYTES | 262,144 bytes by default, up to 2 MiB |
| LIBRARY_MAX_DOCUMENT_BYTES | 262,144 bytes for supported PDF and Office files |
| LIBRARY_DAILY_SCANS | 60 processing attempts per rolling 24 hours, including retries, document previews and study extractions |
| LIBRARY_MAX_TEXT_BYTES | 262,144 bytes for TXT. CSV is capped at the smaller of this setting and 32,768 bytes |
| LIBRARY_ALLOWANCE_BYTES | 1 MiB per student, including active reservations |
| LIBRARY_DAILY_UPLOADS | 30 new reservations per rolling 24 hours |
| Other limits | 10 new reservations per hour, 5 downloads per minute, 30 metadata mutations per minute |
| Metadata | 100 files including reservations, 50 folders, eight tags per file |

The storage meter warns at 80% of configured bytes. An additional opt-in notice
appears through the study reminder check, at most once per 14 days. It contains
no filename or document text. Expired reservations with staged data stay charged until cleanup.

See [image inspection](IMAGE_INSPECTION.md) for accepted image profiles, local
setup and worker limitations. See [document extraction](DOCUMENT_EXTRACTION.md)
for the restricted PDF and Office profiles, source labels and consent checks.
See [audio inspection](AUDIO_INSPECTION.md) for private WAV and MP3 clips.
See [media inspection](MEDIA_INSPECTION.md) for M4A, MP4 and WebM clips.
[Local recognition](LOCAL_RECOGNITION.md) covers the optional English OCR
and transcript settings LIBRARY_OCR_ENABLED and LIBRARY_TRANSCRIPTION_ENABLED.
Cloud access, broad editor compatibility, larger streaming transfers and conversion are pending. External document assistance requires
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

An independent inventory pass examines up to 25 Storage entries per tick.
It considers only canonical original and quarantine names at least 24 hours
old. A private transaction must find a valid owner ledger and create receipt,
and prove the object is absent from all current references for this file.
The removal targets only the observed generation. Each attempt has a fresh
ID, so a late write cannot replace a later attempt. Unrecognized paths,
missing receipts and unreadable ledgers require investigation. A restart
begins inventory at the first page again. Reconciliation is eventual.

The timer requires a running development API. Production scheduling, large
inventory performance and complete erasure remain open. No background process
parses documents or contacts AI providers.

## Study selected text with AI

Preview an available text file or supported document, choose the study activity, first and last lines,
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
