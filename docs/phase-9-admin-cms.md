# BuildHire — Phase 9: Admin Dashboard & CMS

## Scope Delivered
- **AdminDashboard (`src/components/phase9/AdminDashboard.tsx`)**:
  - Protected by `<ProtectedRoute allowedRoles={['ADMIN']} />` and backed by `isAdmin()` Firestore security checks.
  - **Analytics & Revenue (`AdminAnalyticsCharts.tsx`)**: KPI summary strip plus two interactive Recharts visualizations (`BarChart` stacked monthly revenue across Subscriptions, Featured Jobs, and Assessments; `AreaChart` cumulative Job Seeker & Employer growth plus monthly signups) with `6M` / `12M` range toggles.
  - **Users Management**: Search/filter verified users, update `primaryRole` (`JOB_SEEKER`, `EMPLOYER`, `ADMIN`), and suspend or reactivate accounts (`accountStatus`), automatically logging each action to `/auditLogs`.
  - **Employer Verification Queue**: Review company safety records (`safetyRecordText`) and approve (`VERIFIED`), reject (`REJECTED`), or reset (`PENDING`) contractor organizations in `/employerCompanies`.
  - **Job Postings Moderation**: Filter, publish, pause, toggle urgent flags, or delete `/jobs` postings across employers.
  - **Site-Wide Activity Logs**: Searchable, severity-filtered view of immutable `/auditLogs` records.
  - **Bilingual CMS (`AdminCmsManager.tsx`)**: Create, edit, publish, archive, and delete EN/AR banners, safety advisories, announcements, and contractor tier cards in `/cmsContent`.

## Security & Rules (`firestore.rules`)
- `/auditLogs/{logId}`: Append-only (`allow update, delete: if false`); `get`, `list`, and `create` strictly limited to `isAdmin()` with server timestamps (`request.time`).
- `/platformMetrics/{metricId}`: Restricted exclusively to `isAdmin()` with non-negative numeric revenue and integer user count checks.
- `/cmsContent/{blockId}`: Publicly readable only when `status == 'PUBLISHED'`; all writes restricted to `isAdmin()`.
- `/users/{userId}`: Regular users are blocked from modifying `primaryRole` or `accountStatus` (`affectedKeys().hasOnly(...)`).
