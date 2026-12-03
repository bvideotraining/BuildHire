# Phase 7: Talent Search, Messaging & Hiring Pipeline

## Implemented Modules

1. **Talent Search Directory (`src/components/phase7/TalentSearch.tsx`)**
   - Protected for `EMPLOYER` and `ADMIN` roles via `<ProtectedRoute />`.
   - Filters candidates by keyword/city/skill, specialization track (all 9 BuildHire field & site-office tracks), availability status (`IMMEDIATE`, `TWO_WEEKS`, `ONE_MONTH`), certification (`OSHA`, `NEBOSH`, `PMP`, `NCCCO`, `CIPS`, `CMA`, `SHRM`, `CSCS`), and site relocation readiness.
   - Displays skills, certifications, availability `StatusMarker`, and profile completeness.
   - Includes **Invite to Apply** for active job postings (persisted to `/jobInvitations/{invitationId}`) and **Message** to open a direct conversation.

2. **Messaging & Invitations Inbox (`src/components/phase7/MessagingCenter.tsx`)**
   - Participant-scoped threads (`/messageThreads/{threadId}`) and immutable subcollection messages (`/messageThreads/{threadId}/messages/{messageId}`) enforced by Firestore Master Gate rules.
   - Displays received invitations for Job Seekers (`Accept` / `Decline`) and sent invitations for Employers.

3. **Hiring Pipeline Board (`src/components/phase7/HiringPipelineBoard.tsx`)**
   - Employer stage filter and transition controls (`SUBMITTED` -> `UNDER_REVIEW` -> `SHORTLISTED` -> `INTERVIEW` -> `HIRED` / `REJECTED`) synced with `/applications/{applicationId}` and linked directly to candidate messaging.
