import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PostsService } from './posts.service';
import { PostsController } from './posts.controller';
import { PublicPostsController } from './public-posts.controller';
import { Post } from './entities/post.entity';
import { RedisService } from '@/common/redis-service.service';

@Module({
  imports: [TypeOrmModule.forFeature([Post])],
  controllers: [PostsController, PublicPostsController],
  providers: [PostsService, RedisService],
})
export class PostsModule {}
