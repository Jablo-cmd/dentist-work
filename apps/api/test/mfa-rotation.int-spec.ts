import type { NestExpressApplication } from '@nestjs/platform-express';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { MfaKeyring } from '../src/auth/mfa-keyring';
import { base32Decode, stepFor, totpAt } from '../src/auth/totp';
import {
  ORIGIN,
  TEST_DATABASE_URL,
  TEST_PASSWORD,
  createTestApp,
  loginAgent,
  resetAndSeed,
  type Fixtures,
} from './helpers';

const K1 = Buffer.alloc(32, 7); // the key createTestApp uses by default
const K2 = Buffer.alloc(32, 9);
const code = (b32: string, offset = 0) => totpAt(base32Decode(b32), stepFor(Date.now()) + offset);

describe('MFA key rotation (integration)', () => {
  const prisma = new PrismaClient({ datasourceUrl: TEST_DATABASE_URL });
  let fx: Fixtures;
  const apps: NestExpressApplication[] = [];
  const boot = async (over: Record<string, string | undefined>) => {
    const a = await createTestApp(over);
    apps.push(a);
    return a;
  };
  beforeEach(async () => {
    fx = await resetAndSeed(prisma);
  });
  afterAll(async () => {
    for (const a of apps) await a.close();
    await prisma.$disconnect();
  });

  const signIn = async (app: NestExpressApplication, email: string, c: string) => {
    // enrolment/earlier sign-ins already spent this time step; clear the replay marker to test key handling only
    await prisma.userMfa.updateMany({ data: { lastUsedStep: null } });
    const step = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('Origin', ORIGIN)
      .send({ email, password: TEST_PASSWORD });
    return request(app.getHttpServer())
      .post('/api/v1/auth/mfa/verify')
      .set('Origin', ORIGIN)
      .send({ challenge: step.body.challenge, code: c });
  };

  it('keeps enrolled users working through a key change and can re-encrypt onto the new key', async () => {
    // enrol under the original key (id k1)
    const app1 = await boot({});
    const { agent } = await loginAgent(app1, fx.users.recepA.email);
    const start = (await agent.post('/api/v1/auth/mfa/enrol').set('Origin', ORIGIN).expect(200))
      .body;
    await agent
      .post('/api/v1/auth/mfa/confirm')
      .set('Origin', ORIGIN)
      .send({ code: code(start.secret) })
      .expect(200);
    const before = (
      await prisma.userMfa.findUniqueOrThrow({ where: { userId: fx.users.recepA.id } })
    ).secretEnc;
    expect(before.startsWith('v2.k1.')).toBe(true);

    // key changed WITHOUT keeping the old one: sign-in must fail closed (documents the old behaviour)
    const lost = await boot({
      MFA_ENCRYPTION_KEY: K2.toString('base64'),
      MFA_KEY_ID: 'k2',
      MFA_PREVIOUS_KEYS: undefined,
    });
    expect(
      (await signIn(lost, fx.users.recepA.email, code(start.secret, 0))).status,
    ).toBeGreaterThanOrEqual(400);

    // new key active, old one retained: the user is unaffected
    const rotated = await boot({
      MFA_ENCRYPTION_KEY: K2.toString('base64'),
      MFA_KEY_ID: 'k2',
      MFA_PREVIOUS_KEYS: `k1:${K1.toString('base64')}`,
    });
    await signIn(rotated, fx.users.recepA.email, code(start.secret, 0)).then((r) =>
      expect(r.status).toBe(200),
    );

    // re-encrypt (what the CLI does) and then drop the old key
    const ring = new MfaKeyring({ id: 'k2', key: K2 }, [{ id: 'k1', key: K1 }]);
    await prisma.userMfa.update({
      where: { userId: fx.users.recepA.id },
      data: { secretEnc: ring.rotate(before) },
    });
    const after = (
      await prisma.userMfa.findUniqueOrThrow({ where: { userId: fx.users.recepA.id } })
    ).secretEnc;
    expect(after.startsWith('v2.k2.')).toBe(true);
    const final = await boot({
      MFA_ENCRYPTION_KEY: K2.toString('base64'),
      MFA_KEY_ID: 'k2',
      MFA_PREVIOUS_KEYS: undefined,
    });
    // next time step so the replay guard does not reject the code used above
    expect((await signIn(final, fx.users.recepA.email, code(start.secret, 0))).status).toBe(200);
  });
});
