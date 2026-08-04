import { IBase } from './base.interface';

export interface IComment extends IBase {
  post_id: string;
  user_id: string;
  parent_id?: string;
  content: string;
}
