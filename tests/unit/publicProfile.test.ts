import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildProfileSocialShareLinks,
  buildPublicProfileUrl,
  extractUrlProfileParam,
  generateDefaultProfileSlug,
  getInitialsFromName,
  getPublicProfileTheme,
  isValidProfileSlug,
  PUBLIC_PROFILE_THEMES,
  resolveEffectiveProfileSlug,
  resolvePublicProfileThemeId,
  sanitizeCustomProfileSlug,
  splitProfileTokens,
} from '../../src/lib/publicProfile.ts';

describe('Public LinkedIn-Style Seeker Profile Helpers', () => {
  it('sanitizes and validates custom profile URL slugs cleanly', () => {
    assert.equal(sanitizeCustomProfileSlug('  Eng. Tariq El-Mansoury!  '), 'eng-tariq-el-mansoury');
    assert.equal(sanitizeCustomProfileSlug('ab'), '');
    assert.equal(sanitizeCustomProfileSlug('tariq--mansoury__2026'), 'tariq-mansoury-2026');
    assert.equal(isValidProfileSlug('tariq-mansoury'), true);
    assert.equal(isValidProfileSlug('Bad Slug'), false);
    assert.equal(isValidProfileSlug('-leading-hyphen'), false);
    assert.equal(isValidProfileSlug('a1'), false);
  });

  it('generates clean fallback slugs for Arabic-only or missing display names', () => {
    assert.equal(
      generateDefaultProfileSlug('طارق المنصوري', 'userUid987654'),
      'cv-useruid987654'
    );
    assert.equal(
      generateDefaultProfileSlug('Eng. Layla Al-Harbi', 'cand-04'),
      'eng-layla-al-harbi'
    );
    assert.equal(
      resolveEffectiveProfileSlug({
        profileSlug: 'custom-slug',
        displayName: 'Ignored Name',
        uid: 'uid-1',
      }),
      'custom-slug'
    );
    assert.equal(
      resolveEffectiveProfileSlug({
        profileSlug: '',
        displayName: 'Arabic الاسم',
        uid: 'uidABC123',
      }),
      'uidabc123'
    );
  });

  it('builds and parses shareable profile URLs across query, hash, and path routes', () => {
    const url = buildPublicProfileUrl('tariq-mansoury', 'https://buildhire.eg/');
    assert.equal(url, 'https://buildhire.eg/?profile=tariq-mansoury');

    assert.equal(extractUrlProfileParam('?profile=tariq-mansoury'), 'tariq-mansoury');
    assert.equal(extractUrlProfileParam('', '#profile-eng-layla'), 'eng-layla');
    assert.equal(extractUrlProfileParam('', '', '/profile/cand-01/'), 'cand-01');
    assert.equal(extractUrlProfileParam('?job=site-engineer'), null);
  });

  it('exposes 5 colorful full-page templates with valid PDF mappings and safe fallback', () => {
    assert.equal(PUBLIC_PROFILE_THEMES.length, 5);
    assert.equal(resolvePublicProfileThemeId('EMERALD-ARCHITECT'), 'emerald-architect');
    assert.equal(resolvePublicProfileThemeId('unknown-theme'), 'cobalt-horizon');
    const theme = getPublicProfileTheme('terracotta-studio');
    assert.equal(theme.id, 'terracotta-studio');
    assert.equal(theme.pdfTemplateId, 'NILE_TERRACOTTA');
  });

  it('deduplicates skills/cert tokens and generates social share links & initials', () => {
    assert.deepEqual(
      splitProfileTokens('AutoCAD, Primavera P6; autocad\n• Revit BIM'),
      ['AutoCAD', 'Primavera P6', 'Revit BIM']
    );
    assert.equal(getInitialsFromName('Eng. Kareem El-Masry'), 'KE');
    assert.equal(getInitialsFromName('Kareem Masry'), 'KM');
    assert.equal(getInitialsFromName('Nadia'), 'NA');

    const links = buildProfileSocialShareLinks({
      profileUrl: 'https://buildhire.eg/?profile=kareem-masry',
      displayName: 'Kareem El-Masry',
      headline: 'Senior Civil Engineer',
      lang: 'en',
    });
    assert.match(links.linkedin, /^https:\/\/www\.linkedin\.com\/sharing\/share-offsite\/\?url=/);
    assert.match(links.whatsapp, /^https:\/\/wa\.me\/\?text=/);
    assert.match(links.x, /^https:\/\/twitter\.com\/intent\/tweet\?/);
    assert.match(links.facebook, /^https:\/\/www\.facebook\.com\/sharer\/sharer\.php\?u=/);
  });
});
