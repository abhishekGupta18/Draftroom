import { getSchema, type JSONContent } from '@tiptap/core';
import { DOMParser, Node } from '@tiptap/pm/model';
import { editorExtensions } from '@draftroom/shared';
import { JSDOM } from 'jsdom';

const schema = getSchema(editorExtensions);

export const EMPTY_CONTENT: JSONContent = { type: 'doc', content: [{ type: 'paragraph' }] };

const SAFE_LINK = /^(https?:|mailto:)/i;

/**
 * Returns the content as the editor schema understands it, or throws.
 * Storing schema-checked JSON (never HTML) means a crafted request cannot
 * plant markup or a script link that later runs in a collaborator's browser.
 */
export function parseContent(json: unknown): JSONContent {
  const doc = Node.fromJSON(schema, json);
  doc.check();
  if (doc.type !== schema.topNodeType) throw new Error('Content must be a whole document');
  doc.descendants((node) => {
    for (const mark of node.marks) {
      if (mark.type.name === 'link' && !SAFE_LINK.test(String(mark.attrs.href))) throw new Error('Unsupported link');
    }
  });
  return doc.toJSON() as JSONContent;
}

/** Converts HTML from an imported file. Anything outside the editor schema is dropped. */
export function htmlToContent(html: string): JSONContent {
  // jsdom does not run scripts or load resources unless told to, so this is inert parsing.
  const { document } = new JSDOM(html).window;
  for (const link of document.querySelectorAll('a')) {
    if (!SAFE_LINK.test(link.getAttribute('href') ?? '')) link.replaceWith(...link.childNodes);
  }
  return DOMParser.fromSchema(schema).parse(document.body).toJSON() as JSONContent;
}
