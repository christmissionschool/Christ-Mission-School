import { useEffect, useRef } from 'react';
import {
  Bold,
  Film,
  Heading2,
  Heading3,
  Image as ImageIcon,
  Italic,
  Link2,
  List,
  ListOrdered,
  Quote,
} from 'lucide-react';

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  onPickMedia?: (insertHtml: (html: string) => void) => void;
}

export function RichTextEditor({ value, onChange, onPickMedia }: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (editorRef.current && editorRef.current.innerHTML !== value) {
      editorRef.current.innerHTML = value || '';
    }
  }, [value]);

  const exec = (cmd: string, arg?: string) => {
    editorRef.current?.focus();
    document.execCommand(cmd, false, arg);
    if (editorRef.current) onChange(editorRef.current.innerHTML);
  };

  const insertHtmlAtCursor = (html: string) => {
    editorRef.current?.focus();
    document.execCommand('insertHTML', false, html);
    if (editorRef.current) onChange(editorRef.current.innerHTML);
  };

  const handleLink = () => {
    const url = window.prompt('Enter hyperlink URL (https://...):', 'https://');
    if (url && /^https?:\/\//i.test(url)) {
      exec('createLink', url);
    }
  };

  const handleEmbedVideo = () => {
    const raw = window.prompt('Enter YouTube or Vimeo URL to embed:');
    if (!raw) return;
    const yt = raw.match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
    const vm = raw.match(/vimeo\.com\/(?:video\/)?(\d+)/);
    const embedUrl = yt
      ? `https://www.youtube.com/embed/${yt[1]}`
      : vm
        ? `https://player.vimeo.com/video/${vm[1]}`
        : null;
    if (!embedUrl) {
      window.alert('Please provide a valid YouTube or Vimeo link.');
      return;
    }
    insertHtmlAtCursor(
      `<div style="margin:12px 0;aspect-ratio:16/9;"><iframe src="${embedUrl}" style="width:100%;height:100%;border-radius:10px;border:0;" allowfullscreen></iframe></div><p></p>`
    );
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden focus-within:border-[#1E3A5F] focus-within:ring-2 focus-within:ring-[#1E3A5F]/15">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 bg-slate-50 px-2.5 py-2">
        {[
          { icon: Bold, label: 'Bold', action: () => exec('bold') },
          { icon: Italic, label: 'Italic', action: () => exec('italic') },
          { icon: Heading2, label: 'Heading 2', action: () => exec('formatBlock', '<h2>') },
          { icon: Heading3, label: 'Heading 3', action: () => exec('formatBlock', '<h3>') },
          { icon: List, label: 'Bullet List', action: () => exec('insertUnorderedList') },
          { icon: ListOrdered, label: 'Numbered List', action: () => exec('insertOrderedList') },
          { icon: Quote, label: 'Blockquote', action: () => exec('formatBlock', '<blockquote>') },
          { icon: Link2, label: 'Insert Link', action: handleLink },
        ].map((btn) => {
          const Icon = btn.icon;
          return (
            <button
              key={btn.label}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                btn.action();
              }}
              title={btn.label}
              className="rounded-lg p-1.5 text-slate-600 hover:bg-white hover:text-[#1E3A5F] hover:shadow-2xs transition"
            >
              <Icon className="h-4 w-4" />
            </button>
          );
        })}

        <div className="h-4 w-px bg-slate-300 mx-1" />

        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            if (onPickMedia) {
              onPickMedia(insertHtmlAtCursor);
            } else {
              const url = (window.prompt('Enter image URL (https://… or /uploads/…):') || '').trim();
              if (!url) return;
              if (!/^(https:\/\/|\/uploads\/|\/assets\/)[^"'<>\s]+$/i.test(url)) {
                window.alert('Please use a picture address that starts with https:// or /uploads/.');
                return;
              }
              insertHtmlAtCursor(`<img src="${url}" alt="Embedded media" /><p></p>`);
            }
          }}
          title="Embed image from Media Manager"
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-white hover:text-[#1E3A5F]"
        >
          <ImageIcon className="h-3.5 w-3.5" /> Image
        </button>

        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            handleEmbedVideo();
          }}
          title="Embed YouTube / Vimeo video"
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-white hover:text-[#1E3A5F]"
        >
          <Film className="h-3.5 w-3.5" /> Video
        </button>
      </div>

      {/* Editable Content Area */}
      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        onInput={() => {
          if (editorRef.current) onChange(editorRef.current.innerHTML);
        }}
        className="cms-prose min-h-[200px] max-h-[340px] overflow-y-auto px-4 py-3 text-sm focus:outline-none"
      />
    </div>
  );
}
