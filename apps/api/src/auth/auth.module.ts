import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { GithubClient } from './github.client';
import { SessionStore } from './session.store';

@Module({
  controllers: [AuthController],
  providers: [AuthService, GithubClient, SessionStore],
  exports: [SessionStore],
})
export class AuthModule {}
