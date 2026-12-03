# BuildHire — Phase 1: Product Plan

## 1. Sitemap (Bilingual EN / AR RTL)

All public routes support `/en/*` and `/ar/*` locale prefixes with full RTL layout mirroring, clean SEO slugs, dynamic Open Graph metadata, and server-side structured data.

### 1.1 Public & Discovery Routes
- `/` — Home (Hero Job Search, Trending Trades & Office Roles, Featured Employers, How It Works, Platform Stats, CTA)
- `/jobs` — Faceted Job Search (keyword `tsvector`, trade/department, location & radius, salary, certifications, employment type, accommodation/transport, date posted, saved search alerts)
- `/jobs/[slug]` — Public Job Detail (SEO URL, `JobPosting` JSON-LD, sticky Apply action, UTM Social Share drawer + 1080×1080 / 1080×1920 QR image generator)
- `/companies` — Verified Employer Directory
- `/companies/[slug]` — Employer Public Profile (logo, cover, sector, safety record, active projects, benefits, open roles)
- `/talent` — Public Candidate Directory Preview (anonymized/public profiles filtered by trade, certifications, test badges)
- `/candidates/[username]` — Candidate Public Portfolio & Verified Credentials (respects `public` / `employers_only` / `hidden` privacy controls)
- `/assessments` — Assessment Center Overview (English CEFR, Cognitive Aptitude, Microsoft Excel, AutoCAD, Revit, Primavera P6 + EEO/non-clinical compliance notice)
- `/pricing` — Employer Subscription & Credit Plans (configurable via Admin)
- `/blog` & `/blog/[slug]` — Industry Guides, Safety & Hiring Insights (CMS-managed)
- `/pages/[slug]` — Dynamic CMS Pages (`/about`, `/contact`, `/terms`, `/privacy`, `/faq`, custom landing pages)

### 1.2 Authentication & Onboarding Routes
- `/auth/login` — Email/Password & Google Sign-In
- `/auth/register/seeker` — Job Seeker Registration & 4-Step Onboarding Wizard
- `/auth/register/employer` — Employer Registration & Company Verification Wizard
- `/auth/verify-email` — Email Verification Handler
- `/auth/reset-password` — Password Reset Request & Token Confirmation

### 1.3 Job Seeker Portal (`/seeker/*`)
- `/seeker/dashboard` — Overview, Profile Completeness Meter, Application Statuses, Recommended Roles
- `/seeker/profile` — Profile Editor (Field Trades, Engineering, Administrative Office Assistant, HR, Accounting & Finance, Procurement, Office Boy / Office Support), Work History, Education, Skills, Certifications & Expiry Tracker, Portfolio Photos, Privacy Controls
- `/seeker/resumes` — Resume Manager (PDF/DOCX upload, virus-scan status, multiple versions, Gemini CV extraction review & confirmation)
- `/seeker/resume-builder` — ATS-Compatible Resume Studio (6–8 single-column templates, live preview, ATS score checker, text-selectable PDF & DOCX export)
- `/seeker/applications` — Submitted Applications & Stage Timeline
- `/seeker/saved` — Saved Jobs & Saved Search Alert Rules
- `/seeker/assessments` — Assessment Runner (timed tests, tab-switch anti-cheat warnings, certificates, profile badge visibility toggles)
- `/seeker/messages` — Employer Conversations & Invitations
- `/seeker/settings` — Notification Preferences, Language/Theme, GDPR Data Export & Account Deletion

### 1.4 Employer Portal (`/employer/*`)
- `/employer/dashboard` — Hiring KPIs, Active Jobs, UTM Social Share Attribution, Credit Usage
- `/employer/company` — Company Profile Editor (sector, safety record, active projects, locations, verification documents)
- `/employer/jobs` — Job Manager (Draft, Scheduled, Pending Approval, Published, Paused, Expired, Archived; Duplicate action)
- `/employer/jobs/new` & `/employer/jobs/[id]/edit` — Rich-Text Job Composer & Knockout/Screening Questions
- `/employer/jobs/[id]/pipeline` — Assistive CV Screening & Kanban Pipeline (`New -> Screened -> Interview -> Offer -> Hired / Rejected`, transparent "Why this score" breakdown)
- `/employer/talent` — Talent Search (trade/role, skills, certifications, experience, location, availability, salary, language, test scores, verified status, plan credit metering)
- `/employer/pools` — Saved Talent Pools & Private Recruiter Notes
- `/employer/messages` — Candidate Messaging & Job Invitations
- `/employer/team` — Multi-Seat Team Management (`Owner`, `Recruiter`, `Viewer`) & Billing/Credits

### 1.5 Admin & CMS Console (`/admin/*`)
- `/admin/dashboard` — Executive Metrics (users, jobs, applications, tests taken, plan usage, UTM trends)
- `/admin/users` — User Directory, Role Assignments, Suspensions, GDPR Requests
- `/admin/employers` — Employer Verification & Approval Queue
- `/admin/jobs` — Job Moderation Queue & Flagged Content Reports
- `/admin/assessments` — Question Bank CRUD (English, Cognitive, Excel, AutoCAD, Revit, Primavera), Difficulty & CSV Import
- `/admin/cms/pages` — Block-Based Page Builder (Hero, Text, Image, Columns, CTA, Testimonials, FAQ, Pricing, Job Feed), SEO Fields, Draft/Preview, Revision History
- `/admin/cms/menus` — Header & Footer Menu Builder
- `/admin/taxonomies` — Trades, Site-Office Categories, Skills, Certifications, Industries
- `/admin/settings` — Brand/Site Settings, Email Templates, Plan Credit Limits, Feature Flags
- `/admin/audit-logs` — Immutable Security & Governance Audit Trail

---

## 2. Core User Flows

### Flow A: Job Seeker Registration, Onboarding & Verified Credentials
1. User selects **Job Seeker** registration (Email/Password or Google Sign-In) and verifies email.
2. **4-Step Onboarding Wizard**:
   - *Step 1 (Role & Track)*: Choose primary track—Field & Trades, Engineering & Site Leadership, or Corporate & Site-Office Operations (Administrative Office Assistant, Human Resources, Accounting & Finance, Procurement, Office Boy / Office Support)—plus years of experience and languages.
   - *Step 2 (Experience & Site Logistics)*: Add work history, expected salary, availability, shift tolerance, remote site willingness, and relocation preferences.
   - *Step 3 (Certifications & Licenses)*: Add structured tickets (OSHA, NEBOSH, CSCS, PMP, Crane/Forklift, CPA/ACCA, SHRM/CIPD, CIPS) with issuing body, credential ID, and expiry date.
   - *Step 4 (Resume & Privacy)*: Upload PDF/DOCX for AI extraction (with mandatory user review before applying to profile) or launch ATS Resume Studio, then set visibility (`Public`, `Employers Only`, `Hidden`).
3. System computes the **Profile Completeness Meter** and unlocks targeted job matching.

### Flow B: Job Discovery, Social Sharing & Sticky Application
1. Candidate searches `/jobs` using PostgreSQL `tsvector` full-text keywords, trade/department filters, radius, salary, certifications, accommodation/transport, and date posted.
2. User can save any filter set as a **Saved Search** with instant or digest email alerts.
3. On `/jobs/[slug]`, clicking **Share** opens official share URLs (Facebook, X, LinkedIn, Telegram, WhatsApp), mobile Web Share API, Copy Link, and an interactive **Instagram / Snapchat Branded Share Card Generator** exporting **1080×1080** and **1080×1920** PNGs with job details and a UTM-tagged QR code.
4. Clicking **Apply** opens the sticky application drawer: select resume version, answer screening/knockout questions, review consent, and submit (`applications` + `application_answers` + employer/candidate notifications).

### Flow C: Employer Job Publishing, Assistive CV Screening & Talent Search
1. Employer Owner or Recruiter creates a job post (`Draft` -> `Scheduled` or `Published`, optionally routed to Admin approval queue) with structured requirements and knockout questions.
2. Incoming applications are scored **assistively** by a deterministic rules engine (certifications match, trade/role alignment, experience delta, required skills, knockout compliance) displaying an itemized **"Why this score"** card. Human recruiters make all shortlist/reject decisions.
3. Recruiters drag or move candidates across Kanban stages (`New -> Screened -> Interview -> Offer -> Hired / Rejected`), triggering audit logs and optional candidate status emails.
4. In `/employer/talent`, recruiters search public candidates (respecting plan credit limits), save profiles to **Talent Pools**, attach **private team notes**, send **Apply Invitations**, and start in-app message threads.

### Flow D: Timed Technical & Cognitive Assessments
1. Candidate opens `/assessments`, reads the mandatory non-clinical / equal-opportunity screening disclaimer, and starts an assessment (English CEFR A1–C2, Cognitive Aptitude, Excel, AutoCAD, Revit, or Primavera P6).
2. Server generates a randomized question & option sequence and tracks the countdown timer (`test_attempts`) plus browser tab-switch warnings.
3. Upon submission, the scoring worker grades responses, assigns CEFR level or percentile, generates a verifiable PDF certificate, and lets the candidate toggle whether the badge appears on their public profile.

### Flow E: Admin CMS Page Builder & Platform Governance
1. Admin opens `/admin/cms/pages`, edits blocks (Hero, Rich Text, Columns, CTA, Testimonials, FAQ, Pricing, Job Feed), configures SEO slug/meta/OG fields, previews changes, and publishes while preserving an immutable snapshot in `cms_page_revisions`.
2. Admin moderates flagged jobs, verifies employer registration documents, imports CSV test questions, edits trade/office taxonomies, toggles feature flags, and inspects `audit_logs`.

---

## 3. Role & Permission Matrix

| Resource / Action | Public Guest | Job Seeker | Employer Viewer | Employer Recruiter | Employer Owner | Platform Admin |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| View CMS Pages, Blog & Published Jobs | Yes | Yes | Yes | Yes | Yes | Yes |
| View Public Candidate Profiles | Preview Only | Yes | Yes (Credit Rules) | Yes (Credit Rules) | Yes (Credit Rules) | Full |
| Manage Own Seeker Profile, Certs & Privacy | — | Yes | — | — | — | Full |
| Upload/Build Resumes & Run ATS Check | — | Yes | — | — | — | Full |
| Apply to Jobs & Track Applications | — | Yes | — | — | — | Full |
| Take Assessments & Toggle Profile Badges | — | Yes | — | — | — | Full |
| View Company Dashboard & Screening Kanban | — | — | Read-Only | Yes | Yes | Full |
| Add Private Candidate Notes & Talent Pools | — | — | — | Yes | Yes | Full |
| Move Kanban Stages, Invite & Message Talent | — | — | — | Yes | Yes | Full |
| Create / Edit / Pause / Archive Company Jobs | — | — | — | Yes | Yes | Full |
| Edit Company Profile, Team Seats & Billing | — | — | — | — | Yes | Full |
| Verify Employers & Moderate/Approve Jobs | — | — | — | — | — | Yes |
| Manage Test Question Bank & CSV Import | — | — | — | — | — | Yes |
| Manage CMS Pages, Menus, Taxonomies & Flags | — | — | — | — | — | Yes |
| View Platform Audit Logs & GDPR Exports | — | Own Data Only | — | — | — | Full |

---

## 4. Entity-Relationship Diagram (Mermaid)

```mermaid
erDiagram
    users ||--o{ user_roles : has
    roles ||--o{ user_roles : assigned_to
    users ||--o| job_seeker_profiles : owns
    users ||--o{ company_members : belongs_to
    employer_companies ||--o{ company_members : employs

    job_seeker_profiles ||--o{ work_experiences : has
    job_seeker_profiles ||--o{ education : has
    job_seeker_profiles ||--o{ user_skills : has
    skills ||--o{ user_skills : referenced_in
    job_seeker_profiles ||--o{ user_certifications : holds
    certifications ||--o{ user_certifications : defines

    users ||--o{ resumes : owns
    resumes ||--o{ resume_versions : versions
    resume_templates ||--o{ resume_versions : styles

    employer_companies ||--o{ jobs : posts
    job_categories ||--o{ jobs : categorizes
    jobs ||--o{ job_screening_questions : asks
    jobs ||--o{ applications : receives
    users ||--o{ applications : submits
    resume_versions ||--o{ applications : attached_to
    application_stages ||--o{ applications : tracks
    applications ||--o{ application_answers : includes
    job_screening_questions ||--o{ application_answers : answers

    users ||--o{ saved_jobs : saves
    jobs ||--o{ saved_jobs : bookmarked_by
    users ||--o{ saved_searches : configures
    jobs ||--o{ share_events : tracked_for

    employer_companies ||--o{ talent_pools : curates
    talent_pools ||--o{ talent_pool_items : contains
    job_seeker_profiles ||--o{ talent_pool_items : listed_in
    employer_companies ||--o{ candidate_notes : records
    job_seeker_profiles ||--o{ candidate_notes : annotated_on

    conversations ||--o{ messages : contains
    users ||--o{ messages : sends

    tests ||--o{ test_questions : contains
    tests ||--o{ test_attempts : taken_in
    users ||--o{ test_attempts : completes
    test_attempts ||--o{ test_answers : records
    test_questions ||--o{ test_answers : answered_by

    users ||--o{ notifications : receives
    users ||--o| notification_preferences : configures

    cms_pages ||--o{ cms_blocks : renders
    cms_pages ||--o{ cms_page_revisions : snapshots
    menus ||--o{ menu_items : structures
    users ||--o{ audit_logs : triggers
```
