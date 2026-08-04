import { BaseEntity } from '@/common/base-entity.entity';
import { IFollow } from '@/interface/follows.interface';
import { Column, Entity, Index, ManyToOne, JoinColumn } from 'typeorm';
import { User } from '@/user/entities/user.entity';

@Entity('follows')
@Index(['follower_id', 'following_id'], { unique: true })
export class Follow extends BaseEntity implements IFollow {
    @Column('uuid')
    follower_id: string;

    @ManyToOne(() => User, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'follower_id' })
    follower: User;

    @Column('uuid')
    following_id: string;

    @ManyToOne(() => User, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'following_id' })
    following: User;
}
