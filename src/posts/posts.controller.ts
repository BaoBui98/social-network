import { Controller, Get, Post, Body, Patch, Param, Delete, Request, Query } from '@nestjs/common';
import { PostsService } from './posts.service';
import { CreatePostDto } from './dto/create-post.dto';
import { UpdatePostDto } from './dto/update-post.dto';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

import { SearchPostDto } from './dto/search-post.dto';
import { BaseSearchDto } from '@/common/base-dto.dto';

@ApiTags('Posts')
@ApiBearerAuth()
@Controller('posts')
export class PostsController {
  constructor(private readonly postsService: PostsService) { }

  @Post()
  create(@Request() req, @Body() createPostDto: CreatePostDto) {
    const userId = req.user.sub;
    return this.postsService.create({ ...createPostDto, user_id: userId });
  }

  @Get()
  findAll(@Request() req, @Query() searchDto: BaseSearchDto) {
    const userId = req.user.sub;
    return this.postsService.findAll({ ...searchDto, user_id: userId } as SearchPostDto);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.postsService.findOneById(id);
  }

  @Patch(':id')
  update(@Request() req, @Param('id') id: string, @Body() updatePostDto: UpdatePostDto) {
    const userId = req.user.sub;
    return this.postsService.update(id, updatePostDto, userId);
  }

  @Delete(':id')
  remove(@Request() req, @Param('id') id: string) {
    const userId = req.user.sub;
    return this.postsService.remove(id, userId);
  }
}
