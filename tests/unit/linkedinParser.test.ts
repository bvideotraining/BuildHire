import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildLinkedInSourceFileName,
  extractPublicLinkedInMetadata,
  parseLinkedInProfileUrl,
} from '../../src/lib/linkedinParser.ts';

test('parseLinkedInProfileUrl accepts and canonicalizes valid LinkedIn profile links', () => {
  const std = parseLinkedInProfileUrl('https://www.linkedin.com/in/mostafa-hassan-bim/?trk=public_profile');
  assert.equal(std.valid, true);
  assert.equal(std.normalizedUrl, 'https://www.linkedin.com/in/mostafa-hassan-bim');
  assert.equal(std.handle, 'mostafa-hassan-bim');

  const noScheme = parseLinkedInProfileUrl('linkedin.com/in/kareem.elmasry');
  assert.equal(noScheme.valid, true);
  assert.equal(noScheme.normalizedUrl, 'https://www.linkedin.com/in/kareem.elmasry');
  assert.equal(noScheme.handle, 'kareem.elmasry');

  const regional = parseLinkedInProfileUrl('https://eg.linkedin.com/in/sara-ahmed-hse');
  assert.equal(regional.valid, true);
  assert.equal(regional.normalizedUrl, 'https://www.linkedin.com/in/sara-ahmed-hse');
});

test('parseLinkedInProfileUrl rejects untrusted domains, unsafe schemes, credentials, and non-profile paths', () => {
  assert.equal(parseLinkedInProfileUrl('').valid, false);
  assert.equal(parseLinkedInProfileUrl('http://www.linkedin.com/in/mostafa').valid, false);
  assert.equal(parseLinkedInProfileUrl('javascript:alert(1)').valid, false);
  assert.equal(parseLinkedInProfileUrl('https://127.0.0.1/in/test').valid, false);
  assert.equal(parseLinkedInProfileUrl('https://evil-linkedin.com/in/test').valid, false);
  assert.equal(parseLinkedInProfileUrl('https://user:pass@www.linkedin.com/in/test').valid, false);
  assert.equal(parseLinkedInProfileUrl('https://www.linkedin.com:8443/in/test').valid, false);
  assert.equal(parseLinkedInProfileUrl('https://www.linkedin.com/company/orascom').valid, false);
});

test('extractPublicLinkedInMetadata extracts OpenGraph tags and JSON-LD Person data', () => {
  const html = `
    <html>
      <head>
        <title>Mostafa Hassan - Senior BIM Coordinator | LinkedIn</title>
        <meta property="og:title" content="Mostafa Hassan - Senior BIM Coordinator" />
        <meta property="og:description" content="BIM &amp; MEP Lead with 8 years on mega-projects in Cairo." />
        <script type="application/ld+json">
          {"@type":"Person","name":"Mostafa Hassan","jobTitle":"Senior BIM Coordinator"}
        </script>
      </head>
    </html>
  `;
  const meta = extractPublicLinkedInMetadata(html);
  assert.equal(meta.title, 'Mostafa Hassan - Senior BIM Coordinator');
  assert.equal(meta.description, 'BIM & MEP Lead with 8 years on mega-projects in Cairo.');
  assert.match(meta.structuredText, /Senior BIM Coordinator/);
});

test('buildLinkedInSourceFileName creates safe txt filenames', () => {
  assert.equal(
    buildLinkedInSourceFileName('mostafa-hassan-bim', 'Mostafa Hassan'),
    'linkedin-mostafa-hassan-bim.txt'
  );
  assert.equal(buildLinkedInSourceFileName('', 'كريم المصري'), 'linkedin-profile.txt');
});
