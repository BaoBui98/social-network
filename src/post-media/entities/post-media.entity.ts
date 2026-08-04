import { Entity, Column, ManyToOne, JoinColumn } from 'typeorm';
import { BaseEntity } from '@/common/base-entity.entity';
import { IPostMedia, PostMediaType } from '@/interface/post-media.interface';
import { Post } from '@/posts/entities/post.entity';

@Entity('post_media')
export class PostMedia extends BaseEntity implements IPostMedia {
  @Column({ type: 'uuid', nullable: false })
  post_id: string;

  @ManyToOne(() => Post)
  @JoinColumn({ name: 'post_id' })
  post: Post;

  @Column({ type: 'text', nullable: false })
  media_url: string;

  @Column({
    type: 'enum',
    enum: PostMediaType,
    default: PostMediaType.IMAGE,
  })
  media_type: PostMediaType;

  @Column({ type: 'int', default: 0 })
  position: number;
}
