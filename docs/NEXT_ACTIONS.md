# M07 next actions

1. Verify the document checkpoint on draft PR20 against the exact remote
   head, tree, push and PR CI. The previous verified head is 7545b6f.
   Read DOCUMENT_EXTRACTION, M07_DOCUMENT_CHECKS and M07_IMPLEMENTATION_PLAN.
2. Continue with private audio and video transport. Verify size configuration,
   bounded streaming, worker isolation, media validation, authenticated playback,
   interruption, expiry and deletion before enabling each format.
3. Extend synthetic editor compatibility, OCR where appropriate, consented
   transcription, source timestamps and processing limits. Test manual
   accessibility and cleanup throughput. Preserve the local profile limits and
   leave unavailable formats disabled.
4. Complete protected M07 integration before M08. Follow ADR-013 while M04
   and M05 external evidence remains deferred. Retain all release checks.
