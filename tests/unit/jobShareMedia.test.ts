import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  evaluateShareImageDimensions,
  formatPackageDisclosureLabel,
  normalizeShareImageMode,
  sanitizeShareImageUrl,
  SOCIAL_IMAGE_DIMENSION_GUIDES,
} from '../../src/lib/jobShareMedia';
import { deriveQuickApplyDefaults } from '../../src/lib/quickApplyDefaults';

describe('Job Share Media, Dimension Guide & Monthly Package Disclosure', () => {
  it('defines standard Square, Landscape, and Story social image dimension presets', () => {
    const byId = new Map(SOCIAL_IMAGE_DIMENSION_GUIDES.map((g) => [g.id, g]));
    assert.equal(byId.get('square')?.recommendedWidth, 1080);
    assert.equal(byId.get('square')?.recommendedHeight, 1080);
    assert.equal(byId.get('landscape')?.recommendedWidth, 1200);
    assert.equal(byId.get('landscape')?.recommendedHeight, 630);
    assert.equal(byId.get('story')?.recommendedWidth, 1080);
    assert.equal(byId.get('story')?.recommendedHeight, 1920);
  });

  it('evaluates uploaded custom image dimensions against recommended social presets', () => {
    const square = evaluateShareImageDimensions(1080, 1080);
    assert.equal(square.status, 'IDEAL');
    assert.equal(square.closestPreset.id, 'square');
    assert.equal(square.aspectRatioText, '1:1');

    const landscape = evaluateShareImageDimensions(1200, 630);
    assert.equal(landscape.status, 'IDEAL');
    assert.equal(landscape.closestPreset.id, 'landscape');
    assert.equal(landscape.aspectRatioText, '1.91:1');

    const story = evaluateShareImageDimensions(1080, 1920);
    assert.equal(story.status, 'IDEAL');
    assert.equal(story.closestPreset.id, 'story');
    assert.equal(story.aspectRatioText, '9:16');

    const portraitCompatible = evaluateShareImageDimensions(1080, 1350);
    assert.equal(portraitCompatible.status, 'COMPATIBLE');
    assert.equal(portraitCompatible.aspectRatioText, '4:5');

    const lowRes = evaluateShareImageDimensions(320, 320);
    assert.equal(lowRes.status, 'LOW_RES');
    assert.match(lowRes.messageEn, /below recommended/i);
  });

  it('sanitizes share image URLs and normalizes shareImageMode', () => {
    assert.equal(normalizeShareImageMode('CUSTOM_IMAGE'), 'CUSTOM_IMAGE');
    assert.equal(normalizeShareImageMode('QR_CODE'), 'QR_CODE');
    assert.equal(normalizeShareImageMode('UNKNOWN'), 'QR_CODE');

    assert.equal(
      sanitizeShareImageUrl('https://cdn.example.com/job-banner.png'),
      'https://cdn.example.com/job-banner.png'
    );
    assert.equal(
      sanitizeShareImageUrl('data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA='),
      'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA='
    );
    assert.equal(sanitizeShareImageUrl('javascript:alert(1)'), '');
    assert.equal(sanitizeShareImageUrl('data:image/svg+xml,<svg></svg>'), '');
  });

  it('formats disclosed vs excluded monthly packages and avoids leaking salaryMin in Quick Apply defaults', () => {
    const disclosed = {
      title: 'Site Engineer',
      salaryMin: 18000,
      salaryMax: 26000,
      salaryCurrency: 'L.E.',
      includeMonthlyPackage: true,
    };
    const excluded = {
      title: 'Site Engineer',
      salaryMin: 18000,
      salaryMax: 26000,
      salaryCurrency: 'L.E.',
      includeMonthlyPackage: false,
    };

    assert.equal(formatPackageDisclosureLabel(disclosed, 'en', 'full'), '18,000 – 26,000 L.E. / month');
    assert.equal(formatPackageDisclosureLabel(disclosed, 'en', 'compact'), '18,000 – 26,000 L.E.');
    assert.equal(formatPackageDisclosureLabel(excluded, 'en', 'full'), 'Competitive / Undisclosed');
    assert.equal(formatPackageDisclosureLabel(excluded, 'ar', 'compact'), 'يُحدد بعد المقابلة');

    const qaExcluded = deriveQuickApplyDefaults({
      job: excluded,
      seekerProfile: null,
      resumes: [],
    });
    assert.equal(qaExcluded.expectedSalary, '');

    const qaWithProfile = deriveQuickApplyDefaults({
      job: excluded,
      seekerProfile: {
        headline: 'Site Engineer',
        yearsExperience: 5,
        defaultExpectedSalary: 24000,
      },
      resumes: [],
    });
    assert.equal(qaWithProfile.expectedSalary, '24000');
  });
});
