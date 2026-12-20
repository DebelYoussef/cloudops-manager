import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '../generated/prisma/enums';
import { ProjectAccessService } from './project-access.service';
import { ProjectAccessGuard } from './project-access.guard';
import { ProjectAccessRequirement } from './auth.decorators';
import { AuthenticatedUser } from './auth.types';

describe('ProjectAccessGuard', () => {
  const viewer: AuthenticatedUser = {
    id: 'viewer-id',
    email: 'viewer@example.com',
    firstName: 'Read',
    lastName: 'Only',
    role: Role.VIEWER,
    projectIds: ['project-a'],
  };

  const admin: AuthenticatedUser = {
    ...viewer,
    id: 'admin-id',
    email: 'admin@example.com',
    role: Role.ADMIN,
  };

  const reflectorMock = {
    getAllAndOverride: jest.fn(),
  };

  const projectAccessMock = {
    assertAccess: jest.fn(),
  };

  let guard: ProjectAccessGuard;

  const createContext = (
    user: AuthenticatedUser,
    params: Record<string, string | undefined> = {},
    body: Record<string, unknown> = {},
  ) =>
    ({
      getHandler: jest.fn(),
      getClass: jest.fn(),
      switchToHttp: () => ({
        getRequest: () => ({ user, params, body }),
      }),
    }) as unknown as ExecutionContext;

  beforeEach(() => {
    jest.clearAllMocks();
    projectAccessMock.assertAccess.mockResolvedValue(undefined);

    guard = new ProjectAccessGuard(
      reflectorMock as unknown as Reflector,
      projectAccessMock as unknown as ProjectAccessService,
    );
  });

  it('allows a route without project access metadata', async () => {
    reflectorMock.getAllAndOverride.mockReturnValue(undefined);

    await expect(guard.canActivate(createContext(viewer))).resolves.toBe(true);
    expect(projectAccessMock.assertAccess).not.toHaveBeenCalled();
  });

  it('checks access to a resource identified by a route parameter', async () => {
    const requirement: ProjectAccessRequirement = { resource: 'server' };
    reflectorMock.getAllAndOverride.mockReturnValue(requirement);

    await expect(
      guard.canActivate(createContext(viewer, { id: 'server-id' })),
    ).resolves.toBe(true);

    expect(projectAccessMock.assertAccess).toHaveBeenCalledWith(
      viewer,
      'server',
      'server-id',
    );
  });

  it('rejects a missing resource identifier', async () => {
    reflectorMock.getAllAndOverride.mockReturnValue({ resource: 'server' });

    await expect(guard.canActivate(createContext(viewer)))
      .rejects.toThrow(ForbiddenException);

    expect(projectAccessMock.assertAccess).not.toHaveBeenCalled();
  });

  it('checks access to a resource identified in the request body', async () => {
    reflectorMock.getAllAndOverride.mockReturnValue({
      resource: 'server',
      source: 'body',
      field: 'serverId',
    });

    await expect(
      guard.canActivate(
        createContext(viewer, {}, { serverId: 'server-id' }),
      ),
    ).resolves.toBe(true);

    expect(projectAccessMock.assertAccess).toHaveBeenCalledWith(
      viewer,
      'server',
      'server-id',
    );
  });

  it('checks both the existing resource and the target resource in alsoBody', async () => {
    reflectorMock.getAllAndOverride.mockReturnValue({
      resource: 'server',
      alsoBody: { resource: 'environment', field: 'environmentId' },
    });

    await expect(
      guard.canActivate(
        createContext(
          viewer,
          { id: 'server-id' },
          { environmentId: 'environment-id' },
        ),
      ),
    ).resolves.toBe(true);

    expect(projectAccessMock.assertAccess).toHaveBeenNthCalledWith(
      1, viewer, 'server', 'server-id',
    );

    expect(projectAccessMock.assertAccess).toHaveBeenNthCalledWith(
      2, viewer, 'environment', 'environment-id',
    );
  });

  it('rejects an invalid target identifier in alsoBody', async () => {
    reflectorMock.getAllAndOverride.mockReturnValue({
      resource: 'server',
      alsoBody: { resource: 'environment', field: 'environmentId' },
    });

    await expect(
      guard.canActivate(
        createContext(viewer, { id: 'server-id' }, { environmentId: '' }),
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('does not check project membership for an ADMIN', async () => {
    reflectorMock.getAllAndOverride.mockReturnValue({ resource: 'server' });

    await expect(guard.canActivate(createContext(admin))).resolves.toBe(true);
    expect(projectAccessMock.assertAccess).not.toHaveBeenCalled();
  });

  it('does not check the target resource for an ADMIN', async () => {
    reflectorMock.getAllAndOverride.mockReturnValue({
      resource: 'server',
      alsoBody: { resource: 'environment', field: 'environmentId' },
    });

    await expect(guard.canActivate(createContext(admin))).resolves.toBe(true);
    expect(projectAccessMock.assertAccess).not.toHaveBeenCalled();
  });
});
