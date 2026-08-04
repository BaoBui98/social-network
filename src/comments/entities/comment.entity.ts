import { Entity, Column, ManyToOne, JoinColumn } from 'typeorm';
import { BaseEntity } from '@/common/base-entity.entity';
import { IComment } from '@/interface/comment.interface';
import { Post } from '@/posts/entities/post.entity';
import { User } from '@/user/entities/user.entity';

@Entity('comments')
export class Comment extends BaseEntity implements IComment {
  @Column({ type: 'uuid', nullable: false })
  post_id: string;

  @ManyToOne(() => Post)
  @JoinColumn({ name: 'post_id' })
  post: Post;

  @Column({ type: 'uuid', nullable: false })
  user_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'uuid', nullable: true })
  parent_id?: string;

  @ManyToOne(() => Comment, { onDelete: 'CASCADE', nullable: true })
  @JoinColumn({ name: 'parent_id' })
  parent?: Comment;

  @Column({ type: 'text', nullable: false })
  content: string;
}
