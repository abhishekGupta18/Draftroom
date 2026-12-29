import { UnprocessableEntityException, UnsupportedMediaTypeException } from '@nestjs/common';
import { extname } from 'node:path';
import type { JSONContent } from '@tiptap/core';
import { IMPORT_EXTENSIONS, MAX_TITLE_LENGTH } from '@draftroom/shared';
import mammoth from 'mammoth';
import { marked } from 'marked';
import { htmlToContent } from './content.js';

export interface ImportedFile {
  title: string;
  content: JSONContent;
  /** Things the reader should know did not survive the import. */
  warnings: string[];
}

export async function importFile(filename: string, bytes: Buffer): Promise<ImportedFile> {
  const extension = extname(filename).toLowerCase();
  if (!IMPORT_EXTENSIONS.includes(extension)) {
    throw new UnsupportedMediaTypeException(`Choose a ${listExtensions()} file. "${filename}" is not supported.`);
  }

  const html = await toHtml(extension, filename, bytes);
  const warnings: string[] = [];
  if (/<img\b/i.test(html)) warnings.push('Images were left out.');
  if (/<table\b/i.test(html)) warnings.push('Tables were turned into plain text.');

  const title = filename.slice(0, -extension.length).trim().slice(0, MAX_TITLE_LENGTH) || 'Imported document';
  return { title, content: htmlToContent(html), warnings };
}

async function toHtml(extension: string, filename: string, bytes: Buffer): Promise<string> {
  if (extension === '.docx') {
    try {
      // Word underline has no default mapping because on the web it reads as a link; here it is a feature.
      return (await mammoth.convertToHtml({ buffer: bytes }, { styleMap: ['u => u'] })).value;
    } catch {
      throw new UnprocessableEntityException(`"${filename}" could not be read as a Word document. Is it a real .docx?`);
    }
  }

  const text = decodeUtf8(filename, bytes);
  return extension === '.md' ? marked.parse(text, { async: false }) : plainTextToHtml(text);
}

function decodeUtf8(filename: string, bytes: Buffer) {
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    if (!text.includes('\0')) return text;
  } catch {
    // Not UTF-8: handled below together with binary files.
  }
  throw new UnprocessableEntityException(`"${filename}" is not a UTF-8 text file. Save it as UTF-8 and try again.`);
}

/** Blank lines separate paragraphs; single line breaks are kept. */
function plainTextToHtml(text: string) {
  const escaped = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return escaped
    .replace(/\r\n?/g, '\n')
    .split(/\n{2,}/)
    .filter((block) => block.trim())
    .map((block) => `<p>${block.trim().replace(/\n/g, '<br>')}</p>`)
    .join('');
}

export const listExtensions = () => `${IMPORT_EXTENSIONS.slice(0, -1).join(', ')} or ${IMPORT_EXTENSIONS.at(-1)}`;
