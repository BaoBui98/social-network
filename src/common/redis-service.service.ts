import { Injectable, OnModuleDestroy, OnModuleInit, Logger } from '@nestjs/common';
import Redis from 'ioredis';
import Redlock from 'redlock';
import { redisConfig } from '../config/base.config';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly redisClient: Redis;
  private readonly redlock: Redlock;
  private readonly logger = new Logger(RedisService.name);

  constructor() {
    this.redisClient = new Redis({
      host: redisConfig.host,
      port: redisConfig.port,
    });
    this.redlock = new Redlock([this.redisClient], {
      driftFactor: 0.01,
      retryCount: 5,
      retryDelay: 50,
      retryJitter: 50,
    });
  }

  async onModuleInit() {
    try {
      // Tự động cấu hình Redis bật AOF (Append Only File) từ backend
      // Giúp dữ liệu không bị mất khi Redis crash
      await this.redisClient.config('SET', 'appendonly', 'yes');
      await this.redisClient.config('SET', 'appendfsync', 'everysec');

      // Bật thêm RDB snapshots dự phòng (Mỗi 5 phút nếu có ít nhất 1 thay đổi)
      await this.redisClient.config('SET', 'save', '300 1');

      this.logger.log('✅ Đã tự động cấu hình Redis Persistence (AOF & RDB) thành công!');
    } catch (error) {
      this.logger.error('❌ Không thể cấu hình Redis persistence (Có thể Redis server không cho phép CONFIG SET):', error.message);
    }
  }

  onModuleDestroy() {
    this.redisClient.disconnect();
  }

  /**
   * Trả về instance của Redis client để sử dụng các tính năng nâng cao như Pipeline.
   */
  getClient(): Redis {
    return this.redisClient;
  }

  /**
   * Trả về instance của Redlock để quản lý distributed locks.
   */
  getRedlock(): Redlock {
    return this.redlock;
  }

  /**
   * SADD: Thêm một hoặc nhiều phần tử vào tập hợp (Set).
   * @param key Khóa của Set
   * @param members Các phần tử cần thêm
   * @returns Số lượng phần tử đã được thêm thành công vào Set
   */
  async sadd(key: string, ...members: (string | number)[]): Promise<number> {
    if (members.length === 0) return 0;
    return this.redisClient.sadd(key, ...members);
  }

  /**
   * SREM: Xóa một hoặc nhiều phần tử khỏi tập hợp.
   * @param key Khóa của Set
   * @param members Các phần tử cần xóa
   * @returns Số lượng phần tử đã được xóa khỏi Set
   */
  async srem(key: string, ...members: (string | number)[]): Promise<number> {
    if (members.length === 0) return 0;
    return this.redisClient.srem(key, ...members);
  }

  /**
   * EXPIRE: Đặt thời gian hết hạn (TTL) cho một key tính bằng giây.
   * @param key Khóa cần đặt TTL
   * @param seconds Thời gian sống (giây)
   * @returns 1 nếu thành công, 0 nếu key không tồn tại
   */
  async expire(key: string, seconds: number): Promise<number> {
    return this.redisClient.expire(key, seconds);
  }

  async zadd(key: string, score: number, member: string): Promise<number> {
    return this.redisClient.zadd(key, score, member);
  }

  async zrem(key: string, member: string): Promise<number> {
    return this.redisClient.zrem(key, member);
  }

  async zrevrange(key: string, start: number, stop: number): Promise<string[]> {
    return this.redisClient.zrevrange(key, start, stop);
  }

  async zcard(key: string): Promise<number> {
    return this.redisClient.zcard(key);
  }

  async mget(keys: string[]): Promise<(string | null)[]> {
    if (keys.length === 0) return [];
    return this.redisClient.mget(keys);
  }

  async set(key: string, value: string): Promise<'OK'> {
    return this.redisClient.set(key, value);
  }

  async get(key: string): Promise<string | null> {
    return this.redisClient.get(key);
  }

  async del(key: string): Promise<number> {
    return this.redisClient.del(key);
  }
}
