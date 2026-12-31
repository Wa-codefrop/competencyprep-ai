import { useEffect, useRef, useState } from 'react';
import { isLibraryVideo, mediaRangeBytes, type LibraryFile } from '@competencyprep/contracts';
import { mediaBytes } from '../lib/api';

export async function privateClip(file: LibraryFile, checkOwner: () => void) {
  const chunks: ArrayBuffer[] = [];
  for (let start = 0; start < file.bytes; start += mediaRangeBytes) {
    checkOwner();
    const end = Math.min(file.bytes, start + mediaRangeBytes) - 1;
    chunks.push(
      await mediaBytes(
        '/files/' + file.id + '/media',
        file.revision,
        start,
        end,
        file.bytes,
        file.mime,
      ),
    );
  }
  return new Blob(chunks, { type: file.mime });
}

export function MediaPreview({ file, clip }: { file: LibraryFile; clip: Blob }) {
  const video = useRef<HTMLVideoElement>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const [error, setError] = useState(false);
  const isVideo = isLibraryVideo(file.mime);
  useEffect(() => {
    const element = video.current ?? audio.current;
    if (!element) return;
    const url = URL.createObjectURL(clip);
    element.src = url;
    return () => {
      element.pause();
      element.removeAttribute('src');
      element.load();
      URL.revokeObjectURL(url);
    };
  }, [clip]);
  const controls = {
    controls: true,
    preload: 'metadata' as const,
    'aria-label': 'Preview of ' + file.name,
    onError: () => setError(true),
  };
  return (
    <figure className="library-media">
      {isVideo ? (
        <video ref={video} playsInline {...controls} />
      ) : (
        <audio ref={audio} {...controls} />
      )}
      <figcaption>
        {file.name} · Private {isVideo ? 'video' : 'audio'}. Transcription is unavailable.
      </figcaption>
      {error && (
        <p role="alert">
          This browser could not play the clip. Download the original to use a compatible player.
        </p>
      )}
    </figure>
  );
}
