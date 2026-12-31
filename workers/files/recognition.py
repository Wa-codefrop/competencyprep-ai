"""One-use English recognizers. Initialize trusted resources before input."""
import ctypes as c
import math
import re

P, I, S, D = c.c_void_p, c.c_int, c.c_char_p, c.c_double


def bind(lib, name, result, *args):
    fn = getattr(lib, name)
    fn.restype, fn.argtypes = result, args
    return fn


def require(condition):
    if not condition:
        raise ValueError


def init_ocr():
    from pdf_text import poppler
    cairo = c.CDLL('libcairo.so.2')
    leptonica = c.CDLL('/recognition/libleptonica.so.6', mode=c.RTLD_GLOBAL)
    tess = c.CDLL('/recognition/libtesseract.so.5')
    engine = bind(tess, 'TessBaseAPICreate', P)()
    require(leptonica and engine and
            bind(tess, 'TessBaseAPIInit3', I, P, S, S)(engine, b'/recognition', b'eng') == 0)
    put = bind(tess, 'TessBaseAPISetImage', None, P, P, I, I, I, I)
    get = bind(tess, 'TessBaseAPIGetUTF8Text', S, P)
    size = bind(poppler, 'poppler_page_get_size', None, P, P, P)
    render = bind(poppler, 'poppler_page_render', None, P, P)
    surface = bind(cairo, 'cairo_image_surface_create', P, I, I, I)
    context = bind(cairo, 'cairo_create', P, P)
    color = bind(cairo, 'cairo_set_source_rgb', None, P, D, D, D)
    paint = bind(cairo, 'cairo_paint', None, P)
    scale = bind(cairo, 'cairo_scale', None, P, D, D)
    flush = bind(cairo, 'cairo_surface_flush', None, P)
    pixels = bind(cairo, 'cairo_image_surface_get_data', P, P)
    status = bind(cairo, 'cairo_status', I, P)
    finish = bind(cairo, 'cairo_destroy', None, P)
    destroy = bind(cairo, 'cairo_surface_destroy', None, P)

    def read(page):
        width, height = D(), D()
        size(page, c.byref(width), c.byref(height))
        require(1 <= width.value <= 10000 and 1 <= height.value <= 10000)
        factor = min(3, 1800 / max(width.value, height.value))
        w, h = math.ceil(width.value * factor), math.ceil(height.value * factor)
        require(1 <= w <= 1801 and 1 <= h <= 1801)
        image = surface(0, w, h)  # CAIRO_FORMAT_ARGB32, opaque white background
        ctx = context(image)
        color(ctx, 1, 1, 1)
        paint(ctx)
        scale(ctx, factor, factor)
        render(page, ctx)
        flush(image)
        data = pixels(image)
        require(status(ctx) == 0 and data)
        put(engine, data, w, h, 4, w * 4)
        result = get(engine)
        finish(ctx)
        destroy(image)
        require(result is not None)
        return result.decode('utf-8').strip()

    return read


def init_speech(kind):
    from audio_check import check_wave, init_mp3
    from media_check import iso_boxes, webm_elements
    code = {'WAV': 8, 'MP3': 9, 'M4A': 10, 'MP4': 11, 'WEBM': 12}[kind]
    validate = {8: check_wave, 10: iso_boxes, 11: iso_boxes, 12: webm_elements}.get(code)
    if code == 9:
        validate = init_mp3()
    media = c.CDLL('/media.so')
    require(media.media_ready() == 1)
    convert = bind(media, 'speech_samples', I, S, I, I, P, I)
    ps = c.CDLL('/recognition/libpocketsphinx.so.5')
    config = bind(ps, 'ps_config_init', P, P)(None)
    require(config)
    setting = bind(ps, 'ps_config_set_str', P, P, S, S)
    for key, value in ((b'hmm', b'/recognition/en-us'), (b'lm', b'/recognition/en-us.lm.bin'),
                       (b'dict', b'/recognition/cmudict-en-us.dict'), (b'loglevel', b'ERROR')):
        require(setting(config, key, value))
    require(bind(ps, 'ps_config_set_int', P, P, S, c.c_long)(config, b'frate', 100))
    decoder = bind(ps, 'ps_init', P, P)(config)
    require(decoder)
    start = bind(ps, 'ps_start_utt', I, P)
    process = bind(ps, 'ps_process_raw', I, P, P, c.c_size_t, I, I)
    finish = bind(ps, 'ps_end_utt', I, P)
    first = bind(ps, 'ps_seg_iter', P, P)
    word = bind(ps, 'ps_seg_word', S, P)
    frames = bind(ps, 'ps_seg_frames', None, P, P, P)
    advance = bind(ps, 'ps_seg_next', P, P)

    def transcribe(data):
        validate(data)
        samples = (c.c_int16 * (15 * 16000))()
        count = convert(data, len(data), code, samples, len(samples))
        require(8000 <= count <= len(samples))
        require(any(abs(samples[i]) > 64 for i in range(count)))
        require(start(decoder) == 0 and process(decoder, samples, count, 0, 1) >= 0)
        require(finish(decoder) == 0)
        segment = first(decoder)
        lines = []
        while segment:
            text = word(segment).decode('utf-8')
            begin, end = I(), I()
            frames(segment, c.byref(begin), c.byref(end))
            segment = advance(segment)
            if not text or text[0] in '<[+':
                continue
            text = re.sub(r'\([0-9]+\)$', '', text)
            a, b = begin.value * 10, min(count // 16, (end.value + 1) * 10)
            require(0 <= a < b <= 15000 and (not lines or a >= lines[-1]['endMs']))
            if (lines and b - lines[-1]['startMs'] <= 5000
                    and a - lines[-1]['endMs'] < 600 and lines[-1]['text'].count(' ') < 9):
                lines[-1]['text'] += ' ' + text
                lines[-1]['endMs'] = b
            else:
                lines.append({'text': text, 'startMs': a, 'endMs': b})
        require(lines)
        return lines

    return transcribe
