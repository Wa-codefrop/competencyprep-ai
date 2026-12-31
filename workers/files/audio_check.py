"""Validate short clips inside the disposable file worker, without file access."""
import ctypes
import struct


def check(valid):
    if not valid:
        raise ValueError


def check_wave(data):
    header = struct.unpack_from('<4sI4s4sIHHIIHH4sI', data)
    riff, size, wave, fmt, length, codec, channels, rate, speed, align, bits, tag, payload = header
    check((riff, wave, fmt, tag) == (b'RIFF', b'WAVE', b'fmt ', b'data'))
    check(length == 16 and codec == 1 and bits == 16 and channels in (1, 2))
    check(rate in (8000, 11025, 12000, 16000, 22050, 24000, 32000, 44100, 48000))
    check(align == channels * 2 and speed == rate * align)
    check(0 < payload == len(data) - 44 and size == len(data) - 8 and payload % align == 0)


def frame_info(data):
    # Only contiguous MPEG-1/2 Layer III frames without tags, CRC or seek headers.
    start = count = 0
    first = None
    while start < len(data):
        sync, mode, quality, flags = struct.unpack_from('4B', data, start)
        check(sync == 255 and mode in (0xfb, 0xf3) and (flags & 3) != 2)
        mpeg1 = mode == 0xfb
        rates = (44100, 48000, 32000) if mpeg1 else (22050, 24000, 16000)
        speeds = ((0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320)
                  if mpeg1 else (0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160))
        index = quality >> 4
        clock = (quality >> 2) & 3
        check(1 <= index <= 14 and clock < 3)
        rate = rates[clock]
        channels = 1 if flags >> 6 == 3 else 2
        samples = 1152 if mpeg1 else 576
        profile = (rate, channels, samples)
        first = first or profile
        check(profile == first)
        length = (samples * 125 * speeds[index]) // rate + ((quality >> 1) & 1)
        check(start + length <= len(data))
        if not count:
            head = data[:min(length, 48)]
            check(all(marker not in head for marker in (b'Xing', b'Info', b'VBRI')))
        count += 1
        check(count * samples <= 60 * rate)
        start += length
    check(count >= 2)
    return rate, channels, samples * count


def init_mp3():
    # Resolve symbols before applying the syscall filter. One decoder per process.
    lib = ctypes.CDLL('libmpg123.so.0')
    integer, size, handle = ctypes.c_int, ctypes.c_size_t, ctypes.c_void_p
    ref = ctypes.POINTER

    def bind(name, restype, *args):
        fn = getattr(lib, 'mpg123_' + name)
        fn.restype = restype
        fn.argtypes = list(args)
        return fn

    version = bind('distversion', ctypes.c_char_p, *([ref(ctypes.c_uint)] * 3))
    check(version(None, None, None) == b'1.33.3')
    check(bind('init', integer)() == 0)
    decoder = bind('new', handle, ctypes.c_char_p, ref(integer))(None, None)
    check(decoder and bind('open_feed', integer, handle)(decoder) == 0)
    feed = bind('feed', integer, handle, ctypes.c_char_p, size)
    read = bind('read', integer, handle, handle, size, ref(size))
    get_format = bind('getformat', integer, handle, ref(ctypes.c_long), ref(integer), ref(integer))
    encsize = bind('encsize', integer, integer)

    def check_mp3(data):
        rate, channels, samples = frame_info(data)
        check(feed(decoder, data, len(data)) == 0)
        out = ctypes.create_string_buffer(16384)
        done = size()
        observed = 0
        expected = samples * channels * 2
        checked_format = False
        while True:
            status = read(decoder, out, len(out), done)
            if status == -11:  # MPG123_NEW_FORMAT
                check(not checked_format and not done.value)
                hz, tracks, encoding = ctypes.c_long(), integer(), integer()
                check(get_format(decoder, hz, tracks, encoding) == 0)
                check((hz.value, tracks.value, encsize(encoding)) == (rate, channels, 2))
                checked_format = True
                continue
            check(checked_format and status in (0, -10))  # OK or MPG123_NEED_MORE
            observed += done.value
            check(observed <= expected)
            if status == -10:
                break
            check(done.value)
        check(observed == expected)

    return check_mp3
