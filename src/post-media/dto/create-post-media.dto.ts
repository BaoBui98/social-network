import { IsEnum, IsNotEmpty, IsString, IsNumber } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { PostMediaType } from '@/interface/post-media.interface';

export class CreatePostMediaDto {
  @ApiProperty({ description: 'ID of the post' })
  @IsString()
  @IsNotEmpty()
  post_id: string;

  @ApiProperty({ description: 'URL of the media' })
  @IsString()
  @IsNotEmpty()
  media_url: string;

  @ApiProperty({ enum: PostMediaType, description: 'Type of the media' })
  @IsEnum(PostMediaType)
  @IsNotEmpty()
  media_type: PostMediaType;

  @ApiProperty({ description: 'Position of the media in the post' })
  @IsNumber()
  @IsNotEmpty()
  position: number;
}
