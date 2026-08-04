import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PostLikesService } from './post-likes.service';
import { PostLikesController } from './post-likes.controller';
import { RedisService } from '@/common/redis-service.service';
import { RabbitmqService } from '@/common/rabbitmq-service.service';
import { Post } from '@/posts/entities/post.entity';
import { PostLike } from './entities/post-like.entity';
@Module({
  imports: [TypeOrmModule.forFeature([Post, PostLike])],
  controllers: [PostLikesController],
  providers: [PostLikesService, RedisService, RabbitmqService],
})
export class PostLikesModule {}
