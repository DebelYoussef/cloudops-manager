import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Delete,
  Param,
  Query,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { CurrentUser, ProjectAccess, Roles } from '../../auth/auth.decorators';
import type { AuthenticatedUser } from '../../auth/auth.types';
import { Role } from '../../generated/prisma/enums';

import { ServersService } from './servers.service';
import { CreateServerDto } from './dto/create-server.dto';
import { UpdateServerDto } from './dto/update-server.dto';
import { QueryServerDto } from './dto/query-server.dto';

@ApiTags('Servers')
@Controller('servers')
export class ServersController {
  constructor(private readonly serversService: ServersService) {}

  @Post()
  @Roles(Role.ADMIN, Role.DEVOPS)
  @ProjectAccess({
    resource: 'environment',
    source: 'body',
    field: 'environmentId',
  })
  @ApiOperation({ summary: 'Create a server' })
  create(@Body() dto: CreateServerDto) {
    return this.serversService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'Get all servers with filters and pagination' })
  findAll(
    @Query() query: QueryServerDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.serversService.findAll(query, user);
  }

  @Get(':id')
  @ProjectAccess({ resource: 'server' })
  @ApiOperation({ summary: 'Get a server by ID' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.serversService.findOne(id);
  }

  @Patch(':id')
  @Roles(Role.ADMIN, Role.DEVOPS)
  @ProjectAccess({
    resource: 'server',
    alsoBody: { resource: 'environment', field: 'environmentId' },
  })
  @ApiOperation({ summary: 'Update a server' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateServerDto) {
    return this.serversService.update(id, dto);
  }

  @Delete(':id')
  @Roles(Role.ADMIN, Role.DEVOPS)
  @ProjectAccess({ resource: 'server' })
  @ApiOperation({ summary: 'Delete a server' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.serversService.remove(id);
  }
}
