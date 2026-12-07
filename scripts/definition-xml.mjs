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

function componentKey({ name, attributes }) {
  return name + ':' + (attributes.Slot || attributes.Id || (name === 'SurgeryTool' ? attributes.Class : '') || '');
}

function mergeComponents(inherited, declared) {
  const components = new Map(inherited.map((node) => [componentKey(node), node]));
  for (const node of declared) {
    const key = componentKey(node);
    const previous = components.get(key);
    components.set(key, previous && node.attributes.Merge === 'true' ? {
      name: node.name,
      attributes: { ...previous.attributes, ...node.attributes },
      children: mergeComponents(previous.children, node.children),
    } : node);
  }
  return [...components.values()];
}

export function createDefinitionResolver(definitions, parseAttributes) {
  const resolved = new Map();
  function resolve(id, ancestors = new Set()) {
    if (resolved.has(id)) return resolved.get(id);
    const definition = definitions.get(id);
    if (!definition || ancestors.has(id)) return [];
    const local = readDefinitionTree(definition.declaration, parseAttributes)?.children || [];
    const inherited = resolve(definition.parent, new Set(ancestors).add(id));
    const components = mergeComponents(inherited, local);
    resolved.set(id, components);
    return components;
  }
  return resolve;
}
