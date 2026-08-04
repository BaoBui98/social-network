import { IBase } from "./base.interface";

export enum PostMediaType {
  IMAGE = 'image',
  VIDEO = 'video',
}

export interface IPostMedia extends IBase {
  post_id: string;
  media_url: string;
  media_type: PostMediaType;
  position: number;
}
