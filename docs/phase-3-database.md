# BuildHire — Phase 3: Database Schema, Migrations & Seed Data

## 1. PostgreSQL Prisma Schema (`prisma/schema.prisma`)
- **16 PostgreSQL Enums**: `UserRole`, `CompanyMemberRole`, `SpecializationTrack` (covering field trades, engineering, BIM/planning, HSE safety, `ADMIN_ASSISTANT`, `HUMAN_RESOURCES`, `ACCOUNTING_FINANCE`, `PROCUREMENT`, and `OFFICE_SUPPORT`), `ProfilePrivacy`, `AvailabilityStatus`, `VerificationStatus`, `EmploymentType`, `ExperienceLevel`, `JobStatus`, `ApplicationStageType`, `VirusScanStatus`, `SharePlatform`, `TestTrack`, `QuestionDifficulty`, `CmsPageStatus`, `CmsBlockType`.
- **42 Normalized Models**: Complete relational coverage for identity/RBAC/audit logs, candidate profiles/experiences/education/skills/certifications/resumes/versions/templates, employer companies/team members/plans, jobs/screening questions/applications/answers/stages/saved searches/UTM share events, talent pools/private notes/conversations/messages/notifications, 6-track assessments/attempts/answers, and CMS pages/blocks/revisions/menus/settings/feature flags.
- **Soft Deletes & Indexing**: `deletedAt DateTime?` on mutable core entities (`User`, `JobSeekerProfile`, `WorkExperience`, `Education`, `UserCertification`, `Resume`, `ResumeVersion`, `EmployerCompany`, `CompanyMember`, `Job`, `Application`, `SavedSearch`, `TalentPool`, `CandidateNote`, `Conversation`, `Message`, `CmsPage`), composite B-tree indexes, unique constraints, and `Unsupported("tsvector")` fields.

## 2. SQL Migration (`prisma/migrations/0001_init/migration.sql`)
- Creates PostgreSQL `ENUM` types, tables, foreign-key constraints, partial active-record indexes (`WHERE "deleted_at" IS NULL`), and generated `STORED` `tsvector` columns with `GIN` indexes (`gin_jobs_search_tsv`, `gin_profiles_search_tsv`).

## 3. Live Workspace Persistence (Firebase Firestore & Hardened Security Rules)
- **`firebase-blueprint.json`**: Intermediate schema representation isolating PII (`/users/{userId}/private/{docId}`) from public role summaries and taxonomy catalogs.
- **`firestore.rules`**: Validated with `@firebase/eslint-plugin-security-rules`, enforcing default-deny catch-all, ID regex hardening, email-verified admin gates, anti-escalation role protections, and rule-enforced list queries.
- **`src/db/seedData.ts` & `prisma/seed.ts`**: 10 construction & office categories, 10 core skills, 8 industry certifications, 20 demo jobs (spanning engineering, trades, HR, finance, procurement, administrative assistant, and office boy/support), and 6 assessment tracks.
