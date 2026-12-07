<template>
  <q-dialog v-model="open" :aria-labelledby="titleId">
    <q-card dark class="png-export-dialog">
      <q-card-section>
        <h2 :id="titleId">{{ title }}</h2>
      </q-card-section>
      <q-card-section class="png-export-preview">
        <p v-if="error" role="alert">{{ error }}</p>
        <p v-else-if="!previewUrl" role="status">Preparing PNG…</p>
        <img v-else :src="previewUrl" :alt="title" />
        <p v-if="previewUrl && (!canCopy || copyStatus)" class="png-export-status" role="status">
          {{ copyStatus || 'Use Download PNG or your browser’s image menu to save or copy the preview.' }}
        </p>
      </q-card-section>
      <q-card-actions align="right">
        <q-btn v-close-popup flat no-caps label="Close" />
        <q-btn flat no-caps icon="download" label="Download PNG" :disable="!png" @click="download" />
        <q-btn unelevated no-caps color="positive" icon="content_copy" label="Copy image"
          :disable="!png || !canCopy || copying" @click="copy" />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { ref, shallowRef, useId, watch } from 'vue';
import { downloadDocumentFile } from './shared-document.js';

const open = defineModel({ type: Boolean, required: true });
const props = defineProps({
  title: { type: String, required: true },
  renderImage: { type: Function, required: true },
});
const titleId = useId();
const canCopy = Boolean(navigator.clipboard?.write && typeof ClipboardItem === 'function');
const previewUrl = ref('');
const png = shallowRef(null);
const error = ref('');
const copyStatus = ref('');
const copying = ref(false);

watch(open, async (visible, _, onCleanup) => {
  previewUrl.value = '';
  png.value = null;
  error.value = '';
  copyStatus.value = '';
  copying.value = false;
  if (!visible) return;

  let cancelled = false;
  let url;
  onCleanup(() => {
    cancelled = true;
    if (url) URL.revokeObjectURL(url);
  });

  try {
    const { canvas, filename } = await props.renderImage();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('The PNG could not be created.');
    if (cancelled) return;
    url = URL.createObjectURL(blob);
    previewUrl.value = url;
    png.value = { blob, filename };
  } catch (cause) {
    if (!cancelled) error.value = cause.message || 'The PNG could not be created.';
  }
});

async function copy() {
  const image = png.value;
  copying.value = true;
  copyStatus.value = '';
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': image.blob })]);
    if (png.value === image) copyStatus.value = 'Image copied to the clipboard.';
  } catch {
    if (png.value === image) copyStatus.value = 'Clipboard access was blocked. Use Download PNG or your browser’s image menu.';
  } finally {
    if (png.value === image) copying.value = false;
  }
}

function download() {
  downloadDocumentFile(png.value.blob, png.value.filename);
}
</script>

<style scoped>
.png-export-dialog {
  display: flex;
  flex-direction: column;
  width: min(640px, 100%);
  background: var(--color-surface-dialog);
}
.png-export-dialog h2 { margin: 0; font-size: 1.125rem; line-height: 1.3; }
.png-export-preview { min-height: 0; max-height: 56vh; overflow: auto; padding-block: 0; }
.png-export-preview img { display: block; max-width: 100%; height: auto; margin: auto; }
.png-export-status { margin: 10px 0 0; color: var(--color-text-soft); }
</style>
