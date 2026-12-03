import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildResumePdfFilename,
  containsArabicScript,
  getResumeTemplate,
  normalizeListTokens,
  normalizeResumeForPdf,
  parseEducationLines,
  parseExperienceBlocks,
  RESUME_TEMPLATES,
  resolveResumeTemplateId,
} from '../../src/lib/resumePdf.ts';

test('buildResumePdfFilename creates clean branded PDF slugs and safe fallbacks', () => {
  assert.equal(buildResumePdfFilename('Kareem El-Masry'), 'kareem-el-masry-buildhire-cv.pdf');
  assert.equal(buildResumePdfFilename('  Tariq   Al Mansoor!  '), 'tariq-al-mansoor-buildhire-cv.pdf');
  assert.equal(buildResumePdfFilename('كريم المصري'), 'buildhire-candidate-cv.pdf');
  assert.equal(buildResumePdfFilename(''), 'buildhire-candidate-cv.pdf');
});

test('normalizeListTokens splits delimiters, strips bullet prefixes, and deduplicates case-insensitively', () => {
  const result = normalizeListTokens('Primavera P6, AutoCAD; primavera p6\n• Site Safety\n- QA/QC');
  assert.deepEqual(result, ['Primavera P6', 'AutoCAD', 'Site Safety', 'QA/QC']);
});

test('parseExperienceBlocks and parseEducationLines structure multi-line resume text', () => {
  const blocks = parseExperienceBlocks(
    'Senior Civil Engineer · Apex Builders · 2021 - Present\n- Led structural concrete pours\nReduced rework by 28%\n\nSite Engineer · Nile Civil · 2018 - 2021\nSupervised foundation piling'
  );
  assert.equal(blocks.length, 2);
  assert.equal(blocks[0].header, 'Senior Civil Engineer · Apex Builders · 2021 - Present');
  assert.deepEqual(blocks[0].details, ['Led structural concrete pours', 'Reduced rework by 28%']);
  assert.equal(blocks[1].header, 'Site Engineer · Nile Civil · 2018 - 2021');
  assert.deepEqual(blocks[1].details, ['Supervised foundation piling']);

  const edu = parseEducationLines('- B.Sc. Civil Engineering · Cairo University · 2016\n• PMP Prep');
  assert.deepEqual(edu, ['B.Sc. Civil Engineering · Cairo University · 2016', 'PMP Prep']);
});

test('RESUME_TEMPLATES provides 10 unique ordered templates with valid resolution and fallback', () => {
  assert.equal(RESUME_TEMPLATES.length, 10);

  const uniqueIds = new Set(RESUME_TEMPLATES.map((tpl) => tpl.id));
  assert.equal(uniqueIds.size, 10);

  const orders = RESUME_TEMPLATES.map((tpl) => tpl.order);
  assert.deepEqual(orders, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

  for (const tpl of RESUME_TEMPLATES) {
    assert.equal(resolveResumeTemplateId(tpl.id.toLowerCase()), tpl.id);
    assert.equal(getResumeTemplate(tpl.id).id, tpl.id);
    assert.ok(tpl.nameEn.trim().length > 0);
    assert.ok(tpl.nameAr.trim().length > 0);
  }

  assert.equal(resolveResumeTemplateId('UNKNOWN_TEMPLATE'), 'BRANDED');
  assert.equal(resolveResumeTemplateId(undefined), 'BRANDED');
  assert.equal(getResumeTemplate('').id, 'BRANDED');
});

test('normalizeResumeForPdf formats bilingual specialization labels, clamps numeric metrics, and preserves templateId', () => {
  const normalized = normalizeResumeForPdf(
    {
      versionName: '  HSE V2  ',
      fileName: 'cv.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: 2048,
      virusScanStatus: 'CLEAN',
      isPrimary: true,
      fullName: '  Tariq Al-Mansoor  ',
      email: 'tariq@buildhire.example',
      phone: '+96650000000',
      city: 'Riyadh',
      headline: 'HSE Safety Officer',
      specialization: 'SAFETY_HSE',
      yearsExperience: 95,
      summary: 'Safety management across mega-projects.',
      skillsText: 'Risk Assessment, Permit to Work',
      certificationsText: 'NEBOSH IGC, OSHA 30',
      experienceText: 'HSE Officer · BuildCo · 2020 - Present\nZero LTI',
      educationText: 'B.Sc. Safety · 2018',
      atsScore: 140,
      templateId: 'ENGINEERING_BLUEPRINT',
    },
    'en'
  );

  assert.equal(normalized.fullName, 'Tariq Al-Mansoor');
  assert.equal(normalized.specializationLabel, 'Health, Safety & Environment (HSE)');
  assert.equal(normalized.yearsExperience, 60);
  assert.equal(normalized.atsScore, 100);
  assert.equal(normalized.templateId, 'ENGINEERING_BLUEPRINT');
  assert.deepEqual(normalized.skills, ['Risk Assessment', 'Permit to Work']);
  assert.deepEqual(normalized.certifications, ['NEBOSH IGC', 'OSHA 30']);
  assert.equal(normalized.experienceBlocks.length, 1);
  assert.equal(normalized.educationItems.length, 1);

  const arabicNormalized = normalizeResumeForPdf(
    {
      versionName: 'نسخة عربية',
      fileName: 'cv.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: 1024,
      virusScanStatus: 'CLEAN',
      isPrimary: false,
      fullName: 'كريم المصري',
      email: '',
      phone: '',
      city: 'القاهرة',
      headline: 'مهندس موقع مدني',
      specialization: 'SITE_ENGINEERING',
      yearsExperience: -2,
      summary: '',
      skillsText: '',
      certificationsText: '',
      experienceText: '',
      educationText: '',
      atsScore: -10,
      templateId: 'INVALID_ID',
    },
    'ar'
  );
  assert.equal(arabicNormalized.specializationLabel, 'الهندسة المدنية والموقع');
  assert.equal(arabicNormalized.yearsExperience, 0);
  assert.equal(arabicNormalized.atsScore, 0);
  assert.equal(arabicNormalized.templateId, 'BRANDED');
  assert.equal(containsArabicScript(arabicNormalized.fullName), true);
  assert.equal(containsArabicScript('Kareem El-Masry'), false);
});

test('normalizeResumeForPdf preserves manual builder fields, structured experience, and categorized skills', () => {
  const manual = normalizeResumeForPdf(
    {
      versionName: 'Detailed Manual Profile',
      fileName: 'manual.txt',
      mimeType: 'text/plain',
      fileSizeBytes: 1500,
      virusScanStatus: 'CLEAN',
      isPrimary: true,
      fullName: 'Nadia Hassan',
      jobTitle: 'Senior BIM Manager',
      headline: 'Revit & Navisworks Infrastructure Lead',
      profileImageUrl: 'https://cdn.example.com/nadia.jpg',
      city: 'Cairo, Egypt',
      phone: '+20 100 111 2222',
      phone2: '+20 122 333 4444',
      email: 'nadia@buildhire.example',
      linkedinUrl: 'linkedin.com/in/nadia-bim',
      specialization: 'BIM_PLANNING',
      yearsExperience: 10,
      summary: '10 years delivering LOD 400 BIM coordination.',
      coreCompetenciesText: 'BIM Execution Plans, Clash Detection',
      skillsText: 'Revit, Navisworks',
      languagesText: 'Arabic, English, French',
      computerSkillsText: 'MS Project, PowerBI',
      softSkillsText: 'Client Presentations, Team Mentoring',
      technicalSkillsText: 'Autodesk Revit, Navisworks Manage, Civil 3D',
      certificationsText: 'Autodesk Certified Professional',
      experienceText: '',
      experienceEntries: [
        {
          jobTitle: 'BIM Manager',
          company: 'Nile Engineering',
          startDate: 'Mar 2020',
          endDate: 'Present',
          responsibilities: 'Managed 14 BIM coordinators across metro stations.',
          achievements: 'Eliminated 95% of MEP clashes pre-construction.',
        },
      ],
      educationText: 'M.Sc. Structural Engineering · Cairo University',
      atsScore: 92,
      templateId: 'EXECUTIVE_NAVY',
    },
    'en'
  );

  assert.equal(manual.jobTitle, 'Senior BIM Manager');
  assert.equal(manual.phone2, '+20 122 333 4444');
  assert.equal(manual.linkedinUrl, 'https://linkedin.com/in/nadia-bim');
  assert.equal(manual.profileImageUrl, 'https://cdn.example.com/nadia.jpg');
  assert.deepEqual(manual.coreCompetencies, ['BIM Execution Plans', 'Clash Detection']);
  assert.deepEqual(manual.languages, ['Arabic', 'English', 'French']);
  assert.deepEqual(manual.computerSkills, ['MS Project', 'PowerBI']);
  assert.deepEqual(manual.softSkills, ['Client Presentations', 'Team Mentoring']);
  assert.deepEqual(manual.technicalSkills, ['Autodesk Revit', 'Navisworks Manage', 'Civil 3D']);
  assert.equal(manual.experienceEntries.length, 1);
  assert.equal(manual.experienceEntries[0].achievements, 'Eliminated 95% of MEP clashes pre-construction.');
});
