# Implementation decisions

## 2026-12-02 — Preserve and normalize desktop examples

**Context:** The plan requires four portable starter projects, but the legacy ventilator database contains both a Breath and an Energy analysis. It also predates the normalized portable schema and can contain duplicate allocation rows and missing causal classifications.

**Decision:** Use Ventilator – Breath as the single Medical Ventilator example. Extract the three named projects from the main database, keep the original methodology images, and pin the desktop source to `v3.0.1-legacy-desktop`. Generate stable UUIDv7 fixture keys from each legacy identity, consolidate duplicate allocations without dropping different requirement text, and infer an unclassified legacy scenario's category from the causal component and direction.

**Rationale:** This yields exactly four compatible, reproducible examples with their traceability and available attachments while retaining the original databases and unmodified alternative analyses under the tag.
