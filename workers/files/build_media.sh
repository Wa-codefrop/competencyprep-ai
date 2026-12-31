#!/bin/sh
# Build the optional private worker plug-in against the reviewed Ubuntu libraries.
set -eu
umask 077
cd "$(dirname "$0")/../.."
mkdir -p -m 700 .local/file-worker
for library in libavformat62 libavcodec62 libavutil60 libswresample6; do
  test "$(dpkg-query -W -f='${Version}' "$library")" = '7:8.0.1-3ubuntu2' || {
    echo "Review the installed $library build before enabling media." >&2
    exit 1
  }
done
destination=.local/file-worker/media.so
out=$(mktemp .local/file-worker/media.XXXXXX)
trap 'test ! -e "$out" || unlink "$out"' EXIT
cc -std=c11 -Wall -Wextra -Werror -O2 -D_FORTIFY_SOURCE=3 -fstack-protector-strong \
  -shared -fPIC -Wl,-z,relro,-z,now -I "${MEDIA_INCLUDE:-/usr/include/x86_64-linux-gnu}" \
  workers/files/media.c -l:libavformat.so.62 -l:libavcodec.so.62 -l:libavutil.so.60 -l:libswresample.so.6 -o "$out"
mv "$out" "$destination"
