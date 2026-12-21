# Changes

## 2026-12-17

Released the first workspace with local capture, optional Supabase persistence, a daily overview, planner, study and career records, a ledger and linked documents. Added record selection for compatible on-device models and regression tests for domain calculations.

## Access control

Require verified admin approval before loading personal records. Add a request queue, denial and revocation. Preserve existing browser data without automatic upload.

## 2026-12-20

Split records into typed tables. Load document history on demand. Add a searchable admin directory with verification state and access decisions.


## Next release · Password recovery and document reliability

Added recovery email requests and a separate password reset screen. Recovery URL credentials are removed immediately and are not persisted. A recovered account must sign in and satisfy existing approval requirements. Live inbox delivery and browser workflow are still unverified.

Fixed direct document-list navigation to the shared editor and added metadata-only history with on-demand per-version previews and downloads. Canonical amount comparisons detect duplicates independently of equivalent decimal formatting.
