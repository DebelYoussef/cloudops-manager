import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class UpdateMemberDto {
  @ApiProperty({
    example: 'DEVOPS',
    description: 'Updated role within the project',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  role: string;
}
