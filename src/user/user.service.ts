import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, FindOneOptions, FindManyOptions, ILike } from 'typeorm';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { SearchUserDto } from './dto/search-user.dto';
import { User } from './entities/user.entity';
import { BcryptService } from '@/common/bcrypt-service.service';
import { BaseService, PaginationResult } from '@/common/base-service.service';
import { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';

@Injectable()
export class UserService extends BaseService<User> {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly bcryptService: BcryptService,
  ) {
    super(userRepository);
  }

  async create(createUserDto: CreateUserDto): Promise<User> {
    const existingUser = await this.userRepository.findOne({
      where: [{ username: createUserDto.username }, { email: createUserDto.email }],
    });

    if (existingUser) {
      throw new ConflictException('Username or email already exists');
    }

    const hashedPassword = await this.bcryptService.hash(createUserDto.password);

    const savedUser = await super.create({
      ...createUserDto,
      password: hashedPassword,
    });

    delete savedUser.password;
    return savedUser;
  }

  async findAll(
    searchUserDto: SearchUserDto,
    options?: FindManyOptions<User>
  ): Promise<PaginationResult<User>> {
    const { keyword } = searchUserDto;
    
    let mergedOptions: FindManyOptions<User> = {
      ...options,
      select: {
        id: true,
        username: true,
        email: true,
        full_name: true,
        bio: true,
        avatar_url: true,
        is_active: true,
        created_at: true,
        updated_at: true,
        ...(options?.select as Record<string, boolean> || {}),
      },
    };

    if (keyword) {
      mergedOptions.where = [
        { username: ILike(`%${keyword}%`) },
        { email: ILike(`%${keyword}%`) },
        { full_name: ILike(`%${keyword}%`) },
      ];
    }

    return super.findAll(searchUserDto, mergedOptions);
  }

  async findByEmail(email: string): Promise<User | null> {
    return this.userRepository.findOne({ where: { email } });
  }

  async findOneById(id: string, options?: FindOneOptions<User>): Promise<User> {
    return super.findOneById(id, {
      select: {
        id: true,
        username: true,
        email: true,
        full_name: true,
        bio: true,
        avatar_url: true,
        is_active: true,
        created_at: true,
        updated_at: true,
      },
      ...options,
    });
  }

  async update(id: string, updateUserDto: UpdateUserDto): Promise<User> {
    const user = await this.findOneById(id); // Ensure user exists

    if (updateUserDto.password) {
      updateUserDto.password = await this.bcryptService.hash(updateUserDto.password);
    }

    if (updateUserDto.username || updateUserDto.email) {
      const existingUser = await this.userRepository.findOne({
        where: [
          { username: updateUserDto.username || user.username },
          { email: updateUserDto.email || user.email },
        ],
      });
      if (existingUser && existingUser.id !== id) {
        throw new ConflictException('Username or email already exists');
      }
    }

    await super.update(id, updateUserDto as QueryDeepPartialEntity<User>);

    return this.findOneById(id);
  }

  async remove(id: string): Promise<void> {
    await super.remove(id);
  }
}
