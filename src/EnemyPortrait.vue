<template>
  <span class="enemy-portrait" aria-hidden="true">
    <img v-if="portraitUrl" :src="portraitUrl" alt="" />
    <canvas v-else-if="layers.length" ref="canvas" :width="canvasSize" :height="canvasSize"></canvas>
    <span v-else class="enemy-portrait-empty">?</span>
  </span>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue';

const props = defineProps({ sprite: [String, Object] });
const canvas = ref(null);
const atlasImages = new Map();
const portraitUrl = computed(() => typeof props.sprite === 'string' ? props.sprite : props.sprite?.url || props.sprite?.src || '');
const layers = computed(() => {
  if (!props.sprite || typeof props.sprite !== 'object' || portraitUrl.value) return [];
  if (Array.isArray(props.sprite.layers)) return props.sprite.layers;
  if (props.sprite.sprite && typeof props.sprite.sprite === 'object') return [props.sprite.sprite];
  return props.sprite.page !== undefined ? [props.sprite] : [];
});
const canvasSize = computed(() => Math.max(32, ...layers.value.flatMap(({ frameWidth, frameHeight }) => [frameWidth || 32, frameHeight || 32])));

function atlasImage(page) {
  if (!atlasImages.has(page)) {
    const image = new Image();
    image.src = `/api/atlas/${page}.png`;
    atlasImages.set(page, image);
  }
  return atlasImages.get(page);
}

function drawLayers() {
  const context = canvas.value?.getContext('2d');
  if (!context || !layers.value.length) return;
  const size = canvasSize.value;
  context.clearRect(0, 0, size, size);
  context.imageSmoothingEnabled = false;
  for (const layer of layers.value) {
    const image = atlasImage(layer.page);
    if (!image.complete || !image.naturalWidth) {
      image.addEventListener('load', drawLayers, { once: true });
      continue;
    }
    const frameWidth = layer.frameWidth || 32, frameHeight = layer.frameHeight || 32;
    const scale = 2;
    const left = (size - frameWidth) / 2 + (layer.offsetX || 0);
    const top = (size - frameHeight) / 2 + (layer.offsetY || 0);
    context.drawImage(image, layer.x / scale, layer.y / scale, layer.width / scale, layer.height / scale,
      left, top, layer.width, layer.height);
  }
}

onMounted(drawLayers);
watch(layers, drawLayers, { deep: true });
</script>

<style scoped>
.enemy-portrait { position: relative; display: grid; place-items: center; flex: 0 0 auto; width: 88px; height: 88px; overflow: hidden; image-rendering: pixelated; }
.enemy-portrait img { width: 80px; height: 80px; object-fit: contain; image-rendering: pixelated; }
.enemy-portrait canvas { width: 80px; height: 80px; image-rendering: pixelated; }
.enemy-portrait-empty { color: var(--color-text-secondary); }
</style>
