import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { MAX_IMPORT_BYTES, MAX_TITLE_LENGTH } from '@draftroom/shared';
import { Transform } from 'class-transformer';
import { IsEmail, IsIn, IsInt, IsNotEmpty, IsObject, IsString, MaxLength, Min } from 'class-validator';
import { UserId } from '../auth/auth.guard.js';
import { DocumentsService, type ShareRole } from './documents.service.js';
import { importFile } from './import-file.js';

const Trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

class RenameDto {
  @Trim()
  @IsString()
  @IsNotEmpty({ message: 'Give the document a title.' })
  @MaxLength(MAX_TITLE_LENGTH, { message: `Keep the title under ${MAX_TITLE_LENGTH} characters.` })
  title: string;
}

class SaveContentDto {
  @IsObject()
  content: object;

  @IsInt()
  @Min(1)
  baseVersion: number;
}

class RestoreDto {
  @IsInt()
  @Min(1)
  baseVersion: number;
}

class ShareDto {
  @Trim()
  @IsEmail({}, { message: 'Enter a valid email address.' })
  email: string;

  @IsIn(['viewer', 'editor'], { message: 'Role must be viewer or editor.' })
  role: ShareRole;
}

@Controller('documents')
export class DocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  @Get()
  list(@UserId() userId: string) {
    return this.documents.list(userId);
  }

  @Post()
  create(@UserId() userId: string) {
    return this.documents.create(userId);
  }

  @Post('import')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_IMPORT_BYTES, files: 1 } }))
  async import(@UserId() userId: string, @UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('Choose a file to import.');
    // Multer reads names as latin1; browsers send UTF-8.
    const filename = Buffer.from(file.originalname, 'latin1').toString('utf8');
    const { title, content, warnings } = await importFile(filename, file.buffer);
    return { document: await this.documents.create(userId, title, content), warnings };
  }

  @Get(':id')
  get(@UserId() userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.documents.get(userId, id);
  }

  @Patch(':id')
  rename(@UserId() userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() { title }: RenameDto) {
    return this.documents.rename(userId, id, title);
  }

  @Put(':id/content')
  saveContent(@UserId() userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() body: SaveContentDto) {
    return this.documents.saveContent(userId, id, body.content, body.baseVersion);
  }

  @Get(':id/versions')
  listVersions(@UserId() userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.documents.listVersions(userId, id);
  }

  @Get(':id/versions/:version')
  getVersion(
    @UserId() userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('version', ParseIntPipe) version: number,
  ) {
    return this.documents.getVersion(userId, id, version);
  }

  @Post(':id/versions/:version/restore')
  restoreVersion(
    @UserId() userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('version', ParseIntPipe) version: number,
    @Body() { baseVersion }: RestoreDto,
  ) {
    return this.documents.restoreVersion(userId, id, version, baseVersion);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@UserId() userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.documents.remove(userId, id);
  }

  @Get(':id/shares')
  listShares(@UserId() userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.documents.listShares(userId, id);
  }

  @Post(':id/shares')
  share(@UserId() userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() { email, role }: ShareDto) {
    return this.documents.share(userId, id, email, role);
  }

  @Delete(':id/shares/:userId')
  @HttpCode(204)
  unshare(@UserId() userId: string, @Param('id', ParseUUIDPipe) id: string, @Param('userId') targetUserId: string) {
    return this.documents.unshare(userId, id, targetUserId);
  }
}
