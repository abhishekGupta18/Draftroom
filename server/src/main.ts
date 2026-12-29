import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { configureApp, serveClient } from './configure-app.js';

const app = await NestFactory.create<NestExpressApplication>(AppModule);
configureApp(app);
serveClient(app);

const port = Number(process.env.PORT ?? 3000);
await app.listen(port, '0.0.0.0');
console.log(`Draftroom is running on http://localhost:${port}`);
