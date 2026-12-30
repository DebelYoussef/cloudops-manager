import { randomUUID } from 'node:crypto';
import { hash } from 'bcrypt';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { ACCESS_TOKEN_COOKIE } from '../src/auth/auth.constants';
import { PrismaService } from '../src/prisma/prisma.service';

const TEST_PASSWORD = 'isolated-e2e-password';
const originalDatabaseUrl = process.env.DATABASE_URL;
const originalJwtSecret = process.env.JWT_SECRET;

function getCookiePair(setCookieHeader: unknown): string {
  const headers: unknown[] = Array.isArray(setCookieHeader)
    ? setCookieHeader
    : [setCookieHeader];
  const cookie = headers.find(
    (header): header is string =>
      typeof header === 'string' &&
      header.startsWith(`${ACCESS_TOKEN_COOKIE}=`),
  );
  if (!cookie) throw new Error('Login did not set the access cookie.');
  return cookie.split(';', 1)[0];
}

function useTestDatabase(): void {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    throw new Error(
      'Set TEST_DATABASE_URL to a dedicated, migrated PostgreSQL test database before running E2E tests.',
    );
  }

  let databaseName: string;
  try {
    databaseName = decodeURIComponent(new URL(url).pathname.slice(1));
  } catch {
    throw new Error('TEST_DATABASE_URL must be a valid PostgreSQL URL.');
  }
  if (!/(^|[-_])test($|[-_])/i.test(databaseName)) {
    throw new Error(
      'TEST_DATABASE_URL database name must contain "test" between separators.',
    );
  }
  if (process.env.DATABASE_URL === url) {
    throw new Error('TEST_DATABASE_URL must differ from DATABASE_URL.');
  }

  process.env.DATABASE_URL = url;
  process.env.JWT_SECRET = 'e2e-only-secret-long-enough-for-signing-tokens';
}

function restoreEnvironment(): void {
  if (originalDatabaseUrl === undefined) {
    delete process.env.DATABASE_URL;
  } else {
    process.env.DATABASE_URL = originalDatabaseUrl;
  }
  if (originalJwtSecret === undefined) {
    delete process.env.JWT_SECRET;
  } else {
    process.env.JWT_SECRET = originalJwtSecret;
  }
}

describe('CloudOps API (e2e)', () => {
  let app: INestApplication<App> | undefined;
  let prisma: PrismaService;
  let adminEmail: string;
  let devopsEmail: string;
  let viewerEmail: string;
  let ownedServerId: string;
  let otherServerId: string;

  beforeAll(async () => {
    useTestDatabase();
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    await app.init();
    prisma = app.get(PrismaService);

    const suffix = randomUUID();
    adminEmail = `admin-${suffix}@e2e.invalid`;
    devopsEmail = `devops-${suffix}@e2e.invalid`;
    viewerEmail = `viewer-${suffix}@e2e.invalid`;
    const passwordHash = await hash(TEST_PASSWORD, 4);
    const [, devops, viewer] = await Promise.all([
      prisma.user.create({
        data: {
          email: adminEmail,
          firstName: 'E2E',
          lastName: 'Admin',
          passwordHash,
          role: 'ADMIN',
        },
      }),
      prisma.user.create({
        data: {
          email: devopsEmail,
          firstName: 'E2E',
          lastName: 'DevOps',
          passwordHash,
          role: 'DEVOPS',
        },
      }),
      prisma.user.create({
        data: {
          email: viewerEmail,
          firstName: 'E2E',
          lastName: 'Viewer',
          passwordHash,
          role: 'VIEWER',
        },
      }),
    ]);

    const [ownedProject, otherProject] = await Promise.all([
      prisma.project.create({ data: { name: `E2E owned ${suffix}` } }),
      prisma.project.create({ data: { name: `E2E other ${suffix}` } }),
    ]);
    const [ownedEnvironment, otherEnvironment] = await Promise.all([
      prisma.environment.create({
        data: { name: 'DEV', projectId: ownedProject.id },
      }),
      prisma.environment.create({
        data: { name: 'DEV', projectId: otherProject.id },
      }),
    ]);
    const [ownedServer, otherServer] = await Promise.all([
      prisma.server.create({
        data: {
          name: 'E2E owned server',
          provider: 'E2E',
          region: 'test',
          cpuCores: 2,
          ramGb: 4,
          storageGb: 20,
          ipAddress: '127.0.0.1',
          environmentId: ownedEnvironment.id,
        },
      }),
      prisma.server.create({
        data: {
          name: 'E2E other server',
          provider: 'E2E',
          region: 'test',
          cpuCores: 2,
          ramGb: 4,
          storageGb: 20,
          ipAddress: '127.0.0.2',
          environmentId: otherEnvironment.id,
        },
      }),
    ]);
    ownedServerId = ownedServer.id;
    otherServerId = otherServer.id;

    await prisma.projectMember.createMany({
      data: [
        {
          userId: devops.id,
          projectId: ownedProject.id,
          projectRole: 'DEVOPS',
        },
        {
          userId: viewer.id,
          projectId: ownedProject.id,
          projectRole: 'VIEWER',
        },
      ],
    });
    await prisma.alertRule.create({
      data: {
        name: 'E2E CPU threshold',
        metricType: 'CPU',
        operator: '>',
        threshold: 80,
        severity: 'HIGH',
        serverId: ownedServerId,
      },
    });
    await prisma.application.create({
      data: {
        name: 'E2E application',
        version: '1.0.0',
        serverId: ownedServerId,
      },
    });
  });

  afterAll(async () => {
    if (app) await app.close();
    restoreEnvironment();
  });

  async function login(email: string): Promise<string> {
    const response = await request(app!.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email, password: TEST_PASSWORD })
      .expect(201);
    const cookiePair = getCookiePair(response.headers['set-cookie']);
    return cookiePair.slice(ACCESS_TOKEN_COOKIE.length + 1);
  }

  it('logs in and identifies the authenticated user', async () => {
    const response = await request(app!.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: adminEmail, password: TEST_PASSWORD })
      .expect(201);
    const cookiePair = getCookiePair(response.headers['set-cookie']);

    expect(response.headers['set-cookie']).toEqual(
      expect.arrayContaining([
        expect.stringMatching(
          `${ACCESS_TOKEN_COOKIE}=.+; Path=/api/v1; HttpOnly`,
        ),
      ]),
    );

    await request(app!.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', cookiePair)
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({ email: adminEmail, role: 'ADMIN' });
      });
  });

  it('enforces role permissions for metric submission', async () => {
    const viewerCookie = await login(viewerEmail);
    await request(app!.getHttpServer())
      .post('/api/v1/metrics')
      .set('Cookie', `${ACCESS_TOKEN_COOKIE}=${viewerCookie}`)
      .send({ serverId: ownedServerId, cpuUsage: 95, ramUsage: 40 })
      .expect(403);
  });

  it('denies access to a server in another project', async () => {
    const devopsCookie = await login(devopsEmail);
    await request(app!.getHttpServer())
      .get(`/api/v1/servers/${otherServerId}/metrics`)
      .set('Cookie', `${ACCESS_TOKEN_COOKIE}=${devopsCookie}`)
      .expect(403);
  });

  it('does not include applications in a viewer server detail response', async () => {
    const viewerCookie = await login(viewerEmail);
    await request(app!.getHttpServer())
      .get(`/api/v1/servers/${ownedServerId}`)
      .set('Cookie', `${ACCESS_TOKEN_COOKIE}=${viewerCookie}`)
      .expect(200)
      .expect(({ body }) => {
        expect(body).not.toHaveProperty('applications');
      });
  });

  it('evaluates a submitted metric and notifies eligible users', async () => {
    const devopsCookie = await login(devopsEmail);
    await request(app!.getHttpServer())
      .post('/api/v1/metrics')
      .set('Cookie', `${ACCESS_TOKEN_COOKIE}=${devopsCookie}`)
      .send({ serverId: ownedServerId, cpuUsage: 95, ramUsage: 40 })
      .expect(201);

    const incidents = await request(app!.getHttpServer())
      .get(`/api/v1/incidents?serverId=${ownedServerId}`)
      .set('Cookie', `${ACCESS_TOKEN_COOKIE}=${devopsCookie}`)
      .expect(200);
    const incidentList = incidents.body as {
      data: Array<{ id: string; serverId: string; status: string }>;
    };
    const incident = incidentList.data.find(
      (item: { serverId: string; status: string }) =>
        item.serverId === ownedServerId && item.status === 'OPEN',
    );
    if (!incident) throw new Error('Metric did not create an open incident.');

    const notifications = await request(app!.getHttpServer())
      .get('/api/v1/notifications')
      .set('Cookie', `${ACCESS_TOKEN_COOKIE}=${devopsCookie}`)
      .expect(200);
    const notificationList = notifications.body as Array<{
      incidentId: string | null;
    }>;
    expect(notificationList).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ incidentId: incident.id }),
      ]),
    );
  });
});
