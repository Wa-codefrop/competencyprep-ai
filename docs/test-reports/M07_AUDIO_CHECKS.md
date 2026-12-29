# Short audio in the private library

The local WAV and MP3 profiles in [audio inspection](../AUDIO_INSPECTION.md)
reuse the existing owner-scoped part protocol, expiry, scanning and quotas.
No new package, external provider, deployment or production data was used.

All 70 focused library tests passed. Library coverage was 95.62% of branches
and 97.89% of lines. The emulator cases covered disabled formats, mismatched
types, file size, scan order, retry after outage, rejection, owner isolation,
denial of text analysis, byte-identical recovery and deletion including parts.

Three audio, five document and seven image test groups passed on the local
restricted Linux worker. The new cases use zero-filled frames, malformed
containers, size and duration boundaries and timeout recovery. They include
mono and stereo, multiple rates, incomplete frames and unsupported metadata.

The audio Chromium case passed with real ClamAV and the native worker. It
interrupted a WAV upload at 32 KiB, reloaded, resumed from the confirmed
offset, checked the private WAV and MP3 players and durations, verified
no autoplay or AI control, checked mobile width, downloaded identical bytes
and removed both clips. No recording or generated music is included.
This does not establish subjective audio quality or wider codec support.
M4A, long recordings, streaming, video and transcription remain open.

All seven library Chromium journeys also passed with fixed QA sockets. Type
checks, lint, formatting, artifact and foundation controls and secret scan passed.

Audio commit 15e3d5cc1075488f9609a977c99f53b8244f74c6 matched remote tree
e09918dc33072c72990380ea95b229b8c57567d2 on draft PR20. Push run 52599259237
and PR run 52599268341 passed. The latter recorded 803 backend cases including
450 unit cases, 30 Chromium journeys and 17 calibration-tool checks.
