/**
 * One-off administrative command: gives an EXISTING active user the PLATFORM_OWNER role (cross-organisation
 * operator access). Deliberately not available through the web application or API. Audited.
 *
 *   node dist/cli/grant-platform-owner.js owner@example.com
 *
 * Production requires MFA for this role (MFA_REQUIRED_ROLES), so the account must enrol a second factor next sign-in.
 */
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { loginRequestSchema } from '@dpms/contracts';

async function main(): Promise<void> {
  const emailRaw = process.argv[2];
  if (!emailRaw) {
    console.error('Usage: grant-platform-owner <email>');
    process.exit(2);
  }
  const email = loginRequestSchema.shape.email.parse(emailRaw);
  const prisma = new PrismaClient();
  try {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !user.isActive) {
      console.error('No active user with that email.');
      process.exit(3);
    }
    await prisma.$transaction(async (tx) => {
      const existing = await tx.userRoleAssignment.findFirst({
        where: { userId: user.id, role: 'PLATFORM_OWNER', practiceId: null },
      });
      if (!existing)
        await tx.userRoleAssignment.create({
          data: { userId: user.id, role: 'PLATFORM_OWNER', practiceId: null },
        });
      await tx.auditEvent.create({
        data: {
          action: 'user.grant_platform_owner',
          outcome: 'SUCCESS',
          organisationId: user.organisationId,
          targetType: 'user',
          targetId: user.id,
          metadata: { alreadyHeld: !!existing },
        },
      });
      console.log(existing ? 'Already a platform owner.' : 'Platform owner role granted.');
    });
  } finally {
    await prisma.$disconnect();
  }
}

void main();
