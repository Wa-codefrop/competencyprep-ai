# Read scans and transcribe short clips

English recognition is optional and off by default. It runs on the local
library worker with no provider key. A draft can omit words or change
their meaning. Verify it against the original before studying from it or
sending text to an external service.

## Student steps

1. In Digital library upload a supported PDF, audio or video file. Wait
   for the upload to finish. Ordinary playback and text previews never
   start recognition.
2. Choose **Read scanned pages** or **Transcribe speech** on the file.
   Review the limits and agree to one local operation. Select **Read with
   OCR** or **Create draft transcript**. A request consumes one private
   download and one processing attempt, including when no text is found.
3. Review the numbered lines. PDF page numbers include blank pages. Speech
   offsets are approximate start and end times from the decoded audio.
   Close the preview or reload to discard the draft.
4. Optionally choose **Study selected lines with AI** and select a passage.
   Confirm review and another local recognition pass. Separately authorize
   the external request. Only the numbered excerpt, activity and question
   go into the provider request. A changed draft blocks sharing. A summary
   of a video covers the selected speech only. Visual information is omitted.

## Limits

- Use [restricted PDF files](DOCUMENT_EXTRACTION.md) with up to three
  image-only pages. The worker preserves existing text and renders only
  pages with images and no readable embedded text. Small type, handwriting,
  mixed layouts, hidden text and non-English text can produce poor results.
- Use [audio](AUDIO_INSPECTION.md) or [video](MEDIA_INSPECTION.md) with
  one continuous audio stream starting near zero. The supported audio
  duration for recognition is 0.5 to 15 seconds. The worker resamples to
  16 kHz mono. It rejects silence, absent audio and timing discontinuities.
  Some files within these bounds can exhaust a resource budget or contain
  no recognizable words. Background noise can create false words.
- The fixed English language model made mistakes even on synthetic
  spoken numbers. These experimental drafts are unsuitable for grading
  or verbatim records. Check both words and offsets.

## Operator setup for the demo

Use the existing demo emulators, scanner, private socket and unprivileged
Linux worker requirements. The additional local packages and terms are in
[the technology review](TECHNOLOGY_REVIEW.md). Use the matching amd64
Ubuntu builds of libtesseract5, libleptonica6, tesseract-ocr-eng,
libpocketsphinx5 and pocketsphinx-en-us. The media build also needs
libswresample-dev. The synthetic speech test requires libespeak-ng1
and its English voice. The scan test uses DejaVu Sans.

Prepare the reviewed files once before starting the worker. The preparation
script accepts an unpacked usr directory in place of /usr. It checks each
file's digest and refuses to replace existing models. Rebuild the native
plug-in with the matching development headers for speech.

```sh
/usr/bin/python3 -B workers/files/prepare_recognition.py /usr
sh workers/files/build_media.sh
/usr/bin/python3 -B workers/files/test_recognition.py -v
/usr/bin/python3 -B workers/files/inspector.py "$PWD/.local/file-worker/inspect.sock"
```

In a separate terminal enable the desired categories. OCR requires the PDF
profile. Transcription requires an audio or video profile.

```sh
export LIBRARY_DOCUMENT_FORMATS=pdf,docx,pptx,xlsx
export LIBRARY_DOCUMENT_SOCKET="$PWD/.local/file-worker/inspect.sock"
export LIBRARY_OCR_ENABLED=true
export LIBRARY_AUDIO_FORMATS=wav,mp3,m4a
export LIBRARY_AUDIO_SOCKET="$PWD/.local/file-worker/inspect.sock"
export LIBRARY_VIDEO_FORMATS=mp4,webm
export LIBRARY_VIDEO_SOCKET="$PWD/.local/file-worker/inspect.sock"
export LIBRARY_TRANSCRIPTION_ENABLED=true
npm run dev
```

The demo does not retain transcripts or page images in the database.
Normal usage counters and AI job receipts still apply. See
[recognition checks](test-reports/M07_RECOGNITION_CHECKS.md) for evidence.
