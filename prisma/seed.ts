/**
 * Portable Prisma Seed Entrypoint (for PostgreSQL deployments)
 * Usage: npx prisma db seed
 */
import {
  SEED_CATEGORIES,
  SEED_CERTIFICATIONS,
  SEED_JOBS,
  SEED_SKILLS,
  SEED_TESTS,
} from '../src/db/seedData';

export const PRISMA_SEED_SUMMARY = {
  adminEmail: 'hr.mecgegypt@gmail.com',
  categoriesCount: SEED_CATEGORIES.length,
  skillsCount: SEED_SKILLS.length,
  certificationsCount: SEED_CERTIFICATIONS.length,
  jobsCount: SEED_JOBS.length,
  testsCount: SEED_TESTS.length,
};

export async function runSeedSummary() {
  console.log('BuildHire Prisma seed dataset ready:', PRISMA_SEED_SUMMARY);
}
