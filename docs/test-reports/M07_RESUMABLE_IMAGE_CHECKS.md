# M07 larger static image transfers

## Scope

The verified transport base e30b8f6 passed both GitHub runs. See
[M07_TRANSFER_CHECKS](M07_TRANSFER_CHECKS.md) for the exact tree and evidence.
The local image configuration still requires an explicit format list and
a private worker socket. The default remains 32 KiB. The updated operator
setting allows up to 256 KiB, using the existing private part protocol.
The native decoder still enforces four million pixels, a 4,096-pixel side
limit, bounded memory and CPU, and a fresh restricted process per request.
No user data or cloud resources were used.

## Verification

Seven native worker tests passed on the reviewed Linux host. They include
synthetic 256 by 256 RGB data encoded as PNG, JPEG and WebP. Each file
exceeded 32 KiB and fit the new ceiling. The restricted process accepted
all three and rejected the truncated versions. Oversized protocol lengths,
excess dimensions, type mismatch, timeout recovery, namespace and syscall
checks remain covered. No decoding library runs on the API host.

The focused suite passed 59 tests across five files. The measured library
API and contract slice reached 99.11% lines and 96.76% branches. The default
image limit rejected a larger reservation. The API enforced tighter limits
again at part receipt and finalization. Disabling the inspector prevented
publication. An incorrect assembled image signature never reached either
scanner. A temporary inspector outage blocked access, retained the completed
parts and permitted a fresh scan and inspection. Finalization removed all
staged parts and the authenticated original matched byte for byte.

Strict test typing initially found a narrower inferred buffer type in two
fixture helpers. Both now accept the Node Buffer type explicitly. Workspace
typing, strict test typing, lint and formatting passed.

All four Chromium journeys passed with fixed QA sockets and then again with
real local ClamAV and the isolated worker. The larger image case generates
a 192 by 144 RGB gradient with a valid 83,161-byte PNG encoding on the test
host. After interrupting the third request and reloading, the student sees
64 KiB confirmed and cannot preview the partial image. Retry sends the
remaining part, renders the expected dimensions, omits AI controls, verifies
a byte-identical download and removes the file.

The local foundation suite passed 4,499 checks, 28 negative controls, two
artifact controls and 17 separate calibration tests. The secret scan and Git
whitespace checks passed. No package versions changed.

## Limits

The test profiles cover bounded static images. Animated formats, extended
WebP, images beyond these limits and media streaming remain unsupported.
Images do not enter the document study flow. CI uses fixed scanner and worker
fixtures. Native worker behavior needs separate verification on every target
host. No public deployment, complete erasure or release acceptance is claimed.

## Remote verification

Draft PR20 and the branch matched 7545b6f1391d79f7cf8215fd14511ee1e7d80cef
with tree 97fbcafaab4ee951176d5b7badcac40406fbb75f. [Push CI](https://github.com/Wa-codefrop/competencyprep-ai/actions/runs/51368916923)
and [PR CI](https://github.com/Wa-codefrop/competencyprep-ai/actions/runs/51368928993)
passed with 792 backend cases, 27 Chromium journeys and 17 offline checks.
The 448 standalone unit cases are included in the backend count.
