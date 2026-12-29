import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'

const COMPONENTS: Components = {
  h1: ({ children }) => <h2 className="mt-8 mb-3 text-2xl font-bold tracking-tight first:mt-0">{children}</h2>,
  h2: ({ children }) => <h3 className="mt-7 mb-2 text-xl font-bold tracking-tight first:mt-0">{children}</h3>,
  h3: ({ children }) => <h4 className="mt-6 mb-1.5 text-base font-semibold first:mt-0">{children}</h4>,
  h4: ({ children }) => <h5 className="mt-5 mb-1 text-base font-semibold text-muted first:mt-0">{children}</h5>,
  p:  ({ children }) => <p className="mb-4 last:mb-0">{children}</p>,
  ul: ({ children }) => <ul className="mb-4 list-disc space-y-1.5 pl-5 marker:text-brand">{children}</ul>,
  ol: ({ children }) => <ol className="mb-4 list-decimal space-y-1.5 pl-5 marker:text-muted">{children}</ol>,
  a:  ({ children, href }) => (
    <a href={href} target="_blank" rel="noreferrer noopener" className="break-words text-brand underline underline-offset-2">{children}</a>
  ),
  hr: () => <hr className="my-7 border-line" />,
  blockquote: ({ children }) => <blockquote className="mb-4 border-l-2 border-brand pl-4 text-muted">{children}</blockquote>,
  table: ({ children }) => (
    <div className="mb-5 overflow-x-auto"><table className="w-full border-collapse text-sm">{children}</table></div>
  ),
  th: ({ children }) => <th className="border-b-2 border-line px-3 py-2 text-left font-semibold first:pl-0">{children}</th>,
  td: ({ children }) => <td className="border-b border-line px-3 py-2 align-top first:pl-0">{children}</td>,
  code: ({ children }) => <code className="rounded bg-surface px-1.5 py-0.5 font-mono text-[0.88em]">{children}</code>,
  pre:  ({ children }) => <pre className="mb-4 overflow-x-auto rounded-lg bg-surface p-4 text-sm [&_code]:p-0">{children}</pre>,
}

export function Markdown({ children }: { children: string }) {
  return (
    <div className="max-w-[70ch] text-base leading-[1.7]">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={COMPONENTS}>{children}</ReactMarkdown>
    </div>
  )
}
