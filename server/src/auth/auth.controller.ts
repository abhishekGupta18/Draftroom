import { Body, Controller, Get, HttpCode, Post, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { IsString } from 'class-validator';
import { Db } from '../db/db.js';
import { Public, UserId } from './auth.guard.js';

export interface User {
  id: string;
  name: string;
  email: string;
  color: string;
}

class LoginDto {
  @IsString()
  userId: string;
}

/**
 * Demo sign-in: pick a seeded account, no password. The session itself is real:
 * a signed token that the API trusts instead of any user id sent by the browser.
 */
@Controller('auth')
export class AuthController {
  constructor(
    private readonly db: Db,
    private readonly jwt: JwtService,
  ) {}

  @Public()
  @Get('demo-users')
  demoUsers() {
    return this.db.query<User>('select id, name, email, color from users order by name');
  }

  @Public()
  @Post('login')
  @HttpCode(200)
  async login(@Body() { userId }: LoginDto) {
    const user = await this.findUser(userId);
    return { token: await this.jwt.signAsync({ sub: user.id }), user };
  }

  @Get('me')
  me(@UserId() userId: string) {
    return this.findUser(userId);
  }

  private async findUser(id: string) {
    const user = await this.db.one<User>('select id, name, email, color from users where id = $1', [id]);
    if (!user) throw new UnauthorizedException('That account does not exist.');
    return user;
  }
}
