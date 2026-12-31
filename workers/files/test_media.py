"""Synthetic short clips. Test the real native decoder inside the sandbox."""
import base64
import json
from pathlib import Path
import unittest
from unittest.mock import patch
import zlib

import inspector
from inspector import inspect

SAMPLES = {k.upper(): zlib.decompress(base64.b64decode(v)) for k, v in
           json.loads((Path(__file__).parents[2] / 'tests/fixtures/quiet-media.json').read_text()).items()}


def padded(size):
    original = SAMPLES['WEBM']
    length = size - len(original) - 4
    return (original[:36] + (size-40).to_bytes(4) + original[40:]
            + b'\xec' + (0x200000 | length).to_bytes(3) + bytes(length))


class MediaTests(unittest.TestCase):
    def test_clips_in_isolation(self):
        self.assertEqual(inspect('probe', b''), b'ISOLATED')
        for kind, clip in SAMPLES.items():
            self.assertEqual(inspect(kind, clip), b'OK', kind)
            for other in SAMPLES:
                if other != kind:
                    self.assertEqual(inspect(other, clip), b'REJECT')

    def test_container_boundaries(self):
        for kind, clip in SAMPLES.items():
            for bad in (clip[:-1], clip + b'x', clip + clip, clip[:40], b'X' + clip[1:]):
                self.assertEqual(inspect(kind, bad), b'REJECT')
        webm = SAMPLES['WEBM']
        for bad in (webm.replace(b'webm', b'matx'), webm[:28] + b'\xff' * 12 + webm[40:]):
            self.assertEqual(inspect('WEBM', bad), b'REJECT')
        video = SAMPLES['MP4']
        for bad in (video.replace(b'moov', b'xxxx'), video.replace(b'avc1', b'hvc1'),
                    video.replace(b'mdat', b'free'), video[:48] + bytes(375) + video[423:]):
            self.assertEqual(inspect('MP4', bad), b'REJECT')

    def test_size_timeout_and_missing_plugin(self):
        for size in (262144+len(SAMPLES['WEBM'])+4, 2 << 20):
            self.assertEqual(inspect('WEBM', padded(size)), b'OK')
        self.assertEqual(inspect('WEBM', padded((2 << 20)+1)), b'REJECT')
        self.assertEqual(inspect('M4A', bytes(262145)), b'REJECT')
        self.assertEqual(inspect('WEBM', SAMPLES['WEBM'], timeout=0), b'ERROR')
        with patch.object(inspector, 'PLUGIN', Path('missing.so')):
            self.assertEqual(inspect('MP4', SAMPLES['MP4']), b'ERROR')
        self.assertEqual(inspect('MP4', SAMPLES['MP4']), b'OK')


if __name__ == '__main__':
    unittest.main()
