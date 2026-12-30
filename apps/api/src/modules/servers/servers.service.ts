import { Injectable, NotFoundException } from '@nestjs/common';

import { AuditService } from '../../audit/audit.service';
import { PrismaService } from '../../prisma/prisma.service';

import { Prisma } from '../../generated/prisma/client';
import { Role } from '../../generated/prisma/enums';
import { ProjectScopeUser } from '../../auth/auth.types';

import { CreateServerDto } from './dto/create-server.dto';
import { UpdateServerDto } from './dto/update-server.dto';
import { QueryServerDto } from './dto/query-server.dto';

@Injectable()
export class ServersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // Records the action only once the write has succeeded.
  private async audited<T extends { id: string }>(
    userId: string,
    action: string,
    entityType: string,
    write: PromiseLike<T>,
    details?: Prisma.InputJsonObject,
  ): Promise<T> {
    const result = await write;
    await this.audit.log({
      action,
      entityType,
      entityId: result.id,
      userId,
      details,
    });
    return result;
  }

  async create(dto: CreateServerDto, actorId: string) {
    const environment = await this.prisma.environment.findUnique({
      where: { id: dto.environmentId },
    });

    if (!environment) {
      throw new NotFoundException('Environment not found');
    }

    const data: Prisma.ServerUncheckedCreateInput = {
      name: dto.name,
      provider: dto.provider,
      region: dto.region,
      cpuCores: dto.cpuCores,
      ramGb: dto.ramGb,
      storageGb: dto.storageGb,
      ipAddress: dto.ipAddress,
      status: dto.status,
      environmentId: dto.environmentId,
    };

    return this.audited(
      actorId,
      'SERVER_CREATED',
      'Server',
      this.prisma.server.create({
        data,
        include: { environment: true },
      }),
      { name: dto.name, environmentId: dto.environmentId },
    );
  }

  async findAll(query: QueryServerDto, user: ProjectScopeUser) {
    const {
      page = 1,
      limit = 10,
      q,
      provider,
      region,
      status,
      environmentId,
    } = query;

    const where: Prisma.ServerWhereInput = {
      ...(q && {
        OR: [
          { name: { contains: q, mode: 'insensitive' } },
          { ipAddress: { contains: q, mode: 'insensitive' } },
        ],
      }),
      ...(provider && { provider }),
      ...(region && { region }),
      ...(status && { status }),
      ...(environmentId && { environmentId }),
      ...(user.role !== Role.ADMIN
        ? { environment: { is: { projectId: { in: user.projectIds } } } }
        : {}),
    };

    const [data, total] = await Promise.all([
      this.prisma.server.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        include: {
          environment: true,
        },
        orderBy: {
          createdAt: 'desc',
        },
      }),

      this.prisma.server.count({ where }),
    ]);

    return {
      data,
      total,
      page,
      limit,
    };
  }

  async findOne(id: string, includeApplications = true) {
    const server = await this.prisma.server.findUnique({
      where: { id },
      include: {
        environment: true,
        ...(includeApplications ? { applications: true } : {}),
      },
    });

    if (!server) {
      throw new NotFoundException('Server not found');
    }

    return server;
  }

  async update(id: string, dto: UpdateServerDto, actorId: string) {
    await this.findOne(id);

    if (dto.environmentId) {
      const environment = await this.prisma.environment.findUnique({
        where: { id: dto.environmentId },
      });

      if (!environment) {
        throw new NotFoundException('Environment not found');
      }
    }

    const data: Prisma.ServerUncheckedUpdateInput = {
      ...(dto.name !== undefined && { name: dto.name }),
      ...(dto.provider !== undefined && { provider: dto.provider }),
      ...(dto.region !== undefined && { region: dto.region }),
      ...(dto.cpuCores !== undefined && { cpuCores: dto.cpuCores }),
      ...(dto.ramGb !== undefined && { ramGb: dto.ramGb }),
      ...(dto.storageGb !== undefined && { storageGb: dto.storageGb }),
      ...(dto.ipAddress !== undefined && { ipAddress: dto.ipAddress }),
      ...(dto.status !== undefined && {
        status: dto.status,
      }),
      ...(dto.environmentId !== undefined && {
        environmentId: dto.environmentId,
      }),
    };

    return this.audited(
      actorId,
      'SERVER_UPDATED',
      'Server',
      this.prisma.server.update({
        where: { id },
        data,
        include: {
          environment: true,
        },
      }),
      { fields: Object.keys(dto) },
    );
  }

  async remove(id: string, actorId: string) {
    await this.findOne(id);

    return this.audited(
      actorId,
      'SERVER_DELETED',
      'Server',
      this.prisma.server.delete({
        where: { id },
      }),
    );
  }
}
