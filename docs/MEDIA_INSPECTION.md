# Private M4A, MP4 and WebM clips

The demo library accepts short clips only when the operator enables each
format and runs both ClamAV and the isolated local worker. Every clip
uses authenticated storage. Never use private recordings as test data.

## Set up the worker

Use the Linux prerequisites in [document extraction](DOCUMENT_EXTRACTION.md).
The additional build requires a C11 compiler, the three Ubuntu runtime
libraries and matching development headers in [the review](TECHNOLOGY_REVIEW.md).
Set MEDIA_INCLUDE to the directory containing the libavcodec, libavformat
and libavutil headers if using a private unpacked header tree. The build
checks the installed versions and writes a private plug-in under .local.
Restart the supervisor after changes.

```sh
sh workers/files/build_media.sh
/usr/bin/python3 -B workers/files/test_media.py -v
/usr/bin/python3 -B workers/files/inspector.py "$PWD/.local/file-worker/inspect.sock"
```

In a second terminal with the demo Firebase emulators running, select the
desired subset. Omit both socket and format settings to disable a category.

```sh
export LIBRARY_AUDIO_FORMATS=wav,mp3,m4a
export LIBRARY_AUDIO_SOCKET="$PWD/.local/file-worker/inspect.sock"
export LIBRARY_VIDEO_FORMATS=mp4,webm
export LIBRARY_VIDEO_SOCKET="$PWD/.local/file-worker/inspect.sock"
export LIBRARY_MAX_VIDEO_BYTES=2097152
export LIBRARY_ALLOWANCE_BYTES=4194304
npm run dev
```

The video limit defaults to 256 KiB. Its ceiling is 2 MiB. The overall
allowance defaults to 1 MiB and includes active reservations. Audio stays
at or below 256 KiB. The file must fit both limits.

| Extension | MIME | Profile |
| --- | --- | --- |
| m4a | audio/mp4 | One AAC-LC track |
| mp4 | video/mp4 | One H.264 track and optional AAC-LC |
| webm | video/webm | One VP8 or VP9 track and optional Opus |

Export a complete, finite, single-segment clip without chapters, cover art,
subtitles or extra streams. The restricted MP4 profile accepts a single
movie and media data box. Fragmented files and many common exports fall
outside these limits. Audio must be mono or stereo at 8–48 kHz. The decoder
caps clips at 60 seconds, 1280 × 720 pixels, 1800 video frames and 200
million decoded pixels. Decode time or memory limits can reject a shorter clip.

## Transfer and playback

The server checks the declared type, signature and size, scans the complete
upload, then requires the matching isolated decoder to accept it. The
supervisor checks the plug-in owner and mode. The single-use worker pins
library versions, forces a memory-backed demuxer, denies external opens,
checks container boundaries and drains the allowed decoders. It operates
under the existing namespace and syscall limits with 384 MiB of address
space, two CPU seconds and a five-second supervisor timeout.

Resume interrupted uploads with the same bytes. The browser requests private
ranges of up to 256 KiB. The API verifies each complete underlying block
and rechecks the file revision before delivery. The browser buffers the
whole bounded clip in memory before playing it with native controls. Closing
the preview releases its object URL. Codec support varies by browser. A
download lets the owner use another player. Previously delivered bytes
cannot be recalled. Long lecture streaming and cloud operation remain open.
