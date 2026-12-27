import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { buildPaginated, toSkipTake } from '../common/pagination/paginate';
import { PrismaService } from '../prisma/prisma.service';
import { QueryAuditLogDto } from './dto/query-audit-log.dto';

export interface AuditEntry {
  action: string;
  entityType: string;
  entityId?: string;
  userId?: string;
  details?: Prisma.InputJsonValue;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: QueryAuditLogDto) {
    const where: Prisma.AuditLogWhereInput = {
      action: query.action,
      entityType: query.entityType,
      userId: query.userId,
    };
    if (query.from || query.to) {
      // A date without a time in "to" includes that whole day (UTC).
      const to =
        query.to?.length === 10 ? `${query.to}T23:59:59.999Z` : query.to;
      where.createdAt = {
        gte: query.from ? new Date(query.from) : undefined,
        lte: to ? new Date(to) : undefined,
      };
    }
    const [data, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: { id: true, email: true, firstName: true, lastName: true },
          },
        },
        ...toSkipTake(query),
      }),
      this.prisma.auditLog.count({ where }),
    ]);
    return buildPaginated(data, total, query);
  }

  // Best effort: a logging failure must not break the user's action.
  async log(entry: AuditEntry): Promise<void> {
    try {
      await this.prisma.auditLog.create({ data: entry });
    } catch (error) {
      this.logger.error(`Could not record ${entry.action}`, String(error));
    }
  }
}
