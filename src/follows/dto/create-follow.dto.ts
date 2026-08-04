import { IsNotEmpty, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateFollowDto {
  @ApiProperty({ description: 'ID of the user to follow' })
  @IsString()
  @IsNotEmpty()
  following_id: string;
}
