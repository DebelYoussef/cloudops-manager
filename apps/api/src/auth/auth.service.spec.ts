import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { compare, hash } from 'bcrypt';
import { Role } from '../generated/prisma/enums';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';
import type { AuthUserResponse } from './auth.service';

interface CreateUserArgs {
  data: {
    email: string;
    firstName: string;
    lastName: string;
    passwordHash: string;
    role: Role;
  };
}

describe('AuthService', () => {
  const prismaMock = {
    user: {
      findUnique: jest.fn(),
      create: jest.fn<Promise<AuthUserResponse>, [CreateUserArgs]>(),
    },
  };
  const jwtMock = { signAsync: jest.fn() };
  const auditMock = { log: jest.fn() };
  let service: AuthService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new AuthService(
      prismaMock as unknown as PrismaService,
      jwtMock as unknown as JwtService,
      auditMock as unknown as AuditService,
    );
    jwtMock.signAsync.mockResolvedValue('signed-token');
  });

  it('hashes new passwords and registers accounts as viewers', async () => {
    prismaMock.user.findUnique.mockResolvedValue(null);
    prismaMock.user.create.mockImplementation(({ data }: CreateUserArgs) =>
      Promise.resolve<AuthUserResponse>({
        id: 'user-id',
        email: data.email,
        firstName: data.firstName,
        lastName: data.lastName,
        role: data.role,
      }),
    );

    await expect(
      service.register({
        firstName: ' Ada ',
        lastName: ' Lovelace ',
        email: 'ADA@example.com',
        password: 'a-secure-password',
      }),
    ).resolves.toEqual({
      user: {
        id: 'user-id',
        email: 'ada@example.com',
        firstName: 'Ada',
        lastName: 'Lovelace',
        role: Role.VIEWER,
      },
      accessToken: 'signed-token',
    });

    const createCall = prismaMock.user.create.mock.calls[0]?.[0];
    if (!createCall) throw new Error('User create was not called');
    expect(createCall.data.role).toBe(Role.VIEWER);
    expect(createCall.data.passwordHash).not.toBe('a-secure-password');
    await expect(
      compare('a-secure-password', createCall.data.passwordHash),
    ).resolves.toBe(true);
  });

  it('rejects duplicate registrations', async () => {
    prismaMock.user.findUnique.mockResolvedValue({ id: 'existing-id' });

    await expect(
      service.register({
        firstName: 'Ada',
        lastName: 'Lovelace',
        email: 'ada@example.com',
        password: 'a-secure-password',
      }),
    ).rejects.toThrow(ConflictException);
    expect(prismaMock.user.create).not.toHaveBeenCalled();
  });

  it('rejects invalid credentials and inactive accounts', async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      id: 'user-id',
      isActive: false,
      passwordHash: 'unused',
    });

    await expect(
      service.login({
        email: 'ada@example.com',
        password: 'a-secure-password',
      }),
    ).rejects.toThrow(UnauthorizedException);
    expect(auditMock.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'LOGIN_FAILED' }),
    );
  });

  it('issues a token for an active account with a valid password', async () => {
    const user = {
      id: 'user-id',
      email: 'ada@example.com',
      firstName: 'Ada',
      lastName: 'Lovelace',
      role: Role.DEVOPS,
      isActive: true,
      passwordHash: await hash('a-secure-password', 4),
    };
    prismaMock.user.findUnique.mockResolvedValue(user);

    await expect(
      service.login({
        email: 'ADA@example.com',
        password: 'a-secure-password',
      }),
    ).resolves.toEqual({
      user: {
        id: 'user-id',
        email: 'ada@example.com',
        firstName: 'Ada',
        lastName: 'Lovelace',
        role: Role.DEVOPS,
      },
      accessToken: 'signed-token',
    });
    expect(auditMock.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'LOGIN_SUCCESS', userId: 'user-id' }),
    );
  });
});
