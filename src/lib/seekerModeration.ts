import { SEED_TALENT, type SeedTalentProfile } from '../db/seedTalent';

export type SeekerModerationStatus = 'ACTIVE' | 'SUSPENDED';

export type ModerationPrivacy = 'PUBLIC' | 'EMPLOYERS_ONLY' | 'HIDDEN';

export interface SeekerCompletenessDraft {
  displayName: string;
  headline: string;
  specialization: string;
  yearsExperience: number;
  city: string;
  availability: string;
  skillsText: string;
  certificationsText: string;
  privacy: ModerationPrivacy;
}

export interface CatalogModerationState {
  hiddenSeekerUids: string[];
  deletedSeekerUids: string[];
}

export interface SeekerProfileLike {
  uid: string;
  displayName: string;
  headline: string;
  jobTitle?: string;
  profileImageUrl?: string;
  specialization: string;
  yearsExperience: number;
  city: string;
  linkedinUrl?: string;
  availability: string;
  willingToRelocate: boolean;
  remoteSiteOk: boolean;
  shiftWorkOk: boolean;
  privacy: ModerationPrivacy;
  completenessScore: number;
  certificationsText: string;
  skillsText: string;
  summary?: string;
  coreCompetenciesText?: string;
  experienceText?: string;
  educationText?: string;
  languagesText?: string;
  computerSkillsText?: string;
  softSkillsText?: string;
  technicalSkillsText?: string;
  profileSlug?: string;
  profileThemeId?: string;
  moderationStatus?: SeekerModerationStatus;
  preSuspendPrivacy?: ModerationPrivacy;
  moderationNote?: string;
}

export interface AdminUserSummaryLike {
  uid: string;
  displayName?: string;
  email?: string;
  accountStatus?: 'ACTIVE' | 'SUSPENDED';
  verified?: boolean;
}

export interface AdminSeekerProfileItem extends SeekerProfileLike {
  source: 'firestore' | 'catalog';
  moderationStatus: SeekerModerationStatus;
  userEmail?: string;
  userAccountStatus?: 'ACTIVE' | 'SUSPENDED';
  userVerified?: boolean;
}

export function computeSeekerProfileCompleteness(draft: SeekerCompletenessDraft): number {
  const weights: { met: boolean; points: number }[] = [
    { met: draft.displayName.trim().length >= 2, points: 15 },
    { met: draft.headline.trim().length >= 4, points: 15 },
    { met: Boolean(draft.specialization.trim()), points: 10 },
    { met: draft.yearsExperience >= 0 && draft.city.trim().length >= 1, points: 15 },
    { met: Boolean(draft.availability.trim()), points: 10 },
    { met: draft.skillsText.trim().length >= 4, points: 15 },
    { met: draft.certificationsText.trim().length >= 3, points: 15 },
    { met: Boolean(draft.privacy), points: 5 },
  ];
  return weights.reduce((acc, item) => acc + (item.met ? item.points : 0), 0);
}

export function isSeekerProfileVisibleInDirectory(profile: {
  privacy?: string;
  moderationStatus?: string;
}): boolean {
  if (profile.moderationStatus === 'SUSPENDED') return false;
  return profile.privacy === 'PUBLIC' || profile.privacy === 'EMPLOYERS_ONLY';
}

export function buildSuspendedProfilePatch(
  currentPrivacy: ModerationPrivacy | undefined,
  existingPreSuspendPrivacy: ModerationPrivacy | undefined,
  moderationNote?: string
): {
  privacy: 'HIDDEN';
  moderationStatus: 'SUSPENDED';
  preSuspendPrivacy: ModerationPrivacy;
  moderationNote: string;
} {
  const restoredPrivacy: ModerationPrivacy =
    currentPrivacy && currentPrivacy !== 'HIDDEN'
      ? currentPrivacy
      : existingPreSuspendPrivacy && existingPreSuspendPrivacy !== 'HIDDEN'
        ? existingPreSuspendPrivacy
        : 'PUBLIC';

  return {
    privacy: 'HIDDEN',
    moderationStatus: 'SUSPENDED',
    preSuspendPrivacy: restoredPrivacy,
    moderationNote: (moderationNote ?? '').trim().slice(0, 300),
  };
}

export function buildReactivatedProfilePatch(
  preSuspendPrivacy: ModerationPrivacy | undefined,
  currentPrivacy?: ModerationPrivacy
): {
  privacy: ModerationPrivacy;
  moderationStatus: 'ACTIVE';
  preSuspendPrivacy: ModerationPrivacy;
  moderationNote: string;
} {
  const targetPrivacy: ModerationPrivacy =
    preSuspendPrivacy && preSuspendPrivacy !== 'HIDDEN'
      ? preSuspendPrivacy
      : currentPrivacy && currentPrivacy !== 'HIDDEN'
        ? currentPrivacy
        : 'PUBLIC';

  return {
    privacy: targetPrivacy,
    moderationStatus: 'ACTIVE',
    preSuspendPrivacy: targetPrivacy,
    moderationNote: '',
  };
}

export function mergeCatalogModerationIds(
  current: CatalogModerationState,
  update: {
    hideUid?: string;
    unhideUid?: string;
    deleteUid?: string;
    restoreUid?: string;
  }
): CatalogModerationState {
  const hidden = new Set(current.hiddenSeekerUids);
  const deleted = new Set(current.deletedSeekerUids);

  if (update.hideUid) {
    hidden.add(update.hideUid);
    deleted.delete(update.hideUid);
  }
  if (update.unhideUid) {
    hidden.delete(update.unhideUid);
  }
  if (update.deleteUid) {
    deleted.add(update.deleteUid);
    hidden.delete(update.deleteUid);
  }
  if (update.restoreUid) {
    deleted.delete(update.restoreUid);
    hidden.delete(update.restoreUid);
  }

  return {
    hiddenSeekerUids: Array.from(hidden).slice(0, 200),
    deletedSeekerUids: Array.from(deleted).slice(0, 200),
  };
}

export function isCatalogSeekerUid(uid: string): boolean {
  return SEED_TALENT.some((item) => item.uid === uid);
}

export function joinAdminSeekerProfiles(
  liveProfiles: SeekerProfileLike[],
  users: AdminUserSummaryLike[],
  catalogModeration: CatalogModerationState,
  catalogList: SeedTalentProfile[] = SEED_TALENT
): AdminSeekerProfileItem[] {
  const userByUid = new Map<string, AdminUserSummaryLike>();
  for (const user of users) {
    userByUid.set(user.uid, user);
  }

  const hiddenSet = new Set(catalogModeration.hiddenSeekerUids);
  const deletedSet = new Set(catalogModeration.deletedSeekerUids);
  const liveUids = new Set<string>();

  const liveItems: AdminSeekerProfileItem[] = liveProfiles
    .filter((p) => !deletedSet.has(p.uid))
    .map((p) => {
      liveUids.add(p.uid);
      const user = userByUid.get(p.uid);
      const modStatus: SeekerModerationStatus =
        p.moderationStatus === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE';
      return {
        ...p,
        source: 'firestore',
        moderationStatus: modStatus,
        userEmail: user?.email,
        userAccountStatus: user?.accountStatus,
        userVerified: user?.verified,
      };
    });

  const catalogItems: AdminSeekerProfileItem[] = catalogList
    .filter((c) => !liveUids.has(c.uid) && !deletedSet.has(c.uid))
    .map((c) => {
      const isHiddenCatalog = hiddenSet.has(c.uid);
      const user = userByUid.get(c.uid);
      return {
        ...c,
        source: 'catalog',
        privacy: isHiddenCatalog ? 'HIDDEN' : c.privacy,
        preSuspendPrivacy: c.privacy,
        moderationStatus: isHiddenCatalog ? 'SUSPENDED' : 'ACTIVE',
        userEmail: user?.email,
        userAccountStatus: user?.accountStatus,
        userVerified: user?.verified,
      };
    });

  return [...liveItems, ...catalogItems];
}
