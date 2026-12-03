# BuildHire — Phase 8: English (CEFR) & Technical Assessments

## Scope Delivered
- **AssessmentCenter (`src/components/phase8/AssessmentCenter.tsx`)**:
  - **6 Bilingual Assessment Tracks**: English Proficiency (`ENGLISH_CEFR` with CEFR A1–C2 grading), Cognitive & Numerical Aptitude (`COGNITIVE_APTITUDE`), Microsoft Excel BOQ & Finance (`MICROSOFT_EXCEL`), Autodesk AutoCAD (`AUTOCAD`), Autodesk Revit BIM (`REVIT`), and Oracle Primavera P6 (`PRIMAVERA_P6`).
  - **Timed Randomized Sessions**: Draws up to 5 active questions via Fisher-Yates shuffle (`buildRandomizedTestSession`), randomizes answer choice order per attempt, runs a live 1-second `MM:SS` countdown clock, and auto-submits when the timer hits `00:00`.
  - **Automated Scoring & CEFR Grading**: Scores responses immediately (`scorePercent`, `correctCount`), computes CEFR level (`A1`–`C2` via `computeCefrLevel`) for English assessments, persists immutable records to `/assessmentAttempts/{attemptId}`, and reveals per-question explanations.
  - **Verifiable Certificate Generation & Export (`CertificatePreviewCard.tsx`)**: Automatically mints `/assessmentCertificates/{certificateId}` (`VALID`) when `scorePercent >= 70`, supports client-side SVG download and print/PDF export, and includes a public Certificate Verification Lookup (`verifyCertificateById`) plus admin revocation.
- **Admin Question Bank Manager (`src/components/phase8/AdminQuestionBank.tsx`)**:
  - Protected by `<ProtectedRoute allowedRoles={['ADMIN']} />`.
  - Supports seeding all 30 bilingual default questions (`seedAssessmentQuestionsToFirestore`), creating/editing/toggling active status/deleting questions in `/assessmentQuestions/{questionId}`, and filtering by track or keyword.

## Security & Rules (`firestore.rules`)
- `/assessmentQuestions/{questionId}`: Read restricted to verified users (`isVerifiedUser()`); write (`create`, `update`, `delete`) strictly restricted to `isAdmin()`.
- `/assessmentAttempts/{attemptId}`: Immutable (`allow update: if false`); creation enforced for owner (`userUid == request.auth.uid`, `correctCount <= totalQuestions`, `createdAt == request.time`).
- `/assessmentCertificates/{certificateId}`: Public `get` by exact ID for verification; creation enforces `scorePercent >= 70`, `status == 'VALID'`, and ownership; only `isAdmin()` may update `status` (e.g., to `REVOKED`).
