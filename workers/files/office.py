"""Read bounded, text-only Office packages in the one-job sandbox. No files extracted."""
import binascii
import codecs
import io
import posixpath
import re
import struct
import zipfile
import zlib

import defusedxml
from defusedxml import ElementTree

if defusedxml.__version__ != '0.7.1':
    raise RuntimeError
for encoding in ('cp437', 'utf-8-sig', 'utf-8', 'ascii'):
    codecs.lookup(encoding)

CT = '{http://schemas.openxmlformats.org/package/2006/content-types}'
REL = '{http://schemas.openxmlformats.org/package/2006/relationships}'
R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
RID = '{' + R + '}id'
W = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
P = '{http://schemas.openxmlformats.org/presentationml/2006/main}'
A = '{http://schemas.openxmlformats.org/drawingml/2006/main}'
X = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
PREFIX = 'application/vnd.openxmlformats-officedocument.'
MAIN = {
    'DOCX': ('word/document.xml', 'wordprocessingml.document.main'),
    'PPTX': ('ppt/presentation.xml', 'presentationml.presentation.main'),
    'XLSX': ('xl/workbook.xml', 'spreadsheetml.sheet.main'),
}
COMMON = {
    'docProps/core.xml': ('metadata/core-properties', 'application/vnd.openxmlformats-package.core-properties+xml'),
    'docProps/app.xml': ('extended-properties', PREFIX + 'extended-properties+xml'),
}
SIMPLE = {
    'word/styles.xml': ('styles', 'wordprocessingml.styles'),
    'word/settings.xml': ('settings', 'wordprocessingml.settings'),
    'word/fontTable.xml': ('fontTable', 'wordprocessingml.fontTable'),
    'word/webSettings.xml': ('webSettings', 'wordprocessingml.webSettings'),
    'word/numbering.xml': ('numbering', 'wordprocessingml.numbering'),
    'xl/styles.xml': ('styles', 'spreadsheetml.styles'),
    'xl/sharedStrings.xml': ('sharedStrings', 'spreadsheetml.sharedStrings'),
    'xl/worksheets/sheet1.xml': ('worksheet', 'spreadsheetml.worksheet'),
    'ppt/presProps.xml': ('presProps', 'presentationml.presProps'),
    'ppt/viewProps.xml': ('viewProps', 'presentationml.viewProps'),
    'ppt/tableStyles.xml': ('tableStyles', 'presentationml.tableStyles'),
}


def check(value):
    if not value:
        raise ValueError


def describe(kind, name):
    main, content = MAIN[kind]
    if name == main:
        return 'officeDocument', PREFIX + content + '+xml'
    if name in COMMON:
        return COMMON[name]
    folder = main.split('/')[0]
    check(name.startswith(folder + '/'))
    if name in SIMPLE:
        rel, value = SIMPLE[name]
        return rel, PREFIX + value + '+xml'
    if re.fullmatch(r'\w+/theme/theme[1-9][0-9]?\.xml', name):
        return 'theme', PREFIX + 'theme+xml'
    match = re.fullmatch(r'ppt/(slide|slideMaster|slideLayout)s/\1[1-9][0-9]?\.xml', name)
    check(match)
    return match[1], PREFIX + 'presentationml.' + match[1] + '+xml'


def parse_xml(raw):
    text = raw.decode('utf-8-sig')
    check('<!' not in text and '<?' not in text.lstrip().removeprefix('<?xml'))
    root = ElementTree.fromstring(text, forbid_dtd=True, forbid_entities=True, forbid_external=True)
    stack = [(root, 1)]
    count = 0
    while stack:
        element, depth = stack.pop()
        count += 1
        check(depth <= 40 and count <= 12000 and len(element.attrib) <= 64)
        local = element.tag.rsplit('}', 1)[-1]
        check(local not in {'object', 'oleObject', 'embeddedFont', 'control', 'externalReference',
                            'altChunk', 'instrText', 'fldSimple', 'fldChar', 'hyperlink', 'hlinkClick',
                            'hlinkHover', 'action', 'videoFile', 'audioFile', 'blip', 'f', 'formula',
                            'definedName', 'script', 'vanish', 'webHidden', 'del', 'moveFrom'})
        check(all(key.rsplit('}', 1)[-1] not in ('TargetMode', 'action', 'href', 'src')
                  for key in element.attrib))
        stack.extend((child, depth + 1) for child in element)
    return root


def unpack(data):
    check(data.startswith(b'PK\x03\x04') and data[-22:-18] == b'PK\x05\x06')
    disk, first, disk_count, n, size, start, comment = struct.unpack_from('<4H2IH', data, len(data)-18)
    check(disk == first == comment == 0 and disk_count == n and 3 <= n <= 96)
    check(start + size == len(data) - 22)
    parts = {}
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        entries = archive.infolist()
        check(len(entries) == n and sum(46 + len(e.orig_filename) for e in entries) == size)
        at = total = 0
        for entry in sorted(entries, key=lambda e: e.header_offset):
            name = entry.orig_filename
            check(name == entry.filename and name not in parts and len(name) <= 120)
            check(name == '[Content_Types].xml' or re.fullmatch(r'[a-zA-Z0-9_/]+(?:\.xml)?\.rels|[a-zA-Z0-9_/]+\.xml', name))
            check(entry.header_offset == at and not entry.extra and not entry.comment)
            check(entry.compress_type in (0, 8) and entry.flag_bits in (0, 2048))
            check((entry.external_attr >> 16) & 0o170000 in (0, 0o100000))
            check(0 < entry.file_size <= 512 * 1024 and entry.file_size <= 80 * entry.compress_size)
            total += entry.file_size
            check(total <= 2 * 1024 * 1024)
            fields = struct.unpack_from('<4s5H3I2H', data, at)
            sig, _, flags, method, _, _, crc, compressed, expanded, length, extra = fields
            check(sig == b'PK\x03\x04' and not extra and (flags, method) == (entry.flag_bits, entry.compress_type))
            check((crc, compressed, expanded) == (entry.CRC, entry.compress_size, entry.file_size))
            at += 30
            check(data[at:at+length] == name.encode('ascii'))
            at += length
            raw = data[at:at+compressed]
            at += compressed
            if method == 8:
                decoder = zlib.decompressobj(-15)
                raw = decoder.decompress(raw, expanded + 1)
                check(decoder.eof and not decoder.unused_data and not decoder.unconsumed_tail)
            check(len(raw) == expanded and binascii.crc32(raw) == crc)
            parts[name] = parse_xml(raw)
        check(at == start)
    return parts


def relationships(kind, parts):
    main = MAIN[kind][0]
    names = {n for n in parts if n != '[Content_Types].xml' and not n.endswith('.rels')}
    profiles = {n: describe(kind, n) for n in names}
    types = parts['[Content_Types].xml']
    check(types.tag == CT + 'Types')
    declared = set()
    defaults = {}
    for child in types:
        check(not len(child))
        if child.tag == CT + 'Default':
            extension = child.attrib['Extension']
            check(extension in ('xml', 'rels') and extension not in defaults)
            defaults[extension] = child.attrib['ContentType']
        else:
            check(child.tag == CT + 'Override')
            name = child.attrib['PartName']
            check(name.startswith('/') and name[1:] not in declared)
            check(child.attrib['ContentType'] == profiles[name[1:]][1])
            declared.add(name[1:])
    check(defaults == {'xml': 'application/xml', 'rels': 'application/vnd.openxmlformats-package.relationships+xml'})
    check(declared == names)
    edges = {}
    for path, root in parts.items():
        if not path.endswith('.rels'):
            continue
        source = ''
        if path != '_rels/.rels':
            parent, base = path.split('/_rels/')
            source = parent + '/' + base.removesuffix('.rels')
            check(source in names)
        check(source not in edges and root.tag == REL + 'Relationships')
        links = edges[source] = {}
        for node in root:
            check(node.tag == REL + 'Relationship' and not len(node))
            check(set(node.attrib) == {'Id', 'Type', 'Target'})
            key, target = node.attrib['Id'], node.attrib['Target']
            check(key and key not in links and re.fullmatch(r'[a-zA-Z0-9_./]+', target))
            resolved = posixpath.normpath(posixpath.join(posixpath.dirname(source), target))
            if resolved.startswith('/'):
                check(target == resolved)
                resolved = resolved[1:]
            relation = profiles[resolved][0]
            prefix = REL[1:-1] if relation == 'metadata/core-properties' else R
            check(node.attrib['Type'] == prefix + '/' + relation)
            check((source == '') == (resolved == main or resolved in COMMON))
            links[key] = resolved
    check(list(edges[''].values()).count(main) == 1)
    reached = set()
    pending = ['']
    while pending:
        source = pending.pop()
        if source not in reached:
            reached.add(source)
            pending.extend(edges.get(source, {}).values())
    check(reached == names | {''})
    return edges.get(main, {})


def paragraphs(parts):
    root = parts['word/document.xml']
    check(root.tag == W + 'document' and len(root) == 1 and root[0].tag == W + 'body')
    result = []
    for node in root[0]:
        if node.tag == W + 'sectPr':
            continue
        check(node.tag == W + 'p')
        pieces = []
        for run in node:
            if run.tag in {W + 'pPr', W + 'bookmarkStart', W + 'bookmarkEnd', W + 'proofErr'}:
                continue
            check(run.tag == W + 'r')
            for child in run:
                if child.tag == W + 'rPr':
                    continue
                check(child.tag in {W + 't', W + 'tab', W + 'br', W + 'cr'} and not len(child))
                value = child.text or ''
                check('\n' not in value and '\r' not in value)
                pieces.append(value if child.tag == W+'t' else '\t' if child.tag == W+'tab' else '\n')
        result.append({'text': ''.join(pieces)})
    return result


def slides(parts, links):
    deck = parts['ppt/presentation.xml']
    order = deck.find(P + 'sldIdLst')
    check(deck.tag == P + 'presentation' and order is not None and 1 <= len(order) <= 30)
    actual = {n for n in parts if re.fullmatch(r'ppt/slides/slide\d+\.xml', n)}
    seen = set()
    result = []
    for entry in order:
        number = entry.attrib['id']
        check(entry.tag == P + 'sldId' and number not in seen)
        seen.add(number)
        name = links[entry.attrib[RID]]
        actual.remove(name)
        slide = parts[name]
        check(slide.tag == P + 'sld' and slide.get('show', '1') in ('1', 'true'))
        tree = slide.find(P + 'cSld/' + P + 'spTree')
        check(tree is not None)
        lines = []
        for shape in tree:
            if shape.tag in (P + 'nvGrpSpPr', P + 'grpSpPr'):
                continue
            check(shape.tag == P + 'sp')
            for tag in shape.iter():
                check(tag.get('hidden', '0') in ('0', 'false'))
            body = shape.find(P + 'txBody')
            if body is None:
                continue
            for paragraph in body.findall(A + 'p'):
                line = []
                for run in paragraph:
                    if run.tag in (A+'pPr', A+'endParaRPr'):
                        continue
                    if run.tag == A+'br':
                        line.append('\n')
                        continue
                    check(run.tag == A+'r' and len(run.findall(A+'t')) == 1)
                    line.append(run.findtext(A+'t'))
                lines.append(''.join(line))
        result.append({'text': '\n'.join(lines)})
    check(not actual)
    return result


def cells(parts, links):
    book = parts['xl/workbook.xml']
    sheets = book.find(X+'sheets')
    check(book.tag == X+'workbook' and len(sheets) == 1)
    check(sheets[0].tag == X+'sheet' and sheets[0].get('state', 'visible') == 'visible')
    check(links[sheets[0].attrib[RID]] == 'xl/worksheets/sheet1.xml')
    sheet = parts['xl/worksheets/sheet1.xml']
    check(sheet.tag == X+'worksheet')
    check(all(e.get('hidden', '0') in ('0', 'false') for e in sheet.iter()))
    strings = []
    if 'xl/sharedStrings.xml' in parts:
        table = parts['xl/sharedStrings.xml']
        check(table.tag == X+'sst')
        for item in table:
            check(item.tag == X+'si' and len(item) == 1 and item[0].tag == X+'t')
            strings.append(item[0].text or '')
    result = []
    previous = 0
    for row in sheet.find(X+'sheetData'):
        number = int(row.attrib['r'])
        check(row.tag == X+'row' and previous < number <= 1000)
        previous = number
        column = 0
        for cell in row:
            address = cell.attrib['r']
            match = re.fullmatch(r'([A-Z])([1-9][0-9]{0,3})', address)
            check(match and int(match[2]) == number and ord(match[1]) > column)
            column = ord(match[1])
            check(cell.tag == X+'c' and cell.get('s', '0') == '0' and len(cell) == 1)
            kind = cell.get('t', 'n')
            if kind == 'inlineStr':
                check(cell[0].tag == X+'is' and len(cell[0]) == 1 and cell[0][0].tag == X+'t')
                value = cell[0][0].text
            else:
                check(cell[0].tag == X+'v')
                value = cell[0].text
                if kind == 's':
                    check(value.isdecimal())
                    value = strings[int(value)]
                else:
                    check(kind == 'n' and re.fullmatch(r'-?[0-9]{1,12}(?:\.[0-9]{1,12})?', value))
            if kind != 'n':
                check(value.strip() and value.lstrip()[0] not in '=+-@')
            check(len(value) <= 1024 and not re.search(r'[\r\n]', value))
            result.append({'cell': address, 'text': value})
    return result


def extract(kind, data):
    parts = unpack(data)
    links = relationships(kind, parts)
    if kind == 'DOCX':
        return paragraphs(parts)
    if kind == 'PPTX':
        return slides(parts, links)
    return cells(parts, links)
