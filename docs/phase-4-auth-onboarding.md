# Phase 4 — Authentication, Protected Routes & Role Onboarding

## Implemented Modules
1. **`src/context/AuthContext.tsx`**
   - Wraps Firebase Authentication (`onAuthStateChanged`), exposing `user`, `userDoc`, `effectiveRole`, `isAdmin`, `loading`, `busy`, `authError`, and `emailProviderDisabled`.
   - Supports **Email/Password registration** (`createUserWithEmailAndPassword` + `updateProfile` + `sendEmailVerification`), **Email/Password sign-in**, **Password Reset** (`sendPasswordResetEmail`), **Google Sign-In** (`signInWithPopup`), verification reload (`user.reload()`), and sign-out.
   - Buffers pending role/specialization metadata in `sessionStorage` until `user.emailVerified === true`, then atomically creates `/users/{uid}` and `/users/{uid}/private/account` matching strict Firestore rules.

2. **`src/components/phase4/ProtectedRoute.tsx`**
   - Reusable route/section wrapper enforcing:
     1. Loading state (`Skeleton`)
     2. Authenticated session check
     3. Email verification gate (`requireVerified`, default `true`) with Resend & Refresh Status actions
     4. Role-based access check (`allowedRoles`: `'JOB_SEEKER' | 'EMPLOYER' | 'ADMIN'`)

3. **`src/components/phase4/AuthForms.tsx`**
   - Bilingual EN/AR registration, sign-in, and password reset interface.
   - Separate role selection (`JOB_SEEKER` vs `EMPLOYER`) and 9 specialization tracks covering both Field/Engineering/HSE and Site-Office/Corporate support (`ADMIN_ASSISTANT`, `HUMAN_RESOURCES`, `ACCOUNTING_FINANCE`, `PROCUREMENT`, `OFFICE_SUPPORT`).
   - Inline diagnostics for `auth/operation-not-allowed` with Firebase Console setup instructions for project `gen-lang-client-0603672287`.

4. **`src/components/phase4/OnboardingWizards.tsx`**
   - **Job Seeker Onboarding** (`ProtectedRoute` for `JOB_SEEKER` / `ADMIN`): 3-step wizard with live **Profile Completeness Meter (`0–100%`)**, logistics toggles (relocation, remote site, shift work), certifications/skills, privacy controls (`PUBLIC`, `EMPLOYERS_ONLY`, `HIDDEN`), and live Firestore persistence to `/seekerProfiles/{uid}`.
   - **Employer Onboarding** (`ProtectedRoute` for `EMPLOYER` / `ADMIN`): 3-step company setup with industry sector, workforce size, headquarters, HSE safety record statement, and live Firestore persistence to `/employerCompanies/{uid}` starting in `PENDING` verification status.

## Security Rules Sync (`firestore.rules` & `firebase-blueprint.json`)
- Added `SeekerProfile` (`/seekerProfiles/{userId}`) and `EmployerCompany` (`/employerCompanies/{companyId}`) entity schemas and hardened rules requiring `isVerifiedUser()`, `hasAll`/`hasOnly` keys, `affectedKeys().hasOnly(...)`, `createdAt == request.time`, and server-enforced `PENDING` initial employer verification status.
