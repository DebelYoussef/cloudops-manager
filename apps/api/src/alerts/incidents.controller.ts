import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, ProjectAccess, Roles } from '../auth/auth.decorators';
import type { AuthenticatedUser } from '../auth/auth.types';
import { Role } from '../generated/prisma/enums';
import { AlertsService } from './alerts.service';
import { QueryIncidentsDto } from './dto/query-incidents.dto';

@ApiTags('Incidents')
@Controller('incidents')
export class IncidentsController {
  constructor(private readonly service: AlertsService) {}

  @Get()
  @ApiOperation({
    summary: 'List incidents (filters: status, severity, server)',
  })
  list(@Query() q: QueryIncidentsDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.findIncidents(q, user);
  }

  @Get(':id')
  @ProjectAccess({ resource: 'incident' })
  @ApiOperation({ summary: 'Get an incident' })
  one(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.findIncident(id);
  }

  @Patch(':id/acknowledge')
  @Roles(Role.ADMIN, Role.DEVOPS)
  @ProjectAccess({ resource: 'incident' })
  @ApiOperation({ summary: 'Acknowledge an incident' })
  acknowledge(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.service.acknowledge(id, user.id);
  }

  @Patch(':id/resolve')
  @Roles(Role.ADMIN, Role.DEVOPS)
  @ProjectAccess({ resource: 'incident' })
  @ApiOperation({ summary: 'Resolve an incident' })
  resolve(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.service.resolve(id, user.id);
  }
}
