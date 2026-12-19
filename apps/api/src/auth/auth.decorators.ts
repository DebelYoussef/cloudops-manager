import {
  createParamDecorator,
  ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import { Role } from '../generated/prisma/enums';
import { AuthenticatedUser } from './auth.types';

export const IS_PUBLIC_KEY = 'isPublic';
export const ROLES_KEY = 'roles';
export const PROJECT_ACCESS_KEY = 'projectAccess';

export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthenticatedUser =>
    context.switchToHttp().getRequest<{ user: AuthenticatedUser }>().user,
);

export type ProjectResource =
  | 'project'
  | 'environment'
  | 'server'
  | 'application'
  | 'alertRule'
  | 'incident';

export interface ProjectAccessRequirement {
  resource: ProjectResource;
  source?: 'param' | 'body';
  field?: string;
  alsoBody?: {
    resource: ProjectResource;
    field: string;
  };
}

export const ProjectAccess = (requirement: ProjectAccessRequirement) =>
  SetMetadata(PROJECT_ACCESS_KEY, requirement);
