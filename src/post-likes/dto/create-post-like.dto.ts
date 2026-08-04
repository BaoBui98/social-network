import { IsNotEmpty, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreatePostLikeDto {
  @ApiProperty({ description: 'ID of the post to like' })
  @IsString()
  @IsNotEmpty()
  post_id: string;
}
