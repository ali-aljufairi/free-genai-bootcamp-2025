type MarkdownNode = { type: string; value?: string; children?: MarkdownNode[] }

// Keep raw HTML disabled. Only an attribute-free break inside a GFM cell becomes a Markdown break.
export function tableBreaks() {
  function walk(node: MarkdownNode, inCell = false): void {
    const cell = inCell || node.type === "tableCell"
    node.children?.forEach((child, index, children) => {
      if (cell && child.type === "html" && /^<br[ \t]*\/?[ \t]*>$/i.test(child.value ?? "")) {
        children[index] = { type: "break" }
      } else {
        walk(child, cell)
      }
    })
  }
  return (root: MarkdownNode) => walk(root)
}
