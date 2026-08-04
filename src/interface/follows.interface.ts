import { IBase } from './base.interface';

export interface IFollow extends IBase {
  follower_id: string;
  following_id: string;
}
