import { Controller, Post, Delete, Body, Param, Request } from '@nestjs/common';
import { PostLikesService } from './post-likes.service';
import { CreatePostLikeDto } from './dto/create-post-like.dto';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';

@ApiTags('Post Likes')
@ApiBearerAuth()
@Controller('post-likes')
export class PostLikesController {
  constructor(private readonly postLikesService: PostLikesService) { }

  @Post()
  @ApiOperation({ summary: 'Like một bài viết' })
  create(@Request() req, @Body() createPostLikeDto: CreatePostLikeDto) {
    const userId = req.user.sub;
    return this.postLikesService.create(createPostLikeDto, userId);
  }

  @Delete(':postId')
  @ApiOperation({ summary: 'Unlike một bài viết' })
  @ApiParam({ name: 'postId', description: 'ID của bài viết cần bỏ like', type: String })
  unlike(@Request() req, @Param('postId') postId: string) {
    const userId = req.user.sub;
    return this.postLikesService.unlike(postId, userId);
  }
}
