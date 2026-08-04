import { Injectable, UnauthorizedException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DeepPartial, FindManyOptions, In } from 'typeorm';
import { UpdatePostDto } from './dto/update-post.dto';
import { Post } from './entities/post.entity';
import { BaseService, PaginationResult } from '@/common/base-service.service';
import { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';
import { SearchPostDto } from './dto/search-post.dto';
import { PostVisibility } from '@/interface/post.interface';
import { RedisService } from '@/common/redis-service.service';

@Injectable()
export class PostsService extends BaseService<Post> {
  constructor(
    @InjectRepository(Post)
    private postsRepository: Repository<Post>,
    private readonly redisService: RedisService,
  ) {
    super(postsRepository);
  }

  async create(createDto: DeepPartial<Post>): Promise<Post> {
    const post = await super.create(createDto);
    return post;
  }

  async findAll(
    searchDto: SearchPostDto,
    options?: FindManyOptions<Post>
  ): Promise<PaginationResult<Post>> {
    const defaultOrder = { created_at: 'DESC' } as const;
    const { page, limit, ...search } = searchDto;

    return super.findAll(searchDto, {
      ...options,
      where: search,
      order: { ...defaultOrder, ...(options?.order || {}) },
    });
  }

  async findPublicPost(
    searchDto: SearchPostDto,
    options?: FindManyOptions<Post>
  ): Promise<PaginationResult<Post>> {
    const defaultOrder = { created_at: 'DESC' } as const;
    return super.findAll(searchDto, {
      ...options,
      where: { visibility: PostVisibility.PUBLIC },
      order: { ...defaultOrder, ...(options?.order || {}) },
    });
  }

  async findPublicPostDetail(id: string): Promise<Post> {
    const cacheKey = `public_post:${id}`;
    const lockKey = `public_post_lock:${id}`;

    // 1. Try to get from cache first
    const cachedData = await this.redisService.get(cacheKey);
    if (cachedData === 'null') {
      throw new NotFoundException('Post not found');
    } else if (cachedData) {
      return JSON.parse(cachedData) as Post;
    }

    // 2. Cache miss, try to acquire lock (using redlock)
    let lock;
    try {
      // Thời gian sống của lock là 5 giây (5000ms)
      lock = await this.redisService.getRedlock().acquire([lockKey], 5000);
      
      // 3. Double check cache in case another thread just populated it
      const doubleCheck = await this.redisService.get(cacheKey);
      if (doubleCheck === 'null') {
        throw new Error('NOT_FOUND_CACHE');
      } else if (doubleCheck) {
        return JSON.parse(doubleCheck) as Post;
      }

      // 4. Query DB
      const post = await this.postsRepository.findOne({
        where: { id, visibility: PostVisibility.PUBLIC },
      });

      if (!post) {
        // Negative caching with 5s TTL
        await this.redisService.getClient().set(cacheKey, 'null', 'EX', 5);
        throw new Error('NOT_FOUND_DB');
      }

      // Cache the result (e.g. 1 hour)
      await this.redisService.getClient().set(cacheKey, JSON.stringify(post), 'EX', 3600);
      return post;

    } catch (err) {
      if (err.message === 'NOT_FOUND_CACHE' || err.message === 'NOT_FOUND_DB') {
        throw new NotFoundException('Post not found');
      }
      
      // Nếu không lấy được lock (LockError), throw error hoặc retry
      // Trong trường hợp này Redlock đã tự động retry (theo cấu hình 5 lần, mỗi lần 50ms)
      // Nếu vẫn fail thì văng lỗi, ta sẽ trả về lỗi cho user thay vì làm sập DB
      throw new ServiceUnavailableException('Server is busy, please try again later.'); 
    } finally {
      if (lock) {
        try {
          await lock.release();
        } catch (e) {
          // Ignore release errors
        }
      }
    }
  }

  async findPublicPostDetailV2(id: string): Promise<Post> {
    const post = await this.postsRepository.findOne({
      where: { id, visibility: PostVisibility.PUBLIC },
    });

    if (!post) {
      throw new NotFoundException('Post not found');
    }

    return post;
  }

  async update(id: string, updatePostDto: UpdatePostDto, userId?: string): Promise<Post> {
    if (!userId) {
      throw new UnauthorizedException('User ID is required');
    }
    const post = await this.findOneById(id);
    if (post.user_id !== userId) {
      throw new UnauthorizedException('You can only update your own posts');
    }

    const updatedPost = await super.update(id, updatePostDto as QueryDeepPartialEntity<Post>);

    return updatedPost;
  }

  async remove(id: string, userId?: string): Promise<void> {
    if (!userId) {
      throw new UnauthorizedException('User ID is required');
    }
    const post = await this.findOneById(id);
    if (post.user_id !== userId) {
      throw new UnauthorizedException('You can only delete your own posts');
    }

    await super.remove(id);
  }
}
