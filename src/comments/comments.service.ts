import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { CreateCommentDto } from './dto/create-comment.dto';
import { UpdateCommentDto } from './dto/update-comment.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Comment } from './entities/comment.entity';
import { IsNull, Repository } from 'typeorm';

@Injectable()
export class CommentsService {
  constructor(
    @InjectRepository(Comment)
    private commentRepository: Repository<Comment>,
  ) { }

  async create(userId: string, createCommentDto: CreateCommentDto) {
    const comment = this.commentRepository.create({
      ...createCommentDto,
      user_id: userId,
    });
    return this.commentRepository.save(comment);
  }

  async findAllByPost(postId: string, limit = 10) {
    const queryBuilder = this.commentRepository
      .createQueryBuilder('comment')
      .leftJoin('comment.user', 'user')
      .leftJoin(
        'comments',
        'reply',
        'reply.parent_id = comment.id AND reply.post_id = :postId',
        { postId }
      )
      .select([
        'comment.id',
        'comment.content',
        'comment.created_at',
        'comment.updated_at',
        'comment.post_id',
        'comment.parent_id',
        'user.id',
        'user.username',
        'user.full_name',
        'user.avatar_url',
      ])
      .addSelect('COUNT(reply.id)', 'countReply')
      .where('comment.post_id = :postId', { postId })
      .andWhere('comment.parent_id IS NULL')
      .groupBy('comment.id')
      .addGroupBy('user.id')
      .orderBy('comment.created_at', 'ASC')
      .limit(limit);

    const rawAndEntities = await queryBuilder.getRawAndEntities();

    // Map lại dữ liệu vì COUNT trả về dạng raw string
    return rawAndEntities.entities.map((comment, index) => ({
      ...comment,
      countReply: parseInt(rawAndEntities.raw[index].countReply, 10) || 0,
    }));
  }

  async findCommentByParentId(parentId: string, limit = 10) {
    const queryBuilder = this.commentRepository
      .createQueryBuilder('comment')
      .leftJoin('comment.user', 'user')
      // Join chính bảng comments để đếm số lượng reply con cấp tiếp theo của comment này
      .leftJoin('comments', 'reply', 'reply.parent_id = comment.id')
      .select([
        'comment.id',
        'comment.content',
        'comment.created_at',
        'comment.updated_at',
        'comment.post_id',
        'comment.parent_id',
        'user.id',
        'user.username',
        'user.full_name',
        'user.avatar_url',
      ])
      .addSelect('COUNT(reply.id)', 'countReply') // Đếm số reply của từng comment con
      .where('comment.parent_id = :parentId', { parentId })
      .groupBy('comment.id')
      .addGroupBy('user.id')
      .orderBy('comment.created_at', 'ASC')
      .limit(limit);

    const rawAndEntities = await queryBuilder.getRawAndEntities();

    // Map lại dữ liệu để gán countReply vào từng entity
    return rawAndEntities.entities.map((comment, index) => {
      // Tìm đúng record trong raw data theo ID để tránh lệch index khi order/grouping
      const rawItem = rawAndEntities.raw.find(r => r.comment_id === comment.id);
      return {
        ...comment,
        countReply: parseInt(rawItem?.countReply || '0', 10),
      };
    });
  }

  async findOne(id: string) {
    const comment = await this.commentRepository.findOne({
      where: { id },
      relations: { user: true },
      select: {
        user: {
          id: true,
          username: true,
          full_name: true,
          avatar_url: true,
        },
      },
    });
    if (!comment) {
      throw new NotFoundException('Comment not found');
    }
    return comment;
  }

  async update(id: string, userId: string, updateCommentDto: UpdateCommentDto) {
    const comment = await this.findOne(id);
    if (comment.user_id !== userId) {
      throw new ForbiddenException('You can only update your own comment');
    }
    await this.commentRepository.update(id, updateCommentDto);
    return this.findOne(id);
  }

  async remove(id: string, userId: string) {
    const comment = await this.findOne(id);
    if (comment.user_id !== userId) {
      throw new ForbiddenException('You can only delete your own comment');
    }
    await this.commentRepository.delete(id);
    return { success: true, message: 'Comment deleted successfully' };
  }
}
