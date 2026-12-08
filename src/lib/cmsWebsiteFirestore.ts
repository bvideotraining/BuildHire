import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { recordAuditLog } from './adminFirestore';
import {
  DEFAULT_BLOG_SETTINGS,
  DEFAULT_BRANDING,
  DEFAULT_CMS_PAGES,
  DEFAULT_MENUS,
  makeBlockId,
  sanitizeHexColor,
  sanitizeSafeUrl,
  slugifyCmsSlug,
  type BlogSettingsConfig,
  type CmsFormSubmissionDoc,
  type CmsIconName,
  type CmsPageBlock,
  type CmsPageDoc,
  type MenuTargetType,
  type NewsletterSubscriberDoc,
  type SiteBrandingConfig,
  type SiteMenuItem,
  type SiteMenusConfig,
} from './cmsWebsite';
import {
  DEFAULT_DROPDOWNS,
  normalizeDropdownsConfig,
  sanitizeDropdownListItems,
  type SiteDropdownsConfig,
} from './dropdownCatalog';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

function sanitizeDocId(raw: string, fallbackPrefix = 'cms'): string {
  const clean = raw.replace(/[^a-zA-Z0-9_-]/g, '-').replace(/^-+|-+$/g, '').slice(0, 128);
  return clean || `${fallbackPrefix}_${Date.now().toString(36)}`;
}

export interface SiteConfigSnapshot {
  branding: SiteBrandingConfig;
  menus: SiteMenusConfig;
  blogSettings: BlogSettingsConfig;
  dropdowns: SiteDropdownsConfig;
}

export async function fetchSiteConfig(): Promise<SiteConfigSnapshot> {
  try {
    const snap = await getDocs(collection(db, 'siteConfig'));
    let branding = { ...DEFAULT_BRANDING };
    let menus = { ...DEFAULT_MENUS, items: [...DEFAULT_MENUS.items] };
    let blogSettings = { ...DEFAULT_BLOG_SETTINGS };
    let dropdowns = normalizeDropdownsConfig(undefined);

    snap.forEach((docSnap) => {
      const data = docSnap.data() as Record<string, unknown>;
      if (docSnap.id === 'branding') {
        branding = {
          ...DEFAULT_BRANDING,
          siteNameEn: String(data.siteNameEn || DEFAULT_BRANDING.siteNameEn).slice(0, 80),
          siteNameAr: String(data.siteNameAr || DEFAULT_BRANDING.siteNameAr).slice(0, 80),
          sloganEn: String(data.sloganEn ?? DEFAULT_BRANDING.sloganEn).slice(0, 200),
          sloganAr: String(data.sloganAr ?? DEFAULT_BRANDING.sloganAr).slice(0, 200),
          logoType:
            data.logoType === 'IMAGE' || data.logoType === 'TEXT' ? data.logoType : 'ICON',
          logoIcon: (String(data.logoIcon || DEFAULT_BRANDING.logoIcon) as CmsIconName),
          logoImageUrl: sanitizeSafeUrl(String(data.logoImageUrl ?? '')),
          logoPosition:
            data.logoPosition === 'center' || data.logoPosition === 'right'
              ? data.logoPosition
              : 'left',
          logoSize: data.logoSize === 'sm' || data.logoSize === 'lg' ? data.logoSize : 'md',
          primaryColor: sanitizeHexColor(String(data.primaryColor ?? ''), DEFAULT_BRANDING.primaryColor),
          secondaryColor: sanitizeHexColor(
            String(data.secondaryColor ?? ''),
            DEFAULT_BRANDING.secondaryColor
          ),
          headerBgColor: data.headerBgColor
            ? sanitizeHexColor(String(data.headerBgColor), '')
            : '',
          backgroundTint: data.backgroundTint
            ? sanitizeHexColor(String(data.backgroundTint), '')
            : '',
        };
      } else if (docSnap.id === 'menus' && Array.isArray(data.items)) {
        const items: SiteMenuItem[] = data.items
          .slice(0, 20)
          .map((item, idx): SiteMenuItem => {
            const m = (item ?? {}) as Record<string, unknown>;
            const targetType: MenuTargetType =
              m.targetType === 'BLOG' ||
              m.targetType === 'CMS_PAGE' ||
              m.targetType === 'EXTERNAL_URL'
                ? m.targetType
                : 'PHASE';
            return {
              id: String(m.id || `menu-${idx + 1}`).slice(0, 80),
              labelEn: String(m.labelEn || 'Menu Item').slice(0, 80),
              labelAr: String(m.labelAr || m.labelEn || 'عنصر قائمة').slice(0, 80),
              targetType,
              targetValue:
                targetType === 'EXTERNAL_URL'
                  ? sanitizeSafeUrl(String(m.targetValue ?? '#'), false)
                  : String(m.targetValue || 'home').slice(0, 120),
              visible: m.visible !== false,
              order: typeof m.order === 'number' ? m.order : idx + 1,
            };
          })
          .sort((a, b) => a.order - b.order);
        menus = { id: 'menus', items };
      } else if (docSnap.id === 'blog') {
        blogSettings = {
          ...DEFAULT_BLOG_SETTINGS,
          blogTitleEn: String(data.blogTitleEn || DEFAULT_BLOG_SETTINGS.blogTitleEn).slice(0, 140),
          blogTitleAr: String(data.blogTitleAr || DEFAULT_BLOG_SETTINGS.blogTitleAr).slice(0, 140),
          blogSubtitleEn: String(data.blogSubtitleEn ?? DEFAULT_BLOG_SETTINGS.blogSubtitleEn).slice(0, 400),
          blogSubtitleAr: String(data.blogSubtitleAr ?? DEFAULT_BLOG_SETTINGS.blogSubtitleAr).slice(0, 400),
          postsPerPage:
            typeof data.postsPerPage === 'number'
              ? Math.min(24, Math.max(2, Math.round(data.postsPerPage)))
              : DEFAULT_BLOG_SETTINGS.postsPerPage,
          showSidebar: data.showSidebar !== false,
          sidebarPosition: data.sidebarPosition === 'left' ? 'left' : 'right',
          sidebarShowSearch: data.sidebarShowSearch !== false,
          sidebarShowCategories: data.sidebarShowCategories !== false,
          sidebarShowRecent: data.sidebarShowRecent !== false,
          sidebarShowNewsletter: data.sidebarShowNewsletter !== false,
          sidebarShowYoutube: data.sidebarShowYoutube !== false,
          sidebarYoutubeUrl: String(data.sidebarYoutubeUrl ?? DEFAULT_BLOG_SETTINGS.sidebarYoutubeUrl).slice(0, 300),
          sidebarYoutubeTitleEn: String(
            data.sidebarYoutubeTitleEn ?? DEFAULT_BLOG_SETTINGS.sidebarYoutubeTitleEn
          ).slice(0, 160),
          sidebarYoutubeTitleAr: String(
            data.sidebarYoutubeTitleAr ?? DEFAULT_BLOG_SETTINGS.sidebarYoutubeTitleAr
          ).slice(0, 160),
          enableSocialShare: data.enableSocialShare !== false,
        };
      } else if (docSnap.id === 'dropdowns') {
        dropdowns = normalizeDropdownsConfig(data);
      }
    });

    return { branding, menus, blogSettings, dropdowns };
  } catch (err) {
    console.warn('Site config fallback to defaults:', err);
    return {
      branding: { ...DEFAULT_BRANDING },
      menus: { ...DEFAULT_MENUS, items: [...DEFAULT_MENUS.items] },
      blogSettings: { ...DEFAULT_BLOG_SETTINGS },
      dropdowns: normalizeDropdownsConfig(undefined),
    };
  }
}

export async function saveSiteBranding(params: {
  branding: SiteBrandingConfig;
  actorUid: string;
  actorName: string;
}): Promise<SiteBrandingConfig> {
  const b = params.branding;
  const sanitized: SiteBrandingConfig = {
    id: 'branding',
    siteNameEn: (b.siteNameEn.trim() || DEFAULT_BRANDING.siteNameEn).slice(0, 80),
    siteNameAr: (b.siteNameAr.trim() || b.siteNameEn.trim() || DEFAULT_BRANDING.siteNameAr).slice(0, 80),
    sloganEn: b.sloganEn.trim().slice(0, 200),
    sloganAr: b.sloganAr.trim().slice(0, 200),
    logoType: b.logoType,
    logoIcon: (b.logoIcon || 'HardHat').slice(0, 40) as CmsIconName,
    logoImageUrl: sanitizeSafeUrl(b.logoImageUrl).slice(0, 250_000),
    logoPosition: b.logoPosition,
    logoSize: b.logoSize,
    primaryColor: sanitizeHexColor(b.primaryColor, DEFAULT_BRANDING.primaryColor),
    secondaryColor: sanitizeHexColor(b.secondaryColor, DEFAULT_BRANDING.secondaryColor),
    headerBgColor: b.headerBgColor.trim() ? sanitizeHexColor(b.headerBgColor, '') : '',
    backgroundTint: b.backgroundTint.trim() ? sanitizeHexColor(b.backgroundTint, '') : '',
    updatedByUid: params.actorUid,
  };

  try {
    await setDoc(doc(db, 'siteConfig', 'branding'), {
      ...sanitized,
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog({
      actorUid: params.actorUid,
      actorName: params.actorName,
      actorRole: 'ADMIN',
      action: 'CMS_UPDATED',
      targetCollection: 'siteConfig',
      targetId: 'branding',
      summary: `Updated branding (${sanitized.siteNameEn} · logo ${sanitized.logoPosition})`,
    });
    return sanitized;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'siteConfig/branding');
  }
}

export async function saveSiteMenus(params: {
  items: SiteMenuItem[];
  actorUid: string;
  actorName: string;
}): Promise<SiteMenusConfig> {
  const cleanItems: SiteMenuItem[] = params.items.slice(0, 20).map((item, idx) => ({
    id: sanitizeDocId(item.id || `menu-${idx + 1}`, 'menu').slice(0, 80),
    labelEn: (item.labelEn.trim() || 'Menu').slice(0, 80),
    labelAr: (item.labelAr.trim() || item.labelEn.trim() || 'قائمة').slice(0, 80),
    targetType: item.targetType,
    targetValue:
      item.targetType === 'EXTERNAL_URL'
        ? sanitizeSafeUrl(item.targetValue, false).slice(0, 500)
        : item.targetValue.trim().slice(0, 120) || 'home',
    visible: Boolean(item.visible),
    order: idx + 1,
  }));

  try {
    await setDoc(doc(db, 'siteConfig', 'menus'), {
      id: 'menus',
      items: cleanItems,
      updatedByUid: params.actorUid,
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog({
      actorUid: params.actorUid,
      actorName: params.actorName,
      actorRole: 'ADMIN',
      action: 'CMS_UPDATED',
      targetCollection: 'siteConfig',
      targetId: 'menus',
      summary: `Updated navigation menu (${cleanItems.length} items)`,
    });
    return { id: 'menus', items: cleanItems, updatedByUid: params.actorUid };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'siteConfig/menus');
  }
}

export async function saveBlogSettings(params: {
  settings: BlogSettingsConfig;
  actorUid: string;
  actorName: string;
}): Promise<BlogSettingsConfig> {
  const s = params.settings;
  const clean: BlogSettingsConfig = {
    id: 'blog',
    blogTitleEn: (s.blogTitleEn.trim() || DEFAULT_BLOG_SETTINGS.blogTitleEn).slice(0, 140),
    blogTitleAr: (s.blogTitleAr.trim() || s.blogTitleEn.trim() || DEFAULT_BLOG_SETTINGS.blogTitleAr).slice(0, 140),
    blogSubtitleEn: s.blogSubtitleEn.trim().slice(0, 400),
    blogSubtitleAr: s.blogSubtitleAr.trim().slice(0, 400),
    postsPerPage: Math.min(24, Math.max(2, Math.round(Number(s.postsPerPage) || 6))),
    showSidebar: Boolean(s.showSidebar),
    sidebarPosition: s.sidebarPosition === 'left' ? 'left' : 'right',
    sidebarShowSearch: Boolean(s.sidebarShowSearch),
    sidebarShowCategories: Boolean(s.sidebarShowCategories),
    sidebarShowRecent: Boolean(s.sidebarShowRecent),
    sidebarShowNewsletter: Boolean(s.sidebarShowNewsletter),
    sidebarShowYoutube: Boolean(s.sidebarShowYoutube),
    sidebarYoutubeUrl: sanitizeSafeUrl(s.sidebarYoutubeUrl).slice(0, 300),
    sidebarYoutubeTitleEn: s.sidebarYoutubeTitleEn.trim().slice(0, 160),
    sidebarYoutubeTitleAr: s.sidebarYoutubeTitleAr.trim().slice(0, 160),
    enableSocialShare: Boolean(s.enableSocialShare),
    updatedByUid: params.actorUid,
  };

  try {
    await setDoc(doc(db, 'siteConfig', 'blog'), {
      ...clean,
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog({
      actorUid: params.actorUid,
      actorName: params.actorName,
      actorRole: 'ADMIN',
      action: 'CMS_UPDATED',
      targetCollection: 'siteConfig',
      targetId: 'blog',
      summary: `Updated blog settings & sidebar (${clean.showSidebar ? clean.sidebarPosition : 'hidden'})`,
    });
    return clean;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'siteConfig/blog');
  }
}

export async function saveSiteDropdowns(params: {
  dropdowns: SiteDropdownsConfig;
  actorUid: string;
  actorName: string;
}): Promise<SiteDropdownsConfig> {
  const d = params.dropdowns;
  const clean: SiteDropdownsConfig = {
    id: 'dropdowns',
    cities: sanitizeDropdownListItems(d.cities, DEFAULT_DROPDOWNS.cities).map((o, i) => ({
      ...o,
      order: i + 1,
    })),
    specializations: sanitizeDropdownListItems(
      d.specializations,
      DEFAULT_DROPDOWNS.specializations
    ).map((o, i) => ({ ...o, order: i + 1 })),
    categories: sanitizeDropdownListItems(d.categories, DEFAULT_DROPDOWNS.categories).map(
      (o, i) => ({ ...o, order: i + 1 })
    ),
    certifications: sanitizeDropdownListItems(
      d.certifications,
      DEFAULT_DROPDOWNS.certifications
    ).map((o, i) => ({ ...o, order: i + 1 })),
    employmentTypes: sanitizeDropdownListItems(
      d.employmentTypes,
      DEFAULT_DROPDOWNS.employmentTypes
    ).map((o, i) => ({ ...o, order: i + 1 })),
    experienceLevels: sanitizeDropdownListItems(
      d.experienceLevels,
      DEFAULT_DROPDOWNS.experienceLevels
    ).map((o, i) => ({ ...o, order: i + 1 })),
    availabilityOptions: sanitizeDropdownListItems(
      d.availabilityOptions,
      DEFAULT_DROPDOWNS.availabilityOptions
    ).map((o, i) => ({ ...o, order: i + 1 })),
    skills: sanitizeDropdownListItems(d.skills, DEFAULT_DROPDOWNS.skills).map((o, i) => ({
      ...o,
      order: i + 1,
    })),
    interviewJobTitles: sanitizeDropdownListItems(
      d.interviewJobTitles,
      DEFAULT_DROPDOWNS.interviewJobTitles
    ).map((o, i) => ({
      ...o,
      order: i + 1,
    })),
    updatedByUid: params.actorUid,
  };

  try {
    await setDoc(doc(db, 'siteConfig', 'dropdowns'), {
      ...clean,
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog({
      actorUid: params.actorUid,
      actorName: params.actorName,
      actorRole: 'ADMIN',
      action: 'CMS_UPDATED',
      targetCollection: 'siteConfig',
      targetId: 'dropdowns',
      summary: `Updated editable dropdown catalogs (${clean.cities.length} cities, ${clean.specializations.length} specializations, ${clean.interviewJobTitles.length} interview job titles)`,
    });
    return clean;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'siteConfig/dropdowns');
  }
}

function sanitizeBlock(b: CmsPageBlock): CmsPageBlock {
  return {
    id: sanitizeDocId(b.id || makeBlockId('blk'), 'blk').slice(0, 120),
    type: b.type,
    headingEn: (b.headingEn ?? '').slice(0, 180),
    headingAr: (b.headingAr ?? '').slice(0, 180),
    subheadingEn: (b.subheadingEn ?? '').slice(0, 320),
    subheadingAr: (b.subheadingAr ?? '').slice(0, 320),
    bodyEn: (b.bodyEn ?? '').slice(0, 3000),
    bodyAr: (b.bodyAr ?? '').slice(0, 3000),
    imageUrl: sanitizeSafeUrl(b.imageUrl).slice(0, 250_000),
    captionEn: (b.captionEn ?? '').slice(0, 220),
    captionAr: (b.captionAr ?? '').slice(0, 220),
    ctaLabelEn: (b.ctaLabelEn ?? '').slice(0, 80),
    ctaLabelAr: (b.ctaLabelAr ?? '').slice(0, 80),
    ctaTarget: (b.ctaTarget ?? 'phase5').slice(0, 120),
    iconName: b.iconName || 'HardHat',
    youtubeUrl: sanitizeSafeUrl(b.youtubeUrl).slice(0, 300),
    columnsCount: b.columnsCount === 2 ? 2 : 3,
    columns: (b.columns ?? []).slice(0, 3).map((col) => ({
      id: sanitizeDocId(col.id || makeBlockId('col'), 'col').slice(0, 80),
      iconName: col.iconName || 'ShieldCheck',
      titleEn: (col.titleEn ?? '').slice(0, 120),
      titleAr: (col.titleAr ?? '').slice(0, 120),
      textEn: (col.textEn ?? '').slice(0, 400),
      textAr: (col.textAr ?? '').slice(0, 400),
    })),
    slides: (b.slides ?? []).slice(0, 8).map((slide) => ({
      id: sanitizeDocId(slide.id || makeBlockId('sld'), 'sld').slice(0, 80),
      imageUrl: sanitizeSafeUrl(slide.imageUrl).slice(0, 250_000),
      titleEn: (slide.titleEn ?? '').slice(0, 140),
      titleAr: (slide.titleAr ?? '').slice(0, 140),
      subtitleEn: (slide.subtitleEn ?? '').slice(0, 280),
      subtitleAr: (slide.subtitleAr ?? '').slice(0, 280),
      ctaLabelEn: (slide.ctaLabelEn ?? '').slice(0, 60),
      ctaLabelAr: (slide.ctaLabelAr ?? '').slice(0, 60),
    })),
    includePhone: Boolean(b.includePhone),
    includeCompany: Boolean(b.includeCompany),
  };
}

export async function fetchCmsPages(includeAllForAdmin = false): Promise<CmsPageDoc[]> {
  try {
    const canListAll = Boolean(
      includeAllForAdmin && auth.currentUser && auth.currentUser.emailVerified
    );
    const snap = await getDocs(
      canListAll
        ? collection(db, 'cmsPages')
        : query(collection(db, 'cmsPages'), where('status', '==', 'PUBLISHED'))
    );
    const byId = new Map<string, CmsPageDoc>();

    for (const seed of DEFAULT_CMS_PAGES) {
      byId.set(seed.id, { ...seed, source: 'catalog' });
    }

    snap.forEach((docSnap) => {
      const data = docSnap.data() as CmsPageDoc;
      byId.set(docSnap.id, {
        ...data,
        id: docSnap.id,
        source: 'firestore',
      });
    });

    return Array.from(byId.values());
  } catch (err) {
    console.warn('CMS pages fallback to catalog:', err);
    return DEFAULT_CMS_PAGES.map((p) => ({ ...p, source: 'catalog' as const }));
  }
}

export async function saveCmsPage(params: {
  page: CmsPageDoc;
  actorUid: string;
  actorName: string;
}): Promise<CmsPageDoc> {
  const p = params.page;
  const pageId = sanitizeDocId(p.id || slugifyCmsSlug(p.slug || p.titleEn), 'page');
  const slug = slugifyCmsSlug(p.slug || p.titleEn || pageId);
  const titleEn = (p.titleEn.trim() || 'Untitled Page').slice(0, 180);
  const titleAr = (p.titleAr.trim() || titleEn).slice(0, 180);

  const payload = {
    id: pageId,
    slug: slug.slice(0, 120),
    kind: p.kind,
    template: p.template,
    status: p.status,
    titleEn,
    titleAr,
    excerptEn: (p.excerptEn ?? '').trim().slice(0, 500),
    excerptAr: (p.excerptAr ?? '').trim().slice(0, 500),
    category: (p.category || 'General').trim().slice(0, 80),
    featuredImageUrl: sanitizeSafeUrl(p.featuredImageUrl).slice(0, 250_000),
    youtubeUrl: sanitizeSafeUrl(p.youtubeUrl).slice(0, 300),
    authorName: (p.authorName || params.actorName || 'BuildHire Editorial').trim().slice(0, 120),
    showInMenu: Boolean(p.showInMenu),
    showSocialShare: Boolean(p.showSocialShare),
    showSidebar: Boolean(p.showSidebar),
    blocks: (p.blocks ?? []).slice(0, 30).map(sanitizeBlock),
    updatedByUid: params.actorUid,
  };

  const docRef = doc(db, 'cmsPages', pageId);
  try {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      const existingData = existingSnap.data() as { createdAt?: Timestamp };
      await setDoc(docRef, {
        ...payload,
        createdAt: existingData.createdAt ?? serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await recordAuditLog({
      actorUid: params.actorUid,
      actorName: params.actorName,
      actorRole: 'ADMIN',
      action: 'CMS_UPDATED',
      targetCollection: 'cmsPages',
      targetId: pageId,
      summary: `Saved ${payload.kind} "${payload.titleEn}" (${payload.status})`,
    });

    return {
      ...payload,
      source: 'firestore',
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `cmsPages/${pageId}`);
  }
}

export async function deleteCmsPage(params: {
  pageId: string;
  title: string;
  actorUid: string;
  actorName: string;
}): Promise<void> {
  try {
    await deleteDoc(doc(db, 'cmsPages', params.pageId));
    await recordAuditLog({
      actorUid: params.actorUid,
      actorName: params.actorName,
      actorRole: 'ADMIN',
      action: 'CMS_UPDATED',
      targetCollection: 'cmsPages',
      targetId: params.pageId,
      summary: `Deleted CMS page "${params.title}"`,
      severity: 'WARNING',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `cmsPages/${params.pageId}`);
  }
}

export async function subscribeNewsletter(params: {
  email: string;
  name?: string;
  sourceSlug?: string;
}): Promise<NewsletterSubscriberDoc> {
  const email = params.email.trim().toLowerCase().slice(0, 200);
  const subId = sanitizeDocId(
    `sub_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    'sub'
  );
  const payload: Omit<NewsletterSubscriberDoc, 'createdAt'> = {
    id: subId,
    email,
    name: (params.name ?? '').trim().slice(0, 120),
    sourceSlug: (params.sourceSlug ?? 'website').trim().slice(0, 120),
    status: 'SUBSCRIBED',
  };

  try {
    await setDoc(doc(db, 'newsletterSubscribers', subId), {
      ...payload,
      createdAt: serverTimestamp(),
    });
    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `newsletterSubscribers/${subId}`);
  }
}

export async function fetchNewsletterSubscribers(): Promise<NewsletterSubscriberDoc[]> {
  try {
    const snap = await getDocs(collection(db, 'newsletterSubscribers'));
    return snap.docs.map((d) => d.data() as NewsletterSubscriberDoc);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'newsletterSubscribers');
  }
}

export async function submitCmsForm(params: {
  pageId: string;
  pageTitle: string;
  formTitle: string;
  name: string;
  email: string;
  phone?: string;
  company?: string;
  message: string;
}): Promise<CmsFormSubmissionDoc> {
  const subId = sanitizeDocId(
    `frm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    'frm'
  );
  const payload: Omit<CmsFormSubmissionDoc, 'createdAt'> = {
    id: subId,
    pageId: params.pageId.slice(0, 128) || 'cms-page',
    pageTitle: params.pageTitle.trim().slice(0, 180) || 'CMS Page',
    formTitle: params.formTitle.trim().slice(0, 180) || 'Contact Form',
    name: params.name.trim().slice(0, 120),
    email: params.email.trim().slice(0, 200),
    phone: (params.phone ?? '').trim().slice(0, 40),
    company: (params.company ?? '').trim().slice(0, 140),
    message: params.message.trim().slice(0, 2000),
  };

  try {
    await setDoc(doc(db, 'cmsFormSubmissions', subId), {
      ...payload,
      createdAt: serverTimestamp(),
    });
    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `cmsFormSubmissions/${subId}`);
  }
}

export async function fetchCmsFormSubmissions(): Promise<CmsFormSubmissionDoc[]> {
  try {
    const snap = await getDocs(collection(db, 'cmsFormSubmissions'));
    return snap.docs.map((d) => d.data() as CmsFormSubmissionDoc);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'cmsFormSubmissions');
  }
}

export async function resizeImageFileToDataUrl(file: File, maxWidth = 720): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported image format.'));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/webp', 0.82);
        if (dataUrl.length > 240_000) {
          const smaller = canvas.toDataURL('image/jpeg', 0.68);
          resolve(smaller.slice(0, 249_000));
        } else {
          resolve(dataUrl);
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}
