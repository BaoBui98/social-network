import { Controller, Get, Query, Param } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PostsService } from './posts.service';
import { SearchPostDto } from './dto/search-post.dto';
import { Public } from '../auth/decorators/public.decorator';

@ApiTags('Public Posts')
@Public()
@Controller('public/posts')
export class PublicPostsController {
  constructor(private readonly postsService: PostsService) {}

  @Get()
  findPublicPosts(@Query() searchDto: SearchPostDto) {
    return this.postsService.findPublicPost(searchDto);
  }

  @Get('v2/:id')
  findPublicPostDetailV2(@Param('id') id: string) {
    return this.postsService.findPublicPostDetailV2(id);
  }

  @Get(':id')
  findPublicPostDetail(@Param('id') id: string) {
    return this.postsService.findPublicPostDetail(id);
  }
}
