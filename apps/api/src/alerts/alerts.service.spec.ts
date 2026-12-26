import { Test } from '@nestjs/testing';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { Role } from '../generated/prisma/enums';
import { AlertsService } from './alerts.service';

describe('AlertsService', () => {
  let service: AlertsService;
  const auditMock = { log: jest.fn() };
  const prismaMock = {
    alertRule: {
      findMany: jest.fn(),
      count: jest.fn(),
    },
    incident: {
      findUnique: jest.fn(),
      update: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
    },
  };
  const viewerScope = {
    id: 'viewer-id',
    role: Role.VIEWER,
    projectIds: ['project-id'],
  };

  beforeEach(async () => {
    const mod = await Test.createTestingModule({
      providers: [
        AlertsService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: AuditService, useValue: auditMock },
      ],
    }).compile();
    service = mod.get(AlertsService);
    jest.clearAllMocks();
  });

  it('records who resolved an incident', async () => {
    prismaMock.incident.findUnique.mockResolvedValue({ id: 'incident-id' });
    prismaMock.incident.update.mockResolvedValue({ id: 'incident-id' });

    await service.resolve('incident-id', 'admin-id');

    expect(auditMock.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'INCIDENT_RESOLVED',
        userId: 'admin-id',
      }),
    );
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it("limits alert-rule listings to the caller's projects", async () => {
    prismaMock.alertRule.findMany.mockResolvedValue([]);
    prismaMock.alertRule.count.mockResolvedValue(0);

    await service.findRules({ page: 1, limit: 10 }, viewerScope);

    expect(prismaMock.alertRule.findMany).toHaveBeenCalledWith(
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

  it("limits incident listings to the caller's projects", async () => {
    prismaMock.incident.findMany.mockResolvedValue([]);
    prismaMock.incident.count.mockResolvedValue(0);

    await service.findIncidents({ page: 1, limit: 10 }, viewerScope);

    expect(prismaMock.incident.findMany).toHaveBeenCalledWith(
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
});
