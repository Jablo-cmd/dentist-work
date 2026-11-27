/**
 * Re-encrypts every stored MFA secret with the current MFA_ENCRYPTION_KEY (see docs/30, secret rotation).
 * Safe to re-run; secrets already on the current key are skipped. Prints counts only, never secret material.
 *
 *   node dist/cli/mfa-reencrypt.js            # perform
 *   node dist/cli/mfa-reencrypt.js --dry-run  # report only
 */
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { loadEnv } from '../config/env';
import { MfaKeyring } from '../auth/mfa-keyring';

async function main(): Promise<void> {
  const env = loadEnv();
  if (!env.mfaKey) {
    console.error('MFA_ENCRYPTION_KEY is not set.');
    process.exit(2);
  }
  const dryRun = process.argv.includes('--dry-run');
  const ring = new MfaKeyring({ id: env.mfaKeyId, key: env.mfaKey }, env.mfaPreviousKeys);
  const prisma = new PrismaClient();
  let rotated = 0;
  let current = 0;
  const failed: string[] = [];
  try {
    for (const row of await prisma.userMfa.findMany({
      select: { userId: true, secretEnc: true },
    })) {
      if (!ring.needsRotation(row.secretEnc)) {
        current++;
        continue;
      }
      try {
        const next = ring.rotate(row.secretEnc);
        if (!dryRun)
          await prisma.userMfa.update({ where: { userId: row.userId }, data: { secretEnc: next } });
        rotated++;
      } catch {
        failed.push(row.userId);
      }
    }
    if (!dryRun && rotated + failed.length > 0)
      await prisma.auditEvent.create({
        data: {
          action: 'mfa.keys.reencrypted',
          outcome: failed.length ? 'FAILURE' : 'SUCCESS',
          metadata: {
            keyId: env.mfaKeyId,
            rotated,
            alreadyCurrent: current,
            failed: failed.length,
          },
        },
      });
    console.log(
      `${dryRun ? '[dry run] ' : ''}rotated=${rotated} alreadyCurrent=${current} failed=${failed.length}`,
    );
    if (failed.length) {
      console.error(
        `Could not decrypt (missing key in MFA_PREVIOUS_KEYS?) for users: ${failed.join(', ')}`,
      );
      process.exit(1);
    }
  } finally {
    await prisma.$disconnect();
  }
}

void main();
