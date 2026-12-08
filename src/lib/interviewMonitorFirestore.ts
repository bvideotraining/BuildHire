import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import {
  db,
  handleFirestoreError,
  OperationType,
  recordUserActivity,
} from './firebase';
import type { ApplicationStatus, JobApplicationDoc } from './jobsFirestore';
import type { ResumeBankExtractionRow, ResumeBankSourceSection } from './resumeBankSheet';
import type { EditableDropdownOption } from './dropdownCatalog';
import {
  buildInterviewSalarySummaryBuckets,
  type CategoryMetaOption,
  type InterviewSalaryInputJob,
  type InterviewSalarySummaryBucket,
} from './salaryFilter.ts';

export type InterviewChannelStatus = 'Call' | 'Online' | 'Office';

export type InterviewRecruitingStage =
  | 'SCREENING_PASSED'
  | 'PHONE_CALL'
  | 'TECHNICAL_INTERVIEW'
  | 'FINAL_INTERVIEW'
  | 'OFFER_NEGOTIATION'
  | 'HIRED'
  | 'ON_HOLD'
  | 'REJECTED';

export type InterviewDecision =
  | 'PENDING'
  | 'PROCEED_NEXT_ROUND'
  | 'TECHNICAL_APPROVED'
  | 'OFFER_EXTENDED'
  | 'HIRED'
  | 'ON_HOLD'
  | 'REJECTED';

export type InterviewSourceType = 'WEB_APP' | 'MANUAL';

export interface InterviewMonitorDoc {
  id: string;
  employerUid: string;
  sourceType: InterviewSourceType;
  applicationId: string;
  applicantUid: string;
  candidateName: string;
  jobId: string;
  jobTitle: string;
  categorySlug?: string;
  area: string;
  mobileNo: string;
  currentStatus: InterviewChannelStatus;
  stage: InterviewRecruitingStage;
  currentSalary: number;
  expectedSalary: number;
  interviewDate: string;
  interviewTime: string;
  decision: InterviewDecision;
  notes: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface InterviewMonitorInput {
  candidateName: string;
  jobId: string;
  jobTitle: string;
  categorySlug?: string;
  area: string;
  mobileNo: string;
  currentStatus: InterviewChannelStatus;
  stage: InterviewRecruitingStage;
  currentSalary: number;
  expectedSalary: number;
  interviewDate: string;
  interviewTime: string;
  decision: InterviewDecision;
  notes: string;
}

export interface InterviewSalarySummaryDoc {
  employerUid: string;
  recordCount: number;
  buckets: InterviewSalarySummaryBucket[];
  updatedAt?: Timestamp;
}

export const INTERVIEW_CHANNEL_OPTIONS: Array<{
  value: InterviewChannelStatus;
  en: string;
  ar: string;
  tone: 'featured' | 'urgent' | 'verified';
}> = [
  { value: 'Call', en: 'Call', ar: 'مكالمة هاتفية', tone: 'urgent' },
  { value: 'Online', en: 'Online', ar: 'أونلاين', tone: 'featured' },
  { value: 'Office', en: 'Office', ar: 'بالمقر', tone: 'verified' },
];

export const INTERVIEW_STAGE_OPTIONS: Array<{
  value: InterviewRecruitingStage;
  en: string;
  ar: string;
  tone: 'neutral' | 'featured' | 'urgent' | 'verified' | 'danger';
}> = [
  { value: 'SCREENING_PASSED', en: 'Post-Screening Queue', ar: 'بعد اجتياز الفرز', tone: 'neutral' },
  { value: 'PHONE_CALL', en: 'Phone Screening Call', ar: 'مكالمة التقييم', tone: 'featured' },
  { value: 'TECHNICAL_INTERVIEW', en: 'Technical Interview', ar: 'المقابلة الفنية', tone: 'featured' },
  { value: 'FINAL_INTERVIEW', en: 'Final Interview', ar: 'المقابلة النهائية', tone: 'urgent' },
  { value: 'OFFER_NEGOTIATION', en: 'Offer & Negotiation', ar: 'العرض والتفاوض', tone: 'urgent' },
  { value: 'HIRED', en: 'Hired', ar: 'تم التعيين', tone: 'verified' },
  { value: 'ON_HOLD', en: 'On Hold', ar: 'قيد الانتظار', tone: 'neutral' },
  { value: 'REJECTED', en: 'Rejected', ar: 'مرفوض', tone: 'danger' },
];

export const INTERVIEW_DECISION_OPTIONS: Array<{
  value: InterviewDecision;
  en: string;
  ar: string;
  tone: 'neutral' | 'featured' | 'urgent' | 'verified' | 'danger';
}> = [
  { value: 'PENDING', en: 'Pending Review', ar: 'قيد القرار', tone: 'neutral' },
  { value: 'PROCEED_NEXT_ROUND', en: 'Proceed Next Round', ar: 'الانتقال للمرحلة التالية', tone: 'featured' },
  { value: 'TECHNICAL_APPROVED', en: 'Technical Approved', ar: 'مقبول فنياً', tone: 'featured' },
  { value: 'OFFER_EXTENDED', en: 'Offer Extended', ar: 'تم إرسال العرض', tone: 'urgent' },
  { value: 'HIRED', en: 'Hired / Accepted', ar: 'تعيين / مقبول', tone: 'verified' },
  { value: 'ON_HOLD', en: 'On Hold', ar: 'مؤجل', tone: 'neutral' },
  { value: 'REJECTED', en: 'Rejected', ar: 'مرفوض', tone: 'danger' },
];

export interface InterviewStatusDistributionPoint {
  status: InterviewChannelStatus;
  labelEn: string;
  labelAr: string;
  count: number;
  percentage: number;
  fill: string;
}

const CHANNEL_BAR_COLORS: Record<InterviewChannelStatus, string> = {
  Call: '#ea580c',
  Online: '#1e3a8a',
  Office: '#059669',
};

export function computeInterviewStatusDistribution(
  monitors: Pick<InterviewMonitorDoc, 'currentStatus'>[]
): InterviewStatusDistributionPoint[] {
  const counts: Record<InterviewChannelStatus, number> = {
    Call: 0,
    Online: 0,
    Office: 0,
  };

  for (const item of monitors) {
    if (item.currentStatus === 'Online' || item.currentStatus === 'Office' || item.currentStatus === 'Call') {
      counts[item.currentStatus] += 1;
    } else {
      counts.Call += 1;
    }
  }

  const total = monitors.length;
  return INTERVIEW_CHANNEL_OPTIONS.map((opt) => {
    const count = counts[opt.value];
    return {
      status: opt.value,
      labelEn: opt.en,
      labelAr: opt.ar,
      count,
      percentage: total > 0 ? Math.round((count / total) * 100) : 0,
      fill: CHANNEL_BAR_COLORS[opt.value],
    };
  });
}

export interface InterviewJobTitleOption {
  id: string;
  title: string;
  location: string;
  categorySlug?: string;
}

export function buildInterviewJobTitleOptions(params: {
  cmsJobTitles: EditableDropdownOption[];
  jobs: Array<{ id: string; title: string; siteLocation?: string; categorySlug?: string }>;
  lang: 'en' | 'ar';
}): InterviewJobTitleOption[] {
  const jobsByTitle = new Map<
    string,
    { id: string; title: string; siteLocation?: string; categorySlug?: string }
  >();
  for (const j of params.jobs) {
    const key = (j.title || '').trim().toLowerCase();
    if (key && !jobsByTitle.has(key)) {
      jobsByTitle.set(key, j);
    }
  }

  const visibleCms = [...params.cmsJobTitles]
    .filter((item) => item.visible)
    .sort((a, b) => a.order - b.order);

  const seenTitle = new Set<string>();
  const options: InterviewJobTitleOption[] = [];

  for (const item of visibleCms) {
    const localized =
      params.lang === 'ar'
        ? (item.labelAr || item.labelEn || item.value).trim()
        : (item.labelEn || item.value || item.labelAr).trim();
    if (!localized) continue;
    const dedupKey = localized.toLowerCase();
    if (seenTitle.has(dedupKey)) continue;
    seenTitle.add(dedupKey);

    const matchedJob =
      jobsByTitle.get(dedupKey) ||
      jobsByTitle.get((item.labelEn || '').trim().toLowerCase()) ||
      jobsByTitle.get((item.value || '').trim().toLowerCase());

    options.push({
      id: matchedJob?.id || item.id,
      title: localized,
      location: matchedJob?.siteLocation || '',
      categorySlug: matchedJob?.categorySlug || item.meta.trim() || undefined,
    });
  }

  return options;
}

export interface InterviewMonitorFilterCriteria {
  stageFilter?: 'ALL' | InterviewRecruitingStage;
  channelFilter?: 'ALL' | InterviewChannelStatus;
  jobTitleFilter?: string;
  dateFrom?: string;
  dateTo?: string;
  searchQuery?: string;
}

export function extractMonitorFilterDate(
  docItem: Pick<InterviewMonitorDoc, 'interviewDate' | 'createdAt'>
): string {
  const scheduled = (docItem.interviewDate ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(scheduled)) {
    return scheduled;
  }
  const ts = docItem.createdAt;
  if (ts && typeof ts.toDate === 'function') {
    try {
      return ts.toDate().toISOString().slice(0, 10);
    } catch {
      return '';
    }
  }
  return '';
}

export function filterInterviewMonitors(
  monitors: InterviewMonitorDoc[],
  criteria: InterviewMonitorFilterCriteria
): InterviewMonitorDoc[] {
  const stageFilter = criteria.stageFilter ?? 'ALL';
  const channelFilter = criteria.channelFilter ?? 'ALL';
  const jobTitleFilter = criteria.jobTitleFilter ?? 'ALL';
  const dateFrom = (criteria.dateFrom ?? '').trim();
  const dateTo = (criteria.dateTo ?? '').trim();
  const q = (criteria.searchQuery ?? '').trim().toLowerCase();

  return monitors.filter((m) => {
    if (stageFilter !== 'ALL' && m.stage !== stageFilter) return false;
    if (channelFilter !== 'ALL' && m.currentStatus !== channelFilter) return false;
    if (jobTitleFilter !== 'ALL' && m.jobTitle !== jobTitleFilter) return false;

    if (dateFrom || dateTo) {
      const effectiveDate = extractMonitorFilterDate(m);
      if (!effectiveDate) return false;
      if (dateFrom && effectiveDate < dateFrom) return false;
      if (dateTo && effectiveDate > dateTo) return false;
    }

    if (!q) return true;
    return (
      m.candidateName.toLowerCase().includes(q) ||
      m.jobTitle.toLowerCase().includes(q) ||
      m.area.toLowerCase().includes(q) ||
      m.mobileNo.toLowerCase().includes(q) ||
      m.notes.toLowerCase().includes(q)
    );
  });
}

export function buildInterviewMonitorExportRows(
  monitors: InterviewMonitorDoc[],
  lang: 'en' | 'ar' = 'en'
): Array<Record<string, string | number>> {
  const stageMap = new Map(INTERVIEW_STAGE_OPTIONS.map((s) => [s.value, s[lang]]));
  const decisionMap = new Map(INTERVIEW_DECISION_OPTIONS.map((d) => [d.value, d[lang]]));
  const channelMap = new Map(INTERVIEW_CHANNEL_OPTIONS.map((c) => [c.value, c[lang]]));

  return monitors.map((m) => ({
    'Applicant Name': m.candidateName,
    Source: m.sourceType === 'WEB_APP' ? 'Web App (Auto)' : 'Manual Entry',
    'Job Title': m.jobTitle,
    Area: m.area || '-',
    'Mobile No': m.mobileNo || '-',
    Stage: stageMap.get(m.stage) ?? m.stage,
    'Current Status': channelMap.get(m.currentStatus) ?? m.currentStatus,
    'Current Salary (L.E.)': m.currentSalary || 0,
    'Expected Salary (L.E.)': m.expectedSalary || 0,
    'Interview Date': m.interviewDate || '-',
    'Interview Time': m.interviewTime || '-',
    Decision: decisionMap.get(m.decision) ?? m.decision,
    Notes: m.notes || '-',
  }));
}

export function buildInterviewExportFilename(params: {
  jobTitleFilter?: string;
  dateFrom?: string;
  dateTo?: string;
  now?: Date;
}): string {
  const jobSlug =
    params.jobTitleFilter && params.jobTitleFilter !== 'ALL'
      ? params.jobTitleFilter
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 40) || 'filtered-job'
      : 'all-jobs';

  const dateFrom = (params.dateFrom ?? '').trim();
  const dateTo = (params.dateTo ?? '').trim();
  const datePart =
    dateFrom && dateTo
      ? `${dateFrom}_to_${dateTo}`
      : dateFrom
        ? `from_${dateFrom}`
        : dateTo
          ? `until_${dateTo}`
          : (params.now ?? new Date()).toISOString().slice(0, 10);

  return `interview-monitor_${jobSlug}_${datePart}.xlsx`;
}

export function sanitizeMonitorId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  return cleaned || `mon_${Date.now().toString(36)}`;
}

export function buildMonitorIdForApplication(applicationId: string): string {
  return sanitizeMonitorId(`mon_${applicationId}`);
}

export function mapPipelineStatusToMonitor(status: ApplicationStatus): {
  stage: InterviewRecruitingStage;
  decision?: InterviewDecision;
} {
  switch (status) {
    case 'SHORTLISTED':
      return { stage: 'SCREENING_PASSED', decision: 'PROCEED_NEXT_ROUND' };
    case 'INTERVIEW':
      return { stage: 'TECHNICAL_INTERVIEW', decision: 'PROCEED_NEXT_ROUND' };
    case 'HIRED':
      return { stage: 'HIRED', decision: 'HIRED' };
    case 'REJECTED':
      return { stage: 'REJECTED', decision: 'REJECTED' };
    case 'UNDER_REVIEW':
    case 'SUBMITTED':
    default:
      return { stage: 'SCREENING_PASSED' };
  }
}

export function sanitizeInterviewMonitorInput(
  input: Partial<InterviewMonitorInput>
): InterviewMonitorInput {
  const channel: InterviewChannelStatus =
    input.currentStatus === 'Online' || input.currentStatus === 'Office'
      ? input.currentStatus
      : 'Call';

  const validStages = new Set(INTERVIEW_STAGE_OPTIONS.map((s) => s.value));
  const stage: InterviewRecruitingStage =
    input.stage && validStages.has(input.stage) ? input.stage : 'SCREENING_PASSED';

  const validDecisions = new Set(INTERVIEW_DECISION_OPTIONS.map((d) => d.value));
  const decision: InterviewDecision =
    input.decision && validDecisions.has(input.decision) ? input.decision : 'PENDING';

  const rawName = (input.candidateName ?? '').trim();
  const candidateName = (rawName || 'Applicant').slice(0, 120);

  const rawJobTitle = (input.jobTitle ?? '').trim();
  const jobTitle = (rawJobTitle.length >= 2 ? rawJobTitle : 'Construction Role').slice(0, 180);

  return {
    candidateName,
    jobId: (input.jobId ?? '').trim().slice(0, 128),
    jobTitle,
    categorySlug: (input.categorySlug ?? '').trim().slice(0, 80),
    area: (input.area ?? '').trim().slice(0, 120),
    mobileNo: (input.mobileNo ?? '').trim().slice(0, 40),
    currentStatus: channel,
    stage,
    currentSalary: Math.max(0, Math.round(Number(input.currentSalary) || 0)),
    expectedSalary: Math.max(0, Math.round(Number(input.expectedSalary) || 0)),
    interviewDate: (input.interviewDate ?? '').trim().slice(0, 20),
    interviewTime: (input.interviewTime ?? '').trim().slice(0, 20),
    decision,
    notes: (input.notes ?? '').trim().slice(0, 1500),
  };
}

export function buildMonitorPayloadFromApplication(
  app: JobApplicationDoc,
  extras?: { area?: string; mobileNo?: string }
): Omit<InterviewMonitorDoc, 'createdAt' | 'updatedAt'> {
  const monitorId = buildMonitorIdForApplication(app.id);
  const mapped = mapPipelineStatusToMonitor(app.status);
  const initialNotesParts = [
    app.screeningAnswer ? `Screening: ${app.screeningAnswer}` : '',
    app.coverNote ? `Cover note: ${app.coverNote}` : '',
  ].filter(Boolean);

  const sanitized = sanitizeInterviewMonitorInput({
    candidateName: app.applicantName,
    jobId: app.jobId,
    jobTitle: app.jobTitle,
    area: extras?.area || '',
    mobileNo: extras?.mobileNo || '',
    currentStatus: 'Call',
    stage: mapped.stage,
    currentSalary: 0,
    expectedSalary: app.expectedSalary,
    interviewDate: '',
    interviewTime: '',
    decision: mapped.decision ?? 'PENDING',
    notes: initialNotesParts.join(' | '),
  });

  return {
    id: monitorId,
    employerUid: sanitizeMonitorId(app.jobOwnerUid || 'seed-catalog'),
    sourceType: 'WEB_APP',
    applicationId: sanitizeMonitorId(app.id),
    applicantUid: sanitizeMonitorId(app.applicantUid),
    ...sanitized,
  };
}

function normalizePhoneDigits(phone?: string): string {
  return (phone ?? '').replace(/\D+/g, '');
}

export function isExtractedResumeAlreadyInMonitor(
  row: Pick<ResumeBankExtractionRow, 'id' | 'applicantName' | 'phoneNo'>,
  monitors: Array<Pick<InterviewMonitorDoc, 'applicantUid' | 'candidateName' | 'mobileNo'>>
): boolean {
  const cleanRowId = sanitizeMonitorId(row.id);
  const rowName = row.applicantName.trim().toLowerCase();
  const rowDigits = normalizePhoneDigits(row.phoneNo);

  return monitors.some((m) => {
    if (m.applicantUid && m.applicantUid === cleanRowId) {
      return true;
    }
    if (rowName && rowDigits.length >= 7) {
      const mName = m.candidateName.trim().toLowerCase();
      const mDigits = normalizePhoneDigits(m.mobileNo);
      if (mName === rowName && mDigits === rowDigits) {
        return true;
      }
    }
    return false;
  });
}

export interface ExtractedResumePickerFilter {
  searchQuery?: string;
  sourceSection?: 'ALL' | ResumeBankSourceSection;
  hideAlreadyAdded?: boolean;
  existingMonitors?: Array<Pick<InterviewMonitorDoc, 'applicantUid' | 'candidateName' | 'mobileNo'>>;
}

export function filterExtractedResumesForMonitor(
  rows: ResumeBankExtractionRow[],
  filter: ExtractedResumePickerFilter
): ResumeBankExtractionRow[] {
  const q = (filter.searchQuery ?? '').trim().toLowerCase();
  const section = filter.sourceSection ?? 'ALL';
  const existing = filter.existingMonitors ?? [];

  return rows.filter((row) => {
    if (section !== 'ALL' && row.sourceSection !== section) return false;
    if (filter.hideAlreadyAdded && isExtractedResumeAlreadyInMonitor(row, existing)) {
      return false;
    }
    if (!q) return true;
    const haystack = [
      row.applicantName,
      row.latestJobTitle,
      row.companyName,
      row.addressArea,
      row.addressCity,
      row.phoneNo,
      row.major,
      row.educationDegree,
      row.universityName,
      row.skillsTechnical,
      row.skillsSoftware,
      row.skillsLanguage,
      row.sourceFileName,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function formatExtractedResumeArea(
  row: Pick<ResumeBankExtractionRow, 'addressArea' | 'addressCity'>,
  fallbackArea = ''
): string {
  const area = row.addressArea.trim();
  const city = row.addressCity.trim();
  if (area && city) {
    if (area.toLowerCase() === city.toLowerCase()) return area.slice(0, 120);
    if (area.toLowerCase().includes(city.toLowerCase())) return area.slice(0, 120);
    return `${area}, ${city}`.slice(0, 120);
  }
  return (area || city || fallbackArea).trim().slice(0, 120);
}

export function buildExtractedResumeMonitorNotes(
  row: ResumeBankExtractionRow,
  extraNotes = ''
): string {
  const parts: string[] = [];
  if (extraNotes.trim()) {
    parts.push(extraNotes.trim());
  }

  const originLabel =
    row.sourceSection === 'SEEKER_RESUMES'
      ? 'Resume Bank (Job Seeker)'
      : 'Resume Bank (Employer Upload)';
  parts.push(`${originLabel}: ${row.sourceFileName || row.id}`);

  const roleSummary = [
    row.latestJobTitle.trim(),
    row.companyName.trim() ? `at ${row.companyName.trim()}` : '',
    row.totalYearsExperience.trim() ? `(${row.totalYearsExperience.trim()} yrs exp)` : '',
  ]
    .filter(Boolean)
    .join(' ');
  if (roleSummary) parts.push(`Profile: ${roleSummary}`);

  const educationSummary = [
    row.educationDegree.trim(),
    row.major.trim(),
    row.universityName.trim(),
    row.graduationYear.trim(),
  ]
    .filter(Boolean)
    .join(' · ');
  if (educationSummary) parts.push(`Education: ${educationSummary}`);

  const skillsSummary = [
    row.skillsLanguage.trim() ? `Languages: ${row.skillsLanguage.trim()}` : '',
    row.skillsSoftware.trim() ? `Software: ${row.skillsSoftware.trim()}` : '',
    row.skillsTechnical.trim() ? `Technical: ${row.skillsTechnical.trim()}` : '',
  ]
    .filter(Boolean)
    .join(' | ');
  if (skillsSummary) parts.push(skillsSummary);

  return parts.join(' | ').slice(0, 1500);
}

export interface ExtractedResumeMonitorDefaults
  extends Partial<
    Pick<
      InterviewMonitorInput,
      | 'jobId'
      | 'jobTitle'
      | 'area'
      | 'currentStatus'
      | 'stage'
      | 'currentSalary'
      | 'expectedSalary'
      | 'interviewDate'
      | 'interviewTime'
      | 'decision'
      | 'notes'
    >
  > {
  preferExtractedJobTitle?: boolean;
  jobOptions?: Array<{ id: string; title: string; location?: string }>;
}

export function buildInterviewInputFromExtractedResume(
  row: ResumeBankExtractionRow,
  defaults?: ExtractedResumeMonitorDefaults
): InterviewMonitorInput {
  const fallbackFileName = row.sourceFileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
  const candidateName = (row.applicantName.trim() || fallbackFileName || 'Applicant').slice(0, 120);

  const extractedRole = row.latestJobTitle.trim();
  const explicitJobTitle = (defaults?.jobTitle ?? '').trim();
  const preferExtracted = defaults?.preferExtractedJobTitle ?? true;

  let resolvedJobTitle = preferExtracted
    ? extractedRole.length >= 2
      ? extractedRole
      : explicitJobTitle
    : explicitJobTitle.length >= 2
      ? explicitJobTitle
      : extractedRole;

  const jobOptions = defaults?.jobOptions ?? [];
  const matchedJob = resolvedJobTitle
    ? jobOptions.find((j) => j.title.trim().toLowerCase() === resolvedJobTitle.toLowerCase())
    : undefined;

  if (!resolvedJobTitle || resolvedJobTitle.length < 2) {
    resolvedJobTitle = jobOptions[0]?.title || 'Construction Role';
  }

  const resolvedJobId = matchedJob?.id ?? (defaults?.jobId ?? '').trim();
  const resolvedArea = formatExtractedResumeArea(
    row,
    defaults?.area || matchedJob?.location || ''
  );

  return sanitizeInterviewMonitorInput({
    candidateName,
    jobId: resolvedJobId,
    jobTitle: resolvedJobTitle,
    area: resolvedArea,
    mobileNo: row.phoneNo.trim(),
    currentStatus: defaults?.currentStatus ?? 'Call',
    stage: defaults?.stage ?? 'SCREENING_PASSED',
    currentSalary: defaults?.currentSalary ?? 0,
    expectedSalary: defaults?.expectedSalary ?? 0,
    interviewDate: defaults?.interviewDate ?? '',
    interviewTime: defaults?.interviewTime ?? '',
    decision: defaults?.decision ?? 'PENDING',
    notes: buildExtractedResumeMonitorNotes(row, defaults?.notes ?? ''),
  });
}

export function buildBulkMonitorPayloadsFromExtractedResumes(params: {
  employerUid: string;
  rows: ResumeBankExtractionRow[];
  defaults?: ExtractedResumeMonitorDefaults;
  existingMonitors?: Array<Pick<InterviewMonitorDoc, 'applicantUid' | 'candidateName' | 'mobileNo'>>;
  skipDuplicates?: boolean;
}): {
  payloads: Array<Omit<InterviewMonitorDoc, 'createdAt' | 'updatedAt'>>;
  skippedDuplicateIds: string[];
} {
  const cleanEmployerUid = sanitizeMonitorId(params.employerUid);
  const skipDuplicates = params.skipDuplicates ?? true;
  const existing = params.existingMonitors ?? [];
  const payloads: Array<Omit<InterviewMonitorDoc, 'createdAt' | 'updatedAt'>> = [];
  const skippedDuplicateIds: string[] = [];
  const seenRowIds = new Set<string>();
  const batchToken = Date.now().toString(36);

  params.rows.forEach((row, index) => {
    const cleanRowId = sanitizeMonitorId(row.id);
    if (seenRowIds.has(cleanRowId)) return;
    seenRowIds.add(cleanRowId);

    if (skipDuplicates && isExtractedResumeAlreadyInMonitor(row, existing)) {
      skippedDuplicateIds.push(row.id);
      return;
    }

    const sanitizedInput = buildInterviewInputFromExtractedResume(row, params.defaults);
    const monitorId = sanitizeMonitorId(
      `mon_rbk_${batchToken}_${index}_${Math.random().toString(36).slice(2, 6)}`
    );

    payloads.push({
      id: monitorId,
      employerUid: cleanEmployerUid,
      sourceType: 'MANUAL',
      applicationId: '',
      applicantUid: cleanRowId,
      ...sanitizedInput,
    });
  });

  return { payloads, skippedDuplicateIds };
}

export async function ensureInterviewMonitorFromApplication(
  app: JobApplicationDoc,
  extras?: { area?: string; mobileNo?: string }
): Promise<InterviewMonitorDoc | null> {
  const payload = buildMonitorPayloadFromApplication(app, extras);
  const ref = doc(db, 'interviewMonitors', payload.id);

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      return { ...(existing.data() as InterviewMonitorDoc), id: existing.id };
    }
    await setDoc(ref, {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('buildhire:interviews-updated'));
    }
    return payload;
  } catch (err) {
    console.warn('Auto interview monitor sync skipped:', err);
    return null;
  }
}

export async function fetchInterviewMonitors(
  uid: string,
  isAdmin: boolean
): Promise<InterviewMonitorDoc[]> {
  const path = isAdmin ? 'interviewMonitors' : `interviewMonitors?employerUid=${uid}`;
  try {
    const snap = await getDocs(
      isAdmin
        ? collection(db, 'interviewMonitors')
        : query(collection(db, 'interviewMonitors'), where('employerUid', '==', uid))
    );
    return snap.docs
      .map((d) => ({ ...(d.data() as InterviewMonitorDoc), id: d.id }))
      .sort((a, b) => {
        const ta = a.updatedAt?.toMillis?.() ?? a.createdAt?.toMillis?.() ?? 0;
        const tb = b.updatedAt?.toMillis?.() ?? b.createdAt?.toMillis?.() ?? 0;
        return tb - ta;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchApplicationsForInterviewSync(
  uid: string,
  isAdmin: boolean
): Promise<JobApplicationDoc[]> {
  const path = isAdmin ? 'applications' : `applications?jobOwnerUid=${uid}`;
  try {
    const snap = await getDocs(
      isAdmin
        ? collection(db, 'applications')
        : query(collection(db, 'applications'), where('jobOwnerUid', '==', uid))
    );
    return snap.docs.map((d) => ({ ...(d.data() as JobApplicationDoc), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function syncApplicationsToInterviewMonitor(params: {
  uid: string;
  isAdmin: boolean;
  existingMonitors: InterviewMonitorDoc[];
  jobLocationById?: Map<string, string>;
}): Promise<InterviewMonitorDoc[]> {
  const apps = await fetchApplicationsForInterviewSync(params.uid, params.isAdmin);
  const existingAppIds = new Set(
    params.existingMonitors
      .map((m) => m.applicationId)
      .filter(Boolean)
  );
  const missingApps = apps.filter((a) => !existingAppIds.has(a.id));
  if (missingApps.length === 0) {
    return [];
  }

  const createdList: InterviewMonitorDoc[] = [];
  for (const app of missingApps) {
    let area = params.jobLocationById?.get(app.jobId) ?? '';
    let mobileNo = '';
    try {
      const seekerSnap = await getDoc(doc(db, 'seekerProfiles', app.applicantUid));
      if (seekerSnap.exists()) {
        const seekerData = seekerSnap.data() as { city?: string };
        if (seekerData.city) area = seekerData.city;
      }
    } catch {
      // Optional enrichment
    }
    if (params.isAdmin) {
      try {
        const privSnap = await getDoc(doc(db, 'users', app.applicantUid, 'private', 'account'));
        if (privSnap.exists()) {
          const privData = privSnap.data() as { phone?: string };
          if (privData.phone) mobileNo = privData.phone;
        }
      } catch {
        // Optional enrichment
      }
    }

    const payload = buildMonitorPayloadFromApplication(app, { area, mobileNo });
    try {
      const ref = doc(db, 'interviewMonitors', payload.id);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await setDoc(ref, {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        createdList.push(payload);
      }
    } catch {
      // Skip individual write failure without blocking other records
    }
  }
  return createdList;
}

export async function createManualInterviewMonitor(
  employerUid: string,
  input: InterviewMonitorInput,
  options?: { applicantUid?: string }
): Promise<InterviewMonitorDoc> {
  const monitorId = sanitizeMonitorId(
    `mon_man_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
  );
  const path = `interviewMonitors/${monitorId}`;
  const clean = sanitizeInterviewMonitorInput(input);
  const cleanApplicantUid = options?.applicantUid ? sanitizeMonitorId(options.applicantUid) : '';

  const payload: Omit<InterviewMonitorDoc, 'createdAt' | 'updatedAt'> = {
    id: monitorId,
    employerUid: sanitizeMonitorId(employerUid),
    sourceType: 'MANUAL',
    applicationId: '',
    applicantUid: cleanApplicantUid,
    ...clean,
  };

  try {
    await setDoc(doc(db, 'interviewMonitors', monitorId), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    void recordUserActivity({
      userUid: employerUid,
      category: 'JOB_POST',
      title: `Added interview candidate: ${payload.candidateName}`,
      detail: `${payload.jobTitle} · ${payload.currentStatus} · ${payload.stage}`,
    });
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('buildhire:interviews-updated'));
    }
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createBulkInterviewMonitorsFromExtractions(params: {
  employerUid: string;
  rows: ResumeBankExtractionRow[];
  defaults?: ExtractedResumeMonitorDefaults;
  existingMonitors?: Array<Pick<InterviewMonitorDoc, 'applicantUid' | 'candidateName' | 'mobileNo'>>;
  skipDuplicates?: boolean;
}): Promise<{
  created: InterviewMonitorDoc[];
  skippedDuplicateIds: string[];
}> {
  const { payloads, skippedDuplicateIds } = buildBulkMonitorPayloadsFromExtractedResumes(params);
  if (payloads.length === 0) {
    return { created: [], skippedDuplicateIds };
  }

  const chunkSize = 450;
  try {
    for (let i = 0; i < payloads.length; i += chunkSize) {
      const batch = writeBatch(db);
      const slice = payloads.slice(i, i + chunkSize);
      for (const payload of slice) {
        batch.set(doc(db, 'interviewMonitors', payload.id), {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }

    void recordUserActivity({
      userUid: params.employerUid,
      category: 'JOB_POST',
      title: `Bulk added ${payloads.length} candidate(s) from Resume Bank`,
      detail: payloads
        .slice(0, 3)
        .map((p) => p.candidateName)
        .join(', '),
    });
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('buildhire:interviews-updated'));
    }
    return { created: payloads, skippedDuplicateIds };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'interviewMonitors');
  }
}

export async function updateInterviewMonitor(
  monitorId: string,
  existing: InterviewMonitorDoc,
  patch: Partial<InterviewMonitorInput>
): Promise<InterviewMonitorDoc> {
  const path = `interviewMonitors/${monitorId}`;
  const mergedInput = sanitizeInterviewMonitorInput({
    candidateName: patch.candidateName ?? existing.candidateName,
    jobId: patch.jobId ?? existing.jobId,
    jobTitle: patch.jobTitle ?? existing.jobTitle,
    categorySlug: patch.categorySlug ?? existing.categorySlug ?? '',
    area: patch.area ?? existing.area,
    mobileNo: patch.mobileNo ?? existing.mobileNo,
    currentStatus: patch.currentStatus ?? existing.currentStatus,
    stage: patch.stage ?? existing.stage,
    currentSalary: patch.currentSalary ?? existing.currentSalary,
    expectedSalary: patch.expectedSalary ?? existing.expectedSalary,
    interviewDate: patch.interviewDate ?? existing.interviewDate,
    interviewTime: patch.interviewTime ?? existing.interviewTime,
    decision: patch.decision ?? existing.decision,
    notes: patch.notes ?? existing.notes,
  });

  try {
    await updateDoc(doc(db, 'interviewMonitors', monitorId), {
      ...mergedInput,
      updatedAt: serverTimestamp(),
    });
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('buildhire:interviews-updated'));
    }
    return {
      ...existing,
      ...mergedInput,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteInterviewMonitor(monitorId: string): Promise<void> {
  const path = `interviewMonitors/${monitorId}`;
  try {
    await deleteDoc(doc(db, 'interviewMonitors', monitorId));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('buildhire:interviews-updated'));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncInterviewMonitorFromPipelineStage(
  applicationId: string,
  status: ApplicationStatus
): Promise<void> {
  const monitorId = buildMonitorIdForApplication(applicationId);
  try {
    const ref = doc(db, 'interviewMonitors', monitorId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    const mapped = mapPipelineStatusToMonitor(status);
    const updatePayload: Record<string, unknown> = {
      stage: mapped.stage,
      updatedAt: serverTimestamp(),
    };
    if (mapped.decision) {
      updatePayload.decision = mapped.decision;
    }
    await updateDoc(ref, updatePayload);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('buildhire:interviews-updated'));
    }
  } catch {
    // Non-blocking sync when application stage updates
  }
}

export async function syncInterviewSalarySummary(params: {
  employerUid: string;
  monitors: InterviewMonitorDoc[];
  jobs: InterviewSalaryInputJob[];
  categories: CategoryMetaOption[];
}): Promise<void> {
  const cleanEmployerUid = sanitizeMonitorId(params.employerUid);
  const scopedMonitors = params.monitors.filter((m) => m.employerUid === cleanEmployerUid);
  const buckets = buildInterviewSalarySummaryBuckets(
    scopedMonitors,
    params.jobs,
    params.categories
  );
  const recordCount = buckets.reduce((sum, b) => sum + b.sampleCount, 0);
  const ref = doc(db, 'interviewSalarySummaries', cleanEmployerUid);

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        recordCount,
        buckets,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        employerUid: cleanEmployerUid,
        recordCount,
        buckets,
        updatedAt: serverTimestamp(),
      });
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('buildhire:salary-trends-updated'));
    }
  } catch {
    // Non-blocking aggregate sync
  }
}

export async function syncAllInterviewSalarySummariesForMonitors(params: {
  actorUid: string;
  isAdmin: boolean;
  monitors: InterviewMonitorDoc[];
  jobs: InterviewSalaryInputJob[];
  categories: CategoryMetaOption[];
}): Promise<void> {
  const targetEmployerUids = params.isAdmin
    ? Array.from(new Set(params.monitors.map((m) => m.employerUid).filter(Boolean)))
    : [params.actorUid];

  if (!targetEmployerUids.includes(params.actorUid) && params.actorUid) {
    targetEmployerUids.push(params.actorUid);
  }

  await Promise.all(
    targetEmployerUids.map((empUid) =>
      syncInterviewSalarySummary({
        employerUid: empUid,
        monitors: params.monitors,
        jobs: params.jobs,
        categories: params.categories,
      })
    )
  );
}

export async function fetchPublicInterviewSalarySummaries(): Promise<
  InterviewSalarySummaryDoc[]
> {
  const path = 'interviewSalarySummaries';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs.map((d) => ({
      ...(d.data() as InterviewSalarySummaryDoc),
      employerUid: (d.data() as InterviewSalarySummaryDoc).employerUid || d.id,
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

