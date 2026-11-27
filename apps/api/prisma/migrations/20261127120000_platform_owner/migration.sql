-- Platform owner: the operator of the whole platform may act inside any client organisation.
-- The role is never grantable through the application (granted only by the grant-platform-owner CLI),
-- and every session records which organisation it is acting in. Rollback: see rollback.sql.

-- AlterEnum
ALTER TYPE "RoleKey" ADD VALUE 'PLATFORM_OWNER';

-- AlterTable
ALTER TABLE "sessions" ADD COLUMN     "actingOrganisationId" UUID;

-- CreateIndex
CREATE INDEX "sessions_actingOrganisationId_idx" ON "sessions"("actingOrganisationId");

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_actingOrganisationId_fkey" FOREIGN KEY ("actingOrganisationId") REFERENCES "organisations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
