"""One-use decoder inside the read-only file inspection sandbox."""
import ctypes
import errno
import io
import os
import resource
import socket
import sys
import warnings


MAX_BYTES = 256 * 1024


def restrict(memory_mb=192, cpu_seconds=2):
    if os.geteuid() == 0 or sys.version_info[:2] != (3, 14):
        raise RuntimeError
    resource.setrlimit(resource.RLIMIT_AS, (memory_mb << 20, memory_mb << 20))
    resource.setrlimit(resource.RLIMIT_CPU, (cpu_seconds, cpu_seconds))
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    resource.setrlimit(resource.RLIMIT_FSIZE, (0, 0))
    resource.setrlimit(resource.RLIMIT_NOFILE, (16, 16))
    resource.setrlimit(resource.RLIMIT_NPROC, (0, 0))
    sec = ctypes.CDLL('libseccomp.so.2')
    sec.seccomp_init.restype = ctypes.c_void_p
    sec.seccomp_init.argtypes = [ctypes.c_uint32]
    sec.seccomp_syscall_resolve_name.argtypes = [ctypes.c_char_p]
    sec.seccomp_rule_add.argtypes = [ctypes.c_void_p, ctypes.c_uint32, ctypes.c_int, ctypes.c_uint]
    sec.seccomp_load.argtypes = [ctypes.c_void_p]
    sec.seccomp_release.argtypes = [ctypes.c_void_p]
    # Default to EPERM. No filesystem opens, new sockets, process or thread creation.
    context = sec.seccomp_init(0x00050000 | errno.EPERM)
    if not context:
        raise RuntimeError
    for name in ('read write close exit exit_group brk mmap mremap munmap mprotect '
                 'madvise futex clock_gettime rt_sigaction rt_sigreturn rt_sigprocmask '
                 'sigaltstack getpid gettid getrandom').split():
        number = sec.seccomp_syscall_resolve_name(name.encode())
        if number < 0 or sec.seccomp_rule_add(context, 0x7fff0000, number, 0):
            raise RuntimeError
    if sec.seccomp_load(context):
        raise RuntimeError
    sec.seccomp_release(context)


def blocked(action):
    try:
        action()
    except PermissionError:
        return True
    return False


def verify_png(data):
    if not data.startswith(b'\x89PNG\r\n\x1a\n'):
        return False
    pos = 8
    count = 0
    while pos + 12 <= len(data):
        count += 1
        size = int.from_bytes(data[pos:pos+4], 'big')
        kind = data[pos+4:pos+8]
        if count > 128 or kind not in {b'IHDR', b'IDAT', b'IEND', b'PLTE', b'tRNS',
                                       b'sRGB', b'gAMA', b'pHYs', b'cHRM', b'bKGD'}:
            return False
        if (kind == b'IHDR') != (pos == 8):
            return False
        if pos+size+12 > len(data):
            return False
        if binascii.crc32(data[pos+4:pos+size+8]) != int.from_bytes(data[pos+size+8:pos+size+12], 'big'):
            return False
        pos += size + 12
        if kind == b'IEND':
            return size == 0 and pos == len(data)
    return False


def inspect(fmt, data):
    if fmt == 'PNG':
        if not verify_png(data):
            return False
    elif fmt == 'JPEG':
        if not data.startswith(b'\xff\xd8\xff') or data.find(b'\xff\xd9') != len(data)-2:
            return False
    elif fmt == 'WEBP':
        if (data[:4] != b'RIFF' or int.from_bytes(data[4:8], 'little') != len(data)-8
                or data[8:12] != b'WEBP' or data[12:16] not in (b'VP8 ', b'VP8L')):
            return False
        size = int.from_bytes(data[16:20], 'little')
        if size + size % 2 + 20 != len(data):
            return False
    else:
        return False
    with Image.open(io.BytesIO(data), formats=[fmt]) as image:
        if (image.format != fmt or getattr(image, 'n_frames', 1) != 1
                or max(image.size) > 4096 or image.width * image.height > 4000000):
            return False
        image.verify()
    with Image.open(io.BytesIO(data), formats=[fmt]) as image:
        image.load()
    return True


if __name__ == '__main__':
    # Do not accept input in an ordinary host process.
    if (os.path.realpath(__file__) != '/decode.py' or os.path.exists('/home')
            or os.path.exists('/proc') or not os.statvfs('/').f_flag & os.ST_RDONLY):
        sys.exit(2)
    import binascii
    import json
    import re
    sys.path.insert(0, '/usr/lib/python3/dist-packages')
    sys.path.insert(0, '/')
    kind = sys.argv[1]
    speech = kind.startswith('TRANSCRIBE_')
    pdf_check = kind == 'CHECK_PDF'
    ocr = kind == 'OCR'
    if ocr or pdf_check:
        kind = 'PDF'
    document = kind in ('PDF', 'DOCX', 'PPTX', 'XLSX')
    media = kind in ('M4A', 'MP4', 'WEBM')
    if speech:
        from recognition import init_speech
        transcribe = init_speech(kind.removeprefix('TRANSCRIBE_'))
        if kind in ('TRANSCRIBE_MP4', 'TRANSCRIBE_WEBM'):
            MAX_BYTES = 2 << 20
    elif media:
        from media_check import init_media
        check_media = init_media(kind)
        if kind != 'M4A':
            MAX_BYTES = 2 << 20
    elif kind in ('WAV', 'MP3'):
        from audio_check import check_wave, init_mp3
        check_audio = check_wave if kind == 'WAV' else init_mp3()
    elif kind == 'PDF':
        from pdf_text import extract
        if ocr:
            from recognition import init_ocr
            read_page = init_ocr()
    elif document:
        from office import extract
    else:
        from PIL import Image, JpegImagePlugin, PngImagePlugin, WebPImagePlugin
        if Image.__version__ != '12.1.1':
            sys.exit(2)
        Image.MAX_IMAGE_PIXELS = 4000000
    warnings.simplefilter('error')
    restrict(512 if speech else 384 if media or ocr else 192, 4 if speech else 2)
    if not (blocked(lambda: socket.socket(socket.AF_INET, socket.SOCK_STREAM))
            and blocked(lambda: socket.socket(socket.AF_UNIX, socket.SOCK_STREAM))
            and blocked(lambda: os.open('/decode.py', os.O_RDONLY))):
        sys.exit(2)
    if sys.argv[1] == 'probe':
        os.write(1, b'ISOLATED')
        sys.exit(0)
    payload = sys.stdin.buffer.read(MAX_BYTES + 1)
    try:
        if not 0 < len(payload) <= MAX_BYTES:
            raise ValueError
        if media:
            check_media(payload)
            result = b'OK'
        elif kind in ('WAV', 'MP3'):
            check_audio(payload)
            result = b'OK'
        elif document or speech:
            if speech:
                units = transcribe(payload)
            elif ocr or pdf_check:
                units = extract(kind, payload, read_page if ocr else None, pdf_check)
            else:
                units = extract(kind, payload)
            if not 1 <= len(units) <= 1000 or not (pdf_check or any(u['text'].strip() for u in units)):
                raise ValueError
            if sum(1 + unit['text'].count('\n') for unit in units) > 2048:
                raise ValueError
            for unit in units:
                value = unit['text']
                if len(value.encode()) > 8192 or re.search(r'[\x00-\x08\x0b-\x1f\x7f-\x9f\u2028\u2029\u202a-\u202e\u2066-\u2069]', value):
                    raise ValueError
            result = b'TEXT\0' + json.dumps(units, ensure_ascii=False, separators=(',', ':')).encode()
            if len(result) > 65536:
                raise ValueError
            if pdf_check:
                result = b'OK'
        else:
            result = b'OK' if inspect(kind, payload) else b'REJECT'
    except Exception:
        result = b'REJECT'
    sys.stdout.buffer.write(result)
    sys.stdout.buffer.flush()
