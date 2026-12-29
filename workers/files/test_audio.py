"""In-memory zero-filled protocol fixtures for the sandbox."""
import io
import unittest
import wave

from inspector import inspect


def pcm(frames=24000, rate=8000, channels=1, width=2):
    stream = io.BytesIO()
    with wave.open(stream, 'wb') as writer:
        writer.setparams((channels, width, rate, frames, 'NONE', ''))
        writer.writeframes(bytes(frames * channels * width))
    return stream.getvalue()


def mp3(count=96):
    return (bytes.fromhex('ff fb 94 c0') + bytes(380)) * count


class AudioTests(unittest.TestCase):
    def test_accepts_complete_frames(self):
        for data in (pcm(), pcm(44100, 44100, 2), pcm(131050)):
            self.assertEqual(inspect('WAV', data), b'OK')
        for data in (mp3(), mp3(2), (bytes.fromhex('ff f3 84 00') + bytes(188)) * 6):
            self.assertEqual(inspect('MP3', data), b'OK')

    def test_pcm_header_checks(self):
        for data in (pcm(0), pcm(131051), pcm(2, 8001), pcm(8, 8000, 3), pcm(width=1),
                     mp3(), pcm()[:-1], pcm() + bytes(4), pcm().replace(b'data', b'LIST')):
            self.assertEqual(inspect('WAV', data), b'REJECT')
        for index in (0, 4, 8, 12, 16, 20, 24, 28, 32, 34, 40):
            value = bytearray(pcm(80))
            value[index] ^= 1
            self.assertEqual(inspect('WAV', bytes(value)), b'REJECT')

    def test_mp3_frames_and_limits(self):
        for data in (pcm(), mp3(1), mp3()[:-1], mp3() + b'footer', b'ID3' + mp3(),
                     (bytes.fromhex('ff f3 14 c0') + bytes(20)) * 2501,
                     mp3(3) + mp3(3).replace(b'\xc0', b'\x00'),
                     mp3()[:20] + b'Xing' + mp3()[24:]):
            self.assertEqual(inspect('MP3', data), b'REJECT')
        for index in (0, 1, 2, 384, 769):
            data = bytearray(mp3())
            data[index] = 0
            self.assertEqual(inspect('MP3', bytes(data)), b'REJECT')
        self.assertEqual(inspect('MP3', mp3(), 0.001), b'ERROR')
        self.assertEqual(inspect('MP3', mp3()), b'OK')


if __name__ == '__main__':
    unittest.main()
