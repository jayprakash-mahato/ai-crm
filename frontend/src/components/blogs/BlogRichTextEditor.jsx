import { useEffect, useRef } from "react";
import {
  Bold,
  Code2,
  Heading1,
  Heading2,
  Heading3,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Pilcrow,
  Quote,
  Redo2,
  Table2,
  Underline as UnderlineIcon,
  Undo2,
} from "lucide-react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import Placeholder from "@tiptap/extension-placeholder";
import { TableKit } from "@tiptap/extension-table/kit";
import { mergeAttributes } from "@tiptap/core";
import { Button } from "../ui";

const CaptionedImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      caption: {
        default: "",
        renderHTML: (attributes) =>
          attributes.caption ? { "data-caption": attributes.caption } : {},
      },
    };
  },
  parseHTML() {
    return [
      {
        tag: "figure[data-blog-image]",
        getAttrs: (element) => {
          const image = element.querySelector("img");
          if (!image) return false;
          return {
            src: image.getAttribute("src"),
            alt: image.getAttribute("alt"),
            title: image.getAttribute("title"),
            caption: element.querySelector("figcaption")?.textContent || "",
          };
        },
      },
      { tag: 'img[src]:not([src^="data:"])' },
    ];
  },
  renderHTML({ HTMLAttributes }) {
    const attributes = { ...HTMLAttributes };
    const caption = attributes["data-caption"];
    delete attributes["data-caption"];
    return [
      "figure",
      { "data-blog-image": "true", class: "blog-image-figure" },
      ["img", mergeAttributes(attributes)],
      ...(caption ? [["figcaption", {}, caption]] : []),
    ];
  },
});

const EDITOR_EXTENSIONS = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
    link: { openOnClick: false, autolink: true, linkOnPaste: true },
  }),
  CaptionedImage.configure({ allowBase64: false }),
  Placeholder.configure({ placeholder: "Start writing your post..." }),
  TableKit.configure({ table: { resizable: true } }),
];

function ToolbarButton({ editor, label, active = false, onClick, icon: Icon, disabled }) {
  return (
    <Button
      type="button"
      size="icon-sm"
      variant={active ? "subtle" : "ghost"}
      aria-label={label}
      aria-pressed={active}
      title={label}
      disabled={!editor || disabled}
      onClick={onClick}
    >
      <Icon className="h-4 w-4" />
    </Button>
  );
}

export function BlogRichTextEditor({ value, onChange, disabled = false }) {
  const onChangeRef = useRef(onChange);
  const editor = useEditor(
    {
      extensions: EDITOR_EXTENSIONS,
      content: value || "",
      editable: !disabled,
      immediatelyRender: false,
      editorProps: {
        attributes: {
          class: "blog-rich-editor focus:outline-none",
          "aria-label": "Blog post content",
        },
      },
      onUpdate: ({ editor: currentEditor }) => {
        onChangeRef.current(currentEditor.getHTML(), currentEditor.getText());
      },
    },
    [],
  );

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    if (editor && editor.getHTML() !== (value || "")) {
      editor.commands.setContent(value || "", { emitUpdate: false });
    }
  }, [editor, value]);

  useEffect(() => {
    editor?.setEditable(!disabled);
  }, [disabled, editor]);

  const addLink = () => {
    const currentHref = editor.getAttributes("link").href || "https://";
    const href = window.prompt("Enter a link URL", currentHref);
    if (href === null) return;
    if (!href.trim()) {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }
    if (!/^(https?:\/\/|mailto:)/i.test(href.trim())) {
      window.alert("Use an http, https, or mailto link.");
      return;
    }
    editor
      .chain()
      .focus()
      .extendMarkRange("link")
      .setLink({ href: href.trim() })
      .run();
  };

  const addImage = () => {
    const src = window.prompt("Enter an image URL (http or https)");
    if (!src) return;
    let url;
    try {
      url = new URL(src.trim());
    } catch {
      window.alert("Enter a valid image URL.");
      return;
    }
    if (!["http:", "https:"].includes(url.protocol)) {
      window.alert("Images must use http or https.");
      return;
    }
    const alt = window.prompt("Describe the image for accessibility") || "";
    const caption = window.prompt("Image caption (optional)") || "";
    editor.chain().focus().setImage({ src: url.href, alt, caption }).run();
  };

  if (!editor) {
    return <div className="min-h-72 animate-pulse rounded-xl bg-surface-muted" />;
  }

  const toolbar = [
    ["Paragraph", Pilcrow, () => editor.chain().focus().setParagraph().run(), false],
    ["Heading 1", Heading1, () => editor.chain().focus().toggleHeading({ level: 1 }).run(), editor.isActive("heading", { level: 1 })],
    ["Heading 2", Heading2, () => editor.chain().focus().toggleHeading({ level: 2 }).run(), editor.isActive("heading", { level: 2 })],
    ["Heading 3", Heading3, () => editor.chain().focus().toggleHeading({ level: 3 }).run(), editor.isActive("heading", { level: 3 })],
    ["Bold", Bold, () => editor.chain().focus().toggleBold().run(), editor.isActive("bold")],
    ["Italic", Italic, () => editor.chain().focus().toggleItalic().run(), editor.isActive("italic")],
    ["Underline", UnderlineIcon, () => editor.chain().focus().toggleUnderline().run(), editor.isActive("underline")],
    ["Bulleted list", List, () => editor.chain().focus().toggleBulletList().run(), editor.isActive("bulletList")],
    ["Numbered list", ListOrdered, () => editor.chain().focus().toggleOrderedList().run(), editor.isActive("orderedList")],
    ["Blockquote", Quote, () => editor.chain().focus().toggleBlockquote().run(), editor.isActive("blockquote")],
    ["Code block", Code2, () => editor.chain().focus().toggleCodeBlock().run(), editor.isActive("codeBlock")],
    ["Insert link", Link2, addLink, editor.isActive("link")],
    ["Insert image with caption", ImagePlus, addImage, false],
    ["Insert table", Table2, () => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(), editor.isActive("table")],
  ];

  return (
    <div className="overflow-hidden rounded-xl border border-line bg-surface">
      <div
        role="toolbar"
        aria-label="Rich text formatting"
        className="flex flex-wrap gap-1 border-b border-line bg-surface-muted/70 p-2"
      >
        {toolbar.map(([label, Icon, onClick, active]) => (
          <ToolbarButton
            key={label}
            editor={editor}
            label={label}
            icon={Icon}
            active={active}
            disabled={disabled}
            onClick={onClick}
          />
        ))}
        <span className="mx-1 my-1 hidden border-l border-line sm:block" />
        <ToolbarButton
          editor={editor}
          label="Undo"
          icon={Undo2}
          disabled={disabled || !editor.can().undo()}
          onClick={() => editor.chain().focus().undo().run()}
        />
        <ToolbarButton
          editor={editor}
          label="Redo"
          icon={Redo2}
          disabled={disabled || !editor.can().redo()}
          onClick={() => editor.chain().focus().redo().run()}
        />
      </div>
      <div className="blog-rich-content px-4 py-3 sm:px-6 sm:py-5">
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
