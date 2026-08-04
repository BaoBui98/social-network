import { IsString, IsEmail, IsNotEmpty, MinLength, MaxLength, IsOptional, IsBoolean, IsUrl } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateUserDto {
  @ApiProperty({ example: 'john_doe', description: 'The username of the user' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  username: string;

  @ApiProperty({ example: 'john@example.com', description: 'The email address of the user' })
  @IsEmail()
  @IsNotEmpty()
  @MaxLength(255)
  email: string;

  @ApiProperty({ example: 'password123', description: 'The password of the user', minLength: 6 })
  @IsString()
  @IsNotEmpty()
  @MinLength(6)
  @MaxLength(255)
  password: string;

  @ApiPropertyOptional({ example: 'John Doe', description: 'The full name of the user' })
  @IsString()
  @IsOptional()
  @MaxLength(100)
  full_name?: string;

  @ApiPropertyOptional({ example: 'Software Developer', description: 'Biography of the user' })
  @IsString()
  @IsOptional()
  bio?: string;

  @ApiPropertyOptional({ example: 'https://example.com/avatar.jpg', description: 'URL to the user avatar' })
  @IsUrl()
  @IsOptional()
  avatar_url?: string;

  @ApiPropertyOptional({ example: true, description: 'Is the user active?' })
  @IsBoolean()
  @IsOptional()
  is_active?: boolean;
}
