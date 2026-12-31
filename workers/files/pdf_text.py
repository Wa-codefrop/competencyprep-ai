"""Text extraction with the installed Poppler GLib ABI in a disposable process."""
import ctypes
import re

pointer = ctypes.c_void_p
integer = ctypes.c_int


def bind(library, name, result, *args):
    call = getattr(library, name)
    call.restype = result
    call.argtypes = list(args)
    return call


# Resolve native symbols before the worker denies all filesystem opens.
glib = ctypes.CDLL('libglib-2.0.so.0')
poppler = ctypes.CDLL('libpoppler-glib.so.8')
if bind(poppler, 'poppler_get_version', ctypes.c_char_p)() != b'26.01.0':
    raise RuntimeError
make_bytes = bind(glib, 'g_bytes_new', pointer, ctypes.c_char_p, ctypes.c_size_t)
read_pdf = bind(poppler, 'poppler_document_new_from_bytes', pointer, pointer, ctypes.c_char_p, pointer)
page_count = bind(poppler, 'poppler_document_get_n_pages', integer, pointer)
get_page = bind(poppler, 'poppler_document_get_page', pointer, pointer, integer)
annotations = bind(poppler, 'poppler_page_get_annot_mapping', pointer, pointer)
links = bind(poppler, 'poppler_page_get_link_mapping', pointer, pointer)
forms = bind(poppler, 'poppler_page_get_form_field_mapping', pointer, pointer)
attachments = bind(poppler, 'poppler_document_has_attachments', integer, pointer)
scripts = bind(poppler, 'poppler_document_has_javascript', integer, pointer)
get_text = bind(poppler, 'poppler_page_get_text', ctypes.c_char_p, pointer)


images = bind(poppler, 'poppler_page_get_image_mapping', pointer, pointer)


def extract(kind, source, ocr=None, validate_scan=False):
    if kind != 'PDF' or not re.match(br'^%PDF-1\.[4-7]\r?\n', source):
        raise ValueError
    # Strict local profile. Neither incremental updates nor interactive content
    # are in scope. Native text is used only after structural checks.
    trailer = re.search(br'startxref\s+([0-9]{1,6})\s+%%EOF\s*\Z', source)
    if not trailer or source.count(b'%%EOF') != 1:
        raise ValueError
    # Require a classic cross-reference table at the declared offset.
    if not re.match(br'xref\s', source[int(trailer[1]):]):
        raise ValueError
    if re.search(br'/(?:Encrypt|OpenAction|AA|JS|JavaScript|Launch|EmbeddedFile|RichMedia|XFA|AcroForm)\b', source):
        raise ValueError
    raw = make_bytes(source, len(source))
    document = read_pdf(raw, None, None)
    if not document or attachments(document) or scripts(document):
        raise ValueError
    total = page_count(document)
    if not 1 <= total <= 30:
        raise ValueError
    pages = []
    scans = 0
    for i in range(total):
        page = get_page(document, i)
        if not page or annotations(page) or links(page) or forms(page):
            raise ValueError
        text = get_text(page)
        if text is None or len(text) > 8192:
            raise ValueError
        value = text.decode('utf-8')
        if (ocr or validate_scan) and not value.strip() and images(page):
            scans += 1
            if scans > 3:
                raise ValueError
            if ocr:
                value = ocr(page)
        pages.append({'text': value})
    if validate_scan and not scans and not any(page['text'].strip() for page in pages):
        raise ValueError
    return pages
