<template>
  <span v-if="sprite" class="fortification-sprite" :class="{ 'sprite-responsive': fit, 'sprite-overlay': fit === 'overlay' }"
    :style="frame" aria-hidden="true">
    <img :src="`/api/atlas/${sprite.page}.png`" alt="" @load="measurePage" />
  </span>
</template>

<script setup>
import { computed, shallowRef } from 'vue';

const props = defineProps({ sprite: Object, atlasScale: Number, size: { type: Number, default: 48 }, fit: String });
const page = shallowRef(null);
function measurePage({ target }) {
  if (props.fit) page.value = { width: target.naturalWidth, height: target.naturalHeight };
}
const frame = computed(() => {
  const { x, y, width, height, frameWidth, frameHeight, offsetX, offsetY } = props.sprite;
  if (props.fit) {
    const frameSize = Math.max(frameWidth, frameHeight);
    return {
      width: props.fit === 'tile' ? '100%' : `${100 * width / (props.fit === 'center' ? frameSize : frameWidth)}%`,
      height: props.fit === 'tile' ? '100%' : `${100 * height / (props.fit === 'center' ? frameSize : frameHeight)}%`,
      left: props.fit === 'overlay' ? `${100 * offsetX / frameWidth}%` : undefined,
      top: props.fit === 'overlay' ? `${100 * offsetY / frameHeight}%` : undefined,
      '--sprite-left': `${-100 * x / width}%`,
      '--sprite-top': `${-100 * y / height}%`,
      '--sprite-width': page.value ? `${100 * page.value.width * props.atlasScale / width}%` : '0px',
      '--sprite-height': page.value ? `${100 * page.value.height * props.atlasScale / height}%` : '0px',
    };
  }
  const scale = props.size / Math.max(frameWidth, frameHeight);
  return {
    width: `${width * scale}px`, height: `${height * scale}px`,
    '--sprite-x': `${-x * scale}px`, '--sprite-y': `${-y * scale}px`, '--sprite-scale': scale * props.atlasScale,
  };
});
</script>

<style scoped>
.fortification-sprite { display:block; flex:none; position:relative; overflow:hidden; }
.fortification-sprite img {
  position:absolute; inset:0 auto auto 0; max-width:none; image-rendering:pixelated;
  transform-origin:0 0; transform:translate(var(--sprite-x),var(--sprite-y)) scale(var(--sprite-scale));
}
.sprite-responsive img {
  inset:var(--sprite-top) auto auto var(--sprite-left); width:var(--sprite-width); height:var(--sprite-height); transform:none;
}
.sprite-overlay { position:absolute; }
</style>
