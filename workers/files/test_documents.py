"""Exercise the real restricted process with generated data and no network."""
import io
import json
import socket
import unittest

import openpyxl
import samples
from inspector import handle, inspect


def units(kind, data):
    reply = inspect(kind, data)
    if not reply.startswith(b'TEXT\0'):
        raise AssertionError(f'{kind} did not produce a text preview')
    return json.loads(reply[5:])


class DocumentChecks(unittest.TestCase):
    def test_locations(self):
        for kind, data, expected in [
            ('DOCX', samples.word(), ['Lesson', '', 'Δ and اردو']),
            ('PPTX', samples.deck(), ['First', '', 'Third']),
            ('PDF', samples.pdf(['Front', '', 'Back']), ['Front', '', 'Back']),
        ]:
            with self.subTest(kind=kind):
                self.assertEqual(units(kind, data), [{'text': t} for t in expected])
        self.assertEqual(units('XLSX', samples.sheet()), [
            {'cell': 'A1', 'text': 'Queues'}, {'cell': 'C7', 'text': '42'}])

    def test_independent_sheet_writer(self):
        book = openpyxl.Workbook()
        sheet = book.active
        sheet['A1'] = 'Lesson'
        sheet['B5'] = -2.5

        def save():
            output = io.BytesIO()
            book.save(output)
            return output.getvalue()

        self.assertEqual(units('XLSX', save()), [
            {'cell': 'A1', 'text': 'Lesson'}, {'cell': 'B5', 'text': '-2.5'}])
        sheet.row_dimensions[5].hidden = True
        self.assertEqual(inspect('XLSX', save()), b'REJECT')
        sheet.row_dimensions[5].hidden = False
        sheet['D6'] = '=1+1'
        self.assertEqual(inspect('XLSX', save()), b'REJECT')

    def test_container_and_format_rejection(self):
        for fault in ('link', 'wrongtype', 'doctype', 'path', 'extra', 'malformed', 'ratio', 'lines', 'field'):
            with self.subTest(fault=fault):
                self.assertEqual(inspect('DOCX', samples.word(fault)), b'REJECT')
        data = samples.word()
        corrupt = bytearray(data)
        corrupt[60] ^= 1
        for blob in (data + b'trailer', data[:-33], bytes(corrupt), samples.sheet(), samples.deck()):
            self.assertEqual(inspect('DOCX', blob), b'REJECT')
        for fault in ('duplicate', 'hidden', 'link'):
            self.assertEqual(inspect('PPTX', samples.deck(fault)), b'REJECT')
        self.assertEqual(inspect('XLSX', samples.sheet('formula')), b'REJECT')

    def test_pdf_limits(self):
        valid = samples.pdf()
        for payload in (valid[:-10], valid + valid, valid + b'trailer', samples.pdf(['']),
                        samples.pdf(['Note'], True), samples.pdf(['Text'] * 31),
                        valid.replace(b'xref\n0 ', b'fail\n0 '),
                        valid.replace(b'/Catalog', b'/Encrypt')):
            self.assertEqual(inspect('PDF', payload), b'REJECT')
        self.assertEqual(len(units('PDF', samples.pdf(['Queues'] * 30))), 30)

    def test_protocol_timeout_and_recovery(self):
        self.assertEqual(inspect('probe', b''), b'ISOLATED')
        self.assertEqual(inspect('PDF', samples.pdf(), 0.001), b'ERROR')
        self.assertEqual(len(units('DOCX', samples.word('large'))), 600)
        left, right = socket.socketpair()
        with left, right:
            data = samples.pdf()
            left.sendall(b'\x04' + len(data).to_bytes(4, 'big') + data)
            handle(right)
            self.assertEqual(left.recv(5), b'TEXT\0')


if __name__ == '__main__':
    unittest.main()
