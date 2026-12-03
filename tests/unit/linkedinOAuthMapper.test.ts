import assert from 'node:assert/strict';
import test from 'node:test';
import {
  escapeHtmlText,
  mapLinkedInUserInfoToBuilderData,
  mergeLinkedInOAuthIntoResumeDraft,
} from '../../src/lib/linkedinOAuthMapper.ts';
import type { ResumeVersionInput } from '../../src/lib/resumesApi.ts';

const BASE_MANUAL_DRAFT: ResumeVersionInput = {
  versionName: 'My Detailed Profile Resume',
  fileName: 'manual-profile-cv.txt',
  mimeType: 'text/plain',
  fileSizeBytes: 1200,
  virusScanStatus: 'CLEAN',
  isPrimary: true,
  fullName: '',
  jobTitle: '',
  profileImageUrl: '',
  email: '',
  phone: '+20 100 555 0199',
  phone2: '',
  city: '',
  linkedinUrl: '',
  headline: '',
  specialization: 'SITE_ENGINEERING',
  yearsExperience: 4,
  summary: '',
  coreCompetenciesText: 'Site Safety, QA/QC',
  skillsText: 'Site Safety, QA/QC',
  languagesText: '',
  computerSkillsText: '',
  softSkillsText: '',
  technicalSkillsText: '',
  certificationsText: 'PMP',
  experienceEntries: [
    {
      jobTitle: '',
      company: '',
      startDate: '',
      endDate: '',
      responsibilities: '',
      achievements: '',
    },
  ],
  experienceText: '',
  educationText: '',
  atsScore: 0,
  templateId: 'EXECUTIVE',
};

test('mapLinkedInUserInfoToBuilderData maps OpenID Connect claims and extended fields safely', () => {
  const mapped = mapLinkedInUserInfoToBuilderData({
    sub: 'li-member-12345',
    name: 'Salma El-Sherif',
    given_name: 'Salma',
    family_name: 'El-Sherif',
    email: 'salma@example.com',
    email_verified: true,
    picture: 'https://media.licdn.com/dms/image/profile.jpg',
    locale: { language: 'ar', country: 'EG' },
    headline: 'Senior Structural Engineer | High-Rise & Infrastructure',
    vanityName: 'salma-elsherif',
    skills: ['ETABS', 'AutoCAD', 'Primavera P6'],
    positions: [
      {
        title: 'Senior Structural Engineer',
        companyName: 'Nile Structures',
        startDate: 'Jan 2022',
        endDate: 'Present',
        description: 'Lead finite-element structural design and rebar detailing.',
      },
    ],
    educations: [
      {
        degreeName: 'B.Sc.',
        fieldOfStudy: 'Structural Engineering',
        schoolName: 'Cairo University',
        endYear: 2018,
      },
    ],
  });

  assert.equal(mapped.fullName, 'Salma El-Sherif');
  assert.equal(mapped.email, 'salma@example.com');
  assert.equal(mapped.emailVerified, true);
  assert.equal(mapped.profileImageUrl, 'https://media.licdn.com/dms/image/profile.jpg');
  assert.equal(mapped.jobTitle, 'Senior Structural Engineer');
  assert.equal(mapped.city, 'Egypt');
  assert.equal(mapped.languagesText, 'Arabic');
  assert.equal(mapped.linkedinUrl, 'https://www.linkedin.com/in/salma-elsherif');
  assert.equal(mapped.experienceEntries.length, 1);
  assert.match(mapped.educationText, /B\.Sc\. in Structural Engineering · Cairo University · 2018/);
  assert.ok(mapped.importedFields.includes('Full Name'));
  assert.ok(mapped.importedFields.includes('Email'));
});

test('mapLinkedInUserInfoToBuilderData rejects unsafe picture schemes', () => {
  const mapped = mapLinkedInUserInfoToBuilderData({
    sub: 'li-1',
    name: 'Omar Nabil',
    picture: 'javascript:alert(1)',
    locale: 'en_US',
  });

  assert.equal(mapped.profileImageUrl, '');
  assert.equal(mapped.languagesText, 'English');
  assert.equal(mapped.city, 'United States');
});

test('mergeLinkedInOAuthIntoResumeDraft merges imported data while preserving existing manual fields', () => {
  const imported = mapLinkedInUserInfoToBuilderData({
    sub: 'li-2',
    name: 'Nourhan Adel',
    email: 'nourhan@example.com',
    picture: 'https://media.licdn.com/photo.png',
    locale: { language: 'en', country: 'AE' },
  });

  const { nextDraft, nextExperienceEntries } = mergeLinkedInOAuthIntoResumeDraft(
    BASE_MANUAL_DRAFT,
    imported
  );

  assert.equal(nextDraft.fullName, 'Nourhan Adel');
  assert.equal(nextDraft.email, 'nourhan@example.com');
  assert.equal(nextDraft.city, 'United Arab Emirates');
  assert.equal(nextDraft.languagesText, 'English');
  assert.equal(nextDraft.versionName, 'Nourhan Adel — LinkedIn CV');
  // Existing manual builder fields remain intact
  assert.equal(nextDraft.phone, '+20 100 555 0199');
  assert.equal(nextDraft.certificationsText, 'PMP');
  assert.equal(nextDraft.templateId, 'EXECUTIVE');
  assert.equal(nextExperienceEntries.length, 1);
});

test('escapeHtmlText neutralizes HTML special characters in OAuth error output', () => {
  assert.equal(
    escapeHtmlText('<script>alert("xss")</script> & \'quote\''),
    '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt; &amp; &#39;quote&#39;'
  );
});
