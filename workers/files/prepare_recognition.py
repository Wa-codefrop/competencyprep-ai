"""Copy only reviewed Ubuntu recognition data and libraries into local storage."""
import hashlib
import os
from pathlib import Path
import sys
import tempfile

DEST = Path(__file__).resolve().parents[2] / '.local/file-worker/recognition'
LIB = 'lib/x86_64-linux-gnu/'
MODEL = 'share/pocketsphinx/model/en-us/'
OCR = 'share/tesseract-ocr/5/tessdata/'
FILES = {
    LIB + 'libtesseract.so.5': '53b8de203802e1fa28fbea711ea27e8227111cbfc87f27e3392a1b6fa57d00a3',
    LIB + 'libleptonica.so.6': '34320a35133dfcccf07bab56f64948689afcea16f60783dc5a16536843af96a6',
    LIB + 'libpocketsphinx.so.5': '273df67a569beb156e0bd179db0b49cf386b16074c7b93d6e3815021e6e3d1d4',
    OCR + 'eng.traineddata': '7d4322bd2a7749724879683fc3912cb542f19906c83bcc1a52132556427170b2',
    MODEL + 'cmudict-en-us.dict': 'cb01cf8b6a47f5a97ed46b01e96ea8a924d07d1abfd770f787836013df8537da',
    MODEL + 'en-us.lm.bin': 'db21d0642286677699e6dbc859d2e5395570222361999387ce60f6e1d01995d6',
    MODEL + 'en-us/variances': 'b00d696f85e96834fc10f8e5f06428d8c4db6bffdbe5845b6f69bf6efbc48fa5',
    MODEL + 'en-us/transition_matrices': 'c1f7f28ea43177be734be1f88bd7f1b9a853d0e660f8599c67c6eaeca8bb539a',
    MODEL + 'en-us/sendump': '8c9564c0d5bef69ca9d9bf1014abe162f071644cf02cf1fa8a483c3dc165a7a8',
    MODEL + 'en-us/noisedict': '7295b07df2c204c4f87c6782b6be1a3859d7006d4e3864181c955d6dab105a33',
    MODEL + 'en-us/means': '832019e32cac12eb318964f96f469034acb12d0348eeddc3831831a100cb4dd4',
    MODEL + 'en-us/mdef': '2360f9a86889c1cfee8bd618a0269387911e5fb2920a594f506b18b8c79683b0',
    MODEL + 'en-us/feat.params': 'c982c5f75e2a30c34d2c9ef1f6b129a5a00e67e3e927565076b58664cc2404c9',
}


def prepare(root):
    os.umask(0o077)
    DEST.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    if DEST.parent.resolve() != DEST.parent or DEST.exists():
        raise SystemExit('Use a private worker directory without an existing recognition tree.')
    with tempfile.TemporaryDirectory(dir=DEST.parent) as staging:
        folder = Path(staging) / 'models'
        for name, checksum in FILES.items():
            data = (root / name).read_bytes()
            if hashlib.sha256(data).hexdigest() != checksum:
                raise SystemExit('Review the changed recognition package before use.')
            target = folder / name.removeprefix(LIB).removeprefix(MODEL).removeprefix(OCR)
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)
        folder.rename(DEST)


if __name__ == '__main__':
    prepare(Path(sys.argv[1]) if len(sys.argv) > 1 else Path('/usr'))
