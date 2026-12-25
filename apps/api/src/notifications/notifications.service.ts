import { Injectable, NotFoundException } from '@nestjs/common';
import { Incident } from '../generated/prisma/client';
import { Role } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  async createForIncident(incident: Incident) {
    const server = await this.prisma.server.findUnique({
      where: { id: incident.serverId },
      select: { environment: { select: { projectId: true } } },
    });
    if (!server) throw new NotFoundException('Incident server not found');

    const users = await this.prisma.user.findMany({
      where: {
        isActive: true,
        OR: [
          { role: Role.ADMIN },
          {
            role: Role.DEVOPS,
            memberships: {
              some: { projectId: server.environment.projectId },
            },
          },
        ],
      },
      select: { id: true },
    });
    if (!users.length) return;
    await this.prisma.notification.createMany({
      data: users.map((u) => ({
        userId: u.id,
        incidentId: incident.id,
        title: `Incident ${incident.severity}`,
        message: incident.message,
      })),
    });
  }

  findForUser(userId: string) {
    return this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async markRead(userId: string, notificationId: string) {
    const result = await this.prisma.notification.updateMany({
      where: { id: notificationId, userId },
      data: { isRead: true },
    });
    if (!result.count) throw new NotFoundException('Notification not found');
    return { id: notificationId, isRead: true };
  }
}
