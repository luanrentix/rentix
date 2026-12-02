import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { JwtGuardAutenticacao } from '../autenticacao/guards/jwt-autenticacao.guard';
import { CurrentUser } from '../autenticacao/decorators/usuario-atual.decorator';
import type { UsuarioAutenticado } from '../autenticacao/types/usuario-autenticado.type';
import { AdminService } from './admin.service';
import { ResetTestDataDto } from './dto/reset-test-data.dto';
import { UpdateAdminCompanyDto } from './dto/update-admin-company.dto';
import { UpdateAdminUserDto } from './dto/update-admin-user.dto';
import { CreateErrorLogDto } from './dto/create-error-log.dto';
import { DeleteCompanyDto } from './dto/delete-company.dto';
import { SystemOwnerGuard } from './system-owner.guard';
import { RateLimitGuard } from '../autenticacao/guards/rate-limit.guard';

@Controller('admin')
@UseGuards(JwtGuardAutenticacao)
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  private getCookie(request: Request, name: string) {
    const match = (request.headers.cookie || '').match(
      new RegExp(`(?:^|;\\s*)${name}=([^;]+)`),
    );
    return match ? decodeURIComponent(match[1]) : null;
  }

  private setSessionCookie(response: Response, name: string, token: string) {
    response.cookie(name, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 24 * 60 * 60 * 1000,
    });
  }

  @Get('resumo')
  @UseGuards(SystemOwnerGuard)
  getResumo() {
    return this.adminService.getResumo();
  }

  @Get('usuarios')
  @UseGuards(SystemOwnerGuard)
  findUsers() {
    return this.adminService.findUsers();
  }

  @Get('empresas')
  @UseGuards(SystemOwnerGuard)
  findCompanies() {
    return this.adminService.findCompanies();
  }

  @Get('empresas/:id/historico-comercial')
  @UseGuards(SystemOwnerGuard)
  findCompanyCommercialHistory(@Param('id') id: string) {
    return this.adminService.findCompanyCommercialHistory(id);
  }

  @Post('comercial/reprocessar-vencimentos')
  @UseGuards(SystemOwnerGuard)
  reprocessCommercialExpirations(@CurrentUser() user: UsuarioAutenticado) {
    return this.adminService.reprocessCommercialExpirations(user.id);
  }

  @Patch('usuarios/:id')
  @UseGuards(SystemOwnerGuard)
  updateUser(
    @CurrentUser() user: UsuarioAutenticado,
    @Param('id') id: string,
    @Body() data: UpdateAdminUserDto,
  ) {
    return this.adminService.updateUser(user.id, id, data);
  }

  @Post('usuarios/:id/impersonar')
  @UseGuards(SystemOwnerGuard)
  async impersonateUser(
    @CurrentUser() user: UsuarioAutenticado,
    @Param('id') id: string,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const currentSession = this.getCookie(request, 'contrx_session');
    if (!currentSession) {
      throw new UnauthorizedException(
        'Sessao de administrador nao encontrada.',
      );
    }
    const result = await this.adminService.impersonateUser(user.id, id);
    this.setSessionCookie(response, 'contrx_impersonator', currentSession);
    this.setSessionCookie(response, 'contrx_session', result.accessToken);
    return { user: result.user };
  }

  @Post('impersonacao/encerrar')
  stopImpersonation(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const originalSession = this.getCookie(request, 'contrx_impersonator');
    if (!originalSession) {
      throw new UnauthorizedException(
        'Nenhuma personificacao ativa foi encontrada.',
      );
    }
    this.setSessionCookie(response, 'contrx_session', originalSession);
    response.clearCookie('contrx_impersonator', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
    });
    return { success: true };
  }

  @Patch('empresas/:id')
  @UseGuards(SystemOwnerGuard)
  updateCompany(
    @CurrentUser() user: UsuarioAutenticado,
    @Param('id') id: string,
    @Body() data: UpdateAdminCompanyDto,
  ) {
    return this.adminService.updateCompany(id, data, user.id);
  }

  @Get('empresas/:id/exclusao-previa')
  @UseGuards(SystemOwnerGuard)
  getCompanyDeletionPreview(@Param('id') id: string) {
    return this.adminService.getCompanyDeletionPreview(id);
  }

  @Delete('empresas/:id')
  @UseGuards(SystemOwnerGuard)
  deleteCompany(
    @CurrentUser() user: UsuarioAutenticado,
    @Param('id') id: string,
    @Body() data: DeleteCompanyDto,
  ) {
    return this.adminService.deleteCompany(user, id, data);
  }

  @Post('reset-test-data')
  @UseGuards(SystemOwnerGuard)
  resetTestData(
    @CurrentUser() user: UsuarioAutenticado,
    @Body() data: ResetTestDataDto,
  ) {
    return this.adminService.resetTestData(
      user.companyId,
      user.id,
      data.modules,
      data.targetCompanyId,
    );
  }

  @Post('errors')
  @UseGuards(RateLimitGuard)
  createErrorLog(
    @CurrentUser() user: UsuarioAutenticado | undefined,
    @Body() data: CreateErrorLogDto,
  ) {
    return this.adminService.createErrorLog(data, user?.companyId);
  }

  @Post('errors/purge')
  @UseGuards(SystemOwnerGuard)
  purgeErrorLogsPost(
    @Body('daysOld') daysOld?: number,
    @Body('onlyNoise') onlyNoise?: boolean,
  ) {
    if (onlyNoise) {
      return this.adminService.purgeNoiseErrorLogs();
    }
    return this.adminService.purgeErrorLogs(
      daysOld !== undefined ? daysOld : 30,
    );
  }

  @Get('errors')
  @UseGuards(SystemOwnerGuard)
  findErrorLogs(
    @Query('level') level?: string,
    @Query('module') module?: string,
    @Query('period') period?: string,
    @Query('search') search?: string,
    @Query('companyId') companyId?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.adminService.findErrorLogs({
      level,
      module,
      period,
      search,
      companyId,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('errors/:id')
  @UseGuards(SystemOwnerGuard)
  findErrorLogById(@Param('id') id: string) {
    return this.adminService.findErrorLogs({ search: id });
  }

  @Delete('errors/:id')
  @UseGuards(SystemOwnerGuard)
  deleteErrorLog(@Param('id') id: string) {
    if (id === 'purge' || id === 'all') {
      return this.adminService.purgeErrorLogs();
    }
    return this.adminService.deleteErrorLog(id);
  }
}
