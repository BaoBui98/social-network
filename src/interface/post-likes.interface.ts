import { IBase } from './base.interface';

export interface IPostLike extends IBase {
    user_id: string;
    post_id: string;
}
