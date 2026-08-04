import { Controller, Post, Delete, Get, Param, Request } from '@nestjs/common';
import { FollowsService } from './follows.service';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

@ApiTags('Follows')
@ApiBearerAuth()
@Controller('follows')
export class FollowsController {
  constructor(private readonly followsService: FollowsService) {}

  @Post(':followingId')
  @ApiOperation({ summary: 'Follow một người dùng' })
  follow(@Request() req, @Param('followingId') followingId: string) {
    const followerId = req.user.sub;
    return this.followsService.follow(followerId, followingId);
  }

  @Delete(':followingId')
  @ApiOperation({ summary: 'Unfollow một người dùng' })
  unfollow(@Request() req, @Param('followingId') followingId: string) {
    const followerId = req.user.sub;
    return this.followsService.unfollow(followerId, followingId);
  }

  @Get('check/:followingId')
  @ApiOperation({ summary: 'Kiểm tra xem mình có đang follow người này không' })
  checkIsFollowing(@Request() req, @Param('followingId') followingId: string) {
    const followerId = req.user.sub;
    return this.followsService.checkIsFollowing(followerId, followingId);
  }

  @Get('count/followers/:userId')
  @ApiOperation({ summary: 'Lấy tổng số người theo dõi của một user' })
  getFollowersCount(@Param('userId') userId: string) {
    return this.followsService.getFollowersCount(userId);
  }

  @Get('count/following/:userId')
  @ApiOperation({ summary: 'Lấy tổng số người mà user này đang theo dõi' })
  getFollowingCount(@Param('userId') userId: string) {
    return this.followsService.getFollowingCount(userId);
  }

  @Get('mutual/:userId')
  @ApiOperation({ summary: 'Lấy danh sách bạn chung (người mà cả 2 cùng follow)' })
  getMutualFollowings(@Request() req, @Param('userId') userId: string) {
    const myId = req.user.sub;
    return this.followsService.getMutualFollowings(myId, userId);
  }
}
