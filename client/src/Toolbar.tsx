import type { Editor } from '@tiptap/react';
import { useEditorState } from '@tiptap/react';
import { Bold, Italic, List, ListOrdered, Quote, Redo2, Underline, Undo2, type LucideIcon } from 'lucide-react';

type Level = 1 | 2 | 3;

export function Toolbar({ editor }: { editor: Editor }) {
  const active = useEditorState({
    editor,
    selector: ({ editor }) => ({
      heading: ([1, 2, 3] as Level[]).find((level) => editor.isActive('heading', { level })) ?? 0,
      bold: editor.isActive('bold'),
      italic: editor.isActive('italic'),
      underline: editor.isActive('underline'),
      bullets: editor.isActive('bulletList'),
      numbers: editor.isActive('orderedList'),
      quote: editor.isActive('blockquote'),
      canUndo: editor.can().undo(),
      canRedo: editor.can().redo(),
    }),
  });
  const run = () => editor.chain().focus();

  const button = (label: string, Icon: LucideIcon, onClick: () => void, pressed?: boolean, disabled = false) => (
    <button
      className="icon-button"
      title={label}
      aria-label={label}
      aria-pressed={pressed}
      disabled={disabled}
      // Keep the text selection: a button that takes focus would drop it first.
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
    >
      <Icon size={18} />
    </button>
  );

  return (
    <div className="toolbar" role="toolbar" aria-label="Formatting">
      <select
        aria-label="Text style"
        value={active.heading}
        onChange={(event) => {
          const level = Number(event.target.value);
          if (level === 0) run().setParagraph().run();
          else
            run()
              .setHeading({ level: level as Level })
              .run();
        }}
      >
        <option value={0}>Normal text</option>
        <option value={1}>Heading 1</option>
        <option value={2}>Heading 2</option>
        <option value={3}>Heading 3</option>
      </select>
      <div>
        {button('Bold', Bold, () => run().toggleBold().run(), active.bold)}
        {button('Italic', Italic, () => run().toggleItalic().run(), active.italic)}
        {button('Underline', Underline, () => run().toggleUnderline().run(), active.underline)}
      </div>
      <div>
        {button('Bulleted list', List, () => run().toggleBulletList().run(), active.bullets)}
        {button('Numbered list', ListOrdered, () => run().toggleOrderedList().run(), active.numbers)}
        {button('Quote', Quote, () => run().toggleBlockquote().run(), active.quote)}
      </div>
      <div>
        {button('Undo', Undo2, () => run().undo().run(), undefined, !active.canUndo)}
        {button('Redo', Redo2, () => run().redo().run(), undefined, !active.canRedo)}
      </div>
    </div>
  );
}
