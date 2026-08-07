import { Controller, Get, Post, Body, Patch, Param, Delete, Request } from '@nestjs/common';
import { CommentsService } from './comments.service';
import { CreateCommentDto } from './dto/create-comment.dto';
import { UpdateCommentDto } from './dto/update-comment.dto';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

@ApiTags('Comments')
@ApiBearerAuth()
@Controller('comments')
export class CommentsController {
  constructor(private readonly commentsService: CommentsService) {}

  @Post()
  @ApiOperation({ summary: 'Tạo comment mới' })
  create(@Request() req, @Body() createCommentDto: CreateCommentDto) {
    const userId = req.user.sub;
    return this.commentsService.create(userId, createCommentDto);
  }

  @Get('post/:postId')
  @ApiOperation({ summary: 'Lấy tất cả comment của một bài viết' })
  findAllByPost(@Param('postId') postId: string) {
    return this.commentsService.findAllByPost(postId);
  }

  @Get('reply/:parentId')
  @ApiOperation({ summary: 'Lấy tất cả reply của một comment' })
  findCommentByParentId(@Param('parentId') parentId: string) {
    return this.commentsService.findCommentByParentId(parentId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Lấy chi tiết một comment' })
  findOne(@Param('id') id: string) {
    return this.commentsService.findOne(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Cập nhật comment' })
  update(@Request() req, @Param('id') id: string, @Body() updateCommentDto: UpdateCommentDto) {
    const userId = req.user.sub;
    return this.commentsService.update(id, userId, updateCommentDto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Xóa comment' })
  remove(@Request() req, @Param('id') id: string) {
    const userId = req.user.sub;
    return this.commentsService.remove(id, userId);
  }
}
