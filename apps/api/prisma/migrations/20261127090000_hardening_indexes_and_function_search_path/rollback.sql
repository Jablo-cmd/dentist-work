-- Rollback for 20261127090000_hardening_indexes_and_function_search_path (run as the owner role, then mark the migration
-- as rolled back with: prisma migrate resolve --rolled-back 20261127090000_hardening_indexes_and_function_search_path).
-- Both changes are additive and behaviour-neutral, so rolling back is only needed if an index is unwanted.

DROP INDEX IF EXISTS "appointment_events_actorUserId_idx";
DROP INDEX IF EXISTS "appointments_organisationId_idx";
DROP INDEX IF EXISTS "clinical_encounters_organisationId_idx";
DROP INDEX IF EXISTS "clinical_encounters_practitionerUserId_idx";
DROP INDEX IF EXISTS "clinical_note_versions_authorUserId_idx";
DROP INDEX IF EXISTS "imaging_assets_organisationId_idx";
DROP INDEX IF EXISTS "imaging_assets_practiceId_idx";
DROP INDEX IF EXISTS "invoices_creditsInvoiceId_idx";
DROP INDEX IF EXISTS "patient_duplicate_flags_patientBId_idx";
DROP INDEX IF EXISTS "treatment_plans_organisationId_idx";
DROP INDEX IF EXISTS "treatment_plans_practiceId_idx";

DO $$
DECLARE fn record;
BEGIN
  FOR fn IN
    SELECT p.oid::regprocedure AS sig FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.prorettype = 'trigger'::regtype
  LOOP
    EXECUTE format('ALTER FUNCTION %s RESET search_path', fn.sig);
  END LOOP;
END
$$;
