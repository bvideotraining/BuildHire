import * as XLSX from 'xlsx';
import type { Lang } from '../data/productPlan';
import type { ApplicationStatus, JobApplicationDoc } from './jobsFirestore';

export const BULK_APPLICATION_STAGE_OPTIONS: Array<{
  value: ApplicationStatus;
  labelEn: string;
  labelAr: string;
}> = [
  { value: 'SUBMITTED', labelEn: 'Submitted', labelAr: 'تم التقديم' },
  { value: 'UNDER_REVIEW', labelEn: 'Under Review', labelAr: 'قيد المراجعة' },
  { value: 'SHORTLISTED', labelEn: 'Shortlisted', labelAr: 'القائمة المختصرة' },
  { value: 'INTERVIEW', labelEn: 'Interview', labelAr: 'مقابلة' },
  { value: 'HIRED', labelEn: 'Hired', labelAr: 'تم التعيين' },
  { value: 'REJECTED', labelEn: 'Rejected', labelAr: 'مرفوض' },
];

export function filterEmployerApplicants(
  applications: JobApplicationDoc[],
  filters: {
    stageFilter?: string;
    searchQuery?: string;
    jobIdFilter?: string;
  }
): JobApplicationDoc[] {
  const stage = (filters.stageFilter || 'ALL').trim().toUpperCase();
  const jobId = (filters.jobIdFilter || 'ALL').trim();
  const q = (filters.searchQuery || '').trim().toLowerCase();

  return applications.filter((app) => {
    if (stage !== 'ALL' && app.status !== stage) return false;
    if (jobId !== 'ALL' && app.jobId !== jobId) return false;
    if (q) {
      const hay = [
        app.applicantName,
        app.applicantEmail || '',
        app.applicantSpecialization,
        app.jobTitle,
        app.companyName,
        app.coverNote,
        app.utmSource,
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function buildApplicantsExportRows(
  applications: JobApplicationDoc[],
  lang: Lang
): Array<Record<string, string | number>> {
  return applications.map((app) => {
    const stageMeta = BULK_APPLICATION_STAGE_OPTIONS.find((opt) => opt.value === app.status);
    const stageLabel = stageMeta
      ? lang === 'ar'
        ? stageMeta.labelAr
        : stageMeta.labelEn
      : app.status;
    const appliedDate = app.createdAt?.toDate
      ? app.createdAt.toDate().toISOString().slice(0, 10)
      : '';

    return {
      'Applicant Name': app.applicantName,
      Email: app.applicantEmail || '',
      Specialization: app.applicantSpecialization,
      'Job Title': app.jobTitle,
      Company: app.companyName,
      Stage: stageLabel,
      'Expected Salary (L.E.)': app.expectedSalary,
      'Attached CV File': app.resumeFileName || '',
      'Has Binary CV': app.hasStoredFile ? 'Yes' : 'No',
      'UTM Source': app.utmSource,
      'Screening Answer': app.screeningAnswer,
      'Cover Note': app.coverNote,
      'Applied Date': appliedDate,
    };
  });
}

export function buildApplicantsExportFilename(now = new Date()): string {
  const stamp = now.toISOString().slice(0, 10);
  return `buildhire-applicants-pipeline-${stamp}.xlsx`;
}

export function exportApplicantsToXlsx(params: {
  applications: JobApplicationDoc[];
  lang: Lang;
}): string {
  const rows = buildApplicantsExportRows(params.applications, params.lang);
  const worksheet = XLSX.utils.json_to_sheet(rows);
  worksheet['!cols'] = [
    { wch: 24 },
    { wch: 26 },
    { wch: 20 },
    { wch: 28 },
    { wch: 22 },
    { wch: 16 },
    { wch: 18 },
    { wch: 24 },
    { wch: 14 },
    { wch: 14 },
    { wch: 30 },
    { wch: 36 },
    { wch: 14 },
  ];
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Applicants');
  const fileName = buildApplicantsExportFilename();
  XLSX.writeFile(workbook, fileName);
  return fileName;
}
