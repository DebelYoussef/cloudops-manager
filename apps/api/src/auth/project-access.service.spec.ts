import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Role } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { AuthenticatedUser } from './auth.types';
import { ProjectAccessService } from './project-access.service';

describe('ProjectAccessService', () => {
  const prismaMock = {
    server: { findUnique: jest.fn() },
    application: { findUnique: jest.fn() },
    incident: { findUnique: jest.fn() },
    project: { findUnique: jest.fn() },
    environment: { findUnique: jest.fn() },
    alertRule: { findUnique: jest.fn() },
  };

  const user: AuthenticatedUser = {
    id: 'user-id',
    email: 'viewer@example.com',
    firstName: 'Read',
    lastName: 'Only',
    role: Role.VIEWER,
    projectIds: ['project-a'],
  };

  let service: ProjectAccessService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ProjectAccessService(prismaMock as unknown as PrismaService);
  });

  it('allows access to resources in a project the user belongs to', async () => {
    prismaMock.server.findUnique.mockResolvedValue({
      environment: { projectId: 'project-a' },
    });

    await expect(service.assertAccess(user, 'server', 'server-id'))
      .resolves.toBeUndefined();
  });

  it('rejects access to resources in another project', async () => {
    prismaMock.server.findUnique.mockResolvedValue({
      environment: { projectId: 'project-b' },
    });

    await expect(service.assertAccess(user, 'server', 'server-id'))
      .rejects.toThrow(ForbiddenException);
  });

  it('does not silently allow resources that do not exist', async () => {
    prismaMock.server.findUnique.mockResolvedValue(null);

    await expect(service.assertAccess(user, 'server', 'missing-server'))
      .rejects.toThrow(NotFoundException);
  });

  it('allows access to an environment in the user project', async () => {
    prismaMock.environment.findUnique.mockResolvedValue({
      projectId: 'project-a',
    });

    await expect(service.assertAccess(user, 'environment', 'environment-id'))
      .resolves.toBeUndefined();
  });

  it('rejects access to an environment in another project', async () => {
    prismaMock.environment.findUnique.mockResolvedValue({
      projectId: 'project-b',
    });

    await expect(service.assertAccess(user, 'environment', 'environment-id'))
      .rejects.toThrow(ForbiddenException);
  });

  it('rejects a missing environment', async () => {
    prismaMock.environment.findUnique.mockResolvedValue(null);

    await expect(service.assertAccess(user, 'environment', 'missing-environment'))
      .rejects.toThrow(NotFoundException);
  });

  it('rejects applications and incidents from another project', async () => {
    prismaMock.application.findUnique.mockResolvedValue({
      server: { environment: { projectId: 'project-b' } },
    });
    prismaMock.incident.findUnique.mockResolvedValue({
      server: { environment: { projectId: 'project-b' } },
    });

    await expect(service.assertAccess(user, 'application', 'application-id'))
      .rejects.toThrow(ForbiddenException);

    await expect(service.assertAccess(user, 'incident', 'incident-id'))
      .rejects.toThrow(ForbiddenException);
  });

  it('allows access to an alert rule in the user project', async () => {
    prismaMock.alertRule.findUnique.mockResolvedValue({
      server: { environment: { projectId: 'project-a' } },
    });

    await expect(service.assertAccess(user, 'alertRule', 'rule-id'))
      .resolves.toBeUndefined();
  });

  it('rejects access to an alert rule in another project', async () => {
    prismaMock.alertRule.findUnique.mockResolvedValue({
      server: { environment: { projectId: 'project-b' } },
    });

    await expect(service.assertAccess(user, 'alertRule', 'rule-id'))
      .rejects.toThrow(ForbiddenException);
  });

  it('rejects global alert rules for non-admin users', async () => {
    prismaMock.alertRule.findUnique.mockResolvedValue({ server: null });

    await expect(service.assertAccess(user, 'alertRule', 'global-rule-id'))
      .rejects.toThrow(ForbiddenException);
  });

  it('rejects a missing alert rule', async () => {
    prismaMock.alertRule.findUnique.mockResolvedValue(null);

    await expect(service.assertAccess(user, 'alertRule', 'missing-rule'))
      .rejects.toThrow(NotFoundException);
  });
});
