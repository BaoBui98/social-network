import { IBase } from "./base.interface";

export interface IUser extends IBase {
  username: string;
  email: string;
  password?: string;
  full_name: string;
  bio: string;
  avatar_url: string;
  is_active: boolean;
  followers_count: number;
  following_count: number;
}
