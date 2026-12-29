import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { ValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';

/** Shared by main.ts and the tests, so tests exercise the same pipeline that ships. */
export function configureApp(app: NestExpressApplication) {
  app.setGlobalPrefix('api');
  app.useBodyParser('json', { limit: '4mb' });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.enableShutdownHooks();
}

/** In production one process serves both the API and the built frontend, so there is no CORS to manage. */
export function serveClient(app: NestExpressApplication) {
  const clientDir = join(import.meta.dirname, '../../client/dist');
  if (!existsSync(clientDir)) return;
  app.useStaticAssets(clientDir);
  app.use((request: Request, response: Response, next: NextFunction) => {
    const isPage = request.method === 'GET' && !request.path.startsWith('/api') && request.accepts('html');
    if (isPage) response.sendFile(join(clientDir, 'index.html'));
    else next();
  });
}
