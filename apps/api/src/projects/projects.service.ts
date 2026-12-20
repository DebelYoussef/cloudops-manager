import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { Role } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { ProjectScopeUser } from '../auth/auth.types';
import { AddMemberDto } from './dto/add-member.dto';
import { CreateEnvironmentDto } from './dto/create-environment.dto';
import { CreateProjectDto } from './dto/create-project.dto';
import { QueryProjectDto } from './dto/query-project.dto';
import { UpdateMemberDto } from './dto/update-member.dto';
import { UpdateProjectDto } from './dto/update-project.dto';

@Injectable()
export class ProjectsService {
  constructor(private readonly prisma: PrismaService) {}

  create(dto: CreateProjectDto) {
    return this.prisma.project.create({
      data: {
        name: dto.name,
        ...(dto.description !== undefined
          ? { description: dto.description }
          : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
      },
    });
  }

  async findAll(query: QueryProjectDto, user: ProjectScopeUser) {
    const { q, status, page, limit } = query;
    const where: Prisma.ProjectWhereInput = {
      ...(q ? { name: { contains: q, mode: 'insensitive' } } : {}),
      ...(status ? { status } : {}),
      ...(user.role !== Role.ADMIN
        ? { members: { some: { userId: user.id } } }
        : {}),
    };

    const [data, total] = await Promise.all([
      this.prisma.project.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.project.count({ where }),
    ]);

    return { data, total, page, limit };
  }

  async findOne(id: string) {
    const project = await this.prisma.project.findUnique({
      where: { id },
      include: {
        members: {
          include: {
            user: {
              select: {
                id: true,
                email: true,
                firstName: true,
                lastName: true,
                role: true,
                isActive: true,
                createdAt: true,
              },
            },
          },
        },
        environments: true,
      },
    });

    if (!project) {
      throw new NotFoundException(`Project with ID ${id} not found`);
    }

    return project;
  }

  async update(id: string, dto: UpdateProjectDto) {
    await this.ensureProjectExists(id);

    return this.prisma.project.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description }
          : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
      },
    });
  }

  async remove(id: string) {
    await this.ensureProjectExists(id);
    return this.prisma.project.delete({ where: { id } });
  }

  async addMember(projectId: string, dto: AddMemberDto) {
    await this.ensureProjectExists(projectId);

    const user = await this.prisma.user.findUnique({
      where: { id: dto.userId },
      select: { id: true },
    });
    if (!user) {
      throw new NotFoundException(`User with ID ${dto.userId} not found`);
    }

    const existing = await this.prisma.projectMember.findUnique({
      where: {
        userId_projectId: { userId: dto.userId, projectId },
      },
    });
    if (existing) {
      throw new ConflictException('User is already a member of this project');
    }

    try {
      return await this.prisma.projectMember.create({
        data: {
          userId: dto.userId,
          projectId,
          projectRole: dto.role,
        },
        include: {
          user: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true,
              role: true,
              isActive: true,
              createdAt: true,
            },
          },
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('User is already a member of this project');
      }
      throw error;
    }
  }

  async updateMember(projectId: string, userId: string, dto: UpdateMemberDto) {
    await this.ensureProjectExists(projectId);
    const member = await this.prisma.projectMember.findUnique({
      where: { userId_projectId: { userId, projectId } },
      select: { id: true },
    });
    if (!member) {
      throw new NotFoundException('Project member not found');
    }

    return this.prisma.projectMember.update({
      where: { id: member.id },
      data: { projectRole: dto.role },
    });
  }

  async removeMember(projectId: string, userId: string) {
    await this.ensureProjectExists(projectId);
    const member = await this.prisma.projectMember.findUnique({
      where: { userId_projectId: { userId, projectId } },
      select: { id: true },
    });
    if (!member) {
      throw new NotFoundException('Project member not found');
    }

    return this.prisma.projectMember.delete({ where: { id: member.id } });
  }

  async createEnvironment(projectId: string, dto: CreateEnvironmentDto) {
    await this.ensureProjectExists(projectId);
    const name = dto.name;
    const existing = await this.prisma.environment.findUnique({
      where: { projectId_name: { projectId, name } },
    });
    if (existing) {
      throw new ConflictException(
        'This environment already exists in the project',
      );
    }

    try {
      return await this.prisma.environment.create({
        data: { projectId, name },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'This environment already exists in the project',
        );
      }
      throw error;
    }
  }

  async findEnvironments(projectId: string) {
    await this.ensureProjectExists(projectId);
    return this.prisma.environment.findMany({
      where: { projectId },
    });
  }

  async removeEnvironment(environmentId: string) {
    const environment = await this.prisma.environment.findUnique({
      where: { id: environmentId },
      select: { id: true },
    });
    if (!environment) {
      throw new NotFoundException(
        `Environment with ID ${environmentId} not found`,
      );
    }

    return this.prisma.environment.delete({ where: { id: environmentId } });
  }

  private async ensureProjectExists(id: string) {
    const project = await this.prisma.project.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!project) {
      throw new NotFoundException(`Project with ID ${id} not found`);
    }
  }
}
