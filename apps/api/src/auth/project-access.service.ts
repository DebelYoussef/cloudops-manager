import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuthenticatedUser } from './auth.types';
import { ProjectResource } from './auth.decorators';

@Injectable()
export class ProjectAccessService {
  constructor(private readonly prisma: PrismaService) {}

  async assertAccess(
    user: AuthenticatedUser,
    resource: ProjectResource,
    id: string,
  ): Promise<void> {
    const projectId = await this.resolveProjectId(resource, id);
    if (!user.projectIds.includes(projectId)) {
      throw new ForbiddenException('You do not have access to this project');
    }
  }

  private async resolveProjectId(
    resource: ProjectResource,
    id: string,
  ): Promise<string> {
    if (resource === 'project') {
      const project = await this.prisma.project.findUnique({
        where: { id },
        select: { id: true },
      });
      if (!project) throw new NotFoundException('Project not found');
      return project.id;
    }

    if (resource === 'environment') {
      const environment = await this.prisma.environment.findUnique({
        where: { id },
        select: { projectId: true },
      });
      if (!environment) throw new NotFoundException('Environment not found');
      return environment.projectId;
    }

    if (resource === 'server') {
      const server = await this.prisma.server.findUnique({
        where: { id },
        select: { environment: { select: { projectId: true } } },
      });
      if (!server) throw new NotFoundException('Server not found');
      return server.environment.projectId;
    }

    if (resource === 'application') {
      const application = await this.prisma.application.findUnique({
        where: { id },
        select: {
          server: { select: { environment: { select: { projectId: true } } } },
        },
      });
      if (!application) throw new NotFoundException('Application not found');
      return application.server.environment.projectId;
    }

    if (resource === 'alertRule') {
      const rule = await this.prisma.alertRule.findUnique({
        where: { id },
        select: {
          server: {
            select: { environment: { select: { projectId: true } } },
          },
        },
      });
      if (!rule) throw new NotFoundException('Alert rule not found');
      if (!rule.server) {
        throw new ForbiddenException('Global alert rules are admin-only');
      }
      return rule.server.environment.projectId;
    }

    const incident = await this.prisma.incident.findUnique({
      where: { id },
      select: {
        server: { select: { environment: { select: { projectId: true } } } },
      },
    });
    if (!incident) throw new NotFoundException('Incident not found');
    return incident.server.environment.projectId;
  }
}
