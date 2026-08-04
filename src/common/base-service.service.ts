import { Repository, DeepPartial, FindOptionsWhere, FindManyOptions, FindOneOptions, ObjectLiteral } from 'typeorm';
import { NotFoundException } from '@nestjs/common';
import { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';

export interface PaginationResult<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export abstract class BaseService<T extends ObjectLiteral> {
  constructor(protected readonly repository: Repository<T>) {}

  async create(createDto: DeepPartial<T>): Promise<T> {
    const entity = this.repository.create(createDto);
    return await this.repository.save(entity);
  }

  async findAll<SearchDto extends { page?: number; limit?: number }>(
    searchDto: SearchDto,
    options?: FindManyOptions<T>
  ): Promise<PaginationResult<T>> {
    const page = searchDto?.page ? Number(searchDto.page) : 1;
    const limit = searchDto?.limit ? Number(searchDto.limit) : 10;
    const skip = (page - 1) * limit;

    const mergedOptions: FindManyOptions<T> = {
      ...options,
      skip,
      take: limit,
    };

    const [data, total] = await this.repository.findAndCount(mergedOptions);
    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async findOne(options: FindOneOptions<T>): Promise<T> {
    const entity = await this.repository.findOne(options);
    if (!entity) {
      throw new NotFoundException('Entity not found');
    }
    return entity;
  }

  async findOneById(id: string | number, options?: FindOneOptions<T>): Promise<T> {
    const entity = await this.repository.findOne({
      where: { id } as unknown as FindOptionsWhere<T>,
      ...options,
    });
    if (!entity) {
      throw new NotFoundException(`Entity with id ${id} not found`);
    }
    return entity;
  }

  async update(id: string | number, updateDto: QueryDeepPartialEntity<T>): Promise<T> {
    await this.repository.update(id, updateDto);
    return this.findOneById(id);
  }

  async remove(id: string | number): Promise<void> {
    const entity = await this.findOneById(id);
    await this.repository.remove(entity);
  }
}
