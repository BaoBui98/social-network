import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { CreatePostLikeDto } from './dto/create-post-like.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PostLike } from './entities/post-like.entity';
import { RedisService } from '@/common/redis-service.service';
import { PostLikeAction, PostLikeMessage, RabbitMQQueue, RabbitmqService } from '@/common/rabbitmq-service.service';
import { Cron } from '@nestjs/schedule';
import { Post } from '@/posts/entities/post.entity';
import { Message } from 'amqplib';

// ─── Constants ────────────────────────────────────────────────────────────────

/** Flush batch khi đủ số lượng messages này */
const BATCH_SIZE = 100;

/** Flush batch sau tối đa N milli giây kể từ message đầu tiên trong batch */
const FLUSH_INTERVAL_MS = 5000;

/** TTL của Redis set `post_likes:{postId}` — 30 ngày (giây) */
const REDIS_LIKE_TTL_SECONDS = 2_592_000;

// ─── Internal Types ───────────────────────────────────────────────────────────

interface PendingBatchItem {
  data: PostLikeMessage;
  rawMsg: Message; // raw amqplib message, chưa được ack
}

// ─── Service ──────────────────────────────────────────────────────────────────

@Injectable()
export class PostLikesService implements OnModuleInit {
  private readonly logger = new Logger(PostLikesService.name);

  /** Buffer gom messages từ RabbitMQ, chưa ack */
  private pendingBatch: PendingBatchItem[] = [];

  /** Timer để tự động flush khi ít traffic (timeout-based trigger) */
  private flushTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly redisService: RedisService,
    private readonly rabbitmqService: RabbitmqService,
    @InjectRepository(PostLike)
    private readonly postLikeRepository: Repository<PostLike>,
    @InjectRepository(Post)
    private readonly postRepository: Repository<Post>,
  ) { }

  /**
   * Khởi động consumer RabbitMQ sau khi module sẵn sàng.
   * PostLikesService.onModuleInit() chạy sau RabbitmqService.onModuleInit()
   * vì NestJS resolve theo thứ tự dependency injection.
   */
  async onModuleInit() {
    await this.rabbitmqService.waitForInit();
    await this.startConsumer();
  }

  // ─── Public API ─────────────────────────────────────────────────────────────

  /**
   * Like một bài viết.
   *
   * Duplicate check strategy (2 layers):
   * 1. Redis SADD (atomic): nếu SADD trả về 0 → đã liked, reject ngay (O(1), 1 round trip)
   * 2. Fallback DB khi Redis down: check bảng post_likes trực tiếp.
   *    ⚠️ Trade-off chấp nhận được: trong cửa sổ ~5s khi batch chưa flush,
   *    DB check có thể miss → user nhận "liked" dù đã liked.
   *    DATA vẫn an toàn nhờ UNIQUE constraint + orIgnore ở tầng DB.
   *
   * Tại sao dùng SADD return value thay vì sismember + sadd?
   * - SADD là atomic check-and-set (1 round trip thay vì 2)
   * - Loại bỏ race condition giữa sismember và sadd
   */
  async create(createPostLikeDto: CreatePostLikeDto, userId: string) {
    const { post_id } = createPostLikeDto;
    const redisKey = `post_likes:${post_id}`;

    let isAlreadyLiked = false;

    try {
      // SADD trả về số phần tử ĐƯỢC THÊM MỚI:
      //   1 → user chưa like, vừa được thêm vào set ✅
      //   0 → user đã có trong set, tức đã liked ❌
      const addedCount = await this.redisService.sadd(redisKey, userId);
      isAlreadyLiked = addedCount === 0;

      if (!isAlreadyLiked) {
        // Refresh TTL mỗi lần có activity (sliding window 30 ngày)
        await this.redisService.expire(redisKey, REDIS_LIKE_TTL_SECONDS);
      }
    } catch (redisError) {
      // ── Redis down: fallback check trực tiếp vào DB ──────────────────────────
      // ⚠️ Limitation đã biết: nếu like đang nằm trong pending batch (chưa flush),
      // DB check sẽ miss → user có thể thấy "liked thành công" dù đã liked trước đó.
      // DATA integrity vẫn đảm bảo nhờ UNIQUE constraint + orIgnore.
      // Đây là trade-off được chấp nhận ở hầu hết hệ thống lớn.
      this.logger.warn(`⚠️ Redis unavailable khi like, fallback to DB check | Post: ${post_id} | User: ${userId}`);
      const existsInDb = await this.postLikeRepository.findOne({
        where: { post_id: post_id as string, user_id: userId },
        select: { id: true },
      });
      isAlreadyLiked = !!existsInDb;
    }

    if (isAlreadyLiked) {
      return { success: false, message: 'Bạn đã like bài viết này rồi' };
    }

    // Đưa vào RabbitMQ queue (durable + persistent)
    const message: PostLikeMessage = {
      post_id,
      user_id: userId,
      action: PostLikeAction.LIKE,
      timestamp: new Date().toISOString(),
    };
    await this.rabbitmqService.publish(RabbitMQQueue.POST_LIKES, message);

    return { success: true, message: 'Bạn đã like bài viết này' };
  }

  /**
   * Unlike một bài viết.
   *
   * Dùng SREM return value để kiểm tra (tương tự SADD):
   *   1 → member tồn tại và vừa bị xóa ✅
   *   0 → member không tồn tại, tức chưa liked ❌
   * Fallback DB khi Redis down — có cùng limitation về pending batch.
   */
  async unlike(postId: string, userId: string) {
    const redisKey = `post_likes:${postId}`;

    let wasLiked = false;

    try {
      // SREM trả về số phần tử thực sự bị xóa
      const removedCount = await this.redisService.srem(redisKey, userId);
      wasLiked = removedCount > 0;

      if (!wasLiked) {
        // Redis nói chưa liked → không cần check DB vì Redis vẫn đang sống
        return { success: false, message: 'Bạn chưa like bài viết này' };
      }
    } catch (redisError) {
      // ── Redis down: fallback check DB ────────────────────────────────────────
      this.logger.warn(`⚠️ Redis unavailable khi unlike, fallback to DB check | Post: ${postId} | User: ${userId}`);
      const existsInDb = await this.postLikeRepository.findOne({
        where: { post_id: postId, user_id: userId },
        select: { id: true },
      });
      wasLiked = !!existsInDb;

      if (!wasLiked) {
        return { success: false, message: 'Bạn chưa like bài viết này' };
      }
    }

    // Đưa UNLIKE message vào RabbitMQ queue
    const message: PostLikeMessage = {
      post_id: postId,
      user_id: userId,
      action: PostLikeAction.UNLIKE,
      timestamp: new Date().toISOString(),
    };
    await this.rabbitmqService.publish(RabbitMQQueue.POST_LIKES, message);

    return { success: true, message: 'Bạn đã bỏ like bài viết này' };
  }

  // ─── Consumer & Batch Logic ──────────────────────────────────────────────────

  /**
   * Khởi động consumer với manual ack.
   * Message CHỈ được ack sau khi DB transaction commit thành công.
   * Nếu server crash trước khi ack → RabbitMQ giữ lại và redeliver khi restart.
   */
  private async startConsumer() {
    await this.rabbitmqService.consumeWithManualAck(
      RabbitMQQueue.POST_LIKES,
      async (data: PostLikeMessage, rawMsg: Message) => {
        // Thêm vào batch buffer (chưa ack)
        this.pendingBatch.push({ data, rawMsg });

        this.logger.log(
          `📬 [Batch ${this.pendingBatch.length}/${BATCH_SIZE}] ${data.action} | User: ${data.user_id} | Post: ${data.post_id}`,
        );

        if (this.pendingBatch.length >= BATCH_SIZE) {
          // Đủ batch size → flush ngay
          this.cancelFlushTimer();
          await this.flushBatch();
        } else {
          // Chưa đủ → đặt timer để flush sau FLUSH_INTERVAL_MS nếu không có thêm message
          this.scheduleFlush();
        }
      },
    );
    this.logger.log('🚀 Post likes consumer đã sẵn sàng nhận messages từ RabbitMQ');
  }

  /**
   * Đặt timer tự động flush (chống trường hợp ít traffic không đủ BATCH_SIZE).
   * Chỉ đặt timer 1 lần — timer bị hủy nếu flush sớm do đủ batch.
   */
  private scheduleFlush() {
    if (this.flushTimer !== null) return; // timer đang chờ rồi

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

  /**
   * Core: flush toàn bộ pending batch vào DB trong 1 transaction.
   *
   * Đúng sau commit thành công:  → ack tất cả raw messages
   * Nếu transaction thất bại:    → nack tất cả → RabbitMQ redeliver
   */
  private async flushBatch() {
    if (this.pendingBatch.length === 0) return;

    // Snapshot batch và clear ngay để consumer tiếp tục nhận messages mới
    const batch = [...this.pendingBatch];
    this.pendingBatch = [];

    const rawMessages = batch.map((b) => b.rawMsg);

    this.logger.log(`🔄 Đang flush ${batch.length} messages vào DB...`);

    // Phân loại LIKE / UNLIKE
    const likesToInsert: { post_id: string; user_id: string }[] = [];
    const unlikesToDelete: { post_id: string; user_id: string }[] = [];
    const affectedPostIds = new Set<string>();

    for (const { data } of batch) {
      const postId = data.post_id as string;
      affectedPostIds.add(postId);

      if (data.action === PostLikeAction.LIKE) {
        likesToInsert.push({ post_id: postId, user_id: data.user_id });
      } else if (data.action === PostLikeAction.UNLIKE) {
        unlikesToDelete.push({ post_id: postId, user_id: data.user_id });
      }
    }

    try {
      await this.postRepository.manager.transaction(async (manager) => {
        // 1. Bulk insert LIKEs — bỏ qua nếu đã tồn tại (UNIQUE constraint)
        if (likesToInsert.length > 0) {
          await manager
            .createQueryBuilder()
            .insert()
            .into(PostLike)
            .values(likesToInsert)
            .orIgnore()
            .execute();
        }

        // 2. Bulk delete UNLIKEs — dùng raw query cho hiệu quả
        if (unlikesToDelete.length > 0) {
          const placeholders = unlikesToDelete
            .map((_, i) => `($${i * 2 + 1}::uuid, $${i * 2 + 2}::uuid)`)
            .join(', ');
          const params = unlikesToDelete.flatMap((u) => [u.post_id, u.user_id]);
          await manager.query(
            `DELETE FROM post_likes WHERE (post_id, user_id) IN (${placeholders})`,
            params,
          );
        }

        // 3. Cập nhật likes_count chính xác CHỈ cho các post bị ảnh hưởng trong batch này
        //    Dùng COUNT thực tế từ DB để luôn chính xác tuyệt đối
        if (affectedPostIds.size > 0) {
          const postIdArray = Array.from(affectedPostIds);
          await manager.query(
            `
            UPDATE posts
            SET likes_count = (
              SELECT COUNT(id)
              FROM post_likes
              WHERE post_likes.post_id = posts.id
            )
            WHERE id = ANY($1::uuid[])
            `,
            [postIdArray],
          );
        }
      });

      // ✅ DB commit thành công → ack tất cả messages trong batch
      for (const rawMsg of rawMessages) {
        this.rabbitmqService.ack(rawMsg);
      }
      this.logger.log(`✅ Flush thành công ${batch.length} messages | Posts cập nhật: ${affectedPostIds.size}`);
    } catch (error) {
      this.logger.error(`❌ Lỗi khi flush batch vào DB (sẽ nack để redeliver):`, error);

      // ❌ DB thất bại → nack toàn bộ → RabbitMQ sẽ redeliver
      for (const rawMsg of rawMessages) {
        this.rabbitmqService.nack(rawMsg, false, true);
      }
    }
  }

  // ─── Cronjob: Data Recovery ──────────────────────────────────────────────────

  /**
   * Chạy lúc 00:00 mỗi ngày — đồng bộ lại likes_count từ source of truth (DB).
   * Bù đắp cho bất kỳ sai lệch nào tích lũy trong ngày.
   *
   * Tối ưu: chỉ update posts có ít nhất 1 like (dùng EXISTS thay vì toàn bảng).
   */
  @Cron('0 0 * * *')
  async recoverLikesCount() {
    this.logger.log('🛡️ [Data Recovery] Bắt đầu đồng bộ likes_count lúc nửa đêm...');
    try {
      const result = await this.postRepository.query(`
        UPDATE posts
        SET likes_count = (
          SELECT COUNT(id)
          FROM post_likes
          WHERE post_likes.post_id = posts.id
        )
        WHERE EXISTS (
          SELECT 1 FROM post_likes WHERE post_likes.post_id = posts.id
        )
      `);
      this.logger.log(`✅ [Data Recovery] Đồng bộ hoàn tất — ${result[1] ?? 0} posts đã được cập nhật.`);
    } catch (error) {
      this.logger.error('❌ [Data Recovery] Lỗi khi đồng bộ likes_count:', error);
    }
  }
}
