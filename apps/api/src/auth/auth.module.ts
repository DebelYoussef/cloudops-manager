import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule, JwtSignOptions } from '@nestjs/jwt';
import { AuditModule } from '../audit/audit.module';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import { ProjectAccessGuard } from './project-access.guard';
import { ProjectAccessService } from './project-access.service';
import { RolesGuard } from './roles.guard';

@Module({
  imports: [
    ConfigModule,
    PrismaModule,
    AuditModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const secret = config.getOrThrow<string>('JWT_SECRET');
        if (secret.length < 32) {
          throw new Error('JWT_SECRET must be at least 32 characters long');
        }
        return {
          secret,
          signOptions: {
            expiresIn:
              config.get<JwtSignOptions['expiresIn']>('JWT_EXPIRES_IN') ?? '1h',
          },
        };
      },
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    JwtAuthGuard,
    RolesGuard,
    ProjectAccessGuard,
    ProjectAccessService,
  ],
  exports: [
    JwtModule,
    AuthService,
    JwtAuthGuard,
    RolesGuard,
    ProjectAccessGuard,
    ProjectAccessService,
  ],
})
export class AuthModule {}
