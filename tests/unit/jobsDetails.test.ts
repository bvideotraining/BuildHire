import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  deriveDefaultCompanyUrl,
  deriveJobStructuredDetails,
  sanitizeCompanyUrl,
} from '../../src/lib/jobsFirestore';

describe('Job Structured Details & Company URL Sanitization', () => {
  it('accepts safe http/https URLs and auto-prefixes bare domains', () => {
    assert.equal(
      sanitizeCompanyUrl('https://albina-contracting.com/careers'),
      'https://albina-contracting.com/careers'
    );
    assert.equal(
      sanitizeCompanyUrl('http://meridian-mep.eg'),
      'http://meridian-mep.eg/'
    );
    assert.equal(
      sanitizeCompanyUrl('niledelta.com.eg'),
      'https://niledelta.com.eg/'
    );
  });

  it('rejects XSS schemes, relative paths, protocol-relative URLs, and whitespace', () => {
    assert.equal(sanitizeCompanyUrl('javascript:alert(1)'), '');
    assert.equal(sanitizeCompanyUrl('JAVASCRIPT:alert(document.cookie)'), '');
    assert.equal(sanitizeCompanyUrl('data:text/html,<script>alert(1)</script>'), '');
    assert.equal(sanitizeCompanyUrl('vbscript:msgbox(1)'), '');
    assert.equal(sanitizeCompanyUrl('//evil.example.com'), '');
    assert.equal(sanitizeCompanyUrl('/internal-path'), '');
    assert.equal(sanitizeCompanyUrl('https://bad url.com'), '');
    assert.equal(sanitizeCompanyUrl('   '), '');
  });

  it('uses explicit employer-provided fields when present', () => {
    const details = deriveJobStructuredDetails(
      {
        title: 'Senior Planning Engineer',
        companyName: 'Custom Builders EG',
        categorySlug: 'bim-planning-qs',
        siteLocation: 'New Cairo',
        experienceLevel: 'SENIOR',
        employmentType: 'FULL_TIME',
        accommodationProvided: false,
        transportProvided: true,
        isUrgent: false,
        salaryMin: 32000,
        salaryMax: 42000,
        salaryCurrency: 'L.E.',
        requiredCerts: ['pmp'],
        description: 'Lead Primavera P6 baseline schedules and monthly progress claims.',
        requirements: 'B.Sc. Civil Engineering, 7+ years P6 scheduling, PMP certified.',
        noticePeriod: '45 Days Notice',
        benefits: 'Medical insurance, transport allowance, quarterly KPI bonus.',
        companyUrl: 'https://custombuilders.eg',
        source: 'firestore',
      },
      'en',
      'New Cairo'
    );

    assert.equal(
      details.role,
      'Lead Primavera P6 baseline schedules and monthly progress claims.'
    );
    assert.equal(
      details.requirements,
      'B.Sc. Civil Engineering, 7+ years P6 scheduling, PMP certified.'
    );
    assert.equal(details.noticePeriod, '45 Days Notice');
    assert.equal(details.monthlyPackage, '32,000 – 42,000 L.E. / month');
    assert.equal(
      details.benefits,
      'Medical insurance, transport allowance, quarterly KPI bonus.'
    );
    assert.equal(details.location, 'New Cairo, Egypt');
    assert.equal(details.companyUrl, 'https://custombuilders.eg/');
  });

  it('derives localized separated defaults in EN and AR for catalog/legacy jobs', () => {
    const catalogJob = {
      title: 'Site HSE Safety Officer',
      companyName: 'Apex Industrial Builders',
      categorySlug: 'hse-safety',
      siteLocation: 'Ain Sokhna',
      experienceLevel: 'MID',
      employmentType: 'FULL_TIME',
      accommodationProvided: true,
      transportProvided: true,
      isUrgent: true,
      salaryMin: 22000,
      salaryMax: 32000,
      salaryCurrency: 'L.E.',
      requiredCerts: ['nebosh-igc', 'osha-30'],
      description: 'English catalog text',
      source: 'catalog' as const,
    };

    const en = deriveJobStructuredDetails(catalogJob, 'en', 'Ain Sokhna');
    assert.equal(en.noticePeriod, 'Immediate / Max 15 Days');
    assert.ok(en.requirements.includes('NEBOSH-IGC'));
    assert.ok(en.benefits.includes('Site camp accommodation'));
    assert.ok(en.benefits.includes('Company site transport'));
    assert.equal(en.location, 'Ain Sokhna, Egypt');
    assert.equal(en.companyUrl, deriveDefaultCompanyUrl('Apex Industrial Builders'));

    const ar = deriveJobStructuredDetails(catalogJob, 'ar', 'العين السخنة');
    assert.equal(ar.noticePeriod, 'فوري / بحد أقصى 15 يوماً');
    assert.ok(ar.role.includes('العين السخنة'));
    assert.ok(ar.requirements.includes('NEBOSH'));
    assert.ok(ar.benefits.includes('سكن ميداني مجهز'));
    assert.equal(ar.location, 'العين السخنة، مصر');
    assert.equal(ar.companyUrl, 'https://apex-builders.example.com');
  });

  it('returns empty companyUrl when unknown company provides an invalid URL', () => {
    const details = deriveJobStructuredDetails(
      {
        title: 'Site Accountant',
        companyName: 'Unknown Contractor Co',
        categorySlug: 'accounting-finance-workers',
        siteLocation: 'Cairo',
        experienceLevel: 'MID',
        employmentType: 'FULL_TIME',
        accommodationProvided: false,
        transportProvided: false,
        isUrgent: false,
        salaryMin: 15000,
        salaryMax: 20000,
        salaryCurrency: 'L.E.',
        companyUrl: 'javascript:alert(1)',
        source: 'firestore',
      },
      'en'
    );

    assert.equal(details.companyUrl, '');
  });

  it('hides numeric salary figure when includeMonthlyPackage is false', () => {
    const details = deriveJobStructuredDetails(
      {
        title: 'Project Director',
        companyName: 'Nile Delta Infrastructure',
        categorySlug: 'site-civil-engineering',
        siteLocation: 'New Capital',
        experienceLevel: 'LEAD',
        employmentType: 'FULL_TIME',
        accommodationProvided: false,
        transportProvided: true,
        isUrgent: false,
        salaryMin: 45000,
        salaryMax: 65000,
        salaryCurrency: 'L.E.',
        includeMonthlyPackage: false,
        source: 'firestore',
      },
      'en'
    );

    assert.equal(details.monthlyPackage, 'Competitive / Undisclosed');
  });
});
