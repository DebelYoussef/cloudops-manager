import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '../generated/prisma/enums';
import { RolesGuard } from './roles.guard';

describe('RolesGuard', () => {
  const request = { user: { role: Role.VIEWER } };
  const reflector = { getAllAndOverride: jest.fn() };
  const guard = new RolesGuard(reflector as unknown as Reflector);
  const context = {
    getHandler: () => () => undefined,
    getClass: () => class {},
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;

  it('allows authenticated routes without a role restriction', () => {
    reflector.getAllAndOverride.mockReturnValue(undefined);

    expect(guard.canActivate(context)).toBe(true);
  });

  it('rejects viewers from roles restricted to administrators and DevOps', () => {
    reflector.getAllAndOverride.mockReturnValue([Role.ADMIN, Role.DEVOPS]);

    expect(guard.canActivate(context)).toBe(false);
  });

  it('allows an authorized role', () => {
    request.user.role = Role.DEVOPS;
    reflector.getAllAndOverride.mockReturnValue([Role.ADMIN, Role.DEVOPS]);

    expect(guard.canActivate(context)).toBe(true);
  });
});
