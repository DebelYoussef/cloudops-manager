import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '../generated/prisma/enums';
import {
  PROJECT_ACCESS_KEY,
  ProjectAccessRequirement,
} from './auth.decorators';
import { AuthenticatedUser } from './auth.types';
import { ProjectAccessService } from './project-access.service';

interface RequestWithUser {
  user: AuthenticatedUser;
  params: Record<string, string | undefined>;
  body: Record<string, unknown>;
}

@Injectable()
export class ProjectAccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly projectAccess: ProjectAccessService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requirement =
      this.reflector.getAllAndOverride<ProjectAccessRequirement>(
        PROJECT_ACCESS_KEY,
        [context.getHandler(), context.getClass()],
      );
    if (!requirement) return true;

    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const user = request.user;
    if (user.role === Role.ADMIN) return true;

    const source = requirement.source ?? 'param';
    const field = requirement.field ?? 'id';
    const id =
      source === 'param' ? request.params[field] : request.body?.[field];
    if (typeof id !== 'string' || id.length === 0) {
      throw new ForbiddenException('A project-scoped resource is required');
    }

    await this.projectAccess.assertAccess(user, requirement.resource, id);

    if (
      requirement.alsoBody &&
      Object.prototype.hasOwnProperty.call(
        request.body ?? {},
        requirement.alsoBody.field,
      )
    ) {
      const targetId = request.body[requirement.alsoBody.field];
      if (typeof targetId !== 'string' || targetId.length === 0) {
        throw new ForbiddenException('The target project is not accessible');
      }
      await this.projectAccess.assertAccess(
        user,
        requirement.alsoBody.resource,
        targetId,
      );
    }

    return true;
  }
}
