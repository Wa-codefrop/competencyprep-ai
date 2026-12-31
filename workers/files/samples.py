"""Fixed synthetic document test inputs. No filesystem or user input."""
import base64
import io
import json
import zipfile

OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
REL = 'http://schemas.openxmlformats.org/package/2006/relationships'
CONTENT = 'http://schemas.openxmlformats.org/package/2006/content-types'
MIME = 'application/vnd.openxmlformats-officedocument.'
WORD = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
PRESENT = 'http://schemas.openxmlformats.org/presentationml/2006/main'
DRAW = 'http://schemas.openxmlformats.org/drawingml/2006/main'
SHEET = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'


def links(paths):
    lines = [f'<Relationship Id="r{i}" Type="{OFFICE}/{kind}" Target="{path}"/>'
             for i, (kind, path) in enumerate(paths, 1)]
    return f'<Relationships xmlns="{REL}">' + ''.join(lines) + '</Relationships>'


def package(main, entries, fault=''):
    manifest = [f'<Types xmlns="{CONTENT}">',
                '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
                '<Default Extension="xml" ContentType="application/xml"/>']
    files = {'_rels/.rels': links([('officeDocument', main)])}
    for name, (kind, value) in entries.items():
        if kind:
            manifest.append(f'<Override PartName="/{name}" ContentType="{MIME}{kind}+xml"/>')
        files[name] = value
    files['[Content_Types].xml'] = ''.join(manifest) + '</Types>'
    if fault == 'link':
        files['_rels/.rels'] = files['_rels/.rels'].replace('Target=', 'TargetMode="External" Target=')
    if fault == 'wrongtype':
        files['[Content_Types].xml'] = files['[Content_Types].xml'].replace('main+xml', 'different+xml')
    if fault == 'doctype':
        files[main] = '<!DOCTYPE example>' + files[main]
    if fault == 'path':
        files['../unexpected.xml'] = '<x/>'
    if fault == 'extra':
        files['word/vbaProject.bin'] = 'inert'
    if fault == 'malformed':
        files[main] = files[main][:-4]
    if fault == 'ratio':
        files[main] += ' ' * 300000
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w') as archive:
        for name, data in files.items():
            archive.writestr(zipfile.ZipInfo(name), data, compress_type=zipfile.ZIP_DEFLATED)
    return buf.getvalue()


def word(fault=''):
    main = 'word/document.xml'
    title = '<w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Lesson</w:t></w:r></w:p>'
    body = title + '<w:p/><w:p><w:r><w:t>Δ and </w:t><w:t>اردو</w:t></w:r></w:p>'
    if fault == 'field':
        body = '<w:p><w:r><w:instrText>field</w:instrText></w:r></w:p>'
    if fault == 'lines':
        body = '<w:p><w:r>' + ''.join(f'<w:t>{i}</w:t><w:br/>' for i in range(2048)) + '</w:r></w:p>'
    if fault == 'large':
        body = ''.join(f'<w:p><w:r><w:t>{i:04d} Lesson notes</w:t></w:r></w:p>' for i in range(600))
    doc = f'<w:document xmlns:w="{WORD}"><w:body>{body}<w:sectPr/></w:body></w:document>'
    return package(main, {
        main: ('wordprocessingml.document.main', doc),
        'word/_rels/document.xml.rels': ('', links([('styles', 'styles.xml')])),
        'word/styles.xml': ('wordprocessingml.styles', f'<w:styles xmlns:w="{WORD}"/>'),
    }, fault)


def deck(fault=''):
    main = 'ppt/presentation.xml'
    order = [3, 2, 1] if fault != 'duplicate' else [3, 2, 3]
    ids = ''.join(f'<p:sldId id="{256+i}" r:id="r{n}"/>' for i, n in enumerate(order))
    document = (f'<p:presentation xmlns:p="{PRESENT}" xmlns:r="{OFFICE}">'
                f'<p:sldIdLst>{ids}</p:sldIdLst></p:presentation>')
    refs = [('slide', f'slides/slide{n}.xml') for n in range(1, 4)]
    files = {main: ('presentationml.presentation.main', document),
             'ppt/_rels/presentation.xml.rels': ('', links(refs))}
    for i, line in enumerate(['Third', '', 'First'], 1):
        show = 0 if fault == 'hidden' else 1
        xml = (f'<p:sld show="{show}" xmlns:p="{PRESENT}" xmlns:a="{DRAW}">'
               '<p:cSld><p:spTree><p:nvGrpSpPr/><p:grpSpPr/><p:sp><p:nvSpPr/><p:spPr/>'
               f'<p:txBody><a:bodyPr/><a:p><a:r><a:t>{line}</a:t></a:r></a:p></p:txBody>'
               '</p:sp></p:spTree></p:cSld></p:sld>')
        files[f'ppt/slides/slide{i}.xml'] = ('presentationml.slide', xml)
    return package(main, files, fault)


def sheet(fault=''):
    main = 'xl/workbook.xml'
    book = (f'<workbook xmlns="{SHEET}" xmlns:r="{OFFICE}"><sheets>'
            '<sheet name="Lesson" sheetId="1" r:id="r1"/></sheets></workbook>')
    refs = [('worksheet', 'worksheets/sheet1.xml'), ('sharedStrings', 'sharedStrings.xml')]
    formula = '<f>1+1</f>' if fault == 'formula' else ''
    table = (f'<worksheet xmlns="{SHEET}"><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c>'
             f'</row><row r="7"><c r="C7">{formula}<v>42</v></c></row></sheetData></worksheet>')
    return package(main, {
        main: ('spreadsheetml.sheet.main', book),
        'xl/_rels/workbook.xml.rels': ('', links(refs)),
        'xl/sharedStrings.xml': ('spreadsheetml.sharedStrings', f'<sst xmlns="{SHEET}"><si><t>Queues</t></si></sst>'),
        'xl/worksheets/sheet1.xml': ('spreadsheetml.worksheet', table),
    }, fault)


def pdf(lines=('Private page', 'First-in first-out. <b>Plain text</b>'), annotated=False):
    # All source content is fixed synthetic ASCII, with exact byte offsets.
    refs = ' '.join(f'{4 + 2*i} 0 R' for i in range(len(lines)))
    objects = [
        '<< /Type /Catalog /Pages 2 0 R >>',
        f'<< /Type /Pages /Count {len(lines)} /Kids [{refs}] >>',
        '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    ]
    extra = ('/Annots [<< /Type /Annot /Subtype /Text /Rect [10 10 30 30] /Contents (note) >>]'
             if annotated else '')
    for i, text in enumerate(lines):
        objects.append('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] '
                       f'/Resources << /Font << /F1 3 0 R >> >> /Contents {5 + 2*i} 0 R {extra} >>')
        body = f'BT /F1 12 Tf 60 700 Td ({text}) Tj ET\n'
        objects.append(f'<< /Length {len(body)} >>\nstream\n{body}endstream')
    return pdf_objects(objects)


def pdf_objects(objects):
    output = bytearray(b'%PDF-1.4\n')
    offsets = []
    for i, item in enumerate(objects, 1):
        offsets.append(len(output))
        output.extend(f'{i} 0 obj\n{item}\nendobj\n'.encode())
    xref = len(output)
    output.extend(f'xref\n0 {len(objects)+1}\n0000000000 65535 f \n'.encode())
    for offset in offsets:
        output.extend(f'{offset:010d} 00000 n \n'.encode())
    output.extend(f'trailer\n<< /Size {len(objects)+1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n'.encode())
    return bytes(output)


if __name__ == '__main__':
    print(json.dumps({key: base64.b64encode(build()).decode('ascii') for key, build in
                      [('pdf', pdf), ('docx', word), ('pptx', deck), ('xlsx', sheet)]}))
