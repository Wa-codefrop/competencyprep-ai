# Private audio clips in the local library

Students can upload short WAV and MP3 clips, resume interrupted uploads with the
original file, filter by type, preview with native browser controls, download the
original and remove it. Audio is off by default. Signing in and verifying an
email are required for uploads. Processing is restricted to the demo project.
Use only synthetic fixtures during development.

## Operator setup

Use the unprivileged Linux environment and private socket directory described in
[document extraction](DOCUMENT_EXTRACTION.md). The current worker accepts all
enabled file types on one socket. An existing supervisor needs a restart after
a code update. The native tests use zero-filled frames and no recordings.

```sh
/usr/bin/python3 -B workers/files/test_audio.py -v
mkdir -p -m 700 .local/file-worker
/usr/bin/python3 -B workers/files/inspector.py "$PWD/.local/file-worker/inspect.sock"
```

In a separate terminal at the same repository root, set both the formats and
socket before starting the API. Use wav or mp3 alone to permit only one type.
The configured limit accepts 1 through 262144 bytes per file.

```sh
export LIBRARY_AUDIO_FORMATS=wav,mp3
export LIBRARY_AUDIO_SOCKET="$PWD/.local/file-worker/inspect.sock"
export LIBRARY_MAX_AUDIO_BYTES=262144
npm run dev
```

## Accepted files

| File | Required API MIME | Limits |
| --- | --- | --- |
| WAV | audio/wav | Canonical little-endian 16-bit PCM, one or two channels, 8 through 48 kHz at the listed rates, only fmt and data chunks |
| MP3 | audio/mpeg | Consecutive MPEG-1 or MPEG-2 Layer III frames, one or two channels, fixed sample rate and channel count, 2 or more frames and at most 60 seconds |

WAV rates in Hz are 8000, 11025, 12000, 16000, 22050, 24000, 32000,
44100 and 48000. The client normalizes browser WAV aliases audio/x-wav and
audio/wave before sending the declared type. The byte ceiling limits even a
mono 8 kHz WAV clip to about 16 seconds. A 128 kbps MP3 also fits about
16 seconds. High bit rates reduce the available duration.

Export plain clips without artwork, tags, extra chunks or trailing bytes.
The MP3 reader excludes ID3, CRC-protected frames, free-format audio, MPEG-2.5
and files with common Xing, Info or VBRI headers. It checks each frame boundary,
then feeds the bounded clip to the installed decoder. Decoded sample count,
rate and channel count must agree with the frame headers. Decoder acceptance
cannot establish audio quality or suitability for every browser. See [media inspection](MEDIA_INSPECTION.md) for M4A and video.
See [local recognition](LOCAL_RECOGNITION.md) for short English speech drafts.
Lecture-length streams remain pending.

## Privacy and processing

The service checks the same private reservation, whole-file digest, size and
owner limits as for other files. A WAV or MP3 header must match the selected
type before scanning. ClamAV must accept the bytes before isolated inspection.
A fresh process runs under the limits in IMAGE_INSPECTION. Codes 8 and 9 select
WAV and MP3. Only a complete OK response permits publication. Worker refusal
retires the file. An unavailable worker leaves an unexpired upload retryable.
The inspector never sends audio back to the API or writes decoded samples.

Only the owner can retrieve a verified original. The player loads the private
download in memory without autoplay or an external URL. Closing the preview
removes the player. Removing a file also removes the preview. Previously
downloaded copies remain under the student's control. The text extraction
and study endpoints reject audio. No transcription service, AI connection or
third-party media host receives audio. Future transcription requires separate
consent, quotas and verification.
