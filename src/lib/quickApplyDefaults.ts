import type { SeekerProfileDoc } from './firebase';
import type { JobDoc } from './jobsFirestore';
import type { ResumeVersionDoc } from './resumesApi';

export interface QuickApplyInitialState {
  selectedResumeId: string;
  expectedSalary: string;
  coverNote: string;
}

export function deriveQuickApplyDefaults(params: {
  job: Pick<JobDoc, 'title' | 'salaryMin' | 'includeMonthlyPackage'>;
  seekerProfile: Pick<
    SeekerProfileDoc,
    'defaultExpectedSalary' | 'defaultCoverPitch' | 'headline' | 'yearsExperience'
  > | null;
  resumes: Pick<ResumeVersionDoc, 'id' | 'isPrimary'>[];
}): QuickApplyInitialState {
  const primary = params.resumes.find((r) => r.isPrimary) ?? params.resumes[0];
  const expected =
    params.seekerProfile?.defaultExpectedSalary && params.seekerProfile.defaultExpectedSalary > 0
      ? String(Math.round(params.seekerProfile.defaultExpectedSalary))
      : params.job.includeMonthlyPackage === false
        ? ''
        : String(Math.max(0, Math.round(params.job.salaryMin || 0)));

  const pitch = (params.seekerProfile?.defaultCoverPitch || '').trim();
  const headline = (params.seekerProfile?.headline || '').trim();
  const yrs = Number(params.seekerProfile?.yearsExperience ?? 0);

  let coverNote = pitch;
  if (!coverNote && headline) {
    coverNote =
      yrs > 0
        ? `Applying for ${params.job.title} — ${headline} (${yrs} yrs experience).`
        : `Applying for ${params.job.title} — ${headline}.`;
  }

  return {
    selectedResumeId: primary?.id ?? '',
    expectedSalary: expected,
    coverNote: coverNote.slice(0, 1000),
  };
}
