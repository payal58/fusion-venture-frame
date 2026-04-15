import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

export function Markdown({ text, className }: { text: string; className?: string }) {
  return (
    <div className={className}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ node, ...props }) => (
            <a {...props} target="_blank" rel="noreferrer" className="font-semibold text-[#1E5F8E] hover:underline" />
          ),
          ul: ({ node, ...props }) => <ul {...props} className="list-disc pl-5" />,
          ol: ({ node, ...props }) => <ol {...props} className="list-decimal pl-5" />,
          code: ({ node, ...props }) => (
            <code {...props} className="rounded bg-slate-100 px-1 py-0.5 text-[0.95em]" />
          ),
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}

