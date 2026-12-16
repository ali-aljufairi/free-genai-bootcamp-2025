import { memo } from "react"
import ReactMarkdown, { type Components } from "react-markdown"
import remarkGfm from "remark-gfm"

type MarkdownNode = { type: string; value?: string; children?: MarkdownNode[] }

function remarkLineBreaks() {
  return function convert(node: MarkdownNode) {
    if (!node.children) return
    for (const [index, child] of node.children.entries()) {
      if (child.type === "html" && /^<br\s*\/?>$/i.test(child.value?.trim() ?? "")) {
        node.children[index] = { type: "break" }
      } else {
        convert(child)
      }
    }
  }
}

const components: Partial<Components> = {
  pre: ({ children }) => <>{children}</>,
  p: ({ node: _node, children, ...props }) => {
    return (
      <p className="my-4 leading-relaxed" {...props}>
        {children}
      </p>
    )
  },
  ol: ({ node: _node, children, ...props }) => {
    return (
      <ol className="list-decimal list-outside ml-4 my-4" {...props}>
        {children}
      </ol>
    )
  },
  li: ({ node: _node, children, ...props }) => {
    return (
      <li className="py-1" {...props}>
        {children}
      </li>
    )
  },
  ul: ({ node: _node, children, ...props }) => {
    return (
      <ul className="list-disc list-outside ml-4 my-4" {...props}>
        {children}
      </ul>
    )
  },
  strong: ({ node: _node, children, ...props }) => {
    return (
      <span className="font-semibold" {...props}>
        {children}
      </span>
    )
  },
  a: ({ node: _node, children, ...props }) => {
    return (
      <a className="text-primary underline" target="_blank" rel="noreferrer" {...props}>
        {children}
      </a>
    )
  },
  h1: ({ node: _node, children, ...props }) => {
    return (
      <h1 className="text-3xl font-semibold mt-8 mb-4" {...props}>
        {children}
      </h1>
    )
  },
  h2: ({ node: _node, children, ...props }) => {
    return (
      <h2 className="text-2xl font-semibold mt-8 mb-4" {...props}>
        {children}
      </h2>
    )
  },
  h3: ({ node: _node, children, ...props }) => {
    return (
      <h3 className="text-xl font-semibold mt-6 mb-3" {...props}>
        {children}
      </h3>
    )
  },
  h4: ({ node: _node, children, ...props }) => {
    return (
      <h4 className="text-lg font-semibold mt-6 mb-3" {...props}>
        {children}
      </h4>
    )
  },
  h5: ({ node: _node, children, ...props }) => {
    return (
      <h5 className="text-base font-semibold mt-4 mb-2" {...props}>
        {children}
      </h5>
    )
  },
  h6: ({ node: _node, children, ...props }) => {
    return (
      <h6 className="text-sm font-semibold mt-4 mb-2" {...props}>
        {children}
      </h6>
    )
  },
  code: ({ node: _node, className, children, ...props }) => {
    return (
      <code className={`${className} bg-muted px-1 py-0.5 rounded text-sm`} {...props}>
        {children}
      </code>
    )
  },
  blockquote: ({ node: _node, children, ...props }) => {
    return (
      <blockquote className="border-l-4 border-muted pl-4 italic my-4" {...props}>
        {children}
      </blockquote>
    )
  },
  table: ({ node: _node, children, ...props }) => {
    return (
      <div className="my-4 max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label="Table">
        <table className="min-w-full border border-border" {...props}>
          {children}
        </table>
      </div>
    )
  },
  thead: ({ node: _node, children, ...props }) => {
    return (
      <thead className="bg-muted/50" {...props}>
        {children}
      </thead>
    )
  },
  tbody: ({ node: _node, children, ...props }) => {
    return (
      <tbody className="divide-y divide-border" {...props}>
        {children}
      </tbody>
    )
  },
  tr: ({ node: _node, children, ...props }) => {
    return (
      <tr className="hover:bg-muted/50" {...props}>
        {children}
      </tr>
    )
  },
  th: ({ node: _node, children, ...props }) => {
    return (
      <th
        className="border border-border px-4 py-2 text-left text-sm font-semibold text-foreground [overflow-wrap:normal] first:min-w-28 nth-2:min-w-36"
        {...props}
      >
        {children}
      </th>
    )
  },
  td: ({ node: _node, children, ...props }) => {
    return (
      <td className="border border-border px-4 py-2 align-top text-sm [overflow-wrap:normal]" {...props}>
        {children}
      </td>
    )
  },
}

const remarkPlugins = [remarkGfm, remarkLineBreaks]

const NonMemoizedMarkdown = ({ children }: { children: string }) => {
  return (
    <ReactMarkdown remarkPlugins={remarkPlugins} components={components}>
      {children}
    </ReactMarkdown>
  )
}

export const Markdown = memo(
  NonMemoizedMarkdown,
  (prevProps, nextProps) => prevProps.children === nextProps.children,
)
