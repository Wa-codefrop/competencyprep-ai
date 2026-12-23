# M07 next actions

1. Verify the latest image transfer head and tree against draft PR20, push
   CI and PR CI. Preserve the verified transfer base at e30b8f6. Review
   M07_RESUMABLE_IMAGE_CHECKS, M07_TRANSFER_CHECKS, DIGITAL_LIBRARY and M07_IMPLEMENTATION_PLAN.
2. Extend the isolated worker boundary for PDF and Office files. Review the
   installed tools, versions, licenses, resource limits and recovery before
   enabling any format. Test malformed inputs, page and section anchors,
   owner-only previews and explicit consent. Keep converters off the API host.
3. Extend the bounded transport beyond 256 KiB for images and media. Verify streamed
   validation, processing allowances, OCR, transcription consent, time anchors,
   expiry, inventory throughput and failures during deletion.
4. Complete M07 development integration before M08. Follow ADR-013 while the
   M04 and M05 external evidence is deferred. Retain all release checks.
