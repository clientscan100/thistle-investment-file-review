'use client'

import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'

const components: Components = {
  h1: (p) => <h3 className="font-serif text-lg font-semibold text-brand text-balance" {...strip(p)} />,
  h2: (p) => <h3 className="font-serif text-lg font-semibold text-brand text-balance" {...strip(p)} />,
  h3: (p) => <h4 className="font-serif text-base font-semibold text-brand text-balance" {...strip(p)} />,
  h4: (p) => <h4 className="text-sm font-semibold text-brand" {...strip(p)} />,
  h5: (p) => <h5 className="text-sm font-semibold text-brand" {...strip(p)} />,
  h6: (p) => <h5 className="text-sm font-semibold text-brand" {...strip(p)} />,
  p: (p) => <p className="text-sm leading-relaxed text-pretty" {...strip(p)} />,
  ul: (p) => <ul className="ml-5 list-disc text-sm leading-relaxed [&_ul]:mt-1" {...strip(p)} />,
  ol: (p) => <ol className="ml-5 list-decimal text-sm leading-relaxed [&_ol]:mt-1" {...strip(p)} />,
  li: (p) => <li className="pl-1" {...strip(p)} />,
  a: (p) => <a className="text-primary underline underline-offset-2" target="_blank" rel="noreferrer noopener" {...strip(p)} />,
  table: (p) => (
    <div className="overflow-x-auto rounded-md border border-border" tabIndex={0} role="region" aria-label="Table, scrolls sideways">
      <table className="w-full border-collapse text-left text-sm" {...strip(p)} />
    </div>
  ),
  th: (p) => <th className="border-b border-border bg-muted/60 px-3 py-2 align-bottom font-semibold" {...strip(p)} />,
  td: (p) => <td className="border-b border-border/60 px-3 py-2 align-top tabular-nums" {...strip(p)} />,
  code: (p) => <code className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em]" {...strip(p)} />,
  hr: () => <hr className="border-border" />,
}

// react-markdown passes `node`, which must not reach the DOM.
function strip<T extends { node?: unknown }>(props: T) {
  const { node: _node, ...rest } = props
  return rest
}

// CommonMark will not close `**Label:**Value` (punctuation then a letter), so the asterisks print literally.
function separateBoldLabels(text: string) {
  return text.replace(/(\*\*[^*\n]+?[:.,;)]\*\*)(?=[\p{L}\p{N}])/gu, '$1 ')
}

export function BlockMarkdown({ children }: { children: string }) {
  return (
    <div className="flex flex-col gap-2 break-words">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {separateBoldLabels(children)}
      </ReactMarkdown>
    </div>
  )
}
