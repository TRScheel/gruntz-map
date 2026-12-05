export function readDefinitionTree(xml, parseAttributes) {
  const source = xml.replace(/<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>/g, '');
  const root = { children: [] };
  const stack = [root];
  for (const [, closing, name, body] of source.matchAll(/<(\/?)([\w.-]+)\b((?:[^<>"']|"[^"]*"|'[^']*')*)>/g)) {
    if (closing) {
      if (stack.length > 1) stack.pop();
      continue;
    }
    const node = { name, attributes: parseAttributes(body), children: [] };
    stack.at(-1).children.push(node);
    if (!body.endsWith('/')) stack.push(node);
  }
  return root.children[0];
}
