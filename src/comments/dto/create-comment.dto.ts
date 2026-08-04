import { IsNotEmpty, IsString, IsOptional } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateCommentDto {
  @ApiProperty({ description: 'ID of the post to comment on' })
  @IsString()
  @IsNotEmpty()
  post_id: string;

  @ApiPropertyOptional({ description: 'ID of the parent comment if it is a reply' })
  @IsString()
  @IsOptional()
  parent_id?: string;

  @ApiProperty({ description: 'The content of the comment' })
  @IsString()
  @IsNotEmpty()
  content: string;
}
