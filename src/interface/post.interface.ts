import { IBase } from "./base.interface";

export enum PostVisibility {
  PUBLIC = 'public',
  FRIENDS = 'friends',
  PRIVATE = 'private',
}

export interface IPost extends IBase {
  user_id: string;
  content: string;
  visibility: PostVisibility;
  likes_count: number;
  comments_count: number;
}
