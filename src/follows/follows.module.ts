import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FollowsService } from './follows.service';
import { FollowsController } from './follows.controller';
import { RedisService } from '@/common/redis-service.service';
import { RabbitmqService } from '@/common/rabbitmq-service.service';
import { Follow } from './entities/follow.entity';
import { User } from '@/user/entities/user.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Follow, User])],
  controllers: [FollowsController],
  providers: [FollowsService, RedisService, RabbitmqService],
})
export class FollowsModule {}
