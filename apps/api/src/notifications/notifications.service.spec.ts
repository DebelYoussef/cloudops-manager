import { Test, TestingModule } from '@nestjs/testing';
import { Incident } from '../generated/prisma/client';
import { NotificationsService } from './notifications.service';
import { PrismaService } from '../prisma/prisma.service';

describe('NotificationsService', () => {
  let service: NotificationsService;

  const mockPrismaService = {
    server: {
      findUnique: jest.fn(),
    },
    user: {
      findMany: jest.fn(),
    },
    notification: {
      createMany: jest.fn(),
      findMany: jest.fn(),
      updateMany: jest.fn(),
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationsService,
        {
          provide: PrismaService,
          useValue: mockPrismaService,
        },
      ],
    }).compile();

    service = module.get<NotificationsService>(NotificationsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('creates notifications for active admins and DevOps users', async () => {
    const incident: Incident = {
      id: 'incident-id',
      message: 'CPU usage is above the threshold',
      valueAtTrigger: 95,
      severity: 'HIGH',
      status: 'OPEN',
      openedAt: new Date('2026-01-01T00:00:00.000Z'),
      acknowledgedAt: null,
      resolvedAt: null,
      ruleId: 'rule-id',
      serverId: 'server-id',
      acknowledgedById: null,
    };
    mockPrismaService.user.findMany.mockResolvedValue([
      { id: 'admin-id' },
      { id: 'devops-id' },
    ]);
    mockPrismaService.server.findUnique.mockResolvedValue({
      environment: { projectId: 'project-id' },
    });

    await service.createForIncident(incident);

    expect(mockPrismaService.user.findMany).toHaveBeenCalledWith({
      where: {
        isActive: true,
        OR: [
          { role: 'ADMIN' },
          {
            role: 'DEVOPS',
            memberships: { some: { projectId: 'project-id' } },
          },
        ],
      },
      select: { id: true },
    });
    expect(mockPrismaService.notification.createMany).toHaveBeenCalledWith({
      data: [
        {
          userId: 'admin-id',
          incidentId: 'incident-id',
          title: 'Incident HIGH',
          message: 'CPU usage is above the threshold',
        },
        {
          userId: 'devops-id',
          incidentId: 'incident-id',
          title: 'Incident HIGH',
          message: 'CPU usage is above the threshold',
        },
      ],
    });
  });

  it('does not create notifications when there are no eligible users', async () => {
    const incident: Incident = {
      id: 'incident-id',
      message: 'CPU usage is above the threshold',
      valueAtTrigger: 95,
      severity: 'HIGH',
      status: 'OPEN',
      openedAt: new Date('2026-01-01T00:00:00.000Z'),
      acknowledgedAt: null,
      resolvedAt: null,
      ruleId: 'rule-id',
      serverId: 'server-id',
      acknowledgedById: null,
    };
    mockPrismaService.user.findMany.mockResolvedValue([]);
    mockPrismaService.server.findUnique.mockResolvedValue({
      environment: { projectId: 'project-id' },
    });

    await service.createForIncident(incident);

    expect(mockPrismaService.notification.createMany).not.toHaveBeenCalled();
  });

  it("lists and updates only the authenticated user's notifications", async () => {
    mockPrismaService.notification.findMany.mockResolvedValue([]);
    mockPrismaService.notification.updateMany.mockResolvedValue({ count: 1 });

    await service.findForUser('user-id');
    await service.markRead('user-id', 'notification-id');

    expect(mockPrismaService.notification.findMany).toHaveBeenCalledWith({
      where: { userId: 'user-id' },
      orderBy: { createdAt: 'desc' },
    });
    expect(mockPrismaService.notification.updateMany).toHaveBeenCalledWith({
      where: { id: 'notification-id', userId: 'user-id' },
      data: { isRead: true },
    });
  });
});
