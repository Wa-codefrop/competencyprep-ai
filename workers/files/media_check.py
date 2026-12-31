"""Bound container structure first. Native code handles actual stream decoding."""
import ctypes
import struct


def require(valid):
    if not valid:
        raise ValueError


def iso_boxes(data):
    offset = 0
    seen = set()
    count = 0
    while offset < len(data):
        size, name = struct.unpack_from('>I4s', data, offset)
        require(8 <= size <= len(data) - offset)
        require(count < 8 and name in (b'ftyp', b'mdat', b'moov', b'free'))
        if name == b'free':
            require(size <= 4096 and not any(data[offset+8:offset+size]))
        else:
            require(name not in seen and size > 8)
            seen.add(name)
        if not offset:
            require(name == b'ftyp' and 16 <= size <= 128 and not size % 4)
            require(data[8:12] in (b'isom', b'mp41', b'mp42', b'M4A ', b'iso2', b'iso5', b'iso6'))
        count += 1
        offset += size
    require(seen == {b'ftyp', b'mdat', b'moov'})


def element(data, offset):
    def integer(pos, longest, mask):
        width = 9 - data[pos].bit_length()
        require(1 <= width <= longest and pos + width <= len(data))
        value = int.from_bytes(data[pos:pos+width], 'big')
        if mask:
            value -= 1 << (7 * width)
            require(value < (1 << (7 * width)) - 1)
        return value, pos + width
    key, start = integer(offset, 4, False)
    size, start = integer(start, 8, True)
    require(start + size <= len(data))
    return key, start, start + size


def webm_elements(data):
    # Require a finite header and segment. Reject Matroska, remote segments,
    # unknown segment elements, chapters, attachments and live streams.
    key, pos, end = element(data, 0)
    require(key == 0x1a45dfa3 and end <= 256)
    doctype = False
    while pos < end:
        key, start, pos = element(data, pos)
        require(pos <= end and key in (0x4286, 0x42f7, 0x42f2, 0x42f3, 0x4282, 0x4287, 0x4285))
        if key == 0x4282:
            require(not doctype and data[start:pos] in (b'webm', b'webm\x00'))
            doctype = True
    key, pos, end = element(data, end)
    require(doctype and key == 0x18538067 and end == len(data))
    info, tracks, cluster = 0x1549a966, 0x1654ae6b, 0x1f43b675
    seen = set()
    for _ in range(256):
        if pos == end:
            require({info, tracks, cluster} <= seen)
            return
        key, start, pos = element(data, pos)
        require(key in (info, tracks, cluster, 0x114d9b74, 0x1c53bb6b, 0x1254c367, 0xec))
        require(key not in (info, tracks) or key not in seen)
        seen.add(key)
    raise ValueError


def init_media(kind):
    library = ctypes.CDLL('/media.so')
    require(library.media_ready() == 1)
    inspect = library.inspect_media
    inspect.argtypes = (ctypes.c_char_p, ctypes.c_int, ctypes.c_int)
    inspect.restype = ctypes.c_int
    code = {'M4A': 10, 'MP4': 11, 'WEBM': 12}[kind]

    def check(data):
        if kind == 'WEBM':
            webm_elements(data)
        else:
            iso_boxes(data)
        require(inspect(data, len(data), code) == 1)

    return check
