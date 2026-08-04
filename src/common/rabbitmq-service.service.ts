import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import * as amqp from 'amqplib';
import { rabbitmqConfig } from '../config/base.config';
import { RedisService } from './redis-service.service';

export enum RabbitMQQueue {
  POST_LIKES = 'post_likes_queue',
  FOLLOWS = 'follows_queue',
}

export enum PostLikeAction {
  LIKE = 'LIKE',
  UNLIKE = 'UNLIKE',
}

export interface PostLikeMessage {
  post_id: number | string;
  user_id: string;
  action: PostLikeAction;
  timestamp: string;
}

export enum FollowAction {
  FOLLOW = 'FOLLOW',
  UNFOLLOW = 'UNFOLLOW',
}

export interface FollowMessage {
  follower_id: string;
  following_id: string;
  action: FollowAction;
  timestamp: string;
}

@Injectable()
export class RabbitmqService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RabbitmqService.name);
  private connection: amqp.ChannelModel;
  private channel: amqp.Channel;
  private connectionPromise: Promise<void>;

  constructor(
    private readonly redisService: RedisService,
  ) { 
    // Khởi tạo kết nối ngay khi class được tạo ra (trước cả onModuleInit)
    this.connectionPromise = this.connectToRabbitMQ();
  }

  async onModuleInit() {
    await this.connectionPromise;
  }

  private async connectToRabbitMQ() {
    try {
      this.connection = await amqp.connect(rabbitmqConfig.url);
      this.channel = await this.connection.createChannel();
      this.logger.log('✅ Connected to RabbitMQ successfully');
    } catch (error) {
      this.logger.error('❌ Failed to connect to RabbitMQ', error);
      throw new Error('Không thể kết nối tới RabbitMQ, vui lòng kiểm tra xem RabbitMQ đã chạy chưa!');
    }
  }

  async waitForInit(): Promise<void> {
    if (this.connectionPromise) {
      await this.connectionPromise;
    }
  }

  async onModuleDestroy() {
    if (this.channel) await this.channel.close();
    if (this.connection) await this.connection.close();
  }

  /**
   * Publish một message vào queue chỉ định.
   */
  async publish(queueName: string, message: any): Promise<void> {
    if (!this.channel) {
      this.logger.error('RabbitMQ channel is not initialized');
      return;
    }
    await this.channel.assertQueue(queueName, { durable: true });
    this.channel.sendToQueue(
      queueName,
      Buffer.from(JSON.stringify(message)),
      { persistent: true }, // Đảm bảo message tồn tại qua restart của RabbitMQ
    );
  }


  /**
   * Consume với manual ack — consumer tự gọi ack()/nack() khi hoàn thành.
   * Dùng cho batch processing: giữ message trong RabbitMQ cho đến khi
   * transaction DB thành công, đảm bảo durability thực sự.
   * @param prefetch Số message tối đa RabbitMQ gửi trước khi chờ ack (nên >= BATCH_SIZE)
   */
  async consumeWithManualAck(
    queueName: string,
    callback: (message: any, rawMsg: amqp.Message) => Promise<void> | void,
    prefetch: number = 200,
  ): Promise<void> {
    if (!this.channel) {
      this.logger.error('RabbitMQ channel is not initialized');
      return;
    }

    await this.channel.assertQueue(queueName, { durable: true });

    // prefetch phải đủ lớn để buffering batch, nhưng không quá lớn để tránh OOM
    this.channel.prefetch(prefetch);

    this.channel.consume(queueName, async (msg) => {
      if (msg !== null) {
        try {
          const messageContent = JSON.parse(msg.content.toString());
          // Truyền cả raw message để consumer tự quyết định ack/nack
          await callback(messageContent, msg);
        } catch (error) {
          this.logger.error('Lỗi khi parse message (sẽ nack):', error);
          // Nếu parse lỗi → nack, không requeue (tránh poison message loop)
          this.channel.nack(msg, false, false);
        }
      }
    }, { noAck: false });
  }

  /**
   * Ack một message đã xử lý thành công.
   */
  ack(msg: amqp.Message): void {
    if (this.channel) {
      this.channel.ack(msg);
    }
  }

  /**
   * Nack một message — trả lại queue để retry.
   * @param msg Raw message từ amqplib
   * @param allUpTo Nếu true, nack tất cả messages có deliveryTag <= msg.fields.deliveryTag
   * @param requeue Nếu true, đẩy lại vào queue; false để discard
   */
  nack(msg: amqp.Message, allUpTo = false, requeue = true): void {
    if (this.channel) {
      this.channel.nack(msg, allUpTo, requeue);
    }
  }
}
