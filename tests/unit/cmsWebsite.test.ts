import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSocialShareUrls,
  canAccessMenuItem,
  createBlocksFromTemplate,
  DEFAULT_BLOG_SETTINGS,
  DEFAULT_BRANDING,
  DEFAULT_CMS_PAGES,
  DEFAULT_MENU_ITEMS,
  extractYouTubeVideoId,
  getYouTubeEmbedUrl,
  mergeMenuItemsWithShowInMenuPages,
  normalizeNavigationTarget,
  resolveMenuNavigationAction,
  sanitizeHexColor,
  sanitizeSafeUrl,
  slugifyCmsSlug,
} from '../../src/lib/cmsWebsite';

describe('CMS Website Builder & Customizer Helpers', () => {
  it('validates and normalizes hex brand colors safely', () => {
    assert.equal(sanitizeHexColor('#EA580C', '#000000'), '#ea580c');
    assert.equal(sanitizeHexColor('#fff', '#000000'), '#fff');
    assert.equal(sanitizeHexColor('javascript:alert(1)', '#ea580c'), '#ea580c');
    assert.equal(sanitizeHexColor('', '#1e3a8a'), '#1e3a8a');
  });

  it('sanitizes URLs and blocks javascript/XSS schemes while keeping presets', () => {
    assert.equal(sanitizeSafeUrl('https://example.com/logo.png'), 'https://example.com/logo.png');
    assert.equal(sanitizeSafeUrl('/custom-page'), '/custom-page');
    assert.equal(sanitizeSafeUrl('#section'), '#section');
    assert.equal(sanitizeSafeUrl('preset:egypt-infra'), 'preset:egypt-infra');
    assert.equal(sanitizeSafeUrl('javascript:alert(1)'), '');
    assert.equal(sanitizeSafeUrl('data:text/html,<script>alert(1)</script>'), '');
    assert.equal(sanitizeSafeUrl('//evil.com/x.png'), '');
  });

  it('extracts YouTube video IDs and returns privacy-enhanced embed URLs', () => {
    assert.equal(extractYouTubeVideoId('https://www.youtube.com/watch?v=M7lc1UVf-VE'), 'M7lc1UVf-VE');
    assert.equal(extractYouTubeVideoId('https://youtu.be/M7lc1UVf-VE'), 'M7lc1UVf-VE');
    assert.equal(extractYouTubeVideoId('https://www.youtube.com/shorts/M7lc1UVf-VE'), 'M7lc1UVf-VE');
    assert.equal(extractYouTubeVideoId('M7lc1UVf-VE'), 'M7lc1UVf-VE');
    assert.equal(
      getYouTubeEmbedUrl('https://youtu.be/M7lc1UVf-VE'),
      'https://www.youtube-nocookie.com/embed/M7lc1UVf-VE'
    );
    assert.equal(getYouTubeEmbedUrl('https://evil.com/watch?v=M7lc1UVf-VE'), null);
  });

  it('builds social share links for LinkedIn, X, Facebook, WhatsApp, and Telegram', () => {
    const share = buildSocialShareUrls({
      title: 'Egypt Construction Careers',
      url: 'https://buildhire.app/#cms-bim',
      summary: 'New BIM & MEP roles',
    });
    assert.ok(share.linkedin.startsWith('https://www.linkedin.com/sharing/share-offsite/'));
    assert.ok(share.x.startsWith('https://twitter.com/intent/tweet'));
    assert.ok(share.facebook.startsWith('https://www.facebook.com/sharer/sharer.php'));
    assert.ok(share.whatsapp.startsWith('https://wa.me/'));
    assert.ok(share.telegram.startsWith('https://t.me/share/url'));
  });

  it('creates starter blocks for predefined page templates', () => {
    const landing = createBlocksFromTemplate('LANDING_PAGE').map((b) => b.type);
    assert.deepEqual(landing, ['HERO', 'COLUMNS', 'FORM', 'NEWSLETTER']);

    const campaign = createBlocksFromTemplate('CAMPAIGN_VIDEO').map((b) => b.type);
    assert.deepEqual(campaign, ['HERO', 'YOUTUBE', 'ICON_FEATURE', 'FORM']);

    const post = createBlocksFromTemplate('BLOG_POST').map((b) => b.type);
    assert.deepEqual(post, ['TEXT', 'IMAGE', 'YOUTUBE', 'NEWSLETTER']);
  });

  it('slugifies custom page titles and keeps default branding, menus, and blog sidebar enabled', () => {
    assert.equal(slugifyCmsSlug('  Egypt Mega Projects 2026! '), 'egypt-mega-projects-2026');
    assert.equal(DEFAULT_BRANDING.logoPosition, 'left');
    assert.equal(DEFAULT_BLOG_SETTINGS.showSidebar, true);
    assert.ok(DEFAULT_MENU_ITEMS.some((m) => m.targetType === 'BLOG'));
    assert.ok(DEFAULT_MENU_ITEMS.some((m) => m.labelEn === 'Admin & CMS'));
    assert.ok(
      DEFAULT_MENU_ITEMS.some(
        (m) => m.targetType === 'CMS_PAGE' && m.targetValue === 'egypt-contractors'
      )
    );
  });

  it('merges published showInMenu CMS pages without re-injecting hidden configured items', () => {
    const hiddenContractors = DEFAULT_MENU_ITEMS.map((item) =>
      item.targetValue === 'egypt-contractors' ? { ...item, visible: false } : item
    );
    const mergedWithoutDuplicates = mergeMenuItemsWithShowInMenuPages(
      hiddenContractors,
      DEFAULT_CMS_PAGES
    );
    const contractorsItems = mergedWithoutDuplicates.filter(
      (item) => item.targetType === 'CMS_PAGE' && item.targetValue === 'egypt-contractors'
    );
    assert.equal(contractorsItems.length, 1);
    assert.equal(contractorsItems[0].visible, false);

    const withCustomShowInMenuPage = DEFAULT_CMS_PAGES.map((page) =>
      page.slug === 'safety-academy' ? { ...page, showInMenu: true } : page
    );
    const mergedWithExtra = mergeMenuItemsWithShowInMenuPages(
      DEFAULT_MENU_ITEMS,
      withCustomShowInMenuPage
    );
    assert.ok(
      mergedWithExtra.some(
        (item) => item.targetType === 'CMS_PAGE' && item.targetValue === 'safety-academy' && item.visible
      )
    );
    assert.ok(
      !mergedWithExtra.some((item) => item.targetType === 'CMS_PAGE' && item.targetValue === 'home')
    );
  });

  it('moves Settings inside Admin & CMS and strips legacy Settings items from top-level menus', () => {
    assert.ok(!DEFAULT_MENU_ITEMS.some((item) => item.id === 'menu-settings' || item.targetValue === 'settings'));

    const legacyMenus = [
      ...DEFAULT_MENU_ITEMS,
      {
        id: 'menu-settings',
        labelEn: 'Settings',
        labelAr: 'الإعدادات',
        targetType: 'PHASE' as const,
        targetValue: 'settings',
        order: 99,
        visible: true,
        openInNewTab: false,
        audience: 'ALL' as const,
      },
    ];
    const cleaned = mergeMenuItemsWithShowInMenuPages(legacyMenus, DEFAULT_CMS_PAGES);
    assert.ok(!cleaned.some((item) => item.id === 'menu-settings' || item.targetValue === 'settings'));
  });

  it('hides Talent & Pipeline, Admin & CMS, and legacy Settings targets unless signed in as Admin or Employer', () => {
    const visibleFor = (auth: { isSignedIn: boolean; isAdmin: boolean; effectiveRole: string | null }) =>
      DEFAULT_MENU_ITEMS.filter((item) => canAccessMenuItem(item, auth)).map((item) => item.labelEn);

    const legacySettingsItem = {
      id: 'menu-settings',
      labelEn: 'Settings',
      labelAr: 'الإعدادات',
      targetType: 'PHASE' as const,
      targetValue: 'settings',
      order: 9,
      visible: true,
      openInNewTab: false,
      audience: 'ALL' as const,
    };

    const unsigned = visibleFor({ isSignedIn: false, isAdmin: false, effectiveRole: null });
    assert.ok(!unsigned.includes('Talent & Pipeline'));
    assert.ok(!unsigned.includes('Admin & CMS'));
    assert.ok(!unsigned.includes('Career Hub'));
    assert.ok(!canAccessMenuItem(legacySettingsItem, { isSignedIn: false, isAdmin: false, effectiveRole: null }));
    assert.ok(unsigned.includes('Home'));
    assert.ok(unsigned.includes('Jobs & Sharing'));

    const jobSeeker = visibleFor({ isSignedIn: true, isAdmin: false, effectiveRole: 'JOB_SEEKER' });
    assert.ok(!jobSeeker.includes('Talent & Pipeline'));
    assert.ok(!jobSeeker.includes('Admin & CMS'));
    assert.ok(jobSeeker.includes('Career Hub'));
    assert.ok(!canAccessMenuItem(legacySettingsItem, { isSignedIn: true, isAdmin: false, effectiveRole: 'JOB_SEEKER' }));
    assert.ok(jobSeeker.includes('Resumes & Ats'));

    const blogger = visibleFor({ isSignedIn: true, isAdmin: false, effectiveRole: 'BLOGGER' });
    assert.ok(!blogger.includes('Talent & Pipeline'));
    assert.ok(!blogger.includes('Admin & CMS'));
    assert.ok(!blogger.includes('Career Hub'));
    assert.ok(!canAccessMenuItem(legacySettingsItem, { isSignedIn: true, isAdmin: false, effectiveRole: 'BLOGGER' }));

    const employer = visibleFor({ isSignedIn: true, isAdmin: false, effectiveRole: 'EMPLOYER' });
    assert.ok(employer.includes('Talent & Pipeline'));
    assert.ok(employer.includes('Admin & CMS'));
    assert.ok(!employer.includes('Career Hub'));
    assert.ok(canAccessMenuItem(legacySettingsItem, { isSignedIn: true, isAdmin: false, effectiveRole: 'EMPLOYER' }));

    const admin = visibleFor({ isSignedIn: true, isAdmin: true, effectiveRole: 'ADMIN' });
    assert.ok(admin.includes('Talent & Pipeline'));
    assert.ok(admin.includes('Admin & CMS'));
    assert.ok(admin.includes('Career Hub'));
    assert.ok(canAccessMenuItem(legacySettingsItem, { isSignedIn: true, isAdmin: true, effectiveRole: 'ADMIN' }));

    const hashTalentItem = { id: 'custom-talent', targetType: 'EXTERNAL_URL' as const, targetValue: ' #phase7 ' };
    assert.equal(canAccessMenuItem(hashTalentItem, { isSignedIn: false, isAdmin: false, effectiveRole: null }), false);
    assert.equal(canAccessMenuItem(hashTalentItem, { isSignedIn: true, isAdmin: false, effectiveRole: 'JOB_SEEKER' }), false);
    assert.equal(canAccessMenuItem(hashTalentItem, { isSignedIn: true, isAdmin: false, effectiveRole: 'EMPLOYER' }), true);
    assert.equal(canAccessMenuItem(hashTalentItem, { isSignedIn: true, isAdmin: true, effectiveRole: 'ADMIN' }), true);

    const menusWithoutCareerHub = DEFAULT_MENU_ITEMS.filter((item) => item.id !== 'menu-career-hub');
    const injected = mergeMenuItemsWithShowInMenuPages(menusWithoutCareerHub, DEFAULT_CMS_PAGES);
    assert.ok(injected.some((item) => item.id === 'menu-career-hub' && item.targetValue === 'career-hub'));
  });

  it('normalizes and resolves main menu and footer navigation targets accurately', () => {
    assert.equal(normalizeNavigationTarget(' #phase5 '), 'phase5');
    assert.equal(normalizeNavigationTarget('/egypt-contractors'), 'egypt-contractors');

    const guestAuth = {
      isSignedIn: false,
      isAdmin: false,
      effectiveRole: null,
      canSeeAdminOrEmployerMenu: false,
      canSeeSeekerCareerHub: false,
    };
    const adminAuth = {
      isSignedIn: true,
      isAdmin: true,
      effectiveRole: 'ADMIN',
      canSeeAdminOrEmployerMenu: true,
      canSeeSeekerCareerHub: true,
    };

    assert.deepEqual(
      resolveMenuNavigationAction(
        { targetType: 'PHASE', targetValue: ' #Home ' },
        DEFAULT_CMS_PAGES,
        guestAuth
      ),
      { type: 'PHASE', phase: 'home' }
    );
    assert.deepEqual(
      resolveMenuNavigationAction(
        { targetType: 'PHASE', targetValue: 'phase9' },
        DEFAULT_CMS_PAGES,
        guestAuth
      ),
      { type: 'NONE' }
    );
    assert.deepEqual(
      resolveMenuNavigationAction(
        { targetType: 'PHASE', targetValue: 'phase9' },
        DEFAULT_CMS_PAGES,
        adminAuth
      ),
      { type: 'PHASE', phase: 'phase9' }
    );
    assert.deepEqual(
      resolveMenuNavigationAction(
        { targetType: 'CMS_PAGE', targetValue: '/egypt-contractors' },
        DEFAULT_CMS_PAGES,
        guestAuth
      ),
      { type: 'CMS_PAGE', slug: 'egypt-contractors' }
    );
    assert.deepEqual(
      resolveMenuNavigationAction(
        { targetType: 'BLOG', targetValue: 'blog' },
        DEFAULT_CMS_PAGES,
        guestAuth
      ),
      { type: 'BLOG' }
    );
    assert.deepEqual(
      resolveMenuNavigationAction(
        { targetType: 'EXTERNAL_URL', targetValue: 'https://buildhire.app/docs' },
        DEFAULT_CMS_PAGES,
        guestAuth
      ),
      { type: 'EXTERNAL_URL', url: 'https://buildhire.app/docs' }
    );
    assert.deepEqual(
      resolveMenuNavigationAction(
        { targetType: 'EXTERNAL_URL', targetValue: 'javascript:alert(1)' },
        DEFAULT_CMS_PAGES,
        guestAuth
      ),
      { type: 'NONE' }
    );
    assert.deepEqual(
      resolveMenuNavigationAction(
        { targetType: 'PHASE', targetValue: 'egypt-contractors' },
        DEFAULT_CMS_PAGES,
        guestAuth
      ),
      { type: 'CMS_PAGE', slug: 'egypt-contractors' }
    );
  });
});
