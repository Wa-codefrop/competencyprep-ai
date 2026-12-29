// Inert, zero-filled PCM and MPEG frames. No recordings.
const wav = Buffer.alloc(48044);
wav.write('RIFF');
wav.writeUInt32LE(wav.length - 8, 4);
wav.write('WAVEfmt ', 8);
wav.writeUInt32LE(16, 16);
wav.writeUInt16LE(1, 20);
wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(8000, 24);
wav.writeUInt32LE(16000, 28);
wav.writeUInt16LE(2, 32);
wav.writeUInt16LE(16, 34);
wav.write('data', 36);
wav.writeUInt32LE(wav.length - 44, 40);
const frame = Buffer.alloc(384);
frame.writeUInt32BE(0xfffb94c0);
const mp3 = Buffer.concat(Array.from({ length: 96 }, () => frame));
export const audioSamples = [
  { code: 8, name: 'Tutorial.wav', mimeType: 'audio/wav', buffer: wav, seconds: 3 },
  { code: 9, name: 'Seminar.mp3', mimeType: 'audio/mpeg', buffer: mp3, seconds: 2.304 },
] as const;
