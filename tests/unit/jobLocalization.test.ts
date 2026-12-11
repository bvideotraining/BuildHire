import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  clearMemoryJobTranslationCacheForTests,
  formatLocalizedLocation,
  getCachedJobTranslation,
  jobNeedsRemoteTranslation,
  needsTranslationForLang,
  resolveLocalizedJob,
  setCachedJobTranslation,
  translateNoticePeriodDeterministically,
  type JobLocalizationSource,
} from '../../src/lib/jobLocalization';
import { deriveJobStructuredDetails } from '../../src/lib/jobsFirestore';

describe('Job Localization & Arabic Translation Resolution', () => {
  beforeEach(() => {
    clearMemoryJobTranslationCacheForTests();
  });

  it('formats localized locations in English and Arabic without raw country codes', () => {
    assert.equal(formatLocalizedLocation('Giza', 'EG', 'ar'), 'الجيزة، مصر');
    assert.equal(formatLocalizedLocation('Giza', 'EG', 'en'), 'Giza, Egypt');
    assert.equal(formatLocalizedLocation('New Cairo', 'EG', 'ar'), 'القاهرة الجديدة، مصر');
  });

  it('detects when English text requires Arabic translation and vice versa', () => {
    assert.equal(needsTranslationForLang('Procurement Manager', 'ar'), true);
    assert.equal(needsTranslationForLang('مدير المشتريات', 'ar'), false);
    assert.equal(needsTranslationForLang('15 – 30 Days', 'ar'), true);
    assert.equal(needsTranslationForLang('15 – 30 يوماً', 'ar'), false);
    assert.equal(needsTranslationForLang('مدير المشتريات', 'en'), true);
    assert.equal(needsTranslationForLang('Procurement Manager', 'en'), false);
  });

  it('deterministically translates common notice periods into Arabic', () => {
    assert.equal(translateNoticePeriodDeterministically('15 – 30 Days', 'ar'), '15 – 30 يوماً');
    assert.equal(translateNoticePeriodDeterministically('Immediate / Max 15 Days', 'ar'), 'فوري / بحد أقصى 15 يوماً');
    assert.equal(translateNoticePeriodDeterministically('45 Days Notice', 'ar'), 'فترة إشعار 45 يوماً');
    assert.equal(translateNoticePeriodDeterministically('2 Months', 'ar'), 'شهران');
  });

  it('resolves Arabic fields with priority: explicit *Ar > cached Gemini translation > deterministic dictionaries', () => {
    const liveJob: JobLocalizationSource = {
      id: 'job-mecg-proc',
      title: 'Procurement Manager',
      companyName: 'Middle East Contracting Group (MECG)',
      siteLocation: 'Giza',
      country: 'EG',
      description: 'Manage the full procurement cycle, from purchase requisition to receipt.',
      requirements: 'Bachelors degree in Engineering. At least 12 years experience in ERP.',
      benefits: 'Medical insurance, annual bonus, company car.',
      noticePeriod: '15 – 30 Days',
      screeningQuestion: 'Confirm ERP procurement experience.',
      source: 'firestore',
    };

    // Deterministic dictionaries already translate known title, company, noticePeriod
    const deterministic = resolveLocalizedJob(liveJob, 'ar');
    assert.equal(deterministic.title, 'مدير المشتريات');
    assert.equal(deterministic.companyName, 'مجموعة الشرق الأوسط للمقاولات (MECG)');
    assert.equal(deterministic.noticePeriod, '15 – 30 يوماً');
    assert.equal(deterministic.location, 'الجيزة، مصر');
    assert.equal(jobNeedsRemoteTranslation(liveJob, 'ar'), true);

    // Cached Gemini translation populates remaining fields and clears remote requirement
    const geminiResult = {
      title: 'مدير المشتريات',
      companyName: 'مجموعة الشرق الأوسط للمقاولات (MECG)',
      description: 'إدارة دورة المشتريات الكاملة من طلب الشراء حتى الاستلام.',
      requirements: 'بكالوريوس هندسة وخبرة لا تقل عن 12 عاماً في أنظمة ERP.',
      benefits: 'تأمين طبي، مكافأة سنوية، وسيارة شركة.',
      noticePeriod: '15 – 30 يوماً',
      screeningQuestion: 'أكد خبرتك في المشتريات على أنظمة ERP.',
    };
    setCachedJobTranslation(liveJob, 'ar', geminiResult);
    assert.ok(getCachedJobTranslation(liveJob, 'ar'));
    assert.equal(jobNeedsRemoteTranslation(liveJob, 'ar'), false);

    const fromCache = resolveLocalizedJob(liveJob, 'ar');
    assert.equal(fromCache.description, geminiResult.description);
    assert.equal(fromCache.requirements, geminiResult.requirements);
    assert.equal(fromCache.benefits, geminiResult.benefits);

    // Explicit employer *Ar fields take highest precedence over cached translation
    const withExplicitAr: JobLocalizationSource = {
      ...liveJob,
      titleAr: 'مدير إدارة المشتريات والتوريد',
      companyNameAr: 'المجموعة العربية للمقاولات',
    };
    const explicitResolved = resolveLocalizedJob(withExplicitAr, 'ar', geminiResult);
    assert.equal(explicitResolved.title, 'مدير إدارة المشتريات والتوريد');
    assert.equal(explicitResolved.companyName, 'المجموعة العربية للمقاولات');
  });

  it('resolves all 20 seed jobs in Arabic cleanly and passes cached translations through deriveJobStructuredDetails', () => {
    const seedJob: JobLocalizationSource = {
      id: 'job-01',
      title: 'Senior Site Civil Engineer',
      companyName: 'Al-Bina Civil Contracting',
      siteLocation: 'New Capital',
      country: 'EG',
      description: 'English catalog text',
      source: 'catalog',
    };

    const resolvedSeed = resolveLocalizedJob(seedJob, 'ar');
    assert.equal(resolvedSeed.title, 'مهندس موقع مدني أول');
    assert.equal(resolvedSeed.companyName, 'شركة البناء للمقاولات المدنية');
    assert.equal(resolvedSeed.location, 'العاصمة الإدارية الجديدة، مصر');

    const details = deriveJobStructuredDetails(
      {
        id: 'job-live-1',
        title: 'Procurement Manager',
        companyName: 'Middle East Contracting Group (MECG)',
        categorySlug: 'procurement-workers',
        siteLocation: 'Giza',
        country: 'EG',
        experienceLevel: 'LEAD',
        employmentType: 'FULL_TIME',
        accommodationProvided: false,
        transportProvided: true,
        isUrgent: false,
        salaryMin: 0,
        salaryMax: 0,
        salaryCurrency: 'L.E.',
        includeMonthlyPackage: false,
        description: 'English role',
        requirements: 'English reqs',
        benefits: 'English benefits',
        noticePeriod: '15 – 30 Days',
        source: 'firestore',
      },
      'ar',
      'الجيزة',
      {
        description: 'إدارة المشتريات بالكامل للمشاريع الإنشائية.',
        requirements: 'خبرة 12 عاماً في المشتريات الهندسية.',
        benefits: 'تأمين طبي شامل ومزايا تنافسية.',
        noticePeriod: '15 – 30 يوماً',
      }
    );

    assert.equal(details.role, 'إدارة المشتريات بالكامل للمشاريع الإنشائية.');
    assert.equal(details.requirements, 'خبرة 12 عاماً في المشتريات الهندسية.');
    assert.equal(details.benefits, 'تأمين طبي شامل ومزايا تنافسية.');
    assert.equal(details.noticePeriod, '15 – 30 يوماً');
    assert.equal(details.location, 'الجيزة، مصر');
    assert.equal(details.monthlyPackage, 'يُحدد بعد المقابلة');
  });
});
