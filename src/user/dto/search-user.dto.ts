import { IsOptional, IsString } from 'class-validator';
import { BaseSearchDto } from '../../common/base-dto.dto';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class SearchUserDto extends BaseSearchDto {
  @ApiPropertyOptional({ description: 'Keyword to search for users', example: 'john' })
  @IsOptional()
  @IsString()
  keyword?: string;
}
