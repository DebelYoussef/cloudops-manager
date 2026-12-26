import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, ProjectAccess, Roles } from '../auth/auth.decorators';
import type { AuthenticatedUser } from '../auth/auth.types';
import { Role } from '../generated/prisma/enums';
import { AlertsService } from './alerts.service';
import { CreateAlertRuleDto } from './dto/create-alert-rule.dto';
import { UpdateAlertRuleDto } from './dto/update-alert-rule.dto';
import { QueryAlertRulesDto } from '././dto/query-alert-rule.dto';

@ApiTags('Alert rules')
@Controller('alert-rules')
export class AlertRulesController {
  constructor(private readonly service: AlertsService) {}

  @Post()
  @Roles(Role.ADMIN, Role.DEVOPS)
  @ProjectAccess({
    resource: 'server',
    source: 'body',
    field: 'serverId',
  })
  @ApiOperation({ summary: 'Create an alert rule' })
  create(
    @Body() dto: CreateAlertRuleDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.service.createRule(dto, user.id);
  }

  @Get()
  @ApiOperation({
    summary: 'List alert rules (filters: server, severity, isActive)',
  })
  list(@Query() q: QueryAlertRulesDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.findRules(q, user);
  }

  @Get(':id')
  @ProjectAccess({ resource: 'alertRule' })
  @ApiOperation({ summary: 'Get an alert rule' })
  one(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.findRule(id);
  }

  @Patch(':id')
  @Roles(Role.ADMIN, Role.DEVOPS)
  @ProjectAccess({
    resource: 'alertRule',
    alsoBody: { resource: 'server', field: 'serverId' },
  })
  @ApiOperation({ summary: 'Update an alert rule' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAlertRuleDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.service.updateRule(id, dto, user.id);
  }

  @Delete(':id')
  @Roles(Role.ADMIN, Role.DEVOPS)
  @ProjectAccess({ resource: 'alertRule' })
  @ApiOperation({ summary: 'Delete an alert rule' })
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.service.removeRule(id, user.id);
  }
}
