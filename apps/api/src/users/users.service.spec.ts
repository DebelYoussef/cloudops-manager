import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from './users.service';

describe('UsersService', () => {
  const prisma = { user: { findUnique: jest.fn(), update: jest.fn() } };
  const audit = { log: jest.fn() };
  const service = new UsersService(
    prisma as unknown as PrismaService,
    audit as unknown as AuditService,
  );

  beforeEach(() => jest.clearAllMocks());

  it('updates a user and records who did it', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'user-id' });
    prisma.user.update.mockResolvedValue({ id: 'user-id' });

    await service.update('user-id', { isActive: false }, 'admin-id');

    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'USER_UPDATED', userId: 'admin-id' }),
    );
  });

  it('stops admins deactivating themselves', async () => {
    await expect(
      service.update('admin-id', { isActive: false }, 'admin-id'),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('returns 404 for an unknown user', async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    await expect(service.findOne('missing')).rejects.toThrow(NotFoundException);
  });
});

describe('UsersService create and deactivate', () => {
  const prisma = {
    user: { create: jest.fn(), findUnique: jest.fn(), update: jest.fn() },
  };
  const audit = { log: jest.fn() };
  const service = new UsersService(
    prisma as unknown as PrismaService,
    audit as unknown as AuditService,
  );

  beforeEach(() => jest.clearAllMocks());

  it('creates a viewer with a hashed password', async () => {
    prisma.user.create.mockResolvedValue({ id: 'new-id' });

    await service.create(
      {
        firstName: 'Ada',
        lastName: 'Lovelace',
        email: 'ADA@example.com',
        password: 'a-secure-password',
      },
      'admin-id',
    );

    expect(prisma.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          email: 'ada@example.com',
          role: 'VIEWER',
        }) as object,
      }),
    );
    expect(JSON.stringify(prisma.user.create.mock.calls)).not.toContain(
      'a-secure-password',
    );
  });

  it('deactivates instead of deleting', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'user-id' });

    await service.deactivate('user-id', 'admin-id');

    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { role: undefined, isActive: false } }),
    );
  });
});
