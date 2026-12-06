import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildJobShareText,
  buildJobShareUrl,
  buildSocialShareTargetUrl,
  extractUrlJobParam,
  extractUrlUtmSource,
  resolveDeepLinkedJob,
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

  it('resolves deep-linked jobs by slug or id and safely extracts utm_source', () => {
    const otherJob: ShareableJobRef = {
      ...SAMPLE_JOB,
      id: 'job-alex-hse-99',
      slug: 'site-hse-officer-alexandria-99',
      title: 'Site HSE Officer',
    };
    const jobs = [otherJob, SAMPLE_JOB];

    const bySlug = resolveDeepLinkedJob(
      jobs,
      '?job=senior-planning-engineer-new-cairo-123&utm_source=whatsapp'
    );
    assert.equal(bySlug?.id, SAMPLE_JOB.id);

    const byId = resolveDeepLinkedJob(jobs, 'job=job-alex-hse-99');
    assert.equal(byId?.id, otherJob.id);

    assert.equal(resolveDeepLinkedJob(jobs, '?job=non-existent'), null);
    assert.equal(resolveDeepLinkedJob(jobs, ''), null);

    assert.equal(extractUrlJobParam('?job=senior-planning-engineer-new-cairo-123'), SAMPLE_JOB.slug);
    assert.equal(extractUrlJobParam('?utm_source=linkedin'), null);

    assert.equal(extractUrlUtmSource('?job=x&utm_source=linkedin'), 'linkedin');
    assert.equal(extractUrlUtmSource(''), 'direct');
  });
});
