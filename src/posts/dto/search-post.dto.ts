import { IsString, IsOptional } from 'class-validator';
import { BaseSearchDto } from '../../common/base-dto.dto';


export class SearchPostDto extends BaseSearchDto {
    @IsOptional()
    @IsString()
    user_id?: string;
}
