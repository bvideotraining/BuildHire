# Phase 6: Resume Upload/Parsing, Resume Builder + ATS Checker & CV Screening

## Implemented Components & Backend Routes

1. **Server-Side Gemini AI & File Verification (`/server.ts`)**
   - **`POST /api/resumes/parse`**: Authenticates the caller's Firebase ID token (`emailVerified === true` required), enforces a 5 MB limit and `.pdf` / `.docx` / `.txt` extension check, validates magic-byte signatures (`%PDF-` or `PK` ZIP container), extracts `.docx` text via `mammoth`, and calls Gemini (`gemini-4-hydrogen`) with a strict JSON `responseSchema` to return a structured `ParsedResumeProfile`.
   - **`POST /api/resumes/ats-analyze`**: Evaluates resume text against any BuildHire role or custom target requirements and returns `atsScore` (`0–100`), `matchedKeywords`, `missingKeywords`, `formattingChecks`, and `improvements`.
   - **`POST /api/resumes/screen-candidate`**: Evaluates candidate credentials against employer job requirements and returns `matchScore`, `matchedSkills`, `missingCertsOrSkills`, `recommendation` (`STRONG_FIT` | `GOOD_FIT` | `PARTIAL_FIT` | `LOW_FIT`), and `rationale`.

2. **Client Modules (`src/lib/resumesApi.ts` & `src/components/phase6/`)**
   - **`ResumeUploadZone.tsx`**: Drag-and-drop and click-to-upload zone with 4-step analysis pipeline (`Format & 5 MB Check` -> `Signature & Virus Scan` -> `Gemini AI Extraction` -> `JSON Profile Review`), editable form + raw JSON toggle view, sample CV testing flow, primary CV toggle, sync-to-Seeker-Profile action, and Firestore `/resumes/{resumeId}` CRUD.
   - **`ResumeBuilderAts.tsx`**: Live ATS-friendly CV builder, clean text/print PDF export, and Gemini ATS auditor that saves scores directly to Firestore.
   - **`CvScreeningPanel.tsx`**: Employer/Admin workspace (`<ProtectedRoute allowedRoles={['EMPLOYER', 'ADMIN']} />`) to screen incoming applicants or candidate summaries and persist immutable reports to `/screeningReports/{reportId}`.

3. **Security & Schema Alignment**
   - `firebase-blueprint.json`, `DRAFT_firestore.rules`, `firestore.rules`, and `security_spec.md` enforce strict owner-only PII isolation on `/resumes/{resumeId}` and employer-scoped immutable audit reports on `/screeningReports/{reportId}`.
