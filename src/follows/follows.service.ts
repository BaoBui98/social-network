import { Injectable, Logger, OnModuleInit, BadRequestException, InternalServerErrorException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Follow } from './entities/follow.entity';
import { User } from '@/user/entities/user.entity';
import { RedisService } from '@/common/redis-service.service';
import { FollowAction, FollowMessage, RabbitMQQueue, RabbitmqService } from '@/common/rabbitmq-service.service';
import { Message } from 'amqplib';

const BATCH_SIZE = 200;
const FLUSH_INTERVAL_MS = 5000;
const CACHE_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

interface PendingBatchItem {
  data: FollowMessage;
  rawMsg: Message;
}

@Injectable()
export class FollowsService implements OnModuleInit {
  private readonly logger = new Logger(FollowsService.name);
  private pendingBatch: PendingBatchItem[] = [];
  private flushTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly redisService: RedisService,
    private readonly rabbitmqService: RabbitmqService,
    @InjectRepository(Follow)
    private readonly followRepository: Repository<Follow>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) { }

  async onModuleInit() {
    await this.rabbitmqService.waitForInit();
    await this.startConsumer();
  }

  // ─── LAZY LOADING LOGIC ──────────────────────────────────────────────────

  /**
   * Đảm bảo cache của user đã được load từ DB lên Redis.
   * Nếu chưa có cờ 'loaded', sẽ fetch từ DB và SADD toàn bộ vào Redis.
   */
  private async ensureCacheLoaded(userId: string) {
    const loadedFlag = `user:following:loaded:${userId}`;

    // Kiểm tra xem cờ loaded đã có chưa
    const isLoaded = await this.redisService.get(loadedFlag);
    if (isLoaded) {
      // Đã nạp cache rồi, gia hạn TTL thêm 7 ngày
      await this.redisService.expire(`user:following:${userId}`, CACHE_TTL_SECONDS);
      await this.redisService.expire(`user:followers:${userId}`, CACHE_TTL_SECONDS);
      await this.redisService.expire(loadedFlag, CACHE_TTL_SECONDS);
      return;
    }

    // Cache Miss hoặc Redis sập mất data -> Lazy Loading từ DB
    this.logger.log(`🔄 Lazy loading follow graph cho user: ${userId}`);

    const followings = await this.followRepository.find({
      where: { follower_id: userId },
      select: { following_id: true },
    });

    const followers = await this.followRepository.find({
      where: { following_id: userId },
      select: { follower_id: true },
    });

    const pipeline = this.redisService.getClient().pipeline();

    // SADD following
    if (followings.length > 0) {
      const followingIds = followings.map(f => f.following_id);
      pipeline.sadd(`user:following:${userId}`, ...followingIds);
    }

    // SADD followers
    if (followers.length > 0) {
      const followerIds = followers.map(f => f.follower_id);
      pipeline.sadd(`user:followers:${userId}`, ...followerIds);
    }

    // Bật cờ loaded và set TTL 7 ngày
    pipeline.set(loadedFlag, '1', 'EX', CACHE_TTL_SECONDS);
    pipeline.expire(`user:following:${userId}`, CACHE_TTL_SECONDS);
    pipeline.expire(`user:followers:${userId}`, CACHE_TTL_SECONDS);

    await pipeline.exec();
  }

  // ─── PUBLIC API ─────────────────────────────────────────────────────────

  async follow(followerId: string, followingId: string) {
    if (followerId === followingId) {
      throw new BadRequestException('You cannot follow yourself');
    }

    // 1. Đảm bảo cache đã được nạp (Lazy Load nếu cần)
    await this.ensureCacheLoaded(followerId);

    // 2. Cập nhật cache bằng Redis (Redis chạy đơn luồng nên SADD giải quyết triệt để Race Condition)
    const added = await this.redisService.sadd(`user:following:${followerId}`, followingId);
    const isAlreadyFollowing = added === 0;

    if (isAlreadyFollowing) {
      return { success: false, message: 'Bạn đã follow người này rồi' };
    }

    // Nếu chưa follow, đồng bộ ngược lại vào danh sách người theo dõi của idol
    await this.redisService.sadd(`user:followers:${followingId}`, followerId);

    // 2. Đẩy vào RabbitMQ
    try {
      const message: FollowMessage = {
        follower_id: followerId,
        following_id: followingId,
        action: FollowAction.FOLLOW,
        timestamp: new Date().toISOString(),
      };
      await this.rabbitmqService.publish(RabbitMQQueue.FOLLOWS, message);
    } catch (error) {
      // ROLLBACK: Xóa khỏi Redis nếu RabbitMQ chết
      await this.redisService.srem(`user:following:${followerId}`, followingId);
      await this.redisService.srem(`user:followers:${followingId}`, followerId);
      this.logger.error(`RabbitMQ Publish Failed: ${error.message}`);
      throw new InternalServerErrorException('Hệ thống đang bận, vui lòng thử lại sau.');
    }

    return { success: true, message: 'Follow thành công' };
  }

  async unfollow(followerId: string, followingId: string) {
    // 1. Đảm bảo cache đã được nạp
    await this.ensureCacheLoaded(followerId);

    // 2. Cập nhật cache
    const removed = await this.redisService.srem(`user:following:${followerId}`, followingId);
    const wasFollowing = removed > 0;

    if (!wasFollowing) {
      return { success: false, message: 'Bạn chưa follow người này' };
    }

    // Nếu đã follow thì đồng bộ xóa khỏi danh sách người theo dõi
    await this.redisService.srem(`user:followers:${followingId}`, followerId);

    try {
      const message: FollowMessage = {
        follower_id: followerId,
        following_id: followingId,
        action: FollowAction.UNFOLLOW,
        timestamp: new Date().toISOString(),
      };
      await this.rabbitmqService.publish(RabbitMQQueue.FOLLOWS, message);
    } catch (error) {
      // ROLLBACK: Thêm lại vào Redis nếu RabbitMQ chết
      await this.redisService.sadd(`user:following:${followerId}`, followingId);
      await this.redisService.sadd(`user:followers:${followingId}`, followerId);
      this.logger.error(`RabbitMQ Publish Failed: ${error.message}`);
      throw new InternalServerErrorException('Hệ thống đang bận, vui lòng thử lại sau.');
    }

    return { success: true, message: 'Unfollow thành công' };
  }

  async checkIsFollowing(followerId: string, followingId: string) {
    await this.ensureCacheLoaded(followerId);
    const isMember = await this.redisService.getClient().sismember(`user:following:${followerId}`, followingId);
    return isMember === 1;
  }

  async getFollowersCount(userId: string) {
    await this.ensureCacheLoaded(userId);
    return await this.redisService.getClient().scard(`user:followers:${userId}`);
  }

  async getFollowingCount(userId: string) {
    await this.ensureCacheLoaded(userId);
    return await this.redisService.getClient().scard(`user:following:${userId}`);
  }

  async getMutualFollowings(userIdA: string, userIdB: string) {
    await this.ensureCacheLoaded(userIdA);
    await this.ensureCacheLoaded(userIdB);
    return await this.redisService.getClient().sinter(`user:following:${userIdA}`, `user:following:${userIdB}`);
  }

  // ─── CONSUMER & BATCH LOGIC ─────────────────────────────────────────────

  private async startConsumer() {
    await this.rabbitmqService.consumeWithManualAck(
      RabbitMQQueue.FOLLOWS,
      async (data: FollowMessage, rawMsg: Message) => {
        this.pendingBatch.push({ data, rawMsg });
        if (this.pendingBatch.length >= BATCH_SIZE) {
          this.cancelFlushTimer();
          await this.flushBatch();
        } else {
          this.scheduleFlush();
        }
      },
    );
    this.logger.log('🚀 Follows consumer đã sẵn sàng nhận messages');
  }

  private scheduleFlush() {
    if (this.flushTimer !== null) return;
    this.flushTimer = setTimeout(async () => {
      this.flushTimer = null;
      if (this.pendingBatch.length > 0) {
        await this.flushBatch();
      }
    }, FLUSH_INTERVAL_MS);
  }

  private cancelFlushTimer() {
    if (this.flushTimer !== null) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
  }

  private async flushBatch() {
    if (this.pendingBatch.length === 0) return;

    const batch = [...this.pendingBatch];
    this.pendingBatch = [];
    const rawMessages = batch.map((b) => b.rawMsg);

    this.logger.log(`🔄 Đang flush ${batch.length} follow messages vào DB...`);

    const followsToInsert: { follower_id: string; following_id: string }[] = [];
    const unfollowsToDelete: { follower_id: string; following_id: string }[] = [];
    const affectedUsers = new Set<string>();

    for (const { data } of batch) {
      affectedUsers.add(data.follower_id);
      affectedUsers.add(data.following_id);

      if (data.action === FollowAction.FOLLOW) {
        followsToInsert.push({ follower_id: data.follower_id, following_id: data.following_id });
      } else if (data.action === FollowAction.UNFOLLOW) {
        unfollowsToDelete.push({ follower_id: data.follower_id, following_id: data.following_id });
      }
    }

    try {
      await this.followRepository.manager.transaction(async (manager) => {
        // Bulk Insert Follows
        if (followsToInsert.length > 0) {
          await manager
            .createQueryBuilder()
            .insert()
            .into(Follow)
            .values(followsToInsert)
            .orIgnore()
            .execute();
        }

        // Bulk Delete Unfollows
        if (unfollowsToDelete.length > 0) {
          const placeholders = unfollowsToDelete
            .map((_, i) => `($${i * 2 + 1}::uuid, $${i * 2 + 2}::uuid)`)
            .join(', ');
          const params = unfollowsToDelete.flatMap((u) => [u.follower_id, u.following_id]);
          await manager.query(
            `DELETE FROM follows WHERE (follower_id, following_id) IN (${placeholders})`,
            params,
          );
        }

        // Update counts in users table
        if (affectedUsers.size > 0) {
          const userIdArray = Array.from(affectedUsers);

          // Update followers_count (số người theo dõi họ)
          await manager.query(
            `
            UPDATE users
            SET followers_count = (
              SELECT COUNT(id) FROM follows WHERE follows.following_id = users.id
            )
            WHERE id = ANY($1::uuid[])
            `,
            [userIdArray],
          );

          // Update following_count (số người họ đang theo dõi)
          await manager.query(
            `
            UPDATE users
            SET following_count = (
              SELECT COUNT(id) FROM follows WHERE follows.follower_id = users.id
            )
            WHERE id = ANY($1::uuid[])
            `,
            [userIdArray],
          );
        }
      });

      // Ack toàn bộ
      for (const rawMsg of rawMessages) {
        this.rabbitmqService.ack(rawMsg);
      }
      this.logger.log(`✅ Flush thành công ${batch.length} follow messages`);
    } catch (error) {
      this.logger.error(`❌ Lỗi khi flush follow batch, sẽ nack:`, error);
      for (const rawMsg of rawMessages) {
        this.rabbitmqService.nack(rawMsg, false, true);
      }
    }
  }
}
