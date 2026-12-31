"""Synthetic recognition checks, run only with the reviewed local assets."""
import ctypes as c
import io
import json
import wave
import sys
import unittest
import zlib
from PIL import Image, ImageDraw, ImageFont

from inspector import inspect
from samples import pdf, pdf_objects


def scan():
    # An inline image with no searchable PDF text.
    image = Image.new('L', (800, 130), 255)
    font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 44)
    ImageDraw.Draw(image).text((32, 30), 'Queue stores data in order', fill=0, font=font)
    encoded = zlib.compress(image.tobytes()).hex()
    body = ('q 400 0 0 65 0 0 cm BI /W 800 /H 130 /BPC 8 /CS /G '
            '/F [/AHx /Fl] ID\n' + encoded + '>\nEI Q\n')
    return pdf_objects([
        '<< /Type /Catalog /Pages 2 0 R >>',
        '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
        '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 65] /Resources << >> /Contents 4 0 R >>',
        f'<< /Length {len(body)} >>\nstream\n{body}endstream',
    ])


def synthetic_speech():
    """Fixed spoken numbers, synthesized in memory for this test only."""
    lib = c.CDLL('libespeak-ng.so.1')
    rate = lib.espeak_Initialize(2, 0, None, 0)
    parts = []

    @c.CFUNCTYPE(c.c_int, c.c_void_p, c.c_int, c.c_void_p)
    def gather(ptr, n, event):
        if ptr and n:
            parts.append(c.string_at(ptr, 2*n))
        return 0

    lib.espeak_SetSynthCallback(gather)
    lib.espeak_SetVoiceByName(b'en-us')
    s = b'one two three four five six seven eight nine ten'
    if lib.espeak_Synth(s, len(s)+1, 0, 1, 0, 1, None, None):
        raise RuntimeError
    output = io.BytesIO()
    with wave.open(output, 'wb') as w:
        w.setparams((1, 2, rate, 0, 'NONE', ''))
        w.writeframes(b''.join(parts))
    return output.getvalue()


class Recognition(unittest.TestCase):
    def test_speech_and_silence(self):
        sample = synthetic_speech()
        self.assertEqual(inspect('WAV', sample), b'OK')
        result = inspect('TRANSCRIBE_WAV', sample)
        self.assertTrue(result.startswith(b'TEXT\0'), result[:6])
        units = json.loads(result[5:])
        self.assertTrue(units)
        end = 0
        for row in units:
            self.assertTrue(row['text'].strip())
            self.assertTrue(end <= row['startMs'] < row['endMs'] <= 3000)
            end = row['endMs']
        quiet = sample[:44] + bytes(len(sample) - 44)
        self.assertEqual(inspect('TRANSCRIBE_WAV', quiet), b'REJECT')
        self.assertEqual(inspect('TRANSCRIBE_WAV', sample[:-1]), b'REJECT')

    def test_scanned_page(self):
        data = scan()
        self.assertEqual(inspect('PDF', data), b'REJECT')
        self.assertEqual(inspect('CHECK_PDF', data), b'OK')
        self.assertEqual(inspect('OCR', data), b'TEXT\0[{"text":"Queue stores data in order"}]')

    def test_keep_locations_and_checks(self):
        data = pdf(('', 'A stack'))
        self.assertEqual(inspect('OCR', data), inspect('PDF', data))
        for mode in ('CHECK_PDF', 'OCR'):
            for invalid in (pdf(('',)), pdf(annotated=True), b'%PDF-1.4'):
                self.assertEqual(inspect(mode, invalid), b'REJECT')


if __name__ == '__main__':
    if sys.argv[1:] == ['--spoken-numbers']:
        sys.stdout.buffer.write(synthetic_speech())
    else:
        unittest.main()
