import { jsPDF } from 'jspdf';
import type { Lang } from '../data/productPlan';
import type { SpecializationTrack } from './firebase';
import {
  sanitizeExperienceEntries,
  sanitizeLinkedinProfileUrl,
  sanitizeProfileImageUrl,
  type StructuredExperienceEntry,
} from './resumeProfileBuilder';
import type { ResumeVersionDoc, ResumeVersionInput } from './resumesApi';

export type ResumePdfTemplate =
  | 'BRANDED'
  | 'ATS_MINIMAL'
  | 'EXECUTIVE_NAVY'
  | 'ENGINEERING_BLUEPRINT'
  | 'MODERN_EMERALD'
  | 'ARCHITECT_MONO'
  | 'CORPORATE_SLATE'
  | 'NILE_TERRACOTTA'
  | 'COMPACT_TECHNICAL'
  | 'NORDIC_CHARCOAL';

export type ResumeTemplateLayout =
  | 'banner'
  | 'minimal'
  | 'sidebar_left'
  | 'sidebar_right'
  | 'split_header'
  | 'editorial_top'
  | 'editorial_serif'
  | 'dense_grid'
  | 'clean_rail';

export interface ResumeTemplateDefinition {
  id: ResumePdfTemplate;
  order: number;
  nameEn: string;
  nameAr: string;
  categoryEn: string;
  categoryAr: string;
  descriptionEn: string;
  descriptionAr: string;
  layout: ResumeTemplateLayout;
  headerBg: string;
  headerDark: boolean;
  accent: string;
  surface: string;
  border: string;
  fontStyle: 'sans' | 'serif' | 'mono_accent';
}

export const RESUME_TEMPLATES: ResumeTemplateDefinition[] = [
  {
    id: 'BRANDED',
    order: 1,
    nameEn: 'BuildHire Flagship',
    nameAr: 'تصميم BuildHire الرئيسي',
    categoryEn: 'Dark Banner',
    categoryAr: 'ترويسة داكنة',
    descriptionEn: 'Signature slate header with safety-orange rules and structured competency tags.',
    descriptionAr: 'ترويسة داكنة احترافية مع فواصل برتقالية وعرض منظم للمهارات.',
    layout: 'banner',
    headerBg: '#0f172a',
    headerDark: true,
    accent: '#ea580c',
    surface: '#f8fafc',
    border: '#cbd5e1',
    fontStyle: 'sans',
  },
  {
    id: 'ATS_MINIMAL',
    order: 2,
    nameEn: 'ATS Clean Standard',
    nameAr: 'معيار ATS البسيط',
    categoryEn: 'ATS Strict',
    categoryAr: 'متوافق تماماً مع ATS',
    descriptionEn: 'Zero-clutter single-column parser layout optimized for enterprise ATS scanners.',
    descriptionAr: 'تنسيق عمود واحد نظيف ومباشر مصمم لأنظمة الفرز الآلي ATS.',
    layout: 'minimal',
    headerBg: '#ffffff',
    headerDark: false,
    accent: '#ea580c',
    surface: '#ffffff',
    border: '#cbd5e1',
    fontStyle: 'sans',
  },
  {
    id: 'EXECUTIVE_NAVY',
    order: 3,
    nameEn: 'Executive Navy',
    nameAr: 'التنفيذي الكحلي',
    categoryEn: 'Leadership',
    categoryAr: 'قيادي وإداري',
    descriptionEn: 'Midnight navy authority header paired with warm amber rules and editorial headings.',
    descriptionAr: 'ترويسة كحلية فاخرة مع لمسات كهرمانية وعناوين كلاسيكية رصينة.',
    layout: 'banner',
    headerBg: '#172554',
    headerDark: true,
    accent: '#d97706',
    surface: '#f8fafc',
    border: '#cbd5e1',
    fontStyle: 'serif',
  },
  {
    id: 'ENGINEERING_BLUEPRINT',
    order: 4,
    nameEn: 'Engineering Blueprint',
    nameAr: 'مخطط الهندسة والمواقع',
    categoryEn: 'Left Sidebar',
    categoryAr: 'شريط جانبي أيسر',
    descriptionEn: 'Two-column technical dossier with cobalt sidebar for credentials and core tools.',
    descriptionAr: 'تصميم من عمودين مع شريط جانبي للمهارات والشهادات الهندسية.',
    layout: 'sidebar_left',
    headerBg: '#1e3a5f',
    headerDark: true,
    accent: '#0284c7',
    surface: '#f0f9ff',
    border: '#bae6fd',
    fontStyle: 'sans',
  },
  {
    id: 'MODERN_EMERALD',
    order: 5,
    nameEn: 'Site Safety & HSE',
    nameAr: 'السلامة المهنية HSE',
    categoryEn: 'Split Header',
    categoryAr: 'ترويسة مقسمة',
    descriptionEn: 'Deep forest emerald palette with split identity/contact band for HSE & QA leaders.',
    descriptionAr: 'لوحة زمردية داكنة مع شريط علوي مقسم لمتخصصي السلامة والجودة.',
    layout: 'split_header',
    headerBg: '#064e3b',
    headerDark: true,
    accent: '#059669',
    surface: '#ecfdf5',
    border: '#a7f3d0',
    fontStyle: 'sans',
  },
  {
    id: 'ARCHITECT_MONO',
    order: 6,
    nameEn: 'Architectural Grid',
    nameAr: 'الشبكة المعمارية',
    categoryEn: 'Studio Mono',
    categoryAr: 'استوديو هندسي',
    descriptionEn: 'Sharp monochrome studio composition with ruled grid sections for BIM & Design.',
    descriptionAr: 'تصميم معماري أحادي اللون بخطوط دقيقة لمهندسي BIM والتصميم.',
    layout: 'editorial_top',
    headerBg: '#18181b',
    headerDark: true,
    accent: '#52525b',
    surface: '#f4f4f5',
    border: '#d4d4d8',
    fontStyle: 'mono_accent',
  },
  {
    id: 'CORPORATE_SLATE',
    order: 7,
    nameEn: 'Corporate PMO & Finance',
    nameAr: 'مكتب المشاريع والمالية',
    categoryEn: 'Right Rail',
    categoryAr: 'عمود جانبي أيمن',
    descriptionEn: 'Balanced right-rail profile placing experience front-and-center for PMO & Finance.',
    descriptionAr: 'توزيع متوازن يبرز الخبرة العملية في العمود الرئيسي والمهارات جانبياً.',
    layout: 'sidebar_right',
    headerBg: '#334155',
    headerDark: true,
    accent: '#2563eb',
    surface: '#f8fafc',
    border: '#cbd5e1',
    fontStyle: 'sans',
  },
  {
    id: 'NILE_TERRACOTTA',
    order: 8,
    nameEn: 'Cairo Heritage',
    nameAr: 'القاهرة الكلاسيكي',
    categoryEn: 'Editorial Serif',
    categoryAr: 'تحريري كلاسيكي',
    descriptionEn: 'Warm stone background accents with espresso & terracotta editorial serif typography.',
    descriptionAr: 'خطوط كلاسيكية أنيقة بدرجات الحجر الدافئ والطيني لإبراز السيرة الذاتية.',
    layout: 'editorial_serif',
    headerBg: '#fafaf9',
    headerDark: false,
    accent: '#c2410c',
    surface: '#f5f5f4',
    border: '#d6d3d1',
    fontStyle: 'serif',
  },
  {
    id: 'COMPACT_TECHNICAL',
    order: 9,
    nameEn: 'Technical Spec Sheet',
    nameAr: 'ورقة المواصفات الفنية',
    categoryEn: 'Compact Grid',
    categoryAr: 'كثافة معلوماتية عالية',
    descriptionEn: 'High-density spec sheet maximizing single-page clarity for field & MEP specialists.',
    descriptionAr: 'تنسيق مضغوط عالي الوضوح يعرض أكبر قدر من البيانات الفنية في صفحة واحدة.',
    layout: 'dense_grid',
    headerBg: '#164e63',
    headerDark: true,
    accent: '#0891b2',
    surface: '#ecfeff',
    border: '#a5f3fc',
    fontStyle: 'mono_accent',
  },
  {
    id: 'NORDIC_CHARCOAL',
    order: 10,
    nameEn: 'Nordic Minimalist',
    nameAr: 'النمط الاسكندنافي البسيط',
    categoryEn: 'Clean Light',
    categoryAr: 'تصميم فاتح هادئ',
    descriptionEn: 'Soft zinc header panel with airy margins and crisp charcoal hairline dividers.',
    descriptionAr: 'خلفية رمادية ناعمة مع هوامش مريحة وفواصل خطية هادئة.',
    layout: 'clean_rail',
    headerBg: '#f4f4f5',
    headerDark: false,
    accent: '#3f3f46',
    surface: '#fafafa',
    border: '#e4e4e7',
    fontStyle: 'sans',
  },
];

export function resolveResumeTemplateId(raw?: string | null): ResumePdfTemplate {
  const candidate = (raw || '').trim().toUpperCase();
  const match = RESUME_TEMPLATES.find((t) => t.id === candidate);
  return match ? match.id : 'BRANDED';
}

export function getResumeTemplate(id?: string | null): ResumeTemplateDefinition {
  const resolved = resolveResumeTemplateId(id);
  return RESUME_TEMPLATES.find((t) => t.id === resolved) || RESUME_TEMPLATES[0];
}

export interface ResumePdfExportOptions {
  template: ResumePdfTemplate;
  includeAtsBadge: boolean;
  lang: Lang;
}

export interface ExperienceBlock {
  header: string;
  details: string[];
}

export interface BrandedResumeData {
  versionName: string;
  fullName: string;
  jobTitle: string;
  headline: string;
  profileImageUrl: string;
  specialization: SpecializationTrack;
  specializationLabel: string;
  city: string;
  email: string;
  phone: string;
  phone2: string;
  linkedinUrl: string;
  yearsExperience: number;
  summary: string;
  coreCompetencies: string[];
  skills: string[];
  languages: string[];
  computerSkills: string[];
  softSkills: string[];
  technicalSkills: string[];
  certifications: string[];
  experienceEntries: StructuredExperienceEntry[];
  experienceBlocks: ExperienceBlock[];
  educationItems: string[];
  atsScore: number;
  templateId: ResumePdfTemplate;
}

export interface GeneratedPdfResult {
  filename: string;
  pageCount: number;
  engine: 'vector' | 'canvas-unicode';
  templateId: ResumePdfTemplate;
}

const SPECIALIZATION_LABELS: Record<SpecializationTrack, { en: string; ar: string }> = {
  SITE_ENGINEERING: { en: 'Site & Civil Engineering', ar: 'الهندسة المدنية والموقع' },
  FIELD_TRADES: { en: 'Field Trades & Equipment Operators', ar: 'المهن الميدانية ومشغلو المعدات' },
  BIM_PLANNING: { en: 'BIM, AutoCAD, Revit & Planning (P6)', ar: 'نمذجة BIM والتخطيط الهندسي' },
  SAFETY_HSE: { en: 'Health, Safety & Environment (HSE)', ar: 'الصحة والسلامة المهنية HSE' },
  ADMIN_ASSISTANT: { en: 'Administrative Office Assistant', ar: 'مساعد إداري ومكتبي' },
  HUMAN_RESOURCES: { en: 'Human Resources (HR)', ar: 'الموارد البشرية' },
  ACCOUNTING_FINANCE: { en: 'Accounting & Finance', ar: 'المحاسبة والمالية' },
  PROCUREMENT: { en: 'Procurement & Supply Chain', ar: 'المشتريات وسلاسل الإمداد' },
  OFFICE_SUPPORT: { en: 'Office Boy & Office Operations Support', ar: 'خدمات المكتب والدعم التشغيلي' },
};

export function getSpecializationLabel(spec: SpecializationTrack, lang: Lang): string {
  return SPECIALIZATION_LABELS[spec]?.[lang] ?? SPECIALIZATION_LABELS.SITE_ENGINEERING[lang];
}

export function containsArabicScript(value: string): boolean {
  return /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/.test(value);
}

export function normalizeListTokens(raw: string): string[] {
  if (!raw || !raw.trim()) return [];
  const seen = new Set<string>();
  const items: string[] = [];

  for (const part of raw.split(/[,;\n•]+/)) {
    const cleaned = part.trim().replace(/^[-*]\s+/, '');
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    items.push(cleaned);
  }
  return items;
}

export function parseExperienceBlocks(raw: string): ExperienceBlock[] {
  if (!raw || !raw.trim()) return [];
  const paragraphs = raw
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean);

  return paragraphs.map((block) => {
    const lines = block
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    const [header = '', ...rest] = lines;
    return {
      header,
      details: rest.map((line) => line.replace(/^[-•*]\s*/, '')),
    };
  });
}

export function parseEducationLines(raw: string): string[] {
  if (!raw || !raw.trim()) return [];
  return raw
    .split('\n')
    .map((line) => line.trim().replace(/^[-•*]\s*/, ''))
    .filter(Boolean);
}

export function buildResumePdfFilename(fullName: string): string {
  const asciiSlug = fullName
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);

  if (asciiSlug) {
    return `${asciiSlug}-buildhire-cv.pdf`;
  }
  return 'buildhire-candidate-cv.pdf';
}

export function normalizeResumeForPdf(
  resume: ResumeVersionInput | ResumeVersionDoc,
  lang: Lang = 'en'
): BrandedResumeData {
  const fullName = resume.fullName.trim() || (lang === 'ar' ? 'مرشح BuildHire' : 'BuildHire Candidate');
  const specialization = resume.specialization || 'SITE_ENGINEERING';
  return {
    versionName: resume.versionName.trim() || `${fullName} CV`,
    fullName,
    jobTitle: (resume.jobTitle || '').trim(),
    headline: resume.headline.trim(),
    profileImageUrl: sanitizeProfileImageUrl(resume.profileImageUrl),
    specialization,
    specializationLabel: getSpecializationLabel(specialization, lang),
    city: resume.city.trim(),
    email: resume.email.trim(),
    phone: resume.phone.trim(),
    phone2: (resume.phone2 || '').trim(),
    linkedinUrl: sanitizeLinkedinProfileUrl(resume.linkedinUrl),
    yearsExperience: Math.max(0, Math.min(60, Math.round(Number(resume.yearsExperience) || 0))),
    summary: resume.summary.trim(),
    coreCompetencies: normalizeListTokens(resume.coreCompetenciesText || ''),
    skills: normalizeListTokens(resume.skillsText),
    languages: normalizeListTokens(resume.languagesText || ''),
    computerSkills: normalizeListTokens(resume.computerSkillsText || ''),
    softSkills: normalizeListTokens(resume.softSkillsText || ''),
    technicalSkills: normalizeListTokens(resume.technicalSkillsText || ''),
    certifications: normalizeListTokens(resume.certificationsText),
    experienceEntries: sanitizeExperienceEntries(resume.experienceEntries),
    experienceBlocks: parseExperienceBlocks(resume.experienceText),
    educationItems: parseEducationLines(resume.educationText),
    atsScore: Math.max(0, Math.min(100, Math.round(Number(resume.atsScore) || 0))),
    templateId: resolveResumeTemplateId(resume.templateId),
  };
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = Number.parseInt(full, 16);
  if (Number.isNaN(num)) return [15, 23, 42];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function tryAddDataUriImage(
  doc: jsPDF,
  dataUri: string,
  x: number,
  y: number,
  w: number,
  h: number
): boolean {
  if (!dataUri.startsWith('data:image/')) return false;
  try {
    const format = dataUri.startsWith('data:image/png')
      ? 'PNG'
      : dataUri.startsWith('data:image/webp')
        ? 'WEBP'
        : 'JPEG';
    doc.addImage(dataUri, format, x, y, w, h);
    return true;
  } catch {
    return false;
  }
}

function getSectionLabels(lang: Lang, useArabicUi: boolean) {
  if (lang === 'ar' || useArabicUi) {
    return {
      kicker: 'BUILDHIRE · ملف مرشح معتمد',
      yearsExp: (yrs: number) => `${yrs} سنوات خبرة`,
      contact: 'بيانات التواصل',
      summary: 'الملخص المهني',
      coreCompetencies: 'الكفاءات الأساسية',
      skills: 'المهارات والكفاءات',
      certifications: 'الشهادات والرخص المهنية',
      educationAndCerts: 'التعليم والشهادات',
      experience: 'الخبرة العملية',
      responsibilities: 'المسؤوليات',
      achievements: 'الإنجازات',
      education: 'التعليم والمؤهلات',
      languages: 'اللغات',
      technicalSkills: 'المهارات التقنية',
      computerSkills: 'مهارات الحاسوب',
      softSkills: 'المهارات الشخصية',
      atsLabel: 'جاهزية ATS',
      footerLeft: 'تم الإنشاء عبر استوديو BuildHire للسير الذاتية',
    };
  }
  return {
    kicker: 'BUILDHIRE · VERIFIED CANDIDATE DOSSIER',
    yearsExp: (yrs: number) => `${yrs} ${yrs === 1 ? 'yr' : 'yrs'} experience`,
    contact: 'CONTACT & PROFILE',
    summary: 'PROFESSIONAL SUMMARY',
    coreCompetencies: 'CORE COMPETENCIES',
    skills: 'CORE COMPETENCIES & SKILLS',
    certifications: 'CERTIFICATIONS & LICENSES',
    educationAndCerts: 'EDUCATION & CERTIFICATIONS',
    experience: 'PROFESSIONAL EXPERIENCE',
    responsibilities: 'Responsibilities',
    achievements: 'Achievements',
    education: 'EDUCATION',
    languages: 'LANGUAGES',
    technicalSkills: 'TECHNICAL SKILLS',
    computerSkills: 'COMPUTER SKILLS',
    softSkills: 'SOFT SKILLS',
    atsLabel: 'ATS SCORE',
    footerLeft: 'BuildHire Construction Talent Network · Candidate Dossier',
  };
}

function renderVectorSidebarPdf(
  doc: jsPDF,
  data: BrandedResumeData,
  tpl: ResumeTemplateDefinition,
  options: ResumePdfExportOptions
): { doc: jsPDF; pageCount: number } {
  const pageWidth = doc.internal.pageSize.getWidth(); // 210mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 297mm
  const labels = getSectionLabels('en', false);
  const isRightRail = tpl.layout === 'sidebar_right';

  const sidebarW = 68;
  const sidebarX = isRightRail ? pageWidth - sidebarW : 0;
  const mainX = isRightRail ? 14 : sidebarW + 10;
  const mainW = pageWidth - sidebarW - 24;
  const sidePad = 8;
  const sideContentW = sidebarW - sidePad * 2;
  const footerReserved = 16;
  const maxY = pageHeight - footerReserved;
  const fontFace = tpl.fontStyle === 'serif' ? 'times' : 'helvetica';

  const [bgR, bgG, bgB] = hexToRgb(tpl.headerBg);
  const [accR, accG, accB] = hexToRgb(tpl.accent);
  const [surfR, surfG, surfB] = hexToRgb(tpl.surface);
  const [brdR, brdG, brdB] = hexToRgb(tpl.border);

  const drawPageBackdrop = () => {
    doc.setFillColor(surfR, surfG, surfB);
    doc.rect(sidebarX, 0, sidebarW, pageHeight, 'F');
    doc.setFillColor(accR, accG, accB);
    doc.rect(0, 0, pageWidth, 2.5, 'F');
    doc.setDrawColor(brdR, brdG, brdB);
    doc.setLineWidth(0.35);
    const dividerX = isRightRail ? sidebarX : sidebarW;
    doc.line(dividerX, 2.5, dividerX, pageHeight - 13);
  };

  drawPageBackdrop();

  // --- SIDEBAR CONTENT (Page 1) ---
  let sy = 14;
  if (data.profileImageUrl.startsWith('data:image/')) {
    const imgSize = 26;
    const imgX = sidebarX + (sidebarW - imgSize) / 2;
    if (tryAddDataUriImage(doc, data.profileImageUrl, imgX, sy - 4, imgSize, imgSize)) {
      doc.setDrawColor(accR, accG, accB);
      doc.setLineWidth(0.6);
      doc.rect(imgX, sy - 4, imgSize, imgSize);
      sy += imgSize + 3;
    }
  }

  if (options.includeAtsBadge && data.atsScore > 0) {
    doc.setFillColor(bgR, bgG, bgB);
    doc.roundedRect(sidebarX + sidePad, sy - 4, sideContentW, 14, 1.5, 1.5, 'F');
    doc.setFont(fontFace, 'bold');
    doc.setFontSize(7);
    doc.setTextColor(226, 232, 240);
    doc.text(labels.atsLabel, sidebarX + sidePad + 4, sy + 1);
    doc.setFontSize(12);
    doc.setTextColor(255, 255, 255);
    doc.text(`${data.atsScore}/100`, sidebarX + sidebarW - sidePad - 4, sy + 5.5, { align: 'right' });
    sy += 17;
  }

  const drawSideHeading = (title: string) => {
    doc.setFont(fontFace, 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(bgR, bgG, bgB);
    doc.text(title, sidebarX + sidePad, sy);
    sy += 2;
    doc.setDrawColor(accR, accG, accB);
    doc.setLineWidth(0.5);
    doc.line(sidebarX + sidePad, sy, sidebarX + sidePad + 16, sy);
    sy += 4.5;
  };

  const drawSideBullets = (title: string, items: string[], bulletPrefix = '• ') => {
    if (items.length === 0 || sy >= maxY - 12) return;
    drawSideHeading(title);
    doc.setFont(fontFace, 'normal');
    doc.setFontSize(8.1);
    doc.setTextColor(30, 41, 59);
    for (const item of items) {
      const lines = doc.splitTextToSize(`${bulletPrefix}${item}`, sideContentW) as string[];
      for (const line of lines) {
        if (sy > maxY) break;
        doc.text(line, sidebarX + sidePad, sy);
        sy += 4.0;
      }
    }
    sy += 3.5;
  };

  drawSideHeading(labels.contact);
  doc.setFont(fontFace, 'normal');
  doc.setFontSize(8.3);
  doc.setTextColor(51, 65, 85);
  for (const token of [
    data.city,
    data.phone ? `Mob 1: ${data.phone}` : '',
    data.phone2 ? `Mob 2: ${data.phone2}` : '',
    data.email,
    data.linkedinUrl,
    labels.yearsExp(data.yearsExperience),
    data.specializationLabel,
  ].filter(Boolean)) {
    const lines = doc.splitTextToSize(token, sideContentW) as string[];
    for (const line of lines) {
      if (sy > maxY) break;
      doc.text(line, sidebarX + sidePad, sy);
      sy += 4.1;
    }
    sy += 0.6;
  }
  sy += 3.5;

  const hasCategorizedSkills =
    data.technicalSkills.length > 0 ||
    data.computerSkills.length > 0 ||
    data.softSkills.length > 0;

  if (data.coreCompetencies.length > 0) {
    drawSideBullets(labels.coreCompetencies, data.coreCompetencies);
  }
  if (data.languages.length > 0) {
    drawSideBullets(labels.languages, data.languages);
  }
  if (data.technicalSkills.length > 0) {
    drawSideBullets(labels.technicalSkills, data.technicalSkills);
  }
  if (data.computerSkills.length > 0) {
    drawSideBullets(labels.computerSkills, data.computerSkills);
  }
  if (data.softSkills.length > 0) {
    drawSideBullets(labels.softSkills, data.softSkills);
  }
  if (!hasCategorizedSkills && data.coreCompetencies.length === 0 && data.skills.length > 0) {
    drawSideBullets(labels.skills, data.skills);
  }

  const combinedEduCerts = [...data.educationItems, ...data.certifications];
  if (combinedEduCerts.length > 0) {
    drawSideBullets(labels.educationAndCerts, combinedEduCerts);
  }

  // --- MAIN COLUMN ---
  let my = 16;
  const ensureMainSpace = (needed: number) => {
    if (my + needed > maxY) {
      doc.addPage();
      drawPageBackdrop();
      my = 16;
      doc.setFont(fontFace, 'normal');
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(`${data.fullName} · ${data.jobTitle || data.specializationLabel}`, mainX, 10);
      my = 17;
    }
  };

  doc.setFont(fontFace, 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(accR, accG, accB);
  doc.text(tpl.nameEn.toUpperCase(), mainX, my - 4);

  doc.setFont(fontFace, 'bold');
  doc.setFontSize(20);
  doc.setTextColor(bgR, bgG, bgB);
  const nameLines = doc.splitTextToSize(data.fullName, mainW) as string[];
  for (const line of nameLines) {
    doc.text(line, mainX, my + 2);
    my += 7.5;
  }
  if (data.jobTitle) {
    doc.setFont(fontFace, 'bold');
    doc.setFontSize(11);
    doc.setTextColor(accR, accG, accB);
    const jtLines = doc.splitTextToSize(data.jobTitle, mainW) as string[];
    for (const line of jtLines) {
      doc.text(line, mainX, my + 1.5);
      my += 5.0;
    }
  }
  if (data.headline) {
    doc.setFont(fontFace, 'normal');
    doc.setFontSize(10);
    doc.setTextColor(71, 85, 105);
    const hlLines = doc.splitTextToSize(data.headline, mainW) as string[];
    for (const line of hlLines) {
      doc.text(line, mainX, my + 1.5);
      my += 4.6;
    }
  }
  my += 4;
  doc.setDrawColor(accR, accG, accB);
  doc.setLineWidth(0.7);
  doc.line(mainX, my, mainX + mainW, my);
  my += 8;

  const drawMainHeading = (title: string) => {
    ensureMainSpace(14);
    doc.setFont(fontFace, 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(bgR, bgG, bgB);
    doc.text(title, mainX, my);
    my += 2;
    doc.setDrawColor(brdR, brdG, brdB);
    doc.setLineWidth(0.35);
    doc.line(mainX, my, mainX + mainW, my);
    my += 5;
  };

  if (data.summary) {
    drawMainHeading(labels.summary);
    doc.setFont(fontFace, 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(30, 41, 59);
    const lines = doc.splitTextToSize(data.summary, mainW) as string[];
    for (const line of lines) {
      ensureMainSpace(5.5);
      doc.text(line, mainX, my);
      my += 4.7;
    }
    my += 5;
  }

  if (data.experienceEntries.length > 0) {
    drawMainHeading(labels.experience);
    for (const entry of data.experienceEntries) {
      const dateSpan = [entry.startDate, entry.endDate].filter(Boolean).join(' – ');
      const titleLine = [entry.jobTitle, entry.company].filter(Boolean).join(' · ');
      const fullHeader = [titleLine, dateSpan].filter(Boolean).join('  |  ');
      if (fullHeader) {
        doc.setFont(fontFace, 'bold');
        doc.setFontSize(9.8);
        const hLines = doc.splitTextToSize(fullHeader, mainW) as string[];
        ensureMainSpace(hLines.length * 5 + 6);
        doc.setTextColor(15, 23, 42);
        for (const hLine of hLines) {
          doc.text(hLine, mainX, my);
          my += 4.8;
        }
      }
      if (entry.responsibilities) {
        doc.setFont(fontFace, 'bold');
        doc.setFontSize(8.8);
        doc.setTextColor(51, 65, 85);
        ensureMainSpace(5);
        doc.text(`${labels.responsibilities}:`, mainX + 2, my);
        my += 4.3;
        doc.setFont(fontFace, 'normal');
        doc.setFontSize(9.0);
        for (const rLine of doc.splitTextToSize(entry.responsibilities, mainW - 4) as string[]) {
          ensureMainSpace(4.8);
          doc.text(rLine, mainX + 3, my);
          my += 4.4;
        }
      }
      if (entry.achievements) {
        doc.setFont(fontFace, 'bold');
        doc.setFontSize(8.8);
        doc.setTextColor(accR, accG, accB);
        ensureMainSpace(5);
        doc.text(`${labels.achievements}:`, mainX + 2, my);
        my += 4.3;
        doc.setFont(fontFace, 'normal');
        doc.setFontSize(9.0);
        doc.setTextColor(51, 65, 85);
        for (const aLine of doc.splitTextToSize(entry.achievements, mainW - 4) as string[]) {
          ensureMainSpace(4.8);
          doc.text(aLine, mainX + 3, my);
          my += 4.4;
        }
      }
      my += 3.5;
    }
  } else if (data.experienceBlocks.length > 0) {
    drawMainHeading(labels.experience);
    for (const block of data.experienceBlocks) {
      doc.setFont(fontFace, 'bold');
      doc.setFontSize(9.8);
      const headerWrapped = doc.splitTextToSize(block.header, mainW) as string[];
      ensureMainSpace(headerWrapped.length * 5 + 6);
      doc.setTextColor(15, 23, 42);
      for (const hLine of headerWrapped) {
        doc.text(hLine, mainX, my);
        my += 4.8;
      }

      doc.setFont(fontFace, 'normal');
      doc.setFontSize(9.2);
      doc.setTextColor(51, 65, 85);
      for (const detail of block.details) {
        const detailLines = doc.splitTextToSize(detail, mainW - 3) as string[];
        for (const dLine of detailLines) {
          ensureMainSpace(5);
          doc.text(dLine, mainX + 2, my);
          my += 4.6;
        }
      }
      my += 3.5;
    }
  }

  const pageCount = doc.getNumberOfPages();
  const dateStr = new Date().toISOString().slice(0, 10);
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(14, pageHeight - 13, pageWidth - 14, pageHeight - 13);
    doc.setFont(fontFace, 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(100, 116, 139);
    doc.text(labels.footerLeft, 14, pageHeight - 8.5);
    doc.text(`${dateStr}  ·  Page ${i} of ${pageCount}`, pageWidth - 14, pageHeight - 8.5, {
      align: 'right',
    });
  }

  return { doc, pageCount };
}

function renderVectorPdf(
  data: BrandedResumeData,
  options: ResumePdfExportOptions
): { doc: jsPDF; pageCount: number } {
  const tpl = getResumeTemplate(options.template);
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });

  if (tpl.layout === 'sidebar_left' || tpl.layout === 'sidebar_right') {
    return renderVectorSidebarPdf(doc, data, tpl, options);
  }

  const pageWidth = doc.internal.pageSize.getWidth(); // 210mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 297mm
  const isDense = tpl.layout === 'dense_grid';
  const margin = isDense ? 13 : 16;
  const contentWidth = pageWidth - margin * 2;
  const footerReserved = 16;
  const maxY = pageHeight - footerReserved;
  const labels = getSectionLabels('en', false);
  const fontFace = tpl.fontStyle === 'serif' ? 'times' : 'helvetica';

  const [bgR, bgG, bgB] = hexToRgb(tpl.headerBg);
  const [accR, accG, accB] = hexToRgb(tpl.accent);
  const [surfR, surfG, surfB] = hexToRgb(tpl.surface);
  const [brdR, brdG, brdB] = hexToRgb(tpl.border);

  let y = 0;

  const drawContinuationHeader = () => {
    if (tpl.layout !== 'minimal') {
      doc.setFillColor(accR, accG, accB);
      doc.rect(0, 0, pageWidth, 2, 'F');
    } else {
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.3);
      doc.line(margin, 10, pageWidth - margin, 10);
    }
    doc.setFont(fontFace, 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(`${data.fullName} · ${data.specializationLabel}`, margin, 11);
    y = 18;
  };

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > maxY) {
      doc.addPage();
      drawContinuationHeader();
    }
  };

  // --- HEADER ---
  const hasAvatar = data.profileImageUrl.startsWith('data:image/');
  const avatarReserve = hasAvatar ? 26 : 0;
  doc.setFont(fontFace, 'bold');
  doc.setFontSize(isDense ? 18 : 20);
  const showAtsChip = options.includeAtsBadge && data.atsScore > 0;
  const headerTextWidth = contentWidth - (showAtsChip ? 34 : 0) - avatarReserve;
  const textStartX = margin + avatarReserve;
  const nameLines = doc.splitTextToSize(data.fullName, headerTextWidth) as string[];

  const jobTitleLines = data.jobTitle
    ? (doc.splitTextToSize(data.jobTitle, headerTextWidth) as string[])
    : [];

  doc.setFont(fontFace, 'normal');
  doc.setFontSize(10.2);
  const headlineLines = data.headline
    ? (doc.splitTextToSize(data.headline, headerTextWidth) as string[])
    : [];

  const bannerHeight = Math.max(
    hasAvatar ? 32 : 0,
    17 +
      nameLines.length * 7.4 +
      (jobTitleLines.length > 0 ? jobTitleLines.length * 5.2 + 1 : 0) +
      (headlineLines.length > 0 ? headlineLines.length * 4.8 + 2 : 0) +
      5
  );

  if (tpl.headerDark) {
    doc.setFillColor(bgR, bgG, bgB);
    doc.rect(0, 0, pageWidth, bannerHeight, 'F');
    doc.setFillColor(accR, accG, accB);
    doc.rect(0, 0, pageWidth, 2.8, 'F');

    if (hasAvatar) {
      if (tryAddDataUriImage(doc, data.profileImageUrl, margin, 7.5, 21, 21)) {
        doc.setDrawColor(accR, accG, accB);
        doc.setLineWidth(0.5);
        doc.rect(margin, 7.5, 21, 21);
      }
    }

    doc.setFont(fontFace, 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(255, 255, 255);
    doc.text(
      tpl.layout === 'banner'
        ? labels.kicker
        : `${tpl.nameEn.toUpperCase()} · ${data.specializationLabel.toUpperCase()}`,
      textStartX,
      11.5
    );

    doc.setFont(fontFace, 'bold');
    doc.setFontSize(isDense ? 18 : 20);
    doc.setTextColor(255, 255, 255);
    let headerY = 20;
    for (const line of nameLines) {
      doc.text(line, textStartX, headerY);
      headerY += 7.4;
    }

    if (jobTitleLines.length > 0) {
      doc.setFont(fontFace, 'bold');
      doc.setFontSize(10.8);
      doc.setTextColor(253, 186, 116);
      for (const line of jobTitleLines) {
        doc.text(line, textStartX, headerY);
        headerY += 5.1;
      }
    }

    if (headlineLines.length > 0) {
      doc.setFont(fontFace, 'normal');
      doc.setFontSize(10.0);
      doc.setTextColor(226, 232, 240);
      for (const line of headlineLines) {
        doc.text(line, textStartX, headerY);
        headerY += 4.8;
      }
    }

    if (showAtsChip) {
      const boxW = 28;
      const boxH = 16;
      const boxX = pageWidth - margin - boxW;
      const boxY = 10;
      doc.setFillColor(Math.max(0, bgR - 10), Math.max(0, bgG - 10), Math.max(0, bgB - 10));
      doc.setDrawColor(accR, accG, accB);
      doc.setLineWidth(0.5);
      doc.roundedRect(boxX, boxY, boxW, boxH, 2, 2, 'FD');

      doc.setFont(fontFace, 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(226, 232, 240);
      doc.text(labels.atsLabel, boxX + boxW / 2, boxY + 5.2, { align: 'center' });

      doc.setFontSize(12);
      doc.setTextColor(255, 255, 255);
      doc.text(`${data.atsScore}/100`, boxX + boxW / 2, boxY + 12.2, { align: 'center' });
    }

    y = bannerHeight;
  } else {
    if (tpl.layout === 'clean_rail' || tpl.layout === 'editorial_serif') {
      doc.setFillColor(bgR, bgG, bgB);
      doc.rect(0, 0, pageWidth, bannerHeight, 'F');
    }
    doc.setFillColor(accR, accG, accB);
    doc.rect(margin, 10, tpl.layout === 'editorial_serif' ? contentWidth : 20, 1.2, 'F');

    if (hasAvatar) {
      if (tryAddDataUriImage(doc, data.profileImageUrl, margin, 13, 20, 20)) {
        doc.setDrawColor(accR, accG, accB);
        doc.setLineWidth(0.4);
        doc.rect(margin, 13, 20, 20);
      }
    }

    doc.setFont(fontFace, 'bold');
    doc.setFontSize(20);
    doc.setTextColor(15, 23, 42);
    let headerY = 19;
    for (const line of nameLines) {
      doc.text(line, textStartX, headerY);
      headerY += 7.5;
    }

    if (jobTitleLines.length > 0) {
      doc.setFont(fontFace, 'bold');
      doc.setFontSize(10.8);
      doc.setTextColor(accR, accG, accB);
      for (const line of jobTitleLines) {
        doc.text(line, textStartX, headerY);
        headerY += 5.1;
      }
    }

    if (headlineLines.length > 0) {
      doc.setFont(fontFace, tpl.layout === 'editorial_serif' ? 'italic' : 'normal');
      doc.setFontSize(10.2);
      doc.setTextColor(71, 85, 105);
      for (const line of headlineLines) {
        doc.text(line, textStartX, headerY);
        headerY += 4.8;
      }
    }

    if (showAtsChip) {
      doc.setFont(fontFace, 'bold');
      doc.setFontSize(9);
      doc.setTextColor(accR, accG, accB);
      doc.text(`${labels.atsLabel}: ${data.atsScore}/100`, pageWidth - margin, 19, { align: 'right' });
    }

    y = tpl.layout === 'minimal' ? Math.max(headerY + 1, hasAvatar ? 36 : 0) : bannerHeight;
  }

  // --- CONTACT STRIP ---
  const contactTokens = [
    data.city,
    data.phone ? `Mob 1: ${data.phone}` : '',
    data.phone2 ? `Mob 2: ${data.phone2}` : '',
    data.email,
    data.linkedinUrl,
    labels.yearsExp(data.yearsExperience),
    data.specializationLabel,
  ].filter(Boolean);

  doc.setFont(fontFace, 'normal');
  doc.setFontSize(8.5);
  const contactLines = doc.splitTextToSize(contactTokens.join('  ·  '), contentWidth - 4) as string[];
  const contactBoxHeight = Math.max(9, contactLines.length * 4.5 + 5);

  if (tpl.layout !== 'minimal') {
    doc.setFillColor(surfR, surfG, surfB);
    doc.rect(0, y, pageWidth, contactBoxHeight, 'F');
    doc.setDrawColor(brdR, brdG, brdB);
    doc.setLineWidth(0.35);
    doc.line(0, y + contactBoxHeight, pageWidth, y + contactBoxHeight);
    doc.setTextColor(51, 65, 85);
    let cy = y + 5.6;
    for (const line of contactLines) {
      doc.text(line, margin, cy);
      cy += 4.5;
    }
    y += contactBoxHeight + (isDense ? 5.5 : 8);
  } else {
    doc.setTextColor(71, 85, 105);
    let cy = y + 3;
    for (const line of contactLines) {
      doc.text(line, margin, cy);
      cy += 4.5;
    }
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.35);
    doc.line(margin, cy + 1.5, pageWidth - margin, cy + 1.5);
    y = cy + 7.5;
  }

  const drawSectionHeading = (title: string) => {
    ensureSpace(14);
    if (tpl.layout !== 'minimal') {
      doc.setFillColor(accR, accG, accB);
      doc.rect(margin, y - 2.9, 2.2, 3.6, 'F');
      doc.setFont(fontFace, 'bold');
      doc.setFontSize(isDense ? 9 : 9.5);
      doc.setTextColor(15, 23, 42);
      doc.text(title, margin + 4.5, y);
    } else {
      doc.setFont(fontFace, 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(15, 23, 42);
      doc.text(title, margin, y);
    }
    y += 2;
    doc.setDrawColor(brdR, brdG, brdB);
    doc.setLineWidth(0.35);
    doc.line(margin, y, pageWidth - margin, y);
    y += isDense ? 4.5 : 5.2;
  };

  const lineStep = isDense ? 4.4 : 4.8;

  const drawTokenBlock = (title: string, items: string[]) => {
    if (items.length === 0) return;
    drawSectionHeading(title);
    if (tpl.layout === 'banner' || tpl.layout === 'split_header' || tpl.layout === 'dense_grid') {
      doc.setFont(fontFace, 'normal');
      doc.setFontSize(8.3);
      let curX = margin;
      const chipH = 5.8;
      const gapX = 2.0;
      const gapY = 2.0;

      ensureSpace(chipH + 2);
      for (const token of items) {
        const textWidth = doc.getTextWidth(token);
        const chipW = Math.min(contentWidth, textWidth + 6.5);
        if (curX + chipW > pageWidth - margin) {
          curX = margin;
          y += chipH + gapY;
          ensureSpace(chipH + 2);
        }
        doc.setFillColor(surfR, surfG, surfB);
        doc.setDrawColor(brdR, brdG, brdB);
        doc.setLineWidth(0.25);
        doc.roundedRect(curX, y - 4.0, chipW, chipH, 1.2, 1.2, 'FD');
        doc.setTextColor(15, 23, 42);
        doc.text(token, curX + 3.2, y);
        curX += chipW + gapX;
      }
      y += chipH + 3.2;
    } else {
      doc.setFont(fontFace, 'normal');
      doc.setFontSize(9.3);
      doc.setTextColor(30, 41, 59);
      const lines = doc.splitTextToSize(items.join('  ·  '), contentWidth) as string[];
      for (const line of lines) {
        ensureSpace(5);
        doc.text(line, margin, y);
        y += lineStep;
      }
      y += 4.0;
    }
  };

  // --- SUMMARY ---
  if (data.summary) {
    drawSectionHeading(labels.summary);
    doc.setFont(fontFace, 'normal');
    doc.setFontSize(isDense ? 9.2 : 9.8);
    doc.setTextColor(30, 41, 59);
    const lines = doc.splitTextToSize(data.summary, contentWidth) as string[];
    for (const line of lines) {
      ensureSpace(5.5);
      doc.text(line, margin, y);
      y += lineStep;
    }
    y += isDense ? 3.5 : 5;
  }

  // --- CORE COMPETENCIES ---
  if (data.coreCompetencies.length > 0) {
    drawTokenBlock(labels.coreCompetencies, data.coreCompetencies);
  }

  // --- EXPERIENCE ---
  if (data.experienceEntries.length > 0) {
    drawSectionHeading(labels.experience);
    for (const entry of data.experienceEntries) {
      const dateSpan = [entry.startDate, entry.endDate].filter(Boolean).join(' – ');
      const titleLine = [entry.jobTitle, entry.company].filter(Boolean).join(' · ');
      const fullHeader = [titleLine, dateSpan].filter(Boolean).join('  |  ');
      if (fullHeader) {
        doc.setFont(fontFace, 'bold');
        doc.setFontSize(isDense ? 9.5 : 10);
        const hLines = doc.splitTextToSize(fullHeader, contentWidth) as string[];
        ensureSpace(hLines.length * lineStep + 6);
        doc.setTextColor(15, 23, 42);
        for (const hLine of hLines) {
          doc.text(hLine, margin, y);
          y += lineStep;
        }
      }
      if (entry.responsibilities) {
        doc.setFont(fontFace, 'bold');
        doc.setFontSize(8.8);
        doc.setTextColor(51, 65, 85);
        ensureSpace(5);
        doc.text(`${labels.responsibilities}:`, margin + 2, y);
        y += lineStep - 0.5;
        doc.setFont(fontFace, 'normal');
        doc.setFontSize(isDense ? 8.9 : 9.2);
        for (const rLine of doc.splitTextToSize(entry.responsibilities, contentWidth - 4) as string[]) {
          ensureSpace(5);
          doc.text(rLine, margin + 3, y);
          y += lineStep - 0.2;
        }
      }
      if (entry.achievements) {
        doc.setFont(fontFace, 'bold');
        doc.setFontSize(8.8);
        doc.setTextColor(accR, accG, accB);
        ensureSpace(5);
        doc.text(`${labels.achievements}:`, margin + 2, y);
        y += lineStep - 0.5;
        doc.setFont(fontFace, 'normal');
        doc.setFontSize(isDense ? 8.9 : 9.2);
        doc.setTextColor(51, 65, 85);
        for (const aLine of doc.splitTextToSize(entry.achievements, contentWidth - 4) as string[]) {
          ensureSpace(5);
          doc.text(aLine, margin + 3, y);
          y += lineStep - 0.2;
        }
      }
      y += isDense ? 2.5 : 3.5;
    }
    y += 2;
  } else if (data.experienceBlocks.length > 0) {
    drawSectionHeading(labels.experience);
    for (const block of data.experienceBlocks) {
      doc.setFont(fontFace, 'bold');
      doc.setFontSize(isDense ? 9.5 : 10);
      const headerWrapped = doc.splitTextToSize(block.header, contentWidth) as string[];
      ensureSpace(headerWrapped.length * 5 + 6);
      doc.setTextColor(15, 23, 42);
      for (const hLine of headerWrapped) {
        doc.text(hLine, margin, y);
        y += lineStep;
      }

      doc.setFont(fontFace, 'normal');
      doc.setFontSize(isDense ? 9.0 : 9.4);
      doc.setTextColor(51, 65, 85);
      for (const detail of block.details) {
        const detailLines = doc.splitTextToSize(detail, contentWidth - 4) as string[];
        for (const dLine of detailLines) {
          ensureSpace(5);
          doc.text(dLine, margin + 2, y);
          y += lineStep - 0.2;
        }
      }
      y += isDense ? 2.5 : 3.5;
    }
    y += 2;
  }

  // --- EDUCATION & CERTIFICATIONS ---
  if (data.educationItems.length > 0 || data.certifications.length > 0) {
    drawSectionHeading(labels.educationAndCerts);
    doc.setFont(fontFace, 'normal');
    doc.setFontSize(isDense ? 9.1 : 9.5);
    doc.setTextColor(30, 41, 59);
    for (const item of data.educationItems) {
      const lines = doc.splitTextToSize(item, contentWidth - 4) as string[];
      ensureSpace(lines.length * lineStep + 1);
      for (const line of lines) {
        doc.text(line, margin, y);
        y += lineStep;
      }
    }
    for (const cert of data.certifications) {
      const wrapped = doc.splitTextToSize(cert, contentWidth - 6) as string[];
      ensureSpace(wrapped.length * lineStep + 1);
      if (tpl.layout !== 'minimal') {
        doc.setFillColor(accR, accG, accB);
        doc.circle(margin + 1.2, y - 1.1, 0.8, 'F');
      } else {
        doc.text('•', margin, y);
      }
      for (const line of wrapped) {
        doc.text(line, margin + 4.5, y);
        y += lineStep;
      }
    }
    y += 3.5;
  }

  // --- LANGUAGES & SKILL BREAKDOWN ---
  if (data.languages.length > 0) {
    drawTokenBlock(labels.languages, data.languages);
  }
  const hasCategorizedSkills =
    data.technicalSkills.length > 0 ||
    data.computerSkills.length > 0 ||
    data.softSkills.length > 0;
  if (data.technicalSkills.length > 0) {
    drawTokenBlock(labels.technicalSkills, data.technicalSkills);
  }
  if (data.computerSkills.length > 0) {
    drawTokenBlock(labels.computerSkills, data.computerSkills);
  }
  if (data.softSkills.length > 0) {
    drawTokenBlock(labels.softSkills, data.softSkills);
  }
  if (!hasCategorizedSkills && data.coreCompetencies.length === 0 && data.skills.length > 0) {
    drawTokenBlock(labels.skills, data.skills);
  }

  // --- FOOTER ON ALL PAGES ---
  const pageCount = doc.getNumberOfPages();
  const dateStr = new Date().toISOString().slice(0, 10);
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(margin, pageHeight - 13, pageWidth - margin, pageHeight - 13);
    doc.setFont(fontFace, 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(100, 116, 139);
    doc.text(labels.footerLeft, margin, pageHeight - 8.5);
    doc.text(`${dateStr}  ·  Page ${i} of ${pageCount}`, pageWidth - margin, pageHeight - 8.5, {
      align: 'right',
    });
  }

  return { doc, pageCount };
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i++) {
    const test = `${current} ${words[i]}`;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

function renderArabicUnicodeCanvasPdf(
  data: BrandedResumeData,
  options: ResumePdfExportOptions
): { doc: jsPDF; pageCount: number } {
  const tpl = getResumeTemplate(options.template);
  const pageW = 1240; // A4 @ ~150dpi
  const pageH = 1754;
  const margin = 90;
  const contentW = pageW - margin * 2;
  const maxY = pageH - 110;
  const isMinimal = tpl.layout === 'minimal';
  const isRtl = options.lang === 'ar' || containsArabicScript(`${data.fullName} ${data.summary}`);
  const labels = getSectionLabels(options.lang, isRtl);

  const pages: HTMLCanvasElement[] = [];

  const createPageCanvas = (): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } => {
    const canvas = document.createElement('canvas');
    canvas.width = pageW;
    canvas.height = pageH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context unavailable for PDF export.');
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, pageW, pageH);
    ctx.textBaseline = 'top';
    ctx.direction = isRtl ? 'rtl' : 'ltr';
    return { canvas, ctx };
  };

  let { canvas, ctx } = createPageCanvas();
  pages.push(canvas);
  let y = 0;

  const startNewPage = () => {
    const next = createPageCanvas();
    canvas = next.canvas;
    ctx = next.ctx;
    pages.push(canvas);
    if (!isMinimal) {
      ctx.fillStyle = tpl.accent;
      ctx.fillRect(0, 0, pageW, 10);
    }
    y = 75;
  };

  const ensureSpace = (needed: number) => {
    if (y + needed > maxY) {
      startNewPage();
    }
  };

  const anchorX = isRtl ? pageW - margin : margin;
  ctx.textAlign = isRtl ? 'right' : 'left';

  // Header
  const bannerH = data.jobTitle ? 250 : 225;
  if (tpl.headerDark) {
    ctx.fillStyle = tpl.headerBg;
    ctx.fillRect(0, 0, pageW, bannerH);
    ctx.fillStyle = tpl.accent;
    ctx.fillRect(0, 0, pageW, 14);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 20px "IBM Plex Sans Arabic", "Plus Jakarta Sans", sans-serif';
    ctx.fillText(labels.kicker, anchorX, 42);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 44px "IBM Plex Sans Arabic", "Outfit", sans-serif';
    ctx.fillText(data.fullName, anchorX, 82);

    let subY = 142;
    if (data.jobTitle) {
      ctx.fillStyle = '#fdba74';
      ctx.font = '700 26px "IBM Plex Sans Arabic", "Plus Jakarta Sans", sans-serif';
      ctx.fillText(data.jobTitle, anchorX, subY);
      subY += 36;
    }

    if (data.headline) {
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '400 24px "IBM Plex Sans Arabic", "Plus Jakarta Sans", sans-serif';
      ctx.fillText(data.headline, anchorX, subY);
    }

    if (options.includeAtsBadge && data.atsScore > 0) {
      const boxW = 165;
      const boxH = 84;
      const boxX = isRtl ? margin : pageW - margin - boxW;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
      ctx.strokeStyle = tpl.accent;
      ctx.lineWidth = 2;
      ctx.fillRect(boxX, 58, boxW, boxH);
      ctx.strokeRect(boxX, 58, boxW, boxH);

      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 17px "IBM Plex Sans Arabic", sans-serif';
      ctx.fillText(labels.atsLabel, boxX + boxW / 2, 72);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 32px "IBM Plex Sans Arabic", sans-serif';
      ctx.fillText(`${data.atsScore}/100`, boxX + boxW / 2, 102);
      ctx.restore();
    }

    y = bannerH;
  } else {
    if (!isMinimal) {
      ctx.fillStyle = tpl.headerBg;
      ctx.fillRect(0, 0, pageW, bannerH);
    }
    ctx.fillStyle = tpl.accent;
    ctx.fillRect(isRtl ? pageW - margin - 110 : margin, 56, 110, 7);
    ctx.fillStyle = '#0f172a';
    ctx.font = '700 44px "IBM Plex Sans Arabic", "Outfit", sans-serif';
    ctx.fillText(data.fullName, anchorX, 82);
    let subY = 142;
    if (data.jobTitle) {
      ctx.fillStyle = tpl.accent;
      ctx.font = '700 26px "IBM Plex Sans Arabic", "Plus Jakarta Sans", sans-serif';
      ctx.fillText(data.jobTitle, anchorX, subY);
      subY += 36;
    }
    if (data.headline) {
      ctx.fillStyle = '#475569';
      ctx.font = '400 24px "IBM Plex Sans Arabic", "Plus Jakarta Sans", sans-serif';
      ctx.fillText(data.headline, anchorX, subY);
    }
    y = bannerH;
  }

  // Contact strip
  const contactTokens = [
    data.city,
    data.phone,
    data.phone2,
    data.email,
    data.linkedinUrl,
    labels.yearsExp(data.yearsExperience),
    data.specializationLabel,
  ].filter(Boolean);

  ctx.font = '400 21px "IBM Plex Sans Arabic", "Plus Jakarta Sans", sans-serif';
  const contactLines = wrapCanvasText(ctx, contactTokens.join('  ·  '), contentW);
  const stripH = Math.max(58, contactLines.length * 32 + 24);
  if (!isMinimal) {
    ctx.fillStyle = tpl.surface;
    ctx.fillRect(0, y, pageW, stripH);
    ctx.fillStyle = tpl.border;
    ctx.fillRect(0, y + stripH, pageW, 2);
  }
  ctx.fillStyle = '#334155';
  let cy = y + 18;
  for (const line of contactLines) {
    ctx.fillText(line, anchorX, cy);
    cy += 32;
  }
  y += stripH + 44;

  const drawSectionHeading = (title: string) => {
    ensureSpace(64);
    if (!isMinimal) {
      ctx.fillStyle = tpl.accent;
      ctx.fillRect(isRtl ? pageW - margin - 10 : margin, y + 4, 10, 22);
    }
    ctx.fillStyle = '#0f172a';
    ctx.font = '700 24px "IBM Plex Sans Arabic", "Outfit", sans-serif';
    const titleX = !isMinimal ? (isRtl ? anchorX - 24 : anchorX + 24) : anchorX;
    ctx.fillText(title, titleX, y);
    y += 38;
    ctx.fillStyle = tpl.border;
    ctx.fillRect(margin, y, contentW, 2);
    y += 22;
  };

  const drawCanvasTokenSection = (title: string, items: string[]) => {
    if (items.length === 0) return;
    drawSectionHeading(title);
    ctx.font = '400 22px "IBM Plex Sans Arabic", "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#1e293b';
    for (const line of wrapCanvasText(ctx, items.join('  ·  '), contentW)) {
      ensureSpace(34);
      ctx.fillText(line, anchorX, y);
      y += 33;
    }
    y += 24;
  };

  if (data.summary) {
    drawSectionHeading(labels.summary);
    ctx.font = '400 22px "IBM Plex Sans Arabic", "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#1e293b';
    for (const line of wrapCanvasText(ctx, data.summary, contentW)) {
      ensureSpace(34);
      ctx.fillText(line, anchorX, y);
      y += 33;
    }
    y += 24;
  }

  if (data.coreCompetencies.length > 0) {
    drawCanvasTokenSection(labels.coreCompetencies, data.coreCompetencies);
  }

  if (data.experienceEntries.length > 0) {
    drawSectionHeading(labels.experience);
    for (const entry of data.experienceEntries) {
      const dateSpan = [entry.startDate, entry.endDate].filter(Boolean).join(' – ');
      const titleLine = [entry.jobTitle, entry.company].filter(Boolean).join(' · ');
      const fullHeader = [titleLine, dateSpan].filter(Boolean).join('  |  ');
      if (fullHeader) {
        ctx.font = '700 23px "IBM Plex Sans Arabic", "Outfit", sans-serif';
        ctx.fillStyle = '#0f172a';
        for (const line of wrapCanvasText(ctx, fullHeader, contentW)) {
          ensureSpace(36);
          ctx.fillText(line, anchorX, y);
          y += 34;
        }
      }
      if (entry.responsibilities) {
        ctx.font = '700 21px "IBM Plex Sans Arabic", "Plus Jakarta Sans", sans-serif';
        ctx.fillStyle = '#334155';
        ensureSpace(32);
        ctx.fillText(`${labels.responsibilities}:`, anchorX, y);
        y += 31;
        ctx.font = '400 21px "IBM Plex Sans Arabic", "Plus Jakarta Sans", sans-serif';
        for (const line of wrapCanvasText(ctx, entry.responsibilities, contentW)) {
          ensureSpace(32);
          ctx.fillText(line, anchorX, y);
          y += 31;
        }
      }
      if (entry.achievements) {
        ctx.font = '700 21px "IBM Plex Sans Arabic", "Plus Jakarta Sans", sans-serif';
        ctx.fillStyle = tpl.accent;
        ensureSpace(32);
        ctx.fillText(`${labels.achievements}:`, anchorX, y);
        y += 31;
        ctx.font = '400 21px "IBM Plex Sans Arabic", "Plus Jakarta Sans", sans-serif';
        ctx.fillStyle = '#334155';
        for (const line of wrapCanvasText(ctx, entry.achievements, contentW)) {
          ensureSpace(32);
          ctx.fillText(line, anchorX, y);
          y += 31;
        }
      }
      y += 20;
    }
    y += 14;
  } else if (data.experienceBlocks.length > 0) {
    drawSectionHeading(labels.experience);
    for (const block of data.experienceBlocks) {
      ctx.font = '700 23px "IBM Plex Sans Arabic", "Outfit", sans-serif';
      ctx.fillStyle = '#0f172a';
      for (const line of wrapCanvasText(ctx, block.header, contentW)) {
        ensureSpace(36);
        ctx.fillText(line, anchorX, y);
        y += 34;
      }
      ctx.font = '400 21px "IBM Plex Sans Arabic", "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = '#334155';
      for (const detail of block.details) {
        for (const line of wrapCanvasText(ctx, detail, contentW)) {
          ensureSpace(32);
          ctx.fillText(line, anchorX, y);
          y += 31;
        }
      }
      y += 20;
    }
    y += 14;
  }

  if (data.educationItems.length > 0 || data.certifications.length > 0) {
    drawSectionHeading(labels.educationAndCerts);
    ctx.font = '400 22px "IBM Plex Sans Arabic", "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#1e293b';
    for (const edu of data.educationItems) {
      for (const line of wrapCanvasText(ctx, edu, contentW)) {
        ensureSpace(34);
        ctx.fillText(line, anchorX, y);
        y += 33;
      }
    }
    for (const cert of data.certifications) {
      for (const line of wrapCanvasText(ctx, `• ${cert}`, contentW)) {
        ensureSpace(34);
        ctx.fillText(line, anchorX, y);
        y += 33;
      }
    }
    y += 20;
  }

  if (data.languages.length > 0) {
    drawCanvasTokenSection(labels.languages, data.languages);
  }
  const hasCategorizedSkills =
    data.technicalSkills.length > 0 ||
    data.computerSkills.length > 0 ||
    data.softSkills.length > 0;
  if (data.technicalSkills.length > 0) {
    drawCanvasTokenSection(labels.technicalSkills, data.technicalSkills);
  }
  if (data.computerSkills.length > 0) {
    drawCanvasTokenSection(labels.computerSkills, data.computerSkills);
  }
  if (data.softSkills.length > 0) {
    drawCanvasTokenSection(labels.softSkills, data.softSkills);
  }
  if (!hasCategorizedSkills && data.coreCompetencies.length === 0 && data.skills.length > 0) {
    drawCanvasTokenSection(labels.skills, data.skills);
  }

  // Stamp footers & build jsPDF pages
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const dateStr = new Date().toISOString().slice(0, 10);
  pages.forEach((pCanvas, index) => {
    const pCtx = pCanvas.getContext('2d');
    if (pCtx) {
      pCtx.fillStyle = '#e2e8f0';
      pCtx.fillRect(margin, pageH - 80, contentW, 2);
      pCtx.font = '400 18px "IBM Plex Sans Arabic", sans-serif';
      pCtx.fillStyle = '#64748b';
      pCtx.direction = isRtl ? 'rtl' : 'ltr';
      pCtx.textAlign = 'left';
      pCtx.fillText(labels.footerLeft, margin, pageH - 58);
      pCtx.textAlign = 'right';
      pCtx.fillText(`${dateStr}  ·  ${index + 1} / ${pages.length}`, pageW - margin, pageH - 58);
    }

    if (index > 0) {
      doc.addPage();
    }
    const imgData = pCanvas.toDataURL('image/jpeg', 0.94);
    doc.addImage(imgData, 'JPEG', 0, 0, 210, 297);
  });

  return { doc, pageCount: pages.length };
}

export function buildResumePdfDocument(
  resume: ResumeVersionInput | ResumeVersionDoc,
  options: ResumePdfExportOptions
): {
  doc: jsPDF;
  filename: string;
  pageCount: number;
  engine: 'vector' | 'canvas-unicode';
  templateId: ResumePdfTemplate;
} {
  const data = normalizeResumeForPdf(resume, options.lang);
  const templateId = resolveResumeTemplateId(options.template);
  const filename = buildResumePdfFilename(data.fullName);

  const combinedText = [
    data.fullName,
    data.jobTitle,
    data.headline,
    data.city,
    data.summary,
    ...data.coreCompetencies,
    ...data.skills,
    ...data.languages,
    ...data.computerSkills,
    ...data.softSkills,
    ...data.technicalSkills,
    ...data.certifications,
    ...data.experienceEntries.flatMap((e) => [
      e.jobTitle,
      e.company,
      e.startDate,
      e.endDate,
      e.responsibilities,
      e.achievements,
    ]),
    ...data.experienceBlocks.flatMap((b) => [b.header, ...b.details]),
    ...data.educationItems,
  ].join(' ');

  const needsUnicodeCanvas = options.lang === 'ar' || containsArabicScript(combinedText);

  if (needsUnicodeCanvas && typeof document !== 'undefined') {
    const { doc, pageCount } = renderArabicUnicodeCanvasPdf(data, {
      ...options,
      template: templateId,
    });
    return { doc, filename, pageCount, engine: 'canvas-unicode', templateId };
  }

  const { doc, pageCount } = renderVectorPdf(data, {
    ...options,
    template: templateId,
  });
  return { doc, filename, pageCount, engine: 'vector', templateId };
}

export function generateBrandedResumePdf(
  resume: ResumeVersionInput | ResumeVersionDoc,
  options: ResumePdfExportOptions
): GeneratedPdfResult {
  const { doc, filename, pageCount, engine, templateId } = buildResumePdfDocument(resume, options);
  doc.save(filename);
  return { filename, pageCount, engine, templateId };
}
