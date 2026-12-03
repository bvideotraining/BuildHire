# BuildHire Security Specification (Phase 9 & Settings/RBAC)

## 1. Core Data Invariants
1. **Default Deny**: Any Firestore path not explicitly matched is denied (`allow read, write: if false`).
2. **No Self-Escalation**: Users creating `/users/{userId}` can only choose `JOB_SEEKER` or `EMPLOYER`, cannot self-assign `BLOGGER` or `ADMIN`, cannot set `accountStatus` to bypass suspension, and cannot mutate `uid`, `primaryRole`, or `accountStatus` after creation. Only `isAdmin()` may modify `primaryRole` or `accountStatus`.
3. **Immutable Site-Wide Audit Logs**: `/auditLogs/{logId}` are append-only (`allow update: if false; allow delete: if false;`), readable and creatable strictly by verified Platform Admins (`isAdmin()`), with `actorUid == request.auth.uid` and `createdAt == request.time`.
4. **Admin-Only Settings, RBAC & Revenue Metrics**: `/platformSettings/{settingId}` (`firebase`, `google`, `social`, `ai`) restricts all reads and writes exclusively to `isAdmin()`. `/rolePermissions/{roleId}` (`ADMIN`, `EMPLOYER`, `JOB_SEEKER`, `BLOGGER`) allows public schema read for UI role badges while restricting all creates/updates/deletes strictly to `isAdmin()`.
5. **Blogger & CMS Scope**: `/cmsContent/{blockId}` allows public reads only for `PUBLISHED` blocks, allows `isAdmin()` full CMS management, and allows verified `BLOGGER` users to author/edit `BLOG_ARTICLE` blocks where `updatedByUid == request.auth.uid`.
6. **Employer Verification & Job Moderation**: Only `isAdmin()` may transition `/employerCompanies/{companyId}.verificationStatus` (`PENDING` -> `VERIFIED` / `REJECTED`) or moderate/archive any `/jobs/{jobId}` posting across organizations.
7. **Phase 4–8 Protections Preserved**: PII isolation (`/users/{uid}/private`), resume ownership (`/resumes`), participant messaging Master Gate (`/messageThreads`), question bank admin gate (`/assessmentQuestions`), and passing-threshold certificates (`/assessmentCertificates`) remain intact.
8. **Strict Key & Size Enforcement**: Every create/update verifies `isValidId()`, exact allowed keys (`hasAll` / `hasOnly`), `affectedKeys().hasOnly(...)` on updates, string `.size()` bounds, and server timestamps (`request.time`).

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Job Seeker, Employer, or Blogger reading or mutating `/platformSettings/ai` -> Denied (`isAdmin()` required).
2. Non-admin updating `/rolePermissions/BLOGGER` to enable `canManageSettings: true` -> Denied (`isAdmin()` required).
3. New user signing up with `primaryRole: "BLOGGER"` or `"ADMIN"` -> Denied (`incoming().primaryRole in ['JOB_SEEKER', 'EMPLOYER']`).
4. Blogger attempting to publish a `HERO_BANNER` or `PRICING_PLAN` in `/cmsContent/{id}` -> Denied (Blogger restricted to `section == 'BLOG_ARTICLE'`).
5. Admin attempting to update or delete an existing `/auditLogs/{id}` entry -> Denied (`allow update, delete: if false`).
6. Non-admin creating `/auditLogs/{id}` impersonating an admin `actorUid` -> Denied (`isAdmin()` + `actorUid == request.auth.uid`).
7. Job Seeker updating own `/users/{uid}` document with `primaryRole: "ADMIN"` or `accountStatus: "ACTIVE"` -> Denied (`affectedKeys().hasOnly(...)`).
8. Unverified Employer reading `/platformMetrics` -> Denied (`isAdmin()` required).
9. Employer updating own `/employerCompanies/{id}` to `verificationStatus: "VERIFIED"` -> Denied (`incoming().verificationStatus == existing().verificationStatus`).
10. Admin writing `/platformSettings/ai` with `temperature: 5` or an unallowlisted model -> Denied (blueprint bounds enforced).
11. User adding shadow field `apiKeySecret: "xyz"` to `/platformSettings/ai` or `/platformSettings/google` -> Denied (`hasOnly` fails).
12. Admin forging past `updatedAt` on `/platformSettings/firebase` -> Denied (`updatedAt == request.time`).

