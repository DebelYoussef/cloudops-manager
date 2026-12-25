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
import { ProjectsService } from './projects.service';
import { AddMemberDto } from './dto/add-member.dto';
import { CreateEnvironmentDto } from './dto/create-environment.dto';
import { CreateProjectDto } from './dto/create-project.dto';
import { QueryProjectDto } from './dto/query-project.dto';
import { UpdateMemberDto } from './dto/update-member.dto';
import { UpdateProjectDto } from './dto/update-project.dto';

@ApiTags('Projects')
@Controller('projects')
export class ProjectsController {
  constructor(private readonly projectsService: ProjectsService) {}

  @Post()
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Create a project' })
  create(@Body() dto: CreateProjectDto) {
    return this.projectsService.create(dto);
  }

  @Get()
  @ApiOperation({
    summary: 'List projects with optional search and pagination',
  })
  findAll(
    @Query() query: QueryProjectDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.projectsService.findAll(query, user);
  }

  @Get(':id')
  @ProjectAccess({ resource: 'project' })
  @ApiOperation({ summary: 'Get a project with members and environments' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.projectsService.findOne(id);
  }

  @Patch(':id')
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Update a project' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProjectDto,
  ) {
    return this.projectsService.update(id, dto);
  }

  @Delete(':id')
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Delete a project' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.projectsService.remove(id);
  }

  @Post(':id/members')
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Add a member to a project' })
  addMember(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AddMemberDto) {
    return this.projectsService.addMember(id, dto);
  }

  @Patch(':id/members/:userId')
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Update a project member role' })
  updateMember(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: UpdateMemberDto,
  ) {
    return this.projectsService.updateMember(id, userId, dto);
  }

  @Delete(':id/members/:userId')
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Remove a member from a project' })
  removeMember(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('userId', ParseUUIDPipe) userId: string,
  ) {
    return this.projectsService.removeMember(id, userId);
  }

  @Post(':id/environments')
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Create a project environment' })
  createEnvironment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateEnvironmentDto,
  ) {
    return this.projectsService.createEnvironment(id, dto);
  }

  @Get(':id/environments')
  @ProjectAccess({ resource: 'project' })
  @ApiOperation({ summary: 'List environments for a project' })
  findEnvironments(@Param('id', ParseUUIDPipe) id: string) {
    return this.projectsService.findEnvironments(id);
  }
}
