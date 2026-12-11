import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

describe('Firestore Security Rules Hardening & Parity Audit', () => {
  const root = process.cwd();
  const rules = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf-8');
  const draftRules = fs.readFileSync(path.join(root, 'DRAFT_firestore.rules'), 'utf-8');
  const blueprintRaw = fs.readFileSync(path.join(root, 'firebase-blueprint.json'), 'utf-8');

  it('keeps firestore.rules synchronized identically with DRAFT_firestore.rules', () => {
    assert.equal(rules, draftRules);
  });

  it('enforces default-deny fallback and email verification helpers', () => {
    assert.match(rules, /match \/{document=\*\*} \{\s*allow read, write: if false;/);
    assert.match(rules, /function isVerifiedUser\(\)/);
    assert.match(rules, /request\.auth\.token\.email_verified == true/);
  });

  it('enforces binary CV chunk storage, sharedWithUids employer isolation, and mediaAssets rules', () => {
    assert.match(rules, /function isValidBinaryChunk\(data, parentId\)/);
    assert.match(rules, /function isValidMediaAsset\(data\)/);
    assert.match(rules, /match \/resumes\/\{resumeId\}[\s\S]*match \/fileChunks\/\{chunkId\}/);
    assert.match(rules, /'sharedWithUids' in get\(\/databases\/\$\(database\)\/documents\/resumes\/\$\(resumeId\)\)\.data/);
    assert.match(rules, /match \/mediaAssets\/\{assetId\}[\s\S]*match \/fileChunks\/\{chunkId\}/);
  });

  it('allows job applications to reference attached resumeId/file metadata without breaking employer stage updates', () => {
    assert.match(rules, /function isValidJobApplication\(data\)[\s\S]*'resumeId', 'resumeFileName', 'hasStoredFile'/);
    assert.match(rules, /affectedKeys\(\)\.hasOnly\(\['status', 'updatedAt'\]\)/);
  });

  it('supports participant read-receipt resets and unread counters on messageThreads while keeping messages immutable', () => {
    assert.match(rules, /'employerUnreadCount', 'candidateUnreadCount'/);
    assert.match(rules, /incoming\(\)\.employerUnreadCount == 0/);
    assert.match(rules, /incoming\(\)\.candidateUnreadCount == 0/);
    assert.match(rules, /match \/messages\/\{messageId\}[\s\S]*allow update: if false;/);
  });

  it('documents new entities and paths in firebase-blueprint.json', () => {
    const blueprint = JSON.parse(blueprintRaw) as {
      entities: Record<string, unknown>;
      firestore: Record<string, unknown>;
    };
    assert.ok(blueprint.entities.BinaryChunk);
    assert.ok(blueprint.entities.MediaAsset);
    assert.ok(blueprint.entities.EmployerResume);
    assert.ok(blueprint.entities.ResumeBankExtraction);
    assert.ok(blueprint.firestore['/resumes/{resumeId}/fileChunks/{chunkId}']);
    assert.ok(blueprint.firestore['/mediaAssets/{assetId}']);
    assert.ok(blueprint.firestore['/mediaAssets/{assetId}/fileChunks/{chunkId}']);
    assert.ok(blueprint.firestore['/employerResumes/{resumeId}']);
    assert.ok(blueprint.firestore['/employerResumes/{resumeId}/fileChunks/{chunkId}']);
    assert.ok(blueprint.firestore['/resumeBankExtractions/{rowId}']);
  });

  it('enforces verified employer/admin RBAC on Resume Bank collections and blocks suspended employers', () => {
    assert.match(rules, /function isVerifiedEmployer\(\)[\s\S]*accountStatus != 'SUSPENDED'/);
    assert.match(rules, /function isValidEmployerExperienceEntry\(entry\)/);
    assert.match(rules, /entry\.start is string && entry\.start\.size\(\) <= 40/);
    assert.match(rules, /function isValidEmployerResume\(data\)/);
    assert.match(rules, /data\.experiences\.size\(\) <= 3/);
    assert.match(rules, /data\.softwareSkills\.size\(\) <= 7/);
    assert.match(
      rules,
      /data\.softwareSkills\.hasOnly\(\['None', 'Office', 'PDF', 'SharePoint', 'ERP', 'Shop Drawing', 'Planning'\]\)/
    );
    assert.match(rules, /data\.city in \['', 'Out of Cairo', 'Cairo', 'Giza'\]/);
    assert.match(rules, /data\.englishLevel in \['', 'Basic', 'Good', 'Very Good', 'Fluent', 'Native'\]/);
    assert.match(rules, /function isValidResumeBankExtraction\(data\)/);
    assert.match(rules, /match \/employerResumes\/\{resumeId\}[\s\S]*allow update:[\s\S]*affectedKeys\(\)\.hasOnly\(\[[\s\S]*'softwareSkills', 'updatedAt'/);
    assert.match(rules, /match \/employerResumes\/\{resumeId\}[\s\S]*match \/fileChunks\/\{chunkId\}/);
    assert.match(rules, /match \/resumeBankExtractions\/\{rowId\}/);
    assert.match(rules, /match \/resumes\/\{resumeId\}[\s\S]*allow list:[\s\S]*isVerifiedEmployer\(\)/);
  });

  it('validates seekerProfiles public profileSlug, profileThemeId, and update field whitelist', () => {
    assert.match(rules, /function isValidSeekerProfile\(data\)[\s\S]*'profileSlug', 'profileThemeId'/);
    assert.match(rules, /data\.profileSlug\.matches\('\^\[a-z0-9\]\+\(-\[a-z0-9\]\+\)\*\$'\)/);
    assert.match(
      rules,
      /data\.profileThemeId in \['', 'cobalt-horizon', 'emerald-architect', 'terracotta-studio', 'indigo-executive', 'amber-industrial'\]/
    );
    assert.match(
      rules,
      /match \/seekerProfiles\/\{userId\}[\s\S]*affectedKeys\(\)\.hasOnly\(\[[\s\S]*'profileSlug', 'profileThemeId'/
    );
    const blueprint = JSON.parse(blueprintRaw) as {
      entities: { SeekerProfile?: { properties?: Record<string, unknown> } };
    };
    assert.ok(blueprint.entities.SeekerProfile?.properties?.profileSlug);
    assert.ok(blueprint.entities.SeekerProfile?.properties?.profileThemeId);
  });

  it('secures anonymized interviewSalarySummaries and optional categorySlug on interviewMonitors', () => {
    assert.match(rules, /function isValidInterviewMonitor\(data\)[\s\S]*'categorySlug'/);
    assert.match(rules, /function isValidInterviewSalaryBucket\(bucket\)/);
    assert.match(rules, /function isValidInterviewSalarySummary\(data\)/);
    assert.match(rules, /match \/interviewSalarySummaries\/\{summaryId\}[\s\S]*isVerifiedEmployer\(\)/);
    const blueprint = JSON.parse(blueprintRaw) as {
      entities: {
        InterviewMonitor?: { properties?: Record<string, unknown> };
        InterviewSalarySummary?: unknown;
      };
      firestore: Record<string, unknown>;
    };
    assert.ok(blueprint.entities.InterviewMonitor?.properties?.categorySlug);
    assert.ok(blueprint.entities.InterviewSalarySummary);
    assert.ok(blueprint.firestore['/interviewSalarySummaries/{summaryId}']);
  });

  it('enforces interviewJobTitles list validation on siteConfig/dropdowns and documents it in blueprint', () => {
    assert.match(rules, /function isValidSiteDropdowns\(data\)[\s\S]*'interviewJobTitles'/);
    assert.match(rules, /isValidDropdownList\(data\.interviewJobTitles\)/);
    const blueprint = JSON.parse(blueprintRaw) as {
      entities: { SiteConfig?: { properties?: Record<string, unknown> } };
    };
    assert.ok(blueprint.entities.SiteConfig?.properties?.interviewJobTitles);
  });

  it('validates includeMonthlyPackage and custom social share image fields on jobs and savedJobs', () => {
    assert.match(rules, /function isValidJobShareImageUrl\(val\)/);
    assert.match(rules, /function isValidJob\(data\)[\s\S]*'includeMonthlyPackage'/);
    assert.match(rules, /'shareImageMode', 'shareImageUrl', 'shareImageWidth', 'shareImageHeight'/);
    assert.match(
      rules,
      /match \/jobs\/\{jobId\}[\s\S]*affectedKeys\(\)\.hasOnly\([\s\S]*'includeMonthlyPackage'[\s\S]*'shareImageMode'/
    );
    assert.match(rules, /function isValidSavedJob\(data\)[\s\S]*'includeMonthlyPackage'/);

    const blueprint = JSON.parse(blueprintRaw) as {
      entities: {
        Job?: { properties?: Record<string, unknown> };
        SavedJob?: { properties?: Record<string, unknown> };
      };
    };
    assert.ok(blueprint.entities.Job?.properties?.includeMonthlyPackage);
    assert.ok(blueprint.entities.Job?.properties?.shareImageMode);
    assert.ok(blueprint.entities.Job?.properties?.shareImageUrl);
    assert.ok(blueprint.entities.Job?.properties?.shareImageWidth);
    assert.ok(blueprint.entities.Job?.properties?.shareImageHeight);
    assert.ok(blueprint.entities.SavedJob?.properties?.includeMonthlyPackage);
  });

  it('enforces admin moderation rules on seekerProfiles, siteConfig/catalogModeration, and auditLogs', () => {
    assert.match(
      rules,
      /function isValidSeekerProfile\(data\)[\s\S]*'moderationStatus', 'preSuspendPrivacy', 'moderationNote'/
    );
    assert.match(rules, /moderationStatus != 'SUSPENDED'/);
    assert.match(
      rules,
      /match \/seekerProfiles\/\{userId\}[\s\S]*allow update:[\s\S]*incoming\(\)\.privacy == 'HIDDEN'/
    );
    assert.match(rules, /function isValidCatalogModeration\(data\)/);
    assert.match(
      rules,
      /match \/siteConfig\/\{configId\}[\s\S]*configId == 'catalogModeration' && isValidCatalogModeration\(incoming\(\)\)/
    );
    assert.match(
      rules,
      /function isValidAuditLog\(data\)[\s\S]*'SEEKER_PROFILE_MODERATED', 'SEEKER_PROFILE_DELETED'/
    );

    const blueprint = JSON.parse(blueprintRaw) as {
      entities: {
        SeekerProfile?: { properties?: Record<string, unknown> };
        SiteConfig?: { properties?: Record<string, unknown> };
        AuditLog?: { properties?: { action?: { enum?: string[] } } };
      };
    };
    assert.ok(blueprint.entities.SeekerProfile?.properties?.moderationStatus);
    assert.ok(blueprint.entities.SeekerProfile?.properties?.preSuspendPrivacy);
    assert.ok(blueprint.entities.SeekerProfile?.properties?.moderationNote);
    assert.ok(blueprint.entities.SiteConfig?.properties?.hiddenSeekerUids);
    assert.ok(blueprint.entities.SiteConfig?.properties?.deletedSeekerUids);
    assert.ok(
      blueprint.entities.AuditLog?.properties?.action?.enum?.includes('SEEKER_PROFILE_MODERATED')
    );
    assert.ok(
      blueprint.entities.AuditLog?.properties?.action?.enum?.includes('SEEKER_PROFILE_DELETED')
    );
  });

  it('restricts /adminSecrets/{secretKey} exclusively to verified admins and documents AdminSecret in blueprint', () => {
    assert.match(rules, /function isValidAdminSecret\(data\)/);
    assert.match(rules, /match \/adminSecrets\/\{secretKey\}[\s\S]*allow get: if isAdmin\(\) && isValidId\(secretKey\);/);
    assert.match(rules, /match \/adminSecrets\/\{secretKey\}[\s\S]*allow list: if isAdmin\(\);/);
    assert.match(rules, /match \/adminSecrets\/\{secretKey\}[\s\S]*allow create, update: if isAdmin\(\)/);
    assert.match(rules, /match \/adminSecrets\/\{secretKey\}[\s\S]*allow delete: if isAdmin\(\) && isValidId\(secretKey\);/);

    const blueprint = JSON.parse(blueprintRaw) as {
      entities: { AdminSecret?: { properties?: Record<string, unknown> } };
      firestore: Record<string, unknown>;
    };
    assert.ok(blueprint.entities.AdminSecret?.properties?.key);
    assert.ok(blueprint.entities.AdminSecret?.properties?.value);
    assert.ok(blueprint.entities.AdminSecret?.properties?.category);
    assert.ok(blueprint.firestore['/adminSecrets/{secretKey}']);
  });

  it('validates optional Arabic localization (*Ar) fields on jobs in rules and blueprint', () => {
    for (const key of [
      'titleAr',
      'companyNameAr',
      'descriptionAr',
      'requirementsAr',
      'noticePeriodAr',
      'benefitsAr',
      'screeningQuestionAr',
    ]) {
      assert.match(
        rules,
        new RegExp(`function isValidJob\\(data\\)[\\s\\S]*'${key}'`),
        `Expected ${key} in isValidJob`
      );
      assert.match(
        rules,
        new RegExp(`match /jobs/\\{jobId\\}[\\s\\S]*'${key}'`),
        `Expected ${key} in /jobs/{jobId} update whitelist`
      );
    }

    const blueprint = JSON.parse(blueprintRaw) as {
      entities: { Job?: { properties?: Record<string, unknown> } };
    };
    for (const key of [
      'titleAr',
      'companyNameAr',
      'descriptionAr',
      'requirementsAr',
      'noticePeriodAr',
      'benefitsAr',
      'screeningQuestionAr',
    ]) {
      assert.ok(blueprint.entities.Job?.properties?.[key], `Missing ${key} in Job blueprint`);
    }
  });

  it('allows SYSTEM_DATA_RESET audit log action for verified admin resets in rules and blueprint', () => {
    assert.match(rules, /function isValidAuditLog\(data\)[\s\S]*'SYSTEM_DATA_RESET'/);
    const blueprint = JSON.parse(blueprintRaw) as {
      entities: { AuditLog?: { properties?: { action?: { enum?: string[] } } } };
    };
    assert.ok(blueprint.entities.AuditLog?.properties?.action?.enum?.includes('SYSTEM_DATA_RESET'));
  });

  it('validates catalogModeration job pause/delete tracking and safe admin job deletion in rules and blueprint', () => {
    assert.match(rules, /function isValidCatalogModeration\(data\)[\s\S]*'pausedJobIds', 'deletedJobIds'/);
    assert.match(
      rules,
      /match \/jobs\/\{jobId\}[\s\S]*allow delete: if isVerifiedUser\(\) && isValidId\(jobId\) && \(\s*isAdmin\(\) \|\|\s*\(resource != null && existing\(\)\.ownerUid == request\.auth\.uid\)\s*\);/
    );
    const blueprint = JSON.parse(blueprintRaw) as {
      entities: { SiteConfig?: { properties?: Record<string, unknown> } };
    };
    assert.ok(blueprint.entities.SiteConfig?.properties?.pausedJobIds);
    assert.ok(blueprint.entities.SiteConfig?.properties?.deletedJobIds);
  });
});

