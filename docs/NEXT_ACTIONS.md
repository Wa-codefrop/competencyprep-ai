# M07 next actions

1. Check the button contrast repair after 890931b in draft PR20 against the exact remote
   branch, tree, push and pull request checks. Preserve the reviewed TXT and
   CSV checkpoint 756dde6. See M07_IMAGE_CHECKS and IMAGE_INSPECTION.
2. Implement bounded resumable transfer for larger files with private quarantine,
   retry after interruption, quota accounting, lease recovery and independent
   orphan reconciliation. Enforce the selected format and size at every stage.
3. Extend the isolated worker boundary to document extraction, OCR and media,
   with format-specific limits, consent, citation and malformed-input tests.
   Keep the regular development API free of document converters.
4. Complete M07 development integration before M08. Follow ADR-013 while the
   M04 and M05 external evidence is deferred. Retain all release checks.
