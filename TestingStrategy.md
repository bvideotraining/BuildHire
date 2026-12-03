# BuildHire — Automated Testing Strategy

## 1. Testing Pyramid & Coverage Scope

BuildHire is a bilingual (English LTR / Arabic RTL) construction recruitment, AI resume/ATS studio, talent directory, assessment, and admin governance platform backed by Express (`server.ts`), Gemini AI (`@google/genai`), Firebase Auth, and Cloud Firestore (`firestore.rules`).

| Layer | Scope | Tooling | Target Cadence |
| --- | --- | --- | --- |
| **Unit Tests** | AI scoring normalization, ATS clamping, CV fit tier derivation, CEFR `A1`–`C2` grading, profile completeness, randomized session shuffling | `node:test` + `node:assert/strict` via `tsx --test` (`npm run test:unit`) | Every commit & PR |
| **Security & Rules Lint** | Eight-Pillar Firestore rules verification, key allowlists, RBAC privilege isolation | `@firebase/eslint-plugin-security-rules` + Firebase Local Emulator Suite | Every rules or blueprint change |
| **Integration Tests** | Express `/api/resumes/*` auth & magic-byte gates, Firebase Auth token lookup, Firestore rules CRUD invariants (`security_spec.md` Dirty Dozen) | Node `fetch` + Firebase Emulator (`@firebase/rules-unit-testing`) | Every PR & pre-release |
| **End-to-End (E2E)** | Job discovery/application/UTM sharing, `ResumeUploadZone` CV upload & Gemini JSON review, timed assessments, Admin Console | Playwright (`chromium` desktop `1440x900` + mobile `390x844`) | Nightly & release candidates |

---

## 2. Unit Tests — AI Scoring Engine & Assessment Grading

All deterministic scoring, normalization, and grading rules live in `src/lib/scoringEngine.ts` so both browser components and server/test runners share identical behavior without network dependencies.

### Implemented Suite (`tests/unit/scoringEngine.test.ts`)
Run locally or in CI with:
```bash
npm run test:unit
```

Key assertions verified:
1. **Score Clamping (`clampScore`)**: Guarantees out-of-range (`-15`, `142`), floating-point (`87.6`), stringified (`"74"`), and `NaN` values from LLM responses safely normalize into integer `0..100` bounds.
2. **ATS Output Normalization (`normalizeAtsResult`)**: Trims whitespace, strips empty keywords from `matchedKeywords` / `missingKeywords`, validates boolean `formattingChecks`, and enforces `atsScore` bounds.
3. **CV Screening Fit Tiering (`normalizeCvScreeningResult`, `deriveFitRecommendation`)**: Preserves valid `STRONG_FIT | GOOD_FIT | PARTIAL_FIT | LOW_FIT` enums and deterministically derives fallback tiers (`>= 80` `STRONG_FIT`, `>= 65` `GOOD_FIT`, `>= 45` `PARTIAL_FIT`, `< 45` `LOW_FIT`) when model output omits or misformats the enum.
4. **CEFR Language Grading (`computeCefrGrade`)**: Verifies exact threshold boundaries (`A1 < 40`, `A2 >= 40`, `B1 >= 55`, `B2 >= 70`, `C1 >= 82`, `C2 >= 92`).
5. **Candidate Profile Completeness (`computeProfileCompleteness`)**: Validates weighted readiness scoring across name, headline, city, experience, skills, and safety certifications.

---

## 3. Integration Tests — Firebase Auth, Firestore Rules & Resume API

### 3.1 Firestore Security Rules & Emulator Suite
All Firestore collections defined in `firebase-blueprint.json` are guarded by `firestore.rules` and audited with ESLint:
```bash
npx eslint firestore.rules
```

Using the Firebase Local Emulator (`firebase emulators:exec --only auth,firestore`) and `@firebase/rules-unit-testing`, integration tests assert the 12 adversarial payloads documented in `security_spec.md`:
- **Role Escalation Prevention**: A verified `JOB_SEEKER` attempting to set `primaryRole: "ADMIN"` or `accountStatus: "ACTIVE"` on `/users/{uid}` receives `PERMISSION_DENIED`.
- **PII Split Isolation**: Non-owners reading `/users/{otherUid}/private/account` or `/resumes/{otherResumeId}` receive `PERMISSION_DENIED`.
- **Employer Privacy Boundaries**: Unauthenticated users or unverified seekers cannot read `EMPLOYERS_ONLY` or `HIDDEN` documents in `/seekerProfiles/{uid}`.
- **Participant Messaging Master Gate**: Users outside `employerUid` / `candidateUid` on `/messageThreads/{threadId}` are blocked from reading or posting inside `/messageThreads/{threadId}/messages/{messageId}`.
- **Assessment & Certificate Integrity**:
  - Only `isAdmin()` can write to `/assessmentQuestions/{id}`.
  - `/assessmentAttempts/{id}` rejects `update` operations (`allow update: if false`) and rejects `correctCount > totalQuestions`.
  - `/assessmentCertificates/{id}` rejects minting when `scorePercent < 70` and restricts `status: "REVOKED"` updates to `isAdmin()`.
- **Immutable Admin Audit Logs**: `/auditLogs/{id}` allows `create` and `list` only for `isAdmin()`, and rejects all `update` / `delete` attempts.

### 3.2 Server API Route Integration (`/api/resumes/*`)
Testing against `server.ts` (`http://127.0.0.1:3000`):
- **Health Check**: `GET /api/health` returns `200 { ok: true, service: "buildhire-api" }`.
- **Auth Enforcement**: `POST /api/resumes/parse`, `/api/resumes/ats-analyze`, and `/api/resumes/screen-candidate` without a valid Firebase Bearer ID token return `401`; unverified email tokens return `403`.
- **File Security Validation**:
  - Spoofed `.pdf` files lacking `%PDF-` magic bytes return `400 Invalid PDF signature detected during security scan`.
  - Spoofed `.docx` files lacking `PK` (`0x50 0x4B`) ZIP headers return `400`.
  - Payloads exceeding `5 MB` return `413` / `400`.

---

## 4. End-to-End (E2E) Scenarios — Playwright

E2E browser suites execute against the built Express + Vite server on port `3000` in both English (`LTR`) and Arabic (`RTL`) viewports.

### Scenario A: Job Discovery, Filtering, Social Sharing & Job Application (Phase 5)
1. Navigate to `/` and switch to **Phase 05 · Jobs & Sharing**.
2. Filter postings by keyword (`"Civil"` or `"Primavera"`), country (`SA` / `AE` / `EG`), and toggle **Accommodation Provided**.
3. Verify paginated job cards render status markers (`PUBLISHED`, `Urgent`), salary ranges in `tabular-nums`, and accommodation/transport indicators.
4. Open a job detail panel, verify the **Social Share Studio** generates `1080×1080` and `1080×1920` canvas cards with QR + UTM query params (`?utm_source=...&utm_medium=social`).
5. With a verified Job Seeker test session, submit an application with expected salary and screening answer, verify it appears under **My Applications**, and assert `SUBMITTED` initial status.

### Scenario B: Resume Upload, Gemini AI Parsing & ATS Audit (Phase 6)
1. Switch to **Phase 06 · Resumes & ATS** as a verified Job Seeker.
2. In `ResumeUploadZone`, upload a sample `.pdf` or `.docx` CV (with `/api/resumes/parse` fulfilled via deterministic route fixture in CI when `GEMINI_API_KEY` is absent, or live Gemini in staging).
3. Assert the virus/magic-byte check badge displays `CLEAN`, and the parsed JSON review form populates `fullName`, `specialization`, `skills`, `certifications`, and `experience`.
4. Edit a skill tag, click **Save CV Version to Firestore**, and verify the version persists in the Saved Resume Versions list and can be promoted to **Primary CV**.
5. Switch to **ATS Builder & Audit**, run keyword alignment against a target construction role, and assert the `0–100` score gauge, matched/missing keywords, and formatting checklist render cleanly.

### Scenario C: Timed Assessment Session & Certificate Verification (Phase 8)
1. Switch to **Phase 08 · Assessments** and start the `ENGLISH_CEFR` timed randomized session.
2. Verify the `MM:SS` countdown ticks down every second (`tabular-nums`) and answer all 5 randomized questions.
3. Submit the exam, confirm automated score calculation and `CEFR` grade (`A1`–`C2`), and verify that scores `>= 70%` generate a downloadable SVG certificate with a `cert_...` ID.
4. Enter the generated `cert_...` ID into the **Public Certificate Verification** lookup and assert `VALID` credential details render.

### Scenario D: Bilingual RTL & Dark Mode Regression Check
1. Toggle `العربية (RTL)` and verify `<html dir="rtl" lang="ar">`.
2. Toggle Dark Mode and verify `<html class="dark">` applies semantic contrast pairs without clipping or horizontal overflow at `1440px` and `390px`.

---

## 5. CI/CD Gate & Production Readiness Checklist

1. **TypeScript Static Check**: `npm run lint` (`tsc --noEmit`) passes with 0 errors.
2. **Unit Test Suite**: `npm run test:unit` passes 100%.
3. **Security Rules Lint**: `npx eslint firestore.rules` passes with 0 warnings/errors.
4. **Production Bundle**: `npm run build` outputs clean `dist/` assets.
5. **Container Health Check**: Docker container starts `node server.ts` (or `npx tsx server.ts`) on port `3000` and passes `GET /api/health`.
6. **Secrets Hygiene**: `.env.example` contains placeholders only; `GEMINI_API_KEY` is injected strictly on the server runtime.
