import { NotFoundException } from '@nestjs/common';
import { ServersService } from './servers.service';
import { AuditService } from '../../audit/audit.service';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateServerDto } from './dto/create-server.dto';
import { QueryServerDto } from './dto/query-server.dto';
import { ServerStatus } from '../../generated/prisma/enums';
import { Role } from '../../generated/prisma/enums';

describe('ServersService', () => {
  let service: ServersService;
  const adminScope = { id: 'admin-id', role: Role.ADMIN, projectIds: [] };
  const viewerScope = {
    id: 'viewer-id',
    role: Role.VIEWER,
    projectIds: ['project-id'],
  };

  const auditMock = { log: jest.fn() };

  const prismaMock = {
    environment: {
      findUnique: jest.fn(),
    },
    server: {
      create: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();

    service = new ServersService(
      prismaMock as unknown as PrismaService,
      auditMock as unknown as AuditService,
    );
  });

  describe('create', () => {
    it('should create a server when environment exists', async () => {
      prismaMock.environment.findUnique.mockResolvedValue({
        id: 'env-1',
      });

      prismaMock.server.create.mockResolvedValue({
        id: 'server-1',
        name: 'Test Server',
      });

      const dto = {
        name: 'Test Server',
        provider: 'AWS',
        region: 'eu-west',
        cpuCores: 4,
        ramGb: 8,
        storageGb: 100,
        ipAddress: '192.168.1.10',
        status: ServerStatus.ONLINE,
        environmentId: 'env-1',
      };

      const result = await service.create(dto, 'admin-id');

      expect(result).toEqual({
        id: 'server-1',
        name: 'Test Server',
      });

      expect(prismaMock.server.create).toHaveBeenCalled();
    });

    it('should throw NotFoundException if environment does not exist', async () => {
      prismaMock.environment.findUnique.mockResolvedValue(null);

      const dto = {
        environmentId: 'unknown',
      } as CreateServerDto;

      await expect(service.create(dto, 'admin-id')).rejects.toThrow(
        NotFoundException,
      );

      expect(prismaMock.server.create).not.toHaveBeenCalled();
    });
  });

  describe('findAll', () => {
    it('should return paginated servers', async () => {
      const servers = [
        { id: 'server-1', name: 'Server 1' },
        { id: 'server-2', name: 'Server 2' },
      ];

      prismaMock.server.findMany.mockResolvedValue(servers);
      prismaMock.server.count.mockResolvedValue(20);

      const query = {
        page: 2,
        limit: 5,
      } as QueryServerDto;

      const result = await service.findAll(query, adminScope);

      expect(result).toEqual({
        data: servers,
        total: 20,
        page: 2,
        limit: 5,
      });

      expect(prismaMock.server.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 5,
          take: 5,
        }),
      );
    });

    it('limits non-admin results to the user projects', async () => {
      prismaMock.server.findMany.mockResolvedValue([]);
      prismaMock.server.count.mockResolvedValue(0);

      await service.findAll({ page: 1, limit: 10 }, viewerScope);

      expect(prismaMock.server.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            environment: {
              is: { projectId: { in: ['project-id'] } },
            },
          },
        }),
      );
    });
  });

  describe('findOne', () => {
    it('should throw NotFoundException if server does not exist', async () => {
      prismaMock.server.findUnique.mockResolvedValue(null);

      await expect(service.findOne('unknown')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('omits nested applications when requested for a viewer', async () => {
      prismaMock.server.findUnique.mockResolvedValue({
        id: 'server-1',
        environment: { id: 'environment-1' },
      });

      await service.findOne('server-1', false);

      expect(prismaMock.server.findUnique).toHaveBeenCalledWith({
        where: { id: 'server-1' },
        include: { environment: true },
      });
    });
  });

  describe('update', () => {
    it('should update an existing server', async () => {
      const server = { id: 'server-1', name: 'Updated Server' };
      prismaMock.server.findUnique.mockResolvedValue({ id: 'server-1' });
      prismaMock.server.update.mockResolvedValue(server);

      await expect(
        service.update('server-1', { name: 'Updated Server' }, 'admin-id'),
      ).resolves.toEqual(server);
      expect(prismaMock.server.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'server-1' },
          data: { name: 'Updated Server' },
        }),
      );
    });
  });

  describe('remove', () => {
    it('should remove an existing server', async () => {
      const server = { id: 'server-1', name: 'Test Server' };
      prismaMock.server.findUnique.mockResolvedValue({ id: 'server-1' });
      prismaMock.server.delete.mockResolvedValue(server);

      await expect(service.remove('server-1', 'admin-id')).resolves.toEqual(
        server,
      );
      expect(auditMock.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'SERVER_DELETED',
          userId: 'admin-id',
        }),
      );
      expect(prismaMock.server.delete).toHaveBeenCalledWith({
        where: { id: 'server-1' },
      });
    });
  });
});
