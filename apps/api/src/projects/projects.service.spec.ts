import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { Role } from '../generated/prisma/enums';
import { ProjectsService } from './projects.service';

describe('ProjectsService', () => {
  let service: ProjectsService;
  const adminScope = { id: 'admin-id', role: Role.ADMIN, projectIds: [] };
  const viewerScope = { id: 'viewer-id', role: Role.VIEWER, projectIds: [] };

  const prismaMock = {
    project: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      count: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    projectMember: {
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    user: {
      findUnique: jest.fn(),
    },
    environment: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      delete: jest.fn(),
    },
  };

  const auditMock = { log: jest.fn() };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProjectsService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: AuditService, useValue: auditMock },
      ],
    }).compile();

    service = module.get<ProjectsService>(ProjectsService);
    jest.clearAllMocks();
  });

  it('creates a project', async () => {
    const project = { id: 'project-id', name: 'Platform Modernization' };
    prismaMock.project.create.mockResolvedValue(project);

    await expect(
      service.create({ name: 'Platform Modernization' }, 'admin-id'),
    ).resolves.toEqual(project);
    expect(prismaMock.project.create).toHaveBeenCalledWith({
      data: { name: 'Platform Modernization' },
    });
    expect(auditMock.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'PROJECT_CREATED',
        userId: 'admin-id',
      }),
    );
  });

  it('returns projects in the requested pagination shape', async () => {
    const projects = [{ id: 'project-id', name: 'Platform Modernization' }];
    prismaMock.project.findMany.mockResolvedValue(projects);
    prismaMock.project.count.mockResolvedValue(1);

    await expect(
      service.findAll({ page: 2, limit: 5 }, adminScope),
    ).resolves.toEqual({
      data: projects,
      total: 1,
      page: 2,
      limit: 5,
    });
    expect(prismaMock.project.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ skip: 5, take: 5 }),
    );
  });

  it("limits non-admin project listings to the caller's memberships", async () => {
    prismaMock.project.findMany.mockResolvedValue([]);
    prismaMock.project.count.mockResolvedValue(0);

    await service.findAll({ page: 1, limit: 10 }, viewerScope);

    expect(prismaMock.project.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { members: { some: { userId: 'viewer-id' } } },
      }),
    );
  });

  it('throws NotFoundException when the project does not exist', async () => {
    prismaMock.project.findUnique.mockResolvedValue(null);

    await expect(service.findOne('missing-project')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('updates an existing project', async () => {
    const project = { id: 'project-id', name: 'Updated project' };
    prismaMock.project.findUnique.mockResolvedValue({ id: 'project-id' });
    prismaMock.project.update.mockResolvedValue(project);

    await expect(
      service.update('project-id', { name: 'Updated project' }, 'admin-id'),
    ).resolves.toEqual(project);
    expect(prismaMock.project.update).toHaveBeenCalledWith({
      where: { id: 'project-id' },
      data: { name: 'Updated project' },
    });
  });

  it('removes an existing project', async () => {
    const project = { id: 'project-id', name: 'Project' };
    prismaMock.project.findUnique.mockResolvedValue({ id: 'project-id' });
    prismaMock.project.delete.mockResolvedValue(project);

    await expect(service.remove('project-id', 'admin-id')).resolves.toEqual(
      project,
    );
    expect(prismaMock.project.delete).toHaveBeenCalledWith({
      where: { id: 'project-id' },
    });
  });

  it('rejects adding a user who is already a project member', async () => {
    prismaMock.project.findUnique.mockResolvedValue({ id: 'project-id' });
    prismaMock.user.findUnique.mockResolvedValue({ id: 'user-id' });
    prismaMock.projectMember.findUnique.mockResolvedValue({
      id: 'membership-id',
    });

    await expect(
      service.addMember(
        'project-id',
        {
          userId: 'user-id',
          role: 'DEVOPS',
        },
        'admin-id',
      ),
    ).rejects.toThrow(ConflictException);
    expect(prismaMock.projectMember.create).not.toHaveBeenCalled();
  });
});
