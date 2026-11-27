import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Req } from '@nestjs/common';
import { ApiBody, ApiTags } from '@nestjs/swagger';
import {
  createOrganisationRequestSchema,
  type CreateOrganisationRequest,
  type PlatformOrganisation,
} from '@dpms/contracts';
import { toOpenApi } from '../common/openapi';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { AppRequest, Principal } from '../auth/auth.types';
import { CurrentPrincipal, RequirePermission } from '../auth/decorators';
import { PlatformService } from './platform.service';

@ApiTags('platform')
@Controller('platform')
export class PlatformController {
  constructor(private readonly platform: PlatformService) {}

  @Get('organisations')
  @RequirePermission('platform.manage', { orgWide: true })
  list(@CurrentPrincipal() p: Principal): Promise<PlatformOrganisation[]> {
    return this.platform.list(p);
  }

  @Post('organisations')
  @RequirePermission('platform.manage', { orgWide: true })
  @ApiBody({ schema: toOpenApi(createOrganisationRequestSchema) })
  create(
    @CurrentPrincipal() p: Principal,
    @Body(new ZodValidationPipe(createOrganisationRequestSchema)) body: CreateOrganisationRequest,
    @Req() req: AppRequest,
  ): Promise<PlatformOrganisation> {
    return this.platform.create(p, body, { requestId: req.id, ip: req.ip });
  }

  @Post('organisations/:id/enter')
  @HttpCode(204)
  @RequirePermission('platform.manage', { orgWide: true })
  async enter(
    @CurrentPrincipal() p: Principal,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() req: AppRequest,
  ): Promise<void> {
    await this.platform.switchTo(p, id, { requestId: req.id, ip: req.ip });
  }
}
