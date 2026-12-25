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
