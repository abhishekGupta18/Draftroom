import { Controller, Get, Inject, Injectable, Module, OnApplicationShutdown } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth/auth.controller.js';
import { AuthGuard, Public } from './auth/auth.guard.js';
import { connect, Db } from './db/db.js';
import { migrate } from './db/schema.js';
import { seed } from './db/seed.js';
import { DocumentsController } from './documents/documents.controller.js';
import { DocumentsService } from './documents/documents.service.js';

function jwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret && process.env.NODE_ENV === 'production') throw new Error('JWT_SECRET is required in production.');
  return secret ?? 'local-development-only';
}

@Controller('health')
class HealthController {
  constructor(private readonly db: Db) {}

  @Public()
  @Get()
  async check() {
    await this.db.query('select 1');
    return { status: 'ok' };
  }
}

@Injectable()
class DbLifecycle implements OnApplicationShutdown {
  constructor(@Inject(Db) private readonly db: Db) {}

  onApplicationShutdown() {
    return this.db.close();
  }
}

@Module({
  imports: [
    JwtModule.registerAsync({
      useFactory: () => ({ secret: jwtSecret(), signOptions: { expiresIn: '7d' } }),
    }),
  ],
  controllers: [HealthController, AuthController, DocumentsController],
  providers: [
    {
      provide: Db,
      useFactory: async () => {
        const db = connect();
        await migrate(db);
        await seed(db);
        return db;
      },
    },
    DbLifecycle,
    DocumentsService,
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
})
export class AppModule {}
