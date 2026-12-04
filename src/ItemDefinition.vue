<template>
  <div class="item-definition">
    <p class="definition-source">Source <code>{{ definition.source }}</code></p>
    <section v-for="{ name, fields, key } in sections" :key="key" class="definition-section">
      <h3>{{ name }}</h3>
      <dl v-if="fields.length">
        <div v-for="({ label, value }, index) in fields" :key="index" class="definition-field">
          <dt>{{ label }}</dt><dd>{{ value }}</dd>
        </div>
      </dl>
      <p v-else>Present</p>
    </section>
    <details class="definition-xml" :open="!sections.length">
      <summary>Definition XML</summary>
      <pre><code>{{ definition.xml }}</code></pre>
    </details>
  </div>
</template>

<script setup>
import { computed } from 'vue';

const props = defineProps({ definition: { type: Object, required: true } });

function attributeFields(element, parents = []) {
  return Array.from(element.attributes, ({ name, value }) => ({ label: [...parents, name].join(' › '), value }));
}

function fieldsFor(element, parents = []) {
  const attributes = attributeFields(element, parents);
  const text = Array.from(element.childNodes)
    .filter((node) => node.nodeType === Node.TEXT_NODE || node.nodeType === Node.CDATA_SECTION_NODE)
    .map((node) => node.textContent.trim()).filter(Boolean).join('\n');
  if (text) attributes.push({ label: [...parents, 'Text'].join(' › '), value: text });
  for (const child of element.children) {
    const path = [...parents, child.tagName];
    const fields = fieldsFor(child, path);
    if (fields.length) attributes.push(...fields);
    else attributes.push({ label: path.join(' › '), value: 'Present' });
  }
  return attributes;
}

const sections = computed(() => {
  const root = new DOMParser().parseFromString(props.definition.xml, 'application/xml').documentElement;
  if (root.tagName !== 'Entity') return [];
  return [
    { name: 'Entity', fields: attributeFields(root), key: 'entity' },
    ...Array.from(root.children, (element, index) => ({ name: element.tagName, fields: fieldsFor(element), key: index })),
  ];
});
</script>

<style scoped>
.definition-source { margin:var(--space-2) 0; color:var(--color-text-soft); font-size:13px; overflow-wrap:anywhere; }
.definition-section,.definition-xml { margin-block:var(--space-2); padding:var(--space-2) var(--space-3); border:1px solid var(--color-border-subtle); border-radius:var(--radius-control); background:var(--color-surface-panel); }
.definition-section h3 { margin:var(--space-1) 0 var(--space-2); font-size:15px; font-weight:700; line-height:1.3; }
.definition-section dl,.definition-section p { margin:0; }
.definition-field { display:grid; grid-template-columns:minmax(95px, 1fr) minmax(0, 2fr); gap:var(--space-2); padding-block:var(--space-1); border-top:1px solid var(--color-border-subtle); }
.definition-field dt { color:var(--color-text-soft); overflow-wrap:anywhere; }
.definition-field dd { min-width:0; margin:0; overflow-wrap:anywhere; white-space:pre-line; font-family:'IBM Plex Mono', monospace; }
.definition-xml summary { cursor:pointer; }
.definition-xml pre { max-width:100%; margin-block-end:0; overflow:auto; }
</style>
