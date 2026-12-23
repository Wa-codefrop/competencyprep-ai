"""Run directly on the reviewed Linux worker host. No real documents or network."""
import io
import os
from random import Random
import socket
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import patch

from PIL import Image
from inspector import handle, inspect, serve


def sample(fmt, size=(3, 2)):
    output = io.BytesIO()
    Image.new('RGB', size, (11, 55, 111)).save(output, fmt, optimize=True)
    return output.getvalue()


class Boundaries(unittest.TestCase):
    def test_isolation(self):
        self.assertEqual(inspect('probe', b''), b'ISOLATED')
        with patch('subprocess.Popen', side_effect=OSError):
            self.assertEqual(inspect('PNG', sample('PNG')), b'ERROR')

    def test_decodes_only_the_expected_type(self):
        for fmt in ('PNG', 'JPEG', 'WEBP'):
            data = sample(fmt)
            with self.subTest(fmt=fmt):
                self.assertEqual(inspect(fmt, data), b'OK')
                self.assertEqual(inspect(fmt, data[:-3]), b'REJECT')
                self.assertEqual(inspect(fmt, data + b'trailer'), b'REJECT')
                other = 'PNG' if fmt != 'PNG' else 'WEBP'
                self.assertEqual(inspect(other, data), b'REJECT')

    def test_rejects_dimensions_integrity_and_non_image_content(self):
        large = sample('PNG', (2001, 2000))
        self.assertLess(len(large), 32768)
        self.assertEqual(inspect('PNG', large), b'REJECT')
        self.assertEqual(inspect('PNG', sample('PNG', (4097, 1))), b'REJECT')
        data = bytearray(sample('PNG'))
        data[45] ^= 1
        self.assertEqual(inspect('PNG', data), b'REJECT')
        self.assertEqual(inspect('PNG', b'plain synthetic text'), b'REJECT')
        self.assertEqual(inspect('PNG', b'x' * 262145), b'REJECT')
        self.assertEqual(inspect('unknown', b''), b'REJECT')

    def test_larger_images_still_require_a_complete_decode(self):
        # Repeatable, synthetic RGB samples without personal metadata.
        image = Image.frombytes('RGB', (256, 256), Random(42).randbytes(256 * 256 * 3))
        for fmt in ('PNG', 'JPEG', 'WEBP'):
            with self.subTest(fmt=fmt):
                output = io.BytesIO()
                image.save(output, fmt, quality=90)
                data = output.getvalue()
                self.assertTrue(32768 < len(data) <= 262144)
                self.assertEqual(inspect(fmt, data), b'OK')
                self.assertEqual(inspect(fmt, data[:-1]), b'REJECT')

    def test_deadline_releases_worker(self):
        started = time.monotonic()
        self.assertEqual(inspect('PNG', b'x' * 32768, 0.001), b'ERROR')
        self.assertLess(time.monotonic() - started, 2)
        self.assertEqual(inspect('PNG', sample('PNG')), b'OK')

    def test_local_socket_protocol(self):
        for header in (b'', b'\x04\0\0\0\x05', b'\x01\0\0\0\0', b'\x01\0\x04\0\x01',
                       b'\x01\0\0\0\x01'):
            left, right = socket.socketpair()
            with left, right:
                left.sendall(header)
                left.shutdown(socket.SHUT_WR)
                with self.assertRaises(ValueError):
                    handle(right)
        left, right = socket.socketpair()
        with left, right:
            data = sample('JPEG')
            left.sendall(b'\x02' + len(data).to_bytes(4, 'big') + data)
            handle(right)
            self.assertEqual(left.recv(32), b'OK')

    def test_no_public_socket(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / 'inspect.sock'
            os.chmod(folder, 0o755)
            with self.assertRaises(ValueError):
                serve(path)
            self.assertFalse(path.exists())


if __name__ == '__main__':
    unittest.main()
