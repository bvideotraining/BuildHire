# Phase 5 — Jobs, Search/Filters, Applications & Social Sharing

## Implemented Modules
1. **`src/components/phase5/JobFeed.tsx`**
   - Live job feed combining Firestore `/jobs` (`status == 'PUBLISHED'`) and BuildHire's 20 construction + site-office catalog postings.
   - Filters: keyword search, 10 trade & office-support categories, country (`SA`, `AE`, `EG`), employment type (`FULL_TIME`, `CONTRACT`, `DAY_RATE`, `SEASONAL`), experience level (`ENTRY`, `MID`, `SENIOR`, `LEAD`), required certification (`OSHA 30`, `NEBOSH IGC`, `PMP`, `CSCS`, `NCCCO`, `CIPS L4`, `CMA / ACCA`, `SHRM-CP`), minimum salary, accommodation toggle, urgent-only toggle, and sorting.
   - Pagination (`6` / `10` / `20` per page) and **Saved Searches** with email alert toggles persisted to `/savedSearches/{id}`.
   - Crisp `StatusMarker` badges (`Urgent`, `Applied`, `Live`) and unboxed metadata lines.

2. **`src/components/phase5/JobDetailAndApply.tsx`**
   - Dynamic Schema.org `JobPosting` JSON-LD script injection and Open Graph meta tag synchronization per selected job.
   - Sticky Apply bar + application form capturing expected salary, screening question answer, cover note, and `utm_source` attribution into `/applications/{id}`.

3. **`src/components/phase5/SocialShareStudio.tsx`**
   - Official share links for **Facebook, X, LinkedIn, Telegram, WhatsApp**, plus **Web Share API** & **Copy UTM Link** (`?job=...&utm_source=...&utm_medium=social`).
   - HTML5 Canvas **1080×1080 Square** and **1080×1920 Vertical Story** PNG generator with scannable QR code (`qrcode`) for Instagram and Snapchat.
   - Logs share events to append-only `/shareEvents/{id}`.

4. **`src/components/phase5/EmployerJobManager.tsx`**
   - Protected by `<ProtectedRoute allowedRoles={['EMPLOYER', 'ADMIN']} />`.
   - Full Create, Edit, Duplicate, Pause, Publish, and Delete job controls on `/jobs/{id}`.
   - Live applicant pipeline (`SUBMITTED` → `UNDER_REVIEW` → `SHORTLISTED` → `INTERVIEW` → `HIRED` / `REJECTED`) and UTM share attribution breakdown.
