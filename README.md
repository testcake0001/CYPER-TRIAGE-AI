# CyberTriage AI — Digital Forensic Triage Platform (Frontend-Only)

**CyberTriage AI** is a local-only, browser-based digital forensic triage prototype built with React, Vite, Tailwind CSS, and IndexedDB (`dexie`). It turns authorized forensic evidence copies (`.txt`, `.csv`, `.json`) into structured, traceable, explainable investigation reports with cryptographic SHA-256 integrity verification, deterministic heuristic risk scoring, an append-only audit trail, and downloadable PDF reports—without any backend server or automatic network calls.

---

## Quick Start

```bash
npm install
npm run dev
```

Open the local Vite URL printed in the terminal (typically `http://localhost:5173`).

To run the engine verification checks or production build:

```bash
npm run test:engine
npm run build
```

---

## Core Architecture & Security Guarantees

- **100% Client-Side Execution:** No backend, no Python/FastAPI, no database server. All investigations, immutable evidence bytes, artifacts, IOC matches, findings, timeline events, reports, and audit logs persist in browser **IndexedDB** via Dexie (`src/db/`). Small UI preferences persist in `localStorage`.
- **Evidence Integrity:** Uploaded evidence files are validated by extension (`.txt`, `.csv`, `.json`), size (`<= 5 MB`), strict UTF-8 decoding, JSON syntax, and CSV header structure. Raw bytes are stored untouched (`rawBytes`) and hashed via Web Crypto `crypto.subtle.digest('SHA-256')`. Derived analysis data is stored separately.
- **Zero Code Execution / XSS Safe:** Uploaded files are never executed or evaluated (`eval` is never used), and no uploaded content is ever rendered with `dangerouslySetInnerHTML`.
- **Zero Automatic Network Calls:** The app performs network requests **only** when the investigator explicitly clicks **Generate AI explanation** or **Test provider** in Settings.
- **Deterministic Explainable Scoring (`src/engine/risk.js`):**
  - Exact test IOC match: `+40`
  - Multiple related suspicious events (`>= 3` distinct events): `+20`
  - Configured unusual event label: `+15`
  - Incomplete evidence metadata: `+5`
  - Capped at `100`; repeated identical events are deduplicated and shown with a repeat count.
  - Priority bands: `0–24 LOW`, `25–49 MEDIUM`, `50–74 HIGH`, `75–100 CRITICAL`.
- **Advisory AI Assistant (`src/services/aiService.js`):**
  - Fallback chain with 8s timeout per provider: **Groq → Cerebras → Gemini → Mistral → OpenRouter**.
  - Sends only rule names, matched indicators, and short excerpts—never whole evidence files.
  - Never modifies risk scores, IOC matches, or finding status.
  - API key values are read from `.env` via `import.meta.env` and are never displayed or logged.

---

## Feature Checklist

1. **Overview (`/`)**: Live IndexedDB metrics, Recharts visualizations (Risk Distribution, Findings by Category, Investigation Activity, Evidence Processing), recent audit activity feed, and `SYNTHETIC DEMO` vs `USER DATA` badges.
2. **Investigations (`/investigations`)**: Create/list/inspect investigations, update lifecycle status (`Open`, `In Analysis`, `Under Review`, `Closed`), associate evidence, quick-ingest demo samples, and inspect per-case append-only audit trails.
3. **Evidence Vault (`/evidence`)**: Drag-and-drop intake, validation, progress bar, SHA-256 fingerprinting, one-click demo sample upload, and **Verify Integrity** SHA-256 re-verification.
4. **Artifact Analysis (`/artifacts`)**: Per-file analysis runner extracting file metadata, CSV rows, JSON events, and TXT log lines with timestamp normalization (ISO 8601, epoch s/ms, `YYYY-MM-DD HH:mm:ss`) and regex extraction for IPv4, domains, hashes, and labels.
5. **IOC Detection (`/ioc-detection`)**: Local synthetic IOC matching (`src/data/iocs.json`) covering SHA-256 hashes, RFC 5737 documentation IPs (`192.0.2.0/24`, `198.51.100.0/24`, `203.0.113.0/24`), reserved `.test`/`.example` domains, and synthetic labels.
6. **Findings (`/findings`)**: Search, priority/category filtering, score sorting, detail drawer with full rule breakdown, supporting evidence excerpts, investigator review status/notes, and optional **Generate AI explanation**.
7. **Investigation Timeline (`/timeline`)**: Chronological view visually distinguishing **Original Evidence Timestamps** (from file content) from **System Processing Timestamps** (ingestion, analysis, review, report generation).
8. **Reports (`/reports`)**: Generates downloadable PDF reports via `jsPDF` + `jspdf-autotable` with case metadata, evidence SHA-256 inventory, IOC matches, explainable findings, timeline, audit trail summary, limitations, and optional AI narrative. Supports re-downloading stored reports.
9. **Settings (`/settings`)**: Toggle AI assistant ON/OFF, inspect provider key configuration status and test providers, load demo investigation, or reset all local IndexedDB data with confirmation.

---

## Sample Investigation Walkthrough (`CASE-2026-001`)

1. Open **Overview** (or **Settings**) and click **Load Demo Investigation**—or manually create `CASE-2026-001` in **Investigations** and use the one-click sample buttons in **Evidence Vault** (`/samples/system_events.csv`, `/samples/app_events.json`, `/samples/auth_log.txt`).
2. In **Evidence Vault**, click **Verify Integrity** on `auth_log.txt` to confirm the stored SHA-256 matches `4118bf83c0dd4ee1d523ca75cf5940e90bca0f6fa532069b33e0f019207a4314` (`PASS` logged to the audit trail).
3. In **Artifact Analysis**, inspect extracted records and verify that `app_events.json` row 5 logs a graceful metadata/timestamp warning rather than crashing.
4. In **IOC Detection**, observe matches for `IOC-TEST-001` (file SHA-256 of `auth_log.txt`), documentation-range IPs (`192.0.2.44`, `198.51.100.77`, `203.0.113.19`), example domains (`c2-sync.test`, `exfil-staging.example`, `telemetry-relay.example.com`), and synthetic labels (`SYNTH_CREDENTIAL_DUMP_ATTEMPT`, `SYNTH_BEACON_CALLBACK`, `SYNTH_PRIVILEGE_ESCALATION_TEST`).
5. In **Findings**, click `SYNTH_CREDENTIAL_DUMP_ATTEMPT (192.0.2.44)` to inspect its score breakdown (`+40` IOC match + `+20` >=3 suspicious events + `+15` unusual label = `75 CRITICAL`, Repeat x2), add investigator notes, mark as **Reviewed**, and optionally click **Generate AI explanation**.
6. In **Investigation Timeline**, compare original evidence timestamps (December 1, 2026) against your live system processing timestamps.
7. In **Reports**, click **Generate PDF** to download the full forensic triage report and verify the report generation entry in the investigation's **Audit Trail** tab.

---

## Honest Limitations

- **Client-Side Static Triage Only:** Designed for browser-based triage of exported text logs (`.txt`, `.csv`, `.json` <= 5 MB). Binary formats (PCAP, EVTX, memory dumps, disk images) are intentionally out of scope and rejected at upload.
- **Synthetic Local IOC Corpus:** `src/data/iocs.json` contains controlled test indicators only; no external threat intelligence APIs are queried.
- **Heuristic Scoring:** Risk scores are deterministic rule sums meant to prioritize analyst review—not statistical probabilities or automated containment verdicts.
- **Browser Storage & CORS:** Data resides in the local browser profile's IndexedDB. External LLM provider calls from browser `fetch` depend on each provider's CORS and key quota policies; if all providers fail or are disabled, all deterministic triage and PDF reporting features continue working normally.
