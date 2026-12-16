import { Module } from '@nestjs/common';
import { MembershipsModule } from '../memberships/memberships.module';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

@Module({ imports: [MembershipsModule], controllers: [UsersController], providers: [UsersService] })
export class UsersModule {}
