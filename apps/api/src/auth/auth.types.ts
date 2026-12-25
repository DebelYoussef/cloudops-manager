import { Role } from '../generated/prisma/enums';

export interface AuthenticatedUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: Role;
  projectIds: string[];
}

export type ProjectScopeUser = Pick<
  AuthenticatedUser,
  'id' | 'role' | 'projectIds'
>;
