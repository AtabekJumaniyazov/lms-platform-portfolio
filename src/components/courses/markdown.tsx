import ReactMarkdown, { type Components } from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import "katex/dist/katex.min.css";
import { cn } from "@/lib/utils";

const components: Components = {
  // Tashqi havolalar yangi oynada; xavfli sxemalarni (javascript: va h.k.) react-markdown oʻzi olib tashlaydi
  // `node` (mdast) DOM elementiga oʻtmasligi kerak
  a: ({ node, ...props }) => {
    void node;
    return <a {...props} target="_blank" rel="noopener noreferrer nofollow" />;
  },
  img: ({ node, alt, ...props }) => {
    void node;
    // eslint-disable-next-line @next/next/no-img-element -- tashqi rasm, oʻlchami nomaʼlum
    return <img {...props} alt={alt ?? ""} loading="lazy" referrerPolicy="no-referrer" />;
  },
  table: ({ node, ...props }) => {
    void node;
    return (
      <div className="lms-prose-table">
        <table {...props} />
      </div>
    );
  },
};

/**
 * Dars matni (Markdown + GFM: jadval, roʻyxat, kod bloklari; $formula$ — KaTeX). Xom HTML koʻrsatilmaydi —
 * shuning uchun oʻqituvchi matni orqali skript joylab boʻlmaydi.
 */
export function Markdown({ children, className }: { children: string; className?: string }) {
  return (
    <div className={cn("lms-prose", className)}>
      <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]} components={components}>
        {children}
      </ReactMarkdown>
    </div>
  );
}
