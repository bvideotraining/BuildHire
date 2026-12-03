-- BuildHire Phase 3: PostgreSQL Initial Migration (Enums, Normalized Tables, Soft Deletes, tsvector + GIN)

-- 1. Enum Types
CREATE TYPE "UserRole" AS ENUM ('JOB_SEEKER', 'EMPLOYER', 'ADMIN');
CREATE TYPE "CompanyMemberRole" AS ENUM ('OWNER', 'RECRUITER', 'VIEWER');
CREATE TYPE "SpecializationTrack" AS ENUM (
  'FIELD_TRADES',
  'SITE_ENGINEERING',
  'BIM_PLANNING',
  'SAFETY_HSE',
  'ADMIN_ASSISTANT',
  'HUMAN_RESOURCES',
  'ACCOUNTING_FINANCE',
  'PROCUREMENT',
  'OFFICE_SUPPORT'
);
CREATE TYPE "ProfilePrivacy" AS ENUM ('PUBLIC', 'EMPLOYERS_ONLY', 'HIDDEN');
CREATE TYPE "AvailabilityStatus" AS ENUM ('IMMEDIATE', 'TWO_WEEKS', 'ONE_MONTH', 'NOT_LOOKING');
CREATE TYPE "VerificationStatus" AS ENUM ('PENDING', 'VERIFIED', 'REJECTED', 'EXPIRED');
CREATE TYPE "EmploymentType" AS ENUM ('FULL_TIME', 'CONTRACT', 'DAY_RATE', 'SEASONAL');
CREATE TYPE "ExperienceLevel" AS ENUM ('ENTRY', 'MID', 'SENIOR', 'LEAD', 'EXECUTIVE');
CREATE TYPE "JobStatus" AS ENUM ('DRAFT', 'SCHEDULED', 'PENDING_APPROVAL', 'PUBLISHED', 'PAUSED', 'EXPIRED', 'ARCHIVED');
CREATE TYPE "ApplicationStageType" AS ENUM ('NEW', 'SCREENED', 'INTERVIEW', 'OFFER', 'HIRED', 'REJECTED');
CREATE TYPE "VirusScanStatus" AS ENUM ('PENDING', 'CLEAN', 'INFECTED', 'FAILED');
CREATE TYPE "SharePlatform" AS ENUM ('FACEBOOK', 'INSTAGRAM', 'X_TWITTER', 'TELEGRAM', 'SNAPCHAT', 'LINKEDIN', 'WHATSAPP', 'COPY_LINK', 'NATIVE_SHARE');
CREATE TYPE "TestTrack" AS ENUM ('ENGLISH_CEFR', 'COGNITIVE_APTITUDE', 'MICROSOFT_EXCEL', 'AUTOCAD', 'REVIT', 'PRIMAVERA_P6');
CREATE TYPE "QuestionDifficulty" AS ENUM ('EASY', 'MEDIUM', 'HARD');
CREATE TYPE "CmsPageStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');
CREATE TYPE "CmsBlockType" AS ENUM ('HERO', 'RICH_TEXT', 'IMAGE', 'COLUMNS', 'CTA', 'TESTIMONIALS', 'FAQ_ACCORDION', 'PRICING', 'JOB_FEED');

-- 2. Identity & RBAC
CREATE TABLE "users" (
  "id" TEXT PRIMARY KEY,
  "firebase_uid" TEXT UNIQUE,
  "email" TEXT NOT NULL UNIQUE,
  "password_hash" TEXT,
  "full_name" TEXT NOT NULL,
  "phone" TEXT,
  "primary_role" "UserRole" NOT NULL DEFAULT 'JOB_SEEKER',
  "locale" TEXT NOT NULL DEFAULT 'en',
  "email_verified_at" TIMESTAMPTZ,
  "gdpr_consent_at" TIMESTAMPTZ,
  "last_login_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "deleted_at" TIMESTAMPTZ
);

CREATE INDEX "idx_users_role_active" ON "users" ("primary_role") WHERE "deleted_at" IS NULL;

CREATE TABLE "roles" (
  "id" TEXT PRIMARY KEY,
  "slug" TEXT NOT NULL UNIQUE,
  "name_en" TEXT NOT NULL,
  "name_ar" TEXT NOT NULL,
  "permissions" JSONB NOT NULL DEFAULT '[]',
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE "user_roles" (
  "id" TEXT PRIMARY KEY,
  "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "role_id" TEXT NOT NULL REFERENCES "roles"("id") ON DELETE CASCADE,
  "assigned_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE ("user_id", "role_id")
);

CREATE TABLE "audit_logs" (
  "id" TEXT PRIMARY KEY,
  "actor_id" TEXT REFERENCES "users"("id") ON DELETE SET NULL,
  "action" TEXT NOT NULL,
  "entity_type" TEXT NOT NULL,
  "entity_id" TEXT NOT NULL,
  "metadata" JSONB NOT NULL DEFAULT '{}',
  "ip_address" TEXT,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX "idx_audit_entity" ON "audit_logs" ("entity_type", "entity_id", "created_at" DESC);

-- 3. Taxonomies, Profiles & Credentials
CREATE TABLE "job_categories" (
  "id" TEXT PRIMARY KEY,
  "slug" TEXT NOT NULL UNIQUE,
  "name_en" TEXT NOT NULL,
  "name_ar" TEXT NOT NULL,
  "specialization" "SpecializationTrack" NOT NULL DEFAULT 'FIELD_TRADES',
  "sort_order" INT NOT NULL DEFAULT 0,
  "is_active" BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE "job_seeker_profiles" (
  "id" TEXT PRIMARY KEY,
  "user_id" TEXT NOT NULL UNIQUE REFERENCES "users"("id") ON DELETE CASCADE,
  "username_slug" TEXT NOT NULL UNIQUE,
  "specialization" "SpecializationTrack" NOT NULL DEFAULT 'SITE_ENGINEERING',
  "primary_category_id" TEXT REFERENCES "job_categories"("id") ON DELETE SET NULL,
  "photo_url" TEXT,
  "headline" TEXT NOT NULL,
  "summary" TEXT,
  "years_experience" INT NOT NULL DEFAULT 0,
  "country" TEXT,
  "city" TEXT,
  "languages" JSONB NOT NULL DEFAULT '[]',
  "expected_salary_min" INT,
  "expected_salary_max" INT,
  "salary_currency" TEXT NOT NULL DEFAULT 'USD',
  "availability" "AvailabilityStatus" NOT NULL DEFAULT 'IMMEDIATE',
  "willing_to_relocate" BOOLEAN NOT NULL DEFAULT FALSE,
  "remote_site_ok" BOOLEAN NOT NULL DEFAULT FALSE,
  "shift_work_ok" BOOLEAN NOT NULL DEFAULT TRUE,
  "portfolio_items" JSONB NOT NULL DEFAULT '[]',
  "privacy" "ProfilePrivacy" NOT NULL DEFAULT 'PUBLIC',
  "completeness_score" INT NOT NULL DEFAULT 0,
  "search_vector" TSVECTOR GENERATED ALWAYS AS (
    to_tsvector('english', coalesce("headline", '') || ' ' || coalesce("summary", '') || ' ' || coalesce("city", ''))
  ) STORED,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "deleted_at" TIMESTAMPTZ
);

CREATE INDEX "gin_profiles_search_tsv" ON "job_seeker_profiles" USING GIN ("search_vector");
CREATE INDEX "idx_profiles_public_spec" ON "job_seeker_profiles" ("specialization", "privacy") WHERE "deleted_at" IS NULL;

-- 4. Employer Companies, Jobs & Full-Text Search
CREATE TABLE "subscription_plans" (
  "id" TEXT PRIMARY KEY,
  "slug" TEXT NOT NULL UNIQUE,
  "name_en" TEXT NOT NULL,
  "name_ar" TEXT NOT NULL,
  "monthly_price_cents" INT NOT NULL DEFAULT 0,
  "profile_view_quota" INT NOT NULL DEFAULT 25,
  "active_job_quota" INT NOT NULL DEFAULT 5,
  "features_json" JSONB NOT NULL DEFAULT '{}',
  "is_active" BOOLEAN NOT NULL DEFAULT TRUE,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE "employer_companies" (
  "id" TEXT PRIMARY KEY,
  "slug" TEXT NOT NULL UNIQUE,
  "name" TEXT NOT NULL,
  "logo_url" TEXT,
  "cover_image_url" TEXT,
  "about" TEXT,
  "industry_sector" TEXT NOT NULL,
  "company_size" TEXT,
  "locations" JSONB NOT NULL DEFAULT '[]',
  "active_projects" JSONB NOT NULL DEFAULT '[]',
  "safety_record_text" TEXT,
  "benefits" JSONB NOT NULL DEFAULT '[]',
  "verification_status" "VerificationStatus" NOT NULL DEFAULT 'PENDING',
  "plan_id" TEXT REFERENCES "subscription_plans"("id") ON DELETE SET NULL,
  "talent_view_credits" INT NOT NULL DEFAULT 25,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "deleted_at" TIMESTAMPTZ
);

CREATE TABLE "company_members" (
  "id" TEXT PRIMARY KEY,
  "company_id" TEXT NOT NULL REFERENCES "employer_companies"("id") ON DELETE CASCADE,
  "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "member_role" "CompanyMemberRole" NOT NULL DEFAULT 'RECRUITER',
  "invited_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "accepted_at" TIMESTAMPTZ,
  "deleted_at" TIMESTAMPTZ,
  UNIQUE ("company_id", "user_id")
);

CREATE TABLE "jobs" (
  "id" TEXT PRIMARY KEY,
  "company_id" TEXT NOT NULL REFERENCES "employer_companies"("id") ON DELETE CASCADE,
  "category_id" TEXT NOT NULL REFERENCES "job_categories"("id") ON DELETE RESTRICT,
  "slug" TEXT NOT NULL UNIQUE,
  "title" TEXT NOT NULL,
  "description_html" TEXT NOT NULL,
  "employment_type" "EmploymentType" NOT NULL DEFAULT 'FULL_TIME',
  "experience_level" "ExperienceLevel" NOT NULL DEFAULT 'MID',
  "site_location" TEXT NOT NULL,
  "country" TEXT,
  "latitude" DOUBLE PRECISION,
  "longitude" DOUBLE PRECISION,
  "salary_min" INT,
  "salary_max" INT,
  "salary_currency" TEXT NOT NULL DEFAULT 'USD',
  "required_cert_slugs" JSONB NOT NULL DEFAULT '[]',
  "required_skill_slugs" JSONB NOT NULL DEFAULT '[]',
  "accommodation_provided" BOOLEAN NOT NULL DEFAULT FALSE,
  "transport_provided" BOOLEAN NOT NULL DEFAULT FALSE,
  "openings_count" INT NOT NULL DEFAULT 1,
  "is_urgent" BOOLEAN NOT NULL DEFAULT FALSE,
  "is_featured" BOOLEAN NOT NULL DEFAULT FALSE,
  "status" "JobStatus" NOT NULL DEFAULT 'DRAFT',
  "scheduled_publish_at" TIMESTAMPTZ,
  "published_at" TIMESTAMPTZ,
  "deadline_at" TIMESTAMPTZ,
  "search_vector" TSVECTOR GENERATED ALWAYS AS (
    to_tsvector('english', coalesce("title", '') || ' ' || coalesce("site_location", '') || ' ' || coalesce("description_html", ''))
  ) STORED,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "deleted_at" TIMESTAMPTZ
);

CREATE INDEX "gin_jobs_search_tsv" ON "jobs" USING GIN ("search_vector");
CREATE INDEX "idx_jobs_published_active" ON "jobs" ("status", "published_at" DESC) WHERE "deleted_at" IS NULL;
