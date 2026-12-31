# Local static image inspection

Images are opt-in for the local demo environment. Direct Firestore and Storage
rules stay closed. The student selects files after signing in and verifying
email. The API checks a single filename extension, matching MIME and signature,
declared size, owner quota, digest, upload lease and scan allowance. It sends
the bytes to ClamAV first. Only then can a private inspector examine one image.
The API never loads a native image codec. No provider receives image bytes.

| Extension | MIME | Local profile |
| --- | --- | --- |
| .png | image/png | Single-frame PNG with checked chunk boundaries and checksums. The profile excludes text chunks, animation and unrecognized chunks. |
| .jpg or .jpeg | image/jpeg | JPEG with an initial marker and a final end marker. The first end marker must terminate the file. |
| .webp | image/webp | A single VP8 or VP8L chunk with matching container length. Extended and animated WebP are excluded. |

The default limit is 32 KiB. An operator may increase it to 256 KiB. The
dimension limits remain four million pixels and 4,096 pixels in either
dimension. The decoder checks the specified format, verifies the file and
loads one frame. A private download preserves the exact original, including
any accepted metadata. This check does not strip location or camera data.
Previews use only authenticated bytes with an enumerated image type. There
is no public URL or shared thumbnail. The study endpoint rejects images before
retrieval. A missing inspector, malformed verdict or timeout prevents publication.
Above 32 KiB, verified parts remain in private quarantine until the API
confirms the whole digest and signature, scanner decision and worker verdict.
A retry after a temporary outage reuses the existing parts. The worker sees
only the bounded assembled image. Preview, download and external study
cannot access an incomplete upload. See DIGITAL_LIBRARY for retention.

## Running the optional worker

Use only synthetic files. The tested runtime is listed in TECHNOLOGY_REVIEW.
The supervisor needs an unprivileged Linux account, working user and network
namespaces and the installed system tools. On the reviewed host, run from
the repository root in a dedicated terminal.

```sh
/usr/bin/python3 -B workers/files/test_inspector.py -v
mkdir -p -m 700 .local/image-worker
/usr/bin/python3 -B workers/files/inspector.py "$PWD/.local/image-worker/inspect.sock"
```

Set LIBRARY_IMAGE_FORMATS=png,jpeg,webp and LIBRARY_IMAGE_SOCKET to that absolute
socket path in the API environment. LIBRARY_MAX_IMAGE_BYTES accepts 1 through
262144. Use the matching worker version before increasing the default.
An older worker refuses requests above its original 32 KiB ceiling. A subset of the three format names is valid. Restart the local API after
changing settings. Omitting both the format list and socket keeps images disabled.
The API and worker must share an OS account. Only the owner may access the
socket or its directory. Stop the supervisor with SIGTERM or Ctrl+C. A stale
socket after a crash should be investigated before restarting. Never substitute
a public listener or disable platform isolation to get the worker running.

## Worker boundary and limitations

The supervisor reads a one-byte type and four-byte big-endian byte count
followed by the exact payload. No filename, user ID, provider credential or
shell expression enters the protocol. It processes one request at a time.
A bounded queue and a two-second input deadline limit waiting. Each image
gets a new process with a five-second supervisor deadline. The API allows
seven seconds for the worker response. Worker failure never falls back to
an in-process decoder.

Bubblewrap creates new namespaces and drops capabilities. Only read-only system
runtime paths and the trusted decoder scripts are mounted. The application
directory, user home, credentials and daemon sockets are absent. There is a
private 1 MiB temporary mount. Before reading any image, the decoder applies
resource limits and a syscall allowlist. It checks that opening even its own
script and creating Internet or Unix sockets fail. No new process, executable,
filesystem path or network connection is needed during decoding. The address
space ceiling is 192 MiB and the CPU ceiling is two seconds. Replies contain
only a fixed verdict. No image content, exception detail or identity is logged.

These controls and synthetic cases cover a narrow local image profile. They
do not certify arbitrary inputs, production multi-tenancy, scanner freshness,
cloud configuration, OS updates or metadata erasure. Client image rendering
and native codecs still require maintenance. A deployment needs independent
security and operations review. The same supervisor can handle separate PDF and Office requests as described
in DOCUMENT_EXTRACTION. Media processing is pending.
