import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildJobShareText,
  buildJobShareUrl,
  buildSocialShareTargetUrl,
  extractJobIdFromCampaign,
  extractUrlJobParam,
  extractUrlUtmSource,
  getRelatedCategoryJobs,
  isPrivateDevPreviewOrigin,
  resolveDeepLinkedJob,
  toPublicShareOrigin,
  type ShareableJobRef,
} from '../../src/lib/socialShare';

const SAMPLE_JOB: ShareableJobRef = {
  id: 'job-cairo-pmo-123',
  slug: 'senior-planning-engineer-new-cairo-123',
  title: 'Senior Planning Engineer',
  companyName: 'Al-Bina Civil Contracting',
  siteLocation: 'New Cairo',
  country: 'EG',
  salaryMin: 28000,
  salaryMax: 38000,
  salaryCurrency: 'L.E.',
};

describe('Per-Job Social Share Helpers & Deep-Link Resolution', () => {
  it('converts private ais-dev preview origins to public ais-pre origins without touching custom domains', () => {
    const devOrigin = 'https://ais-dev-yg64aki5bhdgxs6qjtzwxi-1022953604371.europe-west2.run.app';
    const preOrigin = 'https://ais-pre-yg64aki5bhdgxs6qjtzwxi-1022953604371.europe-west2.run.app';

    assert.equal(toPublicShareOrigin(devOrigin), preOrigin);
    assert.equal(toPublicShareOrigin(preOrigin), preOrigin);
    assert.equal(toPublicShareOrigin('https://careers.buildhire.eg/'), 'https://careers.buildhire.eg');
    assert.equal(isPrivateDevPreviewOrigin(devOrigin), true);
    assert.equal(isPrivateDevPreviewOrigin(preOrigin), false);
    assert.equal(isPrivateDevPreviewOrigin('https://careers.buildhire.eg'), false);
  });

  it('builds canonical UTM-tracked job share URLs per platform', () => {
    const linkedinUrl = buildJobShareUrl(SAMPLE_JOB, 'LINKEDIN', 'https://buildhire.eg/');
    const parsed = new URL(linkedinUrl);
    assert.equal(parsed.origin, 'https://buildhire.eg');
    assert.equal(parsed.searchParams.get('job'), SAMPLE_JOB.slug);
    assert.equal(parsed.searchParams.get('utm_source'), 'linkedin');
    assert.equal(parsed.searchParams.get('utm_medium'), 'social');
    assert.equal(parsed.searchParams.get('utm_campaign'), `job_${SAMPLE_JOB.id}`);

    const copyUrl = buildJobShareUrl({ id: 'job-fallback', slug: '' }, 'COPY_LINK', 'https://buildhire.eg');
    assert.equal(new URL(copyUrl).searchParams.get('job'), 'job-fallback');
  });

  it('builds localized EN and AR social share captions including salary and location', () => {
    const enText = buildJobShareText(SAMPLE_JOB, 'en');
    assert.ok(enText.includes('Senior Planning Engineer'));
    assert.ok(enText.includes('Al-Bina Civil Contracting'));
    assert.ok(enText.includes('New Cairo, EG'));
    assert.ok(enText.includes('28,000'));
    assert.ok(enText.includes('38,000'));

    const arText = buildJobShareText(SAMPLE_JOB, 'ar');
    assert.ok(arText.includes('Senior Planning Engineer'));
    assert.ok(arText.includes('BuildHire'));

    const undisclosedEn = buildJobShareText(
      { ...SAMPLE_JOB, includeMonthlyPackage: false },
      'en'
    );
    assert.equal(undisclosedEn.includes('28,000'), false);
    assert.equal(undisclosedEn.includes('38,000'), false);
    assert.equal(undisclosedEn.includes('L.E.'), false);
    assert.ok(undisclosedEn.includes('Senior Planning Engineer at Al-Bina Civil Contracting'));
    assert.ok(undisclosedEn.includes('Apply on BuildHire'));

    const undisclosedAr = buildJobShareText(
      { ...SAMPLE_JOB, includeMonthlyPackage: false },
      'ar'
    );
    assert.equal(undisclosedAr.includes('28,000'), false);
    assert.equal(undisclosedAr.includes('L.E.'), false);
    assert.ok(undisclosedAr.includes('قدّم الآن عبر BuildHire'));
  });

  it('generates valid social intent URLs for Facebook, LinkedIn, X, WhatsApp, and Telegram', () => {
    const fb = buildSocialShareTargetUrl('FACEBOOK', SAMPLE_JOB, 'https://buildhire.eg');
    assert.ok(fb.startsWith('https://www.facebook.com/sharer/sharer.php?u='));
    assert.ok(decodeURIComponent(fb).includes(`job=${SAMPLE_JOB.slug}`));
    assert.ok(decodeURIComponent(fb).includes('utm_source=facebook'));

    const li = buildSocialShareTargetUrl('LINKEDIN', SAMPLE_JOB, 'https://buildhire.eg');
    assert.ok(li.startsWith('https://www.linkedin.com/sharing/share-offsite/?url='));
    assert.ok(decodeURIComponent(li).includes('utm_source=linkedin'));

    const x = buildSocialShareTargetUrl('X', SAMPLE_JOB, 'https://buildhire.eg');
    assert.ok(x.startsWith('https://twitter.com/intent/tweet?text='));
    assert.ok(decodeURIComponent(x).includes('utm_source=x'));

    const wa = buildSocialShareTargetUrl('WHATSAPP', SAMPLE_JOB, 'https://buildhire.eg');
    assert.ok(wa.startsWith('https://wa.me/?text='));
    assert.ok(decodeURIComponent(wa).includes('utm_source=whatsapp'));

    const tg = buildSocialShareTargetUrl('TELEGRAM', SAMPLE_JOB, 'https://buildhire.eg');
    assert.ok(tg.startsWith('https://t.me/share/url?url='));
    assert.ok(decodeURIComponent(tg).includes('utm_source=telegram'));

    assert.equal(buildSocialShareTargetUrl('INSTAGRAM', SAMPLE_JOB, 'https://buildhire.eg'), '');
    assert.equal(buildSocialShareTargetUrl('COPY_LINK', SAMPLE_JOB, 'https://buildhire.eg'), '');
  });

  it('resolves deep-linked jobs by slug, id, utm_campaign id, pathname, or hash and extracts utm_source', () => {
    const otherJob: ShareableJobRef = {
      ...SAMPLE_JOB,
      id: 'job-alex-hse-99',
      slug: 'site-hse-officer-alexandria-99',
      title: 'Site HSE Officer',
    };
    const procurementJob: ShareableJobRef = {
      ...SAMPLE_JOB,
      id: 'job-mxeotan0-1ne0',
      slug: 'procurement-manager-1ne0',
      title: 'Procurement Manager',
    };
    const jobs = [otherJob, SAMPLE_JOB, procurementJob];

    const bySlug = resolveDeepLinkedJob(
      jobs,
      '?job=senior-planning-engineer-new-cairo-123&utm_source=whatsapp'
    );
    assert.equal(bySlug?.id, SAMPLE_JOB.id);

    const byId = resolveDeepLinkedJob(jobs, 'job=job-alex-hse-99');
    assert.equal(byId?.id, otherJob.id);

    // Exact shared URL pattern where utm_campaign retains the canonical Firestore document ID
    const byCampaignFallback = resolveDeepLinkedJob(
      [{ ...procurementJob, slug: 'edited-procurement-director-slug' }],
      '?job=procurement-manager-1ne0&utm_source=copy_link&utm_medium=social&utm_campaign=job_job-mxeotan0-1ne0'
    );
    assert.equal(byCampaignFallback?.id, 'job-mxeotan0-1ne0');

    const byPath = resolveDeepLinkedJob(jobs, '', '', '/job/procurement-manager-1ne0');
    assert.equal(byPath?.id, 'job-mxeotan0-1ne0');

    const byHash = resolveDeepLinkedJob(jobs, '', '#job-procurement-manager-1ne0', '/');
    assert.equal(byHash?.id, 'job-mxeotan0-1ne0');

    assert.equal(resolveDeepLinkedJob(jobs, '?job=non-existent'), null);
    assert.equal(resolveDeepLinkedJob(jobs, ''), null);

    assert.equal(extractUrlJobParam('?job=senior-planning-engineer-new-cairo-123'), SAMPLE_JOB.slug);
    assert.equal(extractUrlJobParam('', '', '/jobs/procurement-manager-1ne0'), 'procurement-manager-1ne0');
    assert.equal(extractUrlJobParam('', '#job-site-hse-officer-alexandria-99', '/'), 'site-hse-officer-alexandria-99');
    assert.equal(extractUrlJobParam('?utm_source=linkedin'), null);
    assert.equal(
      extractJobIdFromCampaign('?job=procurement-manager-1ne0&utm_campaign=job_job-mxeotan0-1ne0'),
      'job-mxeotan0-1ne0'
    );

    assert.equal(extractUrlUtmSource('?job=x&utm_source=linkedin'), 'linkedin');
    assert.equal(extractUrlUtmSource(''), 'direct');
  });

  it('filters and sorts same-category related jobs by location, urgency, level, and disclosed salary', () => {
    const baseJob = {
      id: 'proc-main',
      categorySlug: 'procurement-supply-chain',
      siteLocation: 'cairo-nasr-city',
      experienceLevel: 'SENIOR',
      isUrgent: false,
      status: 'PUBLISHED' as const,
      country: 'EG',
      salaryMax: 35000,
      includeMonthlyPackage: true,
    };

    const related = getRelatedCategoryJobs(
      [
        baseJob,
        {
          id: 'proc-paused',
          categorySlug: 'procurement-supply-chain',
          siteLocation: 'cairo-nasr-city',
          experienceLevel: 'SENIOR',
          isUrgent: true,
          status: 'PAUSED' as const,
          country: 'EG',
          salaryMax: 60000,
          includeMonthlyPackage: true,
        },
        {
          id: 'eng-diff-cat',
          categorySlug: 'civil-engineering',
          siteLocation: 'cairo-nasr-city',
          experienceLevel: 'SENIOR',
          isUrgent: true,
          status: 'PUBLISHED' as const,
          country: 'EG',
          salaryMax: 45000,
          includeMonthlyPackage: true,
        },
        {
          id: 'proc-other-city-urgent',
          categorySlug: 'procurement-supply-chain',
          siteLocation: 'giza-6th-october',
          experienceLevel: 'MID',
          isUrgent: true,
          status: 'PUBLISHED' as const,
          country: 'EG',
          salaryMax: 30000,
          includeMonthlyPackage: true,
        },
        {
          id: 'proc-same-city-normal',
          categorySlug: 'procurement-supply-chain',
          siteLocation: 'cairo-nasr-city',
          experienceLevel: 'MID',
          isUrgent: false,
          status: 'PUBLISHED' as const,
          country: 'EG',
          salaryMax: 25000,
          includeMonthlyPackage: true,
        },
        {
          id: 'proc-same-city-urgent',
          categorySlug: 'procurement-supply-chain',
          siteLocation: 'cairo-nasr-city',
          experienceLevel: 'SENIOR',
          isUrgent: true,
          status: 'PUBLISHED' as const,
          country: 'EG',
          salaryMax: 42000,
          includeMonthlyPackage: true,
        },
      ],
      baseJob,
      6
    );

    assert.deepEqual(
      related.map((j) => j.id),
      ['proc-same-city-urgent', 'proc-same-city-normal', 'proc-other-city-urgent']
    );
  });
});

