-- Rollback for 20261127120000_platform_owner (run as the owner role, then
-- prisma migrate resolve --rolled-back 20261127120000_platform_owner).
-- PostgreSQL cannot drop an enum value, so 'PLATFORM_OWNER' stays in the "RoleKey" type; it is inert once no
-- assignment uses it, which the first statement guarantees.

DELETE FROM "user_role_assignments" WHERE "role" = 'PLATFORM_OWNER';
ALTER TABLE "sessions" DROP CONSTRAINT IF EXISTS "sessions_actingOrganisationId_fkey";
DROP INDEX IF EXISTS "sessions_actingOrganisationId_idx";
ALTER TABLE "sessions" DROP COLUMN IF EXISTS "actingOrganisationId";
