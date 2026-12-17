<template>
  <q-dialog :model-value="modelValue" aria-labelledby="recipe-image-title" @update:model-value="$emit('update:modelValue', $event)" @show="render">
    <q-card dark class="recipe-image-dialog">
      <q-card-section><h2 id="recipe-image-title">Recipe image</h2></q-card-section>
      <q-card-section ref="preview" class="recipe-image-preview">
        <p v-if="error" role="alert">{{ error }}</p>
        <canvas v-show="!error && pageCount" ref="canvas" role="img" :aria-label="`${imageName} recipe, page ${page + 1} of ${pageCount}`" />
      </q-card-section>
      <q-card-actions v-if="pageCount > 1" align="center">
        <q-btn flat dense round icon="chevron_left" aria-label="Previous image page" :disable="page === 0" @click="showPage(page - 1)" />
        <span aria-live="polite">Page {{ page + 1 }} of {{ pageCount }}</span>
        <q-btn flat dense round icon="chevron_right" aria-label="Next image page" :disable="page + 1 >= pageCount" @click="showPage(page + 1)" />
      </q-card-actions>
      <q-card-actions align="right">
        <q-btn flat no-caps label="Close" v-close-popup />
        <q-btn color="positive" unelevated no-caps icon="download" :label="pageCount > 1 ? 'Download page PNG' : 'Download PNG'"
          :disable="!pageCount" @click="download" />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { ref, watch } from 'vue';
import { useQuasar } from 'quasar';
import { layoutRecipeImage } from './chemistry-recipe-image.js';
import { documentFileName, downloadDocumentFile } from './shared-document.js';

const props = defineProps({ modelValue: Boolean, recipe: Object, catalog: Object });
defineEmits(['update:modelValue']);
const $q = useQuasar();
const canvas = ref(null);
const preview = ref(null);
const page = ref(0);
const pageCount = ref(0);
const imageName = ref('');
const error = ref('');
let layout;

function showPage(index) {
  layout.draw(index);
  page.value = index;
  preview.value.$el.scrollTop = 0;
}

function render() {
  try {
    imageName.value = props.recipe.name;
    layout = layoutRecipeImage(canvas.value, props.recipe, props.catalog);
    showPage(0);
    pageCount.value = layout.pageCount;
  } catch {
    error.value = 'This browser could not render the recipe image.';
  }
}

watch(() => props.catalog, (catalog) => {
  if (props.modelValue && catalog) render();
});

function download() {
  const suffix = pageCount.value > 1 ? `-page-${page.value + 1}` : '';
  const name = `${documentFileName(imageName.value, 'chemistry-recipe')}${suffix}.png`;
  canvas.value.toBlob((blob) => {
    if (blob) downloadDocumentFile(blob, name);
    else $q.notify({ message: 'The recipe PNG could not be downloaded.', color: 'negative', position: 'bottom' });
  }, 'image/png');
}
</script>

<style scoped>
.recipe-image-dialog { display:flex; flex-direction:column; width:min(780px,100%); background:var(--color-surface-dialog); }
.recipe-image-dialog h2 { margin:0; font-size:1.25rem; line-height:1.25; }
.recipe-image-preview { min-height:0; overflow:auto; padding-block:0; }
.recipe-image-preview canvas { display:block; width:100%; height:auto; }
</style>
