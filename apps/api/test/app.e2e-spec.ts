import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    process.env.JWT_SECRET ??=
      'test-only-secret-that-is-long-enough-for-jwt-signing';
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  it('/ (GET)', () => {
    return request(app.getHttpServer())
      .get('/')
      .expect(200)
      .expect('CloudOps Manager API is running');
  });

  it('rejects unauthenticated access to project routes', () => {
    return request(app.getHttpServer()).get('/projects').expect(401);
  });

  afterEach(async () => {
    await app.close();
  });
});
