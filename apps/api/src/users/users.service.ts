import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { hash } from 'bcrypt';
import { AuditService } from '../audit/audit.service';
import { buildPaginated, toSkipTake } from '../common/pagination/paginate';
import { Prisma } from '../generated/prisma/client';
import { Role } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUserDto } from './dto/create-user.dto';
import { QueryUserDto } from './dto/query-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';

// passwordHash is deliberately left out.
const userSelect = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  role: true,
  isActive: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async findAll(query: QueryUserDto) {
    const contains = query.q
      ? { contains: query.q, mode: 'insensitive' as const }
      : undefined;
    const search: Prisma.UserWhereInput = contains
      ? {
          OR: [
            { email: contains },
            { firstName: contains },
            { lastName: contains },
          ],
        }
      : {};
    const where: Prisma.UserWhereInput = { ...search, role: query.role };

    const [data, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: userSelect,
        orderBy: { createdAt: 'desc' },
        ...toSkipTake(query),
      }),
      this.prisma.user.count({ where }),
    ]);
    return buildPaginated(data, total, query);
  }

  async findOne(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: userSelect,
    });
    if (!user) throw new NotFoundException(`User ${id} not found`);
    return user;
  }

  async create(dto: CreateUserDto, actorId: string) {
    // A duplicate email is turned into a 409 by the global exception filter.
    const user = await this.prisma.user.create({
      data: {
        email: dto.email.trim().toLowerCase(),
        firstName: dto.firstName.trim(),
        lastName: dto.lastName.trim(),
        passwordHash: await hash(dto.password, 12),
        role: dto.role ?? Role.VIEWER,
      },
      select: userSelect,
    });
    await this.audit.log({
      action: 'USER_CREATED',
      entityType: 'User',
      entityId: user.id,
      userId: actorId,
      details: { email: user.email, role: user.role },
    });
    return user;
  }

  // Keeps the account and its history; it can no longer sign in.
  deactivate(id: string, actorId: string) {
    return this.update(id, { isActive: false }, actorId);
  }

  async update(id: string, dto: UpdateUserDto, actorId: string) {
    if (dto.role === undefined && dto.isActive === undefined) {
      throw new BadRequestException('Provide role or isActive');
    }
    const demotes = dto.role !== undefined && dto.role !== Role.ADMIN;
    if (id === actorId && (demotes || dto.isActive === false)) {
      throw new BadRequestException(
        'You cannot demote or deactivate your own account',
      );
    }
    await this.findOne(id);

    const data = { role: dto.role, isActive: dto.isActive };
    const user = await this.prisma.user.update({
      where: { id },
      data,
      select: userSelect,
    });
    await this.audit.log({
      action: 'USER_UPDATED',
      entityType: 'User',
      entityId: id,
      userId: actorId,
      details: data,
    });
    return user;
  }
}
