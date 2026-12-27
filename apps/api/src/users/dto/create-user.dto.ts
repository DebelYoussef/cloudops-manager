import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, ValidateIf } from 'class-validator';
import { RegisterDto } from '../../auth/dto/register.dto';
import { Role } from '../../generated/prisma/enums';

export class CreateUserDto extends RegisterDto {
  @ApiPropertyOptional({ enum: Role, default: Role.VIEWER })
  @ValidateIf((_, value) => value !== undefined)
  @IsEnum(Role)
  role?: Role;
}
