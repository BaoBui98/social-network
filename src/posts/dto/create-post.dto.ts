import { IsEnum, IsNotEmpty, IsString, IsOptional } from 'class-validator';
import { PostVisibility } from '@/interface/post.interface';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreatePostDto {
  @ApiProperty({ description: 'The content of the post', example: 'This is a new post' })
  @IsString()
  @IsNotEmpty()
  content: string;

  @ApiPropertyOptional({ enum: PostVisibility, description: 'Visibility of the post' })
  @IsEnum(PostVisibility)
  @IsOptional()
  visibility?: PostVisibility;
}
