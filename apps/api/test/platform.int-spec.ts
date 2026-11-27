import type { NestExpressApplication } from '@nestjs/platform-express';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { hashPassword } from '../src/auth/password.service';
import {
  ORIGIN,
  TEST_DATABASE_URL,
  TEST_PASSWORD,
  createTestApp,
  loginAgent,
  resetAndSeed,
  type Fixtures,
} from './helpers';

type Agent = ReturnType<typeof request.agent>;

describe('platform owner (integration)', () => {
  let app: NestExpressApplication;
  const prisma = new PrismaClient({ datasourceUrl: TEST_DATABASE_URL });
  let fx: Fixtures;
  let clientOrgId: string;
  let clientPatientId: string;
  let platformUserId: string;
  const platformEmail = 'platform@test.invalid';

  beforeAll(async () => {
    app = await createTestApp();
  });
  beforeEach(async () => {
    fx = await resetAndSeed(prisma);
    const passwordHash = await hashPassword(TEST_PASSWORD);
    platformUserId = (
      await prisma.user.create({
        data: {
          organisationId: fx.orgId,
          email: platformEmail,
          displayName: 'Platform',
          passwordHash,
          roleAssignments: { create: { role: 'PLATFORM_OWNER', practiceId: null } },
        },
      })
    ).id;
    const client = await prisma.organisation.create({ data: { name: 'Synthetic Client Org' } });
    clientOrgId = client.id;
    const clientPractice = await prisma.practice.create({
      data: { organisationId: client.id, name: 'Client Practice', code: 'CLI-1' },
    });
    clientPatientId = (
      await prisma.patient.create({
        data: {
          organisationId: client.id,
          registeringPracticeId: clientPractice.id,
          firstName: 'Clientpatient',
          lastName: 'Syntheticson',
          dateOfBirth: new Date('1985-05-05'),
          practices: { create: { practiceId: clientPractice.id } },
        },
      })
    ).id;
  });
  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  const as = async (email: string) => (await loginAgent(app, email)).agent;
  const post = (a: Agent, url: string, body?: object) =>
    a.post(url).set('Origin', ORIGIN).send(body);
  const patientNames = async (a: Agent) =>
    (
      (await a.get('/api/v1/patients?q=Clientpatient').expect(200)).body.data as {
        firstName: string;
      }[]
    ).map((p) => p.firstName);

  it('every other role is refused the platform endpoints', async () => {
    for (const email of [
      fx.users.owner.email,
      fx.users.adminA.email,
      fx.users.dentistA.email,
      fx.users.billingA.email,
      fx.users.recepA.email,
    ]) {
      const a = await as(email);
      await a.get('/api/v1/platform/organisations').expect(403);
      await post(a, '/api/v1/platform/organisations', { name: 'Nope Org' }).expect(403);
      await post(a, `/api/v1/platform/organisations/${clientOrgId}/enter`).expect(403);
    }
  });

  it('lists every organisation with counts and marks home and active', async () => {
    const a = await as(platformEmail);
    const r = await a.get('/api/v1/platform/organisations').expect(200);
    const names = (r.body as { name: string; isHome: boolean; isActive: boolean }[]).map(
      (o) => o.name,
    );
    expect(names).toEqual(['Synthetic Client Org', 'Synthetic Test Organisation']);
    const home = (r.body as { isHome: boolean; isActive: boolean }[]).find((o) => o.isHome)!;
    expect(home.isActive).toBe(true);
  });

  it('sees nothing of a client until it enters, then has full access there, then can return', async () => {
    const a = await as(platformEmail);
    expect(await patientNames(a)).not.toContain('Clientpatient');
    await a.get(`/api/v1/patients/${clientPatientId}`).expect(404);

    await post(a, `/api/v1/platform/organisations/${clientOrgId}/enter`).expect(204);
    const me = (await a.get('/api/v1/auth/me').expect(200)).body.user;
    expect(me.organisationId).toBe(clientOrgId);
    expect(me.homeOrganisationId).toBe(fx.orgId);
    expect(await patientNames(a)).toContain('Clientpatient');
    await a.get(`/api/v1/patients/${clientPatientId}`).expect(200);
    await a.get('/api/v1/audit-events').expect(200); // audit.read in the client org

    await post(a, `/api/v1/platform/organisations/${fx.orgId}/enter`).expect(204);
    expect((await a.get('/api/v1/auth/me')).body.user.organisationId).toBe(fx.orgId);
    expect(await patientNames(a)).not.toContain('Clientpatient');
  });

  it('records entry and every later action in the CLIENT organisation audit trail, attributed to the platform owner', async () => {
    const a = await as(platformEmail);
    await post(a, `/api/v1/platform/organisations/${clientOrgId}/enter`).expect(204);
    await a.get(`/api/v1/patients/${clientPatientId}`).expect(200);
    const events = await prisma.auditEvent.findMany({
      where: { organisationId: clientOrgId },
      orderBy: { occurredAt: 'asc' },
    });
    const enter = events.find((e) => e.action === 'platform.organisation_enter');
    expect(enter).toBeDefined();
    expect(enter!.actorUserId).toBe(platformUserId);
    expect(enter!.metadata).toMatchObject({ fromOrganisationId: fx.orgId });
    expect(
      events.some(
        (e) => e.actorUserId === platformUserId && e.action !== 'platform.organisation_enter',
      ),
    ).toBe(true);
  });

  it('acting is per session and never leaks to another session of the same user', async () => {
    const a = await as(platformEmail);
    const b = await as(platformEmail);
    await post(a, `/api/v1/platform/organisations/${clientOrgId}/enter`).expect(204);
    expect((await a.get('/api/v1/auth/me')).body.user.organisationId).toBe(clientOrgId);
    expect((await b.get('/api/v1/auth/me')).body.user.organisationId).toBe(fx.orgId);
  });

  it('losing the role ends acting at once, even inside an existing session', async () => {
    const a = await as(platformEmail);
    await post(a, `/api/v1/platform/organisations/${clientOrgId}/enter`).expect(204);
    await prisma.userRoleAssignment.deleteMany({ where: { userId: platformUserId } });
    await prisma.userRoleAssignment.create({
      data: { userId: platformUserId, role: 'RECEPTIONIST', practiceId: fx.practiceA },
    });
    const me = (await a.get('/api/v1/auth/me').expect(200)).body.user;
    expect(me.organisationId).toBe(fx.orgId);
    await a.get('/api/v1/platform/organisations').expect(403);
  });

  it('rejects an unknown organisation and a duplicate name', async () => {
    const a = await as(platformEmail);
    await post(
      a,
      '/api/v1/platform/organisations/00000000-0000-4000-8000-000000000000/enter',
    ).expect(404);
    await post(a, '/api/v1/platform/organisations', { name: 'synthetic client org' }).expect(409);
    const ok = await post(a, '/api/v1/platform/organisations', { name: 'Another Client' }).expect(
      201,
    );
    expect(ok.body.name).toBe('Another Client');
    expect(
      await prisma.auditEvent.count({ where: { action: 'platform.organisation_create' } }),
    ).toBe(1);
  });

  it('platform ownership cannot be granted through the application, even by an organisation owner', async () => {
    const owner = await as(fx.users.owner.email);
    await post(owner, `/api/v1/users/${fx.users.recepA.id}/assignments`, {
      role: 'PLATFORM_OWNER',
      practiceId: null,
    }).expect(403);
    await post(owner, '/api/v1/users', {
      email: 'sneaky@test.invalid',
      displayName: 'Sneaky Person',
      temporaryPassword: 'Correct-Horse-Battery-9!',
      assignments: [{ role: 'PLATFORM_OWNER', practiceId: null }],
    }).expect(403);
    expect(await prisma.userRoleAssignment.count({ where: { role: 'PLATFORM_OWNER' } })).toBe(1);
    // and an organisation owner has no platform permission
    const me = (await owner.get('/api/v1/auth/me')).body.user;
    expect(me.permissions).not.toContain('platform.manage');
  });
});
