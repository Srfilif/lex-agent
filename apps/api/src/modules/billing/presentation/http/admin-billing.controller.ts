// Concesión manual de planes (admin). Fase F añade checkout; esto queda
// como override auditado.
import { Body, Controller, Post, Req, UseFilters, UseGuards } from '@nestjs/common';
import { IsInt, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
import {
  AuthErrorFilter,
  AuthGuard,
  AuthUser,
  CurrentUser,
  RawReq,
  RequestMeta,
  metaOf,
  Roles,
  RolesGuard,
} from '../../../identity';
import { AdminGrantPlan } from '../../application/admin-grant';

class GrantDto {
  @IsUUID('4')
  user_id!: string;

  @IsString()
  @MaxLength(20)
  plan!: string;

  @IsInt()
  @Min(1)
  @Max(365)
  days!: number;
}

@Controller('admin/billing')
@UseFilters(AuthErrorFilter)
@UseGuards(AuthGuard, RolesGuard)
@Roles('admin')
export class AdminBillingController {
  constructor(private readonly grant: AdminGrantPlan) {}

  @Post('grant')
  async grantPost(
    @CurrentUser() admin: AuthUser,
    @Body() dto: GrantDto,
    @Req() req: RawReq,
  ): Promise<Record<string, unknown>> {
    return this.grant.execute(
      admin.id,
      { userId: dto.user_id, plan: dto.plan.trim().toLowerCase(), days: dto.days },
      metaOf(req),
    );
  }
}
