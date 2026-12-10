import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildExperienceSummaryLine,
  computeYearsFromManualResume,
  inferSpecializationFromManualResume,
  mapManualResumeToTalentCard,
  sortManualResumesNewestFirst,
} from '../../src/lib/manualTalentMapper';
import type { EmployerResumeDoc } from '../../src/lib/resumeBankFirestore';
import type { ResumeBankExtractionRow } from '../../src/lib/resumeBankSheet';

function makeEmployerResume(overrides: Partial<EmployerResumeDoc> = {}): EmployerResumeDoc {
  return {
    id: 'emp_cv_abc123',
    uploadedByUid: 'emp-user-1',
    uploadedByName: 'HR Coordinator',
    companyName: 'MECG Contracting',
    candidateNameHint: 'Karim Hassan El-Sayed',
    fileName: 'Karim_Procurement_CV.pdf',
    mimeType: 'application/pdf',
    fileSizeBytes: 245000,
    fileSha256: 'deadbeef12345678',
    binaryStorageMode: 'firestore-chunks',
    binaryChunkCount: 1,
    virusScanStatus: 'CLEAN',
    extractedPreviewText: 'Senior Procurement Specialist with CIPS and SAP ERP.',
    notes: 'Available for New Cairo HQ or site mobilization.',
    jobTitle: 'Senior Procurement Specialist',
    dateOfBirth: '1993-04-10',
    age: '33',
    ageYears: 33,
    area: 'Nasr City',
    city: 'Cairo',
    educationMajor: 'Supply Chain & Commerce',
    experiences: [
      {
        job: 'Senior Procurement Specialist',
        company: 'Orascom Construction',
        start: '2021-01',
        end: 'Present',
      },
      {
        job: 'Procurement Engineer',
        company: 'Hassan Allam',
        start: '2018-01',
        end: '2020-12',
      },
    ],
    englishLevel: 'Very Good',
    softwareSkills: ['Office', 'ERP', 'PDF'],
    ...overrides,
  };
}

function makeExtractionRow(
  overrides: Partial<ResumeBankExtractionRow> = {}
): ResumeBankExtractionRow {
  return {
    id: 'rbk_emp_emp_cv_abc123',
    sourceSection: 'EMPLOYER_UPLOADS',
    sourceResumeId: 'emp_cv_abc123',
    sourceFileName: 'Karim_Procurement_CV.pdf',
    applicantName: 'Karim Hassan El-Sayed',
    dateOfBirth: '1993-04-10',
    age: '33',
    phoneNo: '+20 100 555 1234',
    addressArea: 'Nasr City',
    addressCity: 'Cairo',
    educationDegree: 'Bachelor of Commerce',
    universityName: 'Ain Shams University',
    major: 'Supply Chain & Commerce',
    graduationYear: '2015',
    courses: 'CIPS Level 4, PMP',
    skillsLanguage: 'Arabic (Native), English (Very Good)',
    skillsSoft: 'Negotiation, Vendor Management',
    skillsSoftware: 'SAP ERP, Office',
    skillsTechnical: 'Subcontractor Tendering, BOQ Pricing',
    totalYearsExperience: '8 years',
    latestJobTitle: 'Senior Procurement Specialist',
    companyName: 'Orascom Construction',
    startEndMonthYear: '2021-01 - Present',
    duties: 'Managed MEP & civil procurement packages across Mega projects.',
    achievements: 'Saved 11% on steel & HVAC procurement budgets.',
    aiProvider: 'claude',
    aiModel: 'claude-sonnet-5-5',
    aiEffort: 'medium',
    extractedByUid: 'emp-user-1',
    updatedByUid: 'emp-user-1',
    ...overrides,
  };
}

describe('Manual Resume Bank -> Talent Directory Mapper', () => {
  it('maps manual EmployerResumeDoc with all intake details even before AI extraction', () => {
    const emp = makeEmployerResume();
    const card = mapManualResumeToTalentCard(emp, null, new Date('2026-12-09T00:00:00Z'));

    assert.equal(card.uid, 'emp_manual_emp_cv_abc123');
    assert.equal(card.source, 'manual_resume_bank');
    assert.equal(card.displayName, 'Karim Hassan El-Sayed');
    assert.equal(card.jobTitle, 'Senior Procurement Specialist');
    assert.equal(card.specialization, 'PROCUREMENT');
    assert.equal(card.city, 'Nasr City, Cairo');
    assert.equal(card.area, 'Nasr City');
    assert.equal(card.cityRaw, 'Cairo');
    assert.equal(card.ageDisplay, '33');
    assert.equal(card.dateOfBirth, '1993-04-10');
    assert.equal(card.englishLevel, 'Very Good');
    assert.equal(card.companyTag, 'MECG Contracting');
    assert.equal(card.uploadedByName, 'HR Coordinator');
    assert.equal(card.sourceFileName, 'Karim_Procurement_CV.pdf');
    assert.equal(card.computerSkillsText, 'Office, ERP, PDF');
    assert.equal(card.languagesText, 'English (Very Good)');
    assert.equal(card.experienceEntries?.length, 2);
    assert.equal(card.willingToRelocate, true);
    assert.ok(card.yearsExperience >= 8);
    assert.equal(
      buildExperienceSummaryLine(emp),
      'Senior Procurement Specialist @ Orascom Construction (2021-01 - Present) · Procurement Engineer @ Hassan Allam (2018-01 - 2020-12)'
    );
  });

  it('merges linked extracted Resume Bank fields without duplicating software or languages', () => {
    const emp = makeEmployerResume();
    const ext = makeExtractionRow();
    const card = mapManualResumeToTalentCard(emp, ext, new Date('2026-12-09T00:00:00Z'));

    assert.equal(card.phoneNo, '+20 100 555 1234');
    assert.equal(card.educationDegree, 'Bachelor of Commerce');
    assert.equal(card.universityName, 'Ain Shams University');
    assert.equal(card.graduationYear, '2015');
    assert.ok(card.educationText?.includes('Bachelor of Commerce'));
    assert.ok(card.educationText?.includes('Ain Shams University'));
    assert.ok(card.educationText?.includes('Class of 2015'));
    assert.deepEqual(card.certifications, ['CIPS Level 4', 'PMP']);
    assert.equal(card.computerSkillsText, 'Office, ERP, PDF, SAP ERP');
    assert.equal(card.technicalSkillsText, 'Subcontractor Tendering, BOQ Pricing');
    assert.equal(card.softSkillsText, 'Negotiation, Vendor Management');
    assert.equal(
      card.experienceEntries?.[0]?.responsibilities,
      'Managed MEP & civil procurement packages across Mega projects.'
    );
    assert.equal(
      card.experienceEntries?.[0]?.achievements,
      'Saved 11% on steel & HVAC procurement budgets.'
    );
    assert.equal(card.yearsExperience, 8);
    assert.equal(card.completenessScore, 100);
    assert.equal(card.manualExtractionRow?.id, ext.id);
  });

  it('infers construction & office specializations accurately from job titles and skills', () => {
    assert.equal(
      inferSpecializationFromManualResume({ jobTitle: 'HR Generalist' }),
      'HUMAN_RESOURCES'
    );
    assert.equal(
      inferSpecializationFromManualResume({ jobTitle: 'Senior Cost Accountant' }),
      'ACCOUNTING_FINANCE'
    );
    assert.equal(
      inferSpecializationFromManualResume({ jobTitle: 'HSE Site Supervisor', courses: 'NEBOSH IGC' }),
      'SAFETY_HSE'
    );
    assert.equal(
      inferSpecializationFromManualResume({ jobTitle: 'Planning Engineer (Primavera P6)' }),
      'BIM_PLANNING'
    );
    assert.equal(
      inferSpecializationFromManualResume({ jobTitle: 'Document Controller & Admin Assistant' }),
      'ADMIN_ASSISTANT'
    );
    assert.equal(
      inferSpecializationFromManualResume({ jobTitle: 'Tower Crane Operator' }),
      'FIELD_TRADES'
    );
    assert.equal(
      inferSpecializationFromManualResume({ jobTitle: 'Civil Site Engineer' }),
      'SITE_ENGINEERING'
    );
  });

  it('computes experience years cleanly from structured roles and sorts newest uploads first', () => {
    const yrs = computeYearsFromManualResume(
      {
        experiences: [
          { job: 'Site Engineer', company: 'BuildCo', start: '2022-01', end: '2024-01' },
        ],
      },
      null,
      new Date('2026-12-09T00:00:00Z')
    );
    assert.equal(yrs, 2);

    const sorted = sortManualResumesNewestFirst([
      { id: 'older', updatedAt: { toMillis: () => 1000 } },
      { id: 'newest', updatedAt: { toMillis: () => 3000 } },
      { id: 'middle', createdAt: { toMillis: () => 2000 } },
    ]);
    assert.deepEqual(
      sorted.map((item) => item.id),
      ['newest', 'middle', 'older']
    );
  });
});
