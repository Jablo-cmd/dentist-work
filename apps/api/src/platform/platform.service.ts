import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { CreateOrganisationRequest, PlatformOrganisation } from '@dpms/contracts';
import { AuditService } from '../audit/audit.service';
import type { Principal } from '../auth/auth.types';
import { SessionService } from '../auth/session.service';
import { PrismaService } from '../prisma/prisma.service';

interface Ctx {
  requestId: string;
  ip?: string;
}

/**
 * Cross-organisation operator access. Everything here requires `platform.manage`, which only the
 * PLATFORM_OWNER role holds. Acting in an organisation is recorded in THAT organisation's audit trail, so
 * its owner can see when the platform operator entered, and every later action in the session is attributed
 * to the platform owner's own user id.
 */
@Injectable()
export class PlatformService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
    private readonly audit: AuditService,
  ) {}

  async list(p: Principal): Promise<PlatformOrganisation[]> {
    const orgs = await this.prisma.organisation.findMany({
      orderBy: { name: 'asc' },
      include: { _count: { select: { practices: true, users: true } } },
    });
    return orgs.map((o) => ({
      id: o.id,
      name: o.name,
      practiceCount: o._count.practices,
      userCount: o._count.users,
      createdAt: o.createdAt.toISOString(),
      isHome: o.id === p.homeOrganisationId,
      isActive: o.id === p.organisationId,
    }));
  }

  async create(
    p: Principal,
    input: CreateOrganisationRequest,
    ctx: Ctx,
  ): Promise<PlatformOrganisation> {
    const existing = await this.prisma.organisation.findFirst({
      where: { name: { equals: input.name, mode: 'insensitive' } },
    });
    if (existing) throw new ConflictException('An organisation with that name already exists.');
    const org = await this.prisma.$transaction(async (tx) => {
      const o = await tx.organisation.create({ data: { name: input.name } });
      await this.audit.record(
        {
          action: 'platform.organisation_create',
          outcome: 'SUCCESS',
          actorUserId: p.id,
          organisationId: o.id,
          targetType: 'organisation',
          targetId: o.id,
          requestId: ctx.requestId,
          ipAddress: ctx.ip,
        },
        tx,
      );
      return o;
    });
    return {
      id: org.id,
      name: org.name,
      practiceCount: 0,
      userCount: 0,
      createdAt: org.createdAt.toISOString(),
      isHome: false,
      isActive: false,
    };
  }

  /** Starts (or, with the home organisation, ends) acting inside an organisation for this session only. */
  async switchTo(p: Principal, organisationId: string, ctx: Ctx): Promise<void> {
    const target = await this.prisma.organisation.findUnique({
      where: { id: organisationId },
      select: { id: true },
    });
    if (!target) throw new NotFoundException();
    const backHome = organisationId === p.homeOrganisationId;
    // Audit first, in the organisation being entered (fail closed: no record, no access).
    await this.audit.record({
      action: backHome ? 'platform.organisation_leave' : 'platform.organisation_enter',
      outcome: 'SUCCESS',
      actorUserId: p.id,
      organisationId: backHome ? p.organisationId : target.id,
      targetType: 'organisation',
      targetId: target.id,
      requestId: ctx.requestId,
      ipAddress: ctx.ip,
      metadata: { fromOrganisationId: p.organisationId },
    });
    await this.sessions.setActingOrganisation(p.sessionId, backHome ? null : target.id);
  }
}
