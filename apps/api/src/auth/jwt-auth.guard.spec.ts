import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Role } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { JwtAuthGuard } from './jwt-auth.guard';

describe('JwtAuthGuard', () => {
  const handler = () => undefined;
  const controller = class {};
  const request = { headers: {} as Record<string, string>, user: undefined };
  const reflectorMock = { getAllAndOverride: jest.fn() };
  const jwtMock = { verifyAsync: jest.fn() };
  const prismaMock = { user: { findUnique: jest.fn() } };
  let guard: JwtAuthGuard;

  const context = () =>
    ({
      getHandler: () => handler,
      getClass: () => controller,
      switchToHttp: () => ({ getRequest: () => request }),
    }) as unknown as ExecutionContext;

  beforeEach(() => {
    jest.clearAllMocks();
    request.headers = {};
    request.user = undefined;
    reflectorMock.getAllAndOverride.mockReturnValue(false);
    guard = new JwtAuthGuard(
      reflectorMock as unknown as Reflector,
      jwtMock as unknown as JwtService,
      prismaMock as unknown as PrismaService,
    );
  });

  it('allows public routes without a token', async () => {
    reflectorMock.getAllAndOverride.mockReturnValue(true);

    await expect(guard.canActivate(context())).resolves.toBe(true);
    expect(jwtMock.verifyAsync).not.toHaveBeenCalled();
  });

  it('rejects protected requests without a token', async () => {
    await expect(guard.canActivate(context())).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('loads the active user and project memberships from a cookie token', async () => {
    request.headers.cookie = 'theme=dark; access_token=signed-token';
    jwtMock.verifyAsync.mockResolvedValue({ sub: 'user-id' });
    prismaMock.user.findUnique.mockResolvedValue({
      id: 'user-id',
      email: 'devops@example.com',
      firstName: 'Dev',
      lastName: 'Ops',
      role: Role.DEVOPS,
      isActive: true,
      memberships: [{ projectId: 'project-id' }],
    });

    await expect(guard.canActivate(context())).resolves.toBe(true);
    expect(request.user).toEqual({
      id: 'user-id',
      email: 'devops@example.com',
      firstName: 'Dev',
      lastName: 'Ops',
      role: Role.DEVOPS,
      projectIds: ['project-id'],
    });
  });

  it('rejects expired or invalid tokens', async () => {
    request.headers.authorization = 'Bearer invalid-token';
    jwtMock.verifyAsync.mockRejectedValue(new Error('expired'));

    await expect(guard.canActivate(context())).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('rejects inactive accounts even when the token is valid', async () => {
    request.headers.authorization = 'Bearer signed-token';
    jwtMock.verifyAsync.mockResolvedValue({ sub: 'user-id' });
    prismaMock.user.findUnique.mockResolvedValue(null);

    await expect(guard.canActivate(context())).rejects.toThrow(
      UnauthorizedException,
    );
  });
});
