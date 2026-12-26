import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { ApplicationsService } from './applications.service';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { Role } from '../generated/prisma/enums';

describe('ApplicationsService', () => {
  let service: ApplicationsService;
  const adminScope = { id: 'admin-id', role: Role.ADMIN, projectIds: [] };
  const viewerScope = {
    id: 'viewer-id',
    role: Role.VIEWER,
    projectIds: ['project-id'],
  };

  const auditMock = { log: jest.fn() };

  const prismaMock = {
    server: {
      findUnique: jest.fn(),
    },
    application: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      count: jest.fn(),
    },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ApplicationsService,
        { provide: AuditService, useValue: auditMock },
        {
          provide: PrismaService,
          useValue: prismaMock,
        },
      ],
    }).compile();

    service = module.get<ApplicationsService>(ApplicationsService);
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should create an application if server exists', async () => {
    prismaMock.server.findUnique.mockResolvedValue({ id: 'server-id' });

    const application = {
      id: 'app-id',
      name: 'Nginx',
      version: '1.25',
      serverId: 'server-id',
    };

    prismaMock.application.create.mockResolvedValue(application);

    const result = await service.create(
      {
        name: 'Nginx',
        version: '1.25',
        serverId: 'server-id',
      },
      'admin-id',
    );

    expect(result).toEqual(application);
    expect(prismaMock.server.findUnique).toHaveBeenCalled();
  });

  it('should throw 404 if server does not exist', async () => {
    prismaMock.server.findUnique.mockResolvedValue(null);

    await expect(
      service.create(
        {
          name: 'Nginx',
          version: '1.25',
          serverId: 'server-id',
        },
        'admin-id',
      ),
    ).rejects.toThrow(NotFoundException);

    expect(prismaMock.application.create).not.toHaveBeenCalled();
  });

  it('should return paginated applications', async () => {
    prismaMock.application.findMany.mockResolvedValue([]);
    prismaMock.application.count.mockResolvedValue(0);

    const result = await service.findAll(
      {
        page: 1,
        limit: 10,
      },
      adminScope,
    );

    expect(result).toEqual({
      data: [],
      total: 0,
      page: 1,
      limit: 10,
    });
  });

  it("limits non-admin application listings to the caller's projects", async () => {
    prismaMock.application.findMany.mockResolvedValue([]);
    prismaMock.application.count.mockResolvedValue(0);

    await service.findAll({ page: 1, limit: 10 }, viewerScope);

    expect(prismaMock.application.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          server: {
            is: {
              environment: {
                is: { projectId: { in: ['project-id'] } },
              },
            },
          },
        },
      }),
    );
  });

  it('should throw 404 if application does not exist', async () => {
    prismaMock.application.findUnique.mockResolvedValue(null);

    await expect(service.findOne('unknown-id')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('should update an existing application', async () => {
    const application = {
      id: 'app-id',
      name: 'Nginx',
      version: '1.26',
      serverId: 'server-id',
    };
    prismaMock.application.findUnique.mockResolvedValue({
      id: 'app-id',
      name: 'Nginx',
      version: '1.25',
      serverId: 'server-id',
    });
    prismaMock.application.update.mockResolvedValue(application);

    await expect(
      service.update('app-id', { version: '1.26' }, 'admin-id'),
    ).resolves.toEqual(application);
    expect(prismaMock.application.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'app-id' },
        data: { version: '1.26' },
      }),
    );
  });

  it('should remove an existing application', async () => {
    prismaMock.application.findUnique.mockResolvedValue({
      id: 'app-id',
      name: 'Nginx',
      version: '1.25',
      serverId: 'server-id',
    });
    prismaMock.application.delete.mockResolvedValue({ id: 'app-id' });

    await expect(service.remove('app-id', 'admin-id')).resolves.toEqual({
      message: 'Application deleted successfully',
    });
    expect(auditMock.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'APPLICATION_DELETED',
        userId: 'admin-id',
      }),
    );
    expect(prismaMock.application.delete).toHaveBeenCalledWith({
      where: { id: 'app-id' },
    });
  });
});
