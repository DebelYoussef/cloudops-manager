import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from './audit.service';

describe('AuditService', () => {
  it('does not throw when the write fails', async () => {
    const create = jest.fn().mockRejectedValue(new Error('db down'));
    const service = new AuditService({
      auditLog: { create },
    } as unknown as PrismaService);

    await expect(
      service.log({ action: 'LOGIN_SUCCESS', entityType: 'User' }),
    ).resolves.toBeUndefined();
    expect(create).toHaveBeenCalled();
  });
});

describe('AuditService.findAll', () => {
  it('returns the newest entries first, paginated', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const count = jest.fn().mockResolvedValue(0);
    const service = new AuditService({
      auditLog: { findMany, count },
    } as unknown as PrismaService);

    await expect(service.findAll({ page: 2, limit: 5 })).resolves.toEqual({
      data: [],
      total: 0,
      page: 2,
      limit: 5,
      totalPages: 0,
    });
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: { createdAt: 'desc' },
        skip: 5,
        take: 5,
      }),
    );
  });
});

describe('AuditService date filter', () => {
  it('includes the whole "to" day', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const service = new AuditService({
      auditLog: { findMany, count: jest.fn().mockResolvedValue(0) },
    } as unknown as PrismaService);

    await service.findAll({ page: 1, limit: 10, to: '2026-12-26' });

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          createdAt: {
            gte: undefined,
            lte: new Date('2026-12-26T23:59:59.999Z'),
          },
        }) as object,
      }),
    );
  });
});
