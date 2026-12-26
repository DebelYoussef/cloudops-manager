import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { buildPaginated, toSkipTake } from '../common/pagination/paginate';
import { Prisma } from '../generated/prisma/client';
import { Role } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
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
    const where: Prisma.UserWhereInput = contains
      ? {
          OR: [
            { email: contains },
            { firstName: contains },
            { lastName: contains },
          ],
        }
      : {};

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
