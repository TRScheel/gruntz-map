<template>
  <span v-if="sprite" class="console-sprite" :style="spriteStyle" aria-hidden="true">
    <img :src="`/api/atlas/${sprite.page}.png`" alt="" />
    <span v-for="layer in layers" :key="layer.kind" class="console-sprite-layer" :class="layer.kind"
      :style="layerStyle(layer.sprite)">
      <img :src="`/api/atlas/${layer.sprite.page}.png`" alt="" />
    </span>
  </span>
  <q-icon v-else :name="icon || 'medication'" aria-hidden="true" />
</template>

<script setup>
import { computed } from 'vue';

const props = defineProps({ sprite: Object, layers: Array, atlasScale: Number, icon: String });
const scale = computed(() => props.sprite ? Math.min(1.5, 25 / Math.max(props.sprite.width, props.sprite.height)) : 1);
const frameStyle = ({ width, height, x, y }) => ({
  width: `${width * scale.value}px`, height: `${height * scale.value}px`,
  '--atlas-zoom': props.atlasScale * scale.value,
  '--atlas-x': `${-x * scale.value}px`, '--atlas-y': `${-y * scale.value}px`,
});
const spriteStyle = computed(() => props.sprite ? frameStyle(props.sprite) : {});
const layerStyle = (sprite) => ({
  ...frameStyle(sprite),
  left: `${(sprite.offsetX - props.sprite.offsetX) * scale.value}px`,
  top: `${(sprite.offsetY - props.sprite.offsetY) * scale.value}px`,
});
</script>

<style scoped>
.console-sprite { display:block; position:relative; overflow:hidden; flex:none; pointer-events:none; }
.console-sprite-layer { position:absolute; overflow:hidden; }
.blood-fill img { filter:brightness(0) saturate(100%) invert(13%) sepia(94%) saturate(5393%) hue-rotate(354deg) brightness(79%) contrast(116%); }
.console-sprite img {
  position:absolute; top:0; left:0; max-width:none; image-rendering:pixelated; transform-origin:0 0;
  transform:translate(var(--atlas-x),var(--atlas-y)) scale(var(--atlas-zoom));
}
</style>
