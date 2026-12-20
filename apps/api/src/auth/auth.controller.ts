import { Body, Controller, Get, Post, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { AuthenticatedUser } from './auth.types';
import { AuthService } from './auth.service';
import { CurrentUser, Public } from './auth.decorators';
import { ACCESS_TOKEN_COOKIE } from './auth.constants';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

const cookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/api/v1',
});

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('register')
  @ApiOperation({ summary: 'Register a read-only viewer account' })
  async register(
    @Body() dto: RegisterDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.authService.register(dto);
    response.cookie(ACCESS_TOKEN_COOKIE, result.accessToken, cookieOptions());
    return result.user;
  }

  @Public()
  @Post('login')
  @ApiOperation({ summary: 'Sign in and receive an HTTP-only access cookie' })
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.authService.login(dto);
    response.cookie(ACCESS_TOKEN_COOKIE, result.accessToken, cookieOptions());
    return result.user;
  }

  @Get('me')
  @ApiOperation({ summary: 'Get the authenticated user profile' })
  me(@CurrentUser() user: AuthenticatedUser) {
    const { id, email, firstName, lastName, role } = user;
    return { id, email, firstName, lastName, role };
  }

  @Post('logout')
  @ApiOperation({ summary: 'Clear the access cookie' })
  logout(@Res({ passthrough: true }) response: Response) {
    response.clearCookie(ACCESS_TOKEN_COOKIE, cookieOptions());
    return { message: 'Signed out' };
  }
}
