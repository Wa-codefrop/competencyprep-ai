# Local PDF and Office text previews

Students can upload supported documents to their private library, inspect numbered
text and decide whether to share a selected passage for study. The document stays
private during upload and preview. The browser renders escaped text. It never
embeds a PDF viewer, executes Office content or fetches external references.

## Enable on a reviewed Linux development host

These profiles are off by default. Use synthetic files and a demo project.
Follow ENVIRONMENT_SETUP for Firebase and ClamAV. Check the versions in
TECHNOLOGY_REVIEW and the sandbox requirements in IMAGE_INSPECTION. From the
repository root as an unprivileged user, test the native worker and start a
single supervisor in a dedicated terminal.

```sh
/usr/bin/python3 -B workers/files/test_inspector.py -v
/usr/bin/python3 -B workers/files/test_documents.py -v
mkdir -p -m 700 .local/file-worker
/usr/bin/python3 -B workers/files/inspector.py "$PWD/.local/file-worker/inspect.sock"
```

Before starting the API, configure these variables in another terminal at
the same root. Choose a subset of formats by removing names from the list.

```sh
export LIBRARY_DOCUMENT_FORMATS=pdf,docx,pptx,xlsx
export LIBRARY_DOCUMENT_SOCKET="$PWD/.local/file-worker/inspect.sock"
export LIBRARY_MAX_DOCUMENT_BYTES=262144
npm run dev
```

The current image and document profiles can share the same supervisor.
The API checks that the socket is canonical and private, with a mode 0700
parent and matching owner. Setting only one of the format list and socket
fails configuration. Removing both and restarting disables new uploads,
extraction and study for those formats. Original downloads and deletion
remain available to the owner. The optional size setting accepts 1 to 262144
bytes. The usual reservation, part, expiry and cleanup rules in DIGITAL_LIBRARY
apply. Uploads above 32 KiB require the matching original to resume.

## Supported subsets

| File | Text location | Local limits |
| --- | --- | --- |
| PDF | Page, starting at 1 | Versions 1.4 through 1.7 with a classic cross-reference table, through 30 pages. No incremental updates, forms, annotations or links. |
| DOCX | Paragraph, starting at 1 | Up to 1,000 direct body paragraphs with simple text runs, tabs and breaks. No tables or fields. |
| PPTX | Slide in presentation order | Up to 30 visible slides with text shapes. No speaker notes, embedded media or hidden slides. |
| XLSX | Sheet 1 and cell address | One visible sheet, up to 1,000 populated cells in A1 through Z1000. Simple unformatted numbers and single-line shared or inline strings. No formulas. |

Blank pages, paragraphs and slides retain their position. Empty documents
fail. Spreadsheet gaps preserve the original cell addresses. The worker
allows 8,192 UTF-8 bytes per unit, 2,048 lines total and a 65,536-byte
framed reply. Complex layouts, export metadata, unsupported fonts and writer
variations can lead to rejection or incomplete text. Text order can differ
from visual reading order. Review the preview before sharing. Scanned pages
can use the separate [local OCR option](LOCAL_RECOGNITION.md). No general Office compatibility, full
visibility detection or guarantee of safe originals is implied.

## Processing and consent

1. The verified owner supplies a matching extension, MIME and digest. The API
   checks the size, PDF or ZIP header, quotas and assembled bytes. ClamAV must
   accept the original before the isolated worker receives it. A refusal
   retires the upload. A temporary processing outage allows a bounded retry.
2. The supervisor receives a one-byte code (4 PDF, 5 DOCX, 6 PPTX, 7 XLSX),
   a four-byte big-endian count and the bytes. It starts one disposable
   decoder under the resource limits in IMAGE_INSPECTION. Only trusted code
   and runtime libraries are mounted. The decoder applies syscall restrictions
   before reading the input. No converter or native parser runs inside the API.
3. The Office reader checks ZIP boundaries, sizes, checksums, names, manifest
   and internal relationship targets in memory. It limits the package to 96
   entries, 512 KiB per XML part, 2 MiB expanded and an 80 to 1 ratio per part.
   Only recognized parts are accepted. DTDs, external targets, macros and
   embedded files are outside this profile. The PDF reader uses Poppler text
   extraction after checking the header and trailer. The output contains
   plain text and optional cell coordinates.
4. The API checks the worker response size, strict UTF-8, allowed fields,
   controls, ordering and counts. It constructs the location labels and
   computes a digest over the preview lines. A rejection returns 422.
   Worker unavailability or an invalid response returns 503.
5. Each preview and study request uses a download and processing attempt.
   The API reads the same verified private generation, extracts again and
   rechecks ownership, availability and revision. Preview text is transient.
   Study requires a matching preview digest, explicit consent and a valid
   selected range. The external provider receives only the chosen text,
   line numbers, activity, question and instructions. Each quotation must
   match the selected line. The API adds the verified location and filename
   locally. A matching quote alone cannot prove a correct interpretation.

See [executed checks](test-reports/M07_DOCUMENT_CHECKS.md) for the tested
fixtures. Production processing, maintenance, broader compatibility, live
provider evaluation and security review remain open.
