"""Local supervisor for one isolated file job at a time."""
import os
from pathlib import Path
import selectors
import signal
import socket
import stat
import subprocess
import sys
import time

DECODER = str(Path(__file__).resolve().with_name('decode.py'))
MAX_BYTES = 256 * 1024
DOCUMENTS = {4: 'PDF', 5: 'DOCX', 6: 'PPTX', 7: 'XLSX'}
MEDIA = {10: 'M4A', 11: 'MP4', 12: 'WEBM'}
PLUGIN = Path(DECODER).parents[2] / '.local/file-worker/media.so'
SPEECH = {15: 'TRANSCRIBE_WAV', 16: 'TRANSCRIBE_MP3', 17: 'TRANSCRIBE_M4A', 18: 'TRANSCRIBE_MP4', 19: 'TRANSCRIBE_WEBM'}
MODELS = PLUGIN.parent / 'recognition'
TYPES = {13: 'CHECK_PDF', 14: 'OCR', **SPEECH, **MEDIA, 1: 'PNG', 2: 'JPEG', 3: 'WEBP', **DOCUMENTS, 8: 'WAV', 9: 'MP3'}


def max_bytes(kind):
    return (2 << 20) if kind.removeprefix('TRANSCRIBE_') in ('MP4', 'WEBM') else MAX_BYTES


def inspect(kind, data, timeout=5):
    if kind not in (*TYPES.values(), 'probe') or len(data) > max_bytes(kind):
        return b'REJECT'
    speech = kind in SPEECH.values()
    document = kind in DOCUMENTS.values() or speech or kind == 'OCR'
    limit = 65536 if document else 8
    plugin = []
    if kind in MEDIA.values() or speech:
        try:
            info = PLUGIN.lstat()
            if (not stat.S_ISREG(info.st_mode) or info.st_uid != os.getuid()
                    or info.st_mode & 0o077 or PLUGIN.resolve() != PLUGIN):
                return b'ERROR'
        except OSError:
            return b'ERROR'
        plugin = ['--ro-bind', str(PLUGIN), '/media.so',
                  '--ro-bind', str(Path(DECODER).with_name('media_check.py')), '/media_check.py']
    if kind in ('CHECK_PDF', 'OCR') or speech:
        try:
            info = MODELS.lstat()
            if (not stat.S_ISDIR(info.st_mode) or info.st_uid != os.getuid()
                    or info.st_mode & 0o077 or MODELS.resolve() != MODELS):
                return b'ERROR'
        except OSError:
            return b'ERROR'
        plugin.extend(['--ro-bind', str(MODELS), '/recognition',
                       '--setenv', 'OMP_THREAD_LIMIT', '1', '--setenv', 'OMP_NUM_THREADS', '1',
                       '--ro-bind', str(Path(DECODER).with_name('recognition.py')), '/recognition.py'])
    command = [
        '/usr/bin/bwrap', '--unshare-all', '--unshare-user', '--disable-userns', '--die-with-parent',
        '--new-session', '--clearenv', '--cap-drop', 'ALL', '--ro-bind', '/usr/lib', '/usr/lib',
        '--ro-bind', '/usr/lib64', '/usr/lib64', '--symlink', 'usr/lib', '/lib',
        '--symlink', 'usr/lib64', '/lib64', '--ro-bind', '/usr/bin/python3.14', '/usr/bin/python3.14',
        '--ro-bind', str(Path(DECODER).with_name('audio_check.py')), '/audio_check.py',
        *plugin, '--ro-bind', DECODER, '/decode.py',
        '--ro-bind', str(Path(DECODER).with_name('office.py')), '/office.py',
        '--ro-bind', str(Path(DECODER).with_name('pdf_text.py')), '/pdf_text.py',
        '--size', '1048576', '--tmpfs', '/tmp',
        '--remount-ro', '/', '--', '/usr/bin/python3.14', '-I', '-S', '-B', '/decode.py', kind,
    ]
    data = memoryview(data)
    try:
        with subprocess.Popen(command, env={}, close_fds=True, stdin=subprocess.PIPE,
                              stdout=subprocess.PIPE, stderr=subprocess.DEVNULL) as child:
            try:
                deadline = time.monotonic() + timeout
                result = b''
                with selectors.DefaultSelector() as selector:
                    if data:
                        selector.register(child.stdin, selectors.EVENT_WRITE)
                    else:
                        child.stdin.close()
                    selector.register(child.stdout, selectors.EVENT_READ)
                    while True:
                        remaining = deadline - time.monotonic()
                        if remaining <= 0:
                            return b'ERROR'
                        ready = selector.select(remaining)
                        if not ready:
                            return b'ERROR'
                        key, mode = ready[0]
                        if mode == selectors.EVENT_WRITE:
                            data = data[os.write(key.fd, data[:4096]):]
                            if not data:
                                selector.unregister(child.stdin)
                                child.stdin.close()
                        else:
                            chunk = os.read(key.fd, 4096)
                            if not chunk:
                                break
                            result += chunk
                            if len(result) > limit:
                                return b'ERROR'
                if data:
                    return b'ERROR'
                if child.wait(timeout=max(0, deadline - time.monotonic())):
                    return b'ERROR'
                if document and result.startswith(b'TEXT\0'):
                    return result
                if result in (b'OK', b'REJECT', b'ISOLATED'):
                    return result
            finally:
                if child.poll() is None:
                    child.kill()
    except (OSError, subprocess.TimeoutExpired):
        pass
    return b'ERROR'


def receive(peer, length, deadline):
    parts = bytearray()
    while len(parts) < length:
        peer.settimeout(max(0.001, deadline - time.monotonic()))
        chunk = peer.recv(length - len(parts))
        if not chunk or time.monotonic() >= deadline:
            raise ValueError
        parts.extend(chunk)
    return bytes(parts)


def handle(peer):
    deadline = time.monotonic() + 2
    header = receive(peer, 5, deadline)
    size = int.from_bytes(header[1:], 'big')
    if header[0] not in TYPES or not 1 <= size <= max_bytes(TYPES[header[0]]):
        raise ValueError
    payload = receive(peer, size, deadline)
    peer.sendall(inspect(TYPES[header[0]], payload))


def serve(path):
    info = path.parent.stat()
    if info.st_uid != os.getuid() or stat.S_IMODE(info.st_mode) != 0o700 or path.parent.is_symlink():
        raise ValueError
    if inspect('probe', b'') != b'ISOLATED':
        raise RuntimeError
    os.umask(0o077)
    with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as server:
        server.bind(str(path))
        try:
            server.listen(2)
            while True:
                peer, _ = server.accept()
                with peer:
                    try:
                        handle(peer)
                    except (OSError, ValueError):
                        continue
        finally:
            path.unlink(missing_ok=True)


if __name__ == '__main__':
    try:
        signal.signal(signal.SIGTERM, lambda *_: sys.exit(0))
        serve(Path(sys.argv[1]))
    except (IndexError, OSError, RuntimeError, ValueError):
        sys.exit('File inspection unavailable. Check isolation and the private socket directory.')
