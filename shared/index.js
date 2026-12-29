import StarterKit from '@tiptap/starter-kit';

/**
 * The one definition of what a Draftroom document may contain.
 *
 * The browser uses it to run the editor and the server uses it to validate
 * saves and convert imported files, so the two can never disagree about which
 * formatting is allowed. Plain JS + .d.ts keeps this package free of a build step.
 */
export const editorExtensions = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
    // Adding an empty last line on open would count as an edit, and save a document nobody touched.
    trailingNode: false,
    link: { openOnClick: false, protocols: ['http', 'https', 'mailto'] },
  }),
];

export const IMPORT_EXTENSIONS = ['.txt', '.md', '.docx'];
export const MAX_IMPORT_BYTES = 2 * 1024 * 1024;
export const MAX_TITLE_LENGTH = 200;
