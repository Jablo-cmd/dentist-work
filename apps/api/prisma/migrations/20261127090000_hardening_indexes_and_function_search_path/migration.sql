-- Hardening (security + performance advisories from the production database review, 2026-11-27)
--
-- 1. Pin the search_path of every trigger function in the public schema. A function with a mutable search_path can be
--    made to resolve names against an attacker-controlled schema; pinning it removes that class of issue.
--    (Done dynamically so no function can be missed; functions that already pin it are left alone.)
-- 2. Index the 11 foreign-key columns that had no covering index (faster joins, deletes and constraint checks).
--
-- Rollback: see rollback.sql in this directory. Safe to apply to a populated database; for very large tables run the
-- CREATE INDEX statements as CREATE INDEX CONCURRENTLY outside a transaction instead.

DO $$
DECLARE
  fn record;
BEGIN
  FOR fn IN
    SELECT p.oid::regprocedure AS sig
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prorettype = 'trigger'::regtype
      AND NOT EXISTS (
        SELECT 1 FROM unnest(coalesce(p.proconfig, ARRAY[]::text[])) AS c WHERE c LIKE 'search_path=%'
      )
  LOOP
    EXECUTE format('ALTER FUNCTION %s SET search_path = public, pg_temp', fn.sig);
  END LOOP;
END
$$;

-- CreateIndex
CREATE INDEX "appointment_events_actorUserId_idx" ON "appointment_events"("actorUserId");

-- CreateIndex
CREATE INDEX "appointments_organisationId_idx" ON "appointments"("organisationId");

-- CreateIndex
CREATE INDEX "clinical_encounters_organisationId_idx" ON "clinical_encounters"("organisationId");

-- CreateIndex
CREATE INDEX "clinical_encounters_practitionerUserId_idx" ON "clinical_encounters"("practitionerUserId");

-- CreateIndex
CREATE INDEX "clinical_note_versions_authorUserId_idx" ON "clinical_note_versions"("authorUserId");

-- CreateIndex
CREATE INDEX "imaging_assets_organisationId_idx" ON "imaging_assets"("organisationId");

-- CreateIndex
CREATE INDEX "imaging_assets_practiceId_idx" ON "imaging_assets"("practiceId");

-- CreateIndex
CREATE INDEX "invoices_creditsInvoiceId_idx" ON "invoices"("creditsInvoiceId");

-- CreateIndex
CREATE INDEX "patient_duplicate_flags_patientBId_idx" ON "patient_duplicate_flags"("patientBId");

-- CreateIndex
CREATE INDEX "treatment_plans_organisationId_idx" ON "treatment_plans"("organisationId");

-- CreateIndex
CREATE INDEX "treatment_plans_practiceId_idx" ON "treatment_plans"("practiceId");
