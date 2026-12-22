// Simulador sandbox (dueño autenticado; 403 si no es sandbox o es producción).
import { Controller, Get, Param, Post, UseFilters, UseGuards } from '@nestjs/common';
import { AuthErrorFilter, AuthGuard, AuthUser, CurrentUser } from '../../../identity';
import { SandboxSimulator } from '../../application/sandbox-simulator';

@Controller('billing/sandbox/checkouts')
@UseFilters(AuthErrorFilter)
@UseGuards(AuthGuard)
export class SandboxController {
  constructor(private readonly sim: SandboxSimulator) {}

  @Get(':id')
  async describe(@Param('id') id: string, @CurrentUser() user: AuthUser): Promise<Record<string, unknown>> {
    return this.sim.describe(id.trim().slice(0, 80), user.id);
  }

  @Post(':id/approve')
  async approve(@Param('id') id: string, @CurrentUser() user: AuthUser): Promise<Record<string, unknown>> {
    return this.sim.decide(id.trim().slice(0, 80), true, user.id);
  }

  @Post(':id/decline')
  async decline(@Param('id') id: string, @CurrentUser() user: AuthUser): Promise<Record<string, unknown>> {
    return this.sim.decide(id.trim().slice(0, 80), false, user.id);
  }
}
