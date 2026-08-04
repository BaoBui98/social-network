import { Entity, Column, ManyToOne, JoinColumn, Unique } from 'typeorm';
import { BaseEntity } from '@/common/base-entity.entity';
import { IPostLike } from '@/interface/post-likes.interface';
import { User } from '@/user/entities/user.entity';
import { Post } from '@/posts/entities/post.entity';

@Entity('post_likes')
@Unique(['user_id', 'post_id'])
export class PostLike extends BaseEntity implements IPostLike {
  @Column({ type: 'uuid', nullable: false })
  user_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'uuid', nullable: false })
  post_id: string;

  @ManyToOne(() => Post)
  @JoinColumn({ name: 'post_id' })
  post: Post;
}
