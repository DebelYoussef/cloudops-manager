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

import { ApplicationsService } from './applications.service';
import { CreateApplicationDto } from './dto/create-application.dto';
import { UpdateApplicationDto } from './dto/update-application.dto';
import { QueryApplicationDto } from './dto/query-application.dto';

@ApiTags('Applications')
@Controller('applications')
export class ApplicationsController {
  constructor(private readonly applicationsService: ApplicationsService) {}

  @Post()
  @Roles(Role.ADMIN, Role.DEVOPS)
  @ProjectAccess({ resource: 'server', source: 'body', field: 'serverId' })
  @ApiOperation({ summary: 'Create a new application' })
  create(
    @Body() dto: CreateApplicationDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.applicationsService.create(dto, actor.id);
  }

  @Get()
  @ApiOperation({ summary: 'Get all applications with filters and pagination' })
  findAll(
    @Query() query: QueryApplicationDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.applicationsService.findAll(query, user);
  }

  @Get(':id')
  @ProjectAccess({ resource: 'application' })
  @ApiOperation({ summary: 'Get an application by ID' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.applicationsService.findOne(id);
  }

  @Patch(':id')
  @Roles(Role.ADMIN, Role.DEVOPS)
  @ProjectAccess({ resource: 'application' })
  @ApiOperation({ summary: 'Update an application' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateApplicationDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.applicationsService.update(id, dto, actor.id);
  }

  @Delete(':id')
  @Roles(Role.ADMIN, Role.DEVOPS)
  @ProjectAccess({ resource: 'application' })
  @ApiOperation({ summary: 'Delete an application' })
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.applicationsService.remove(id, actor.id);
  }
}
