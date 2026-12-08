<template>
  <canvas ref="canvas" class="littlebird-sprite" :style="spriteStyle" role="img" aria-label="MH-6J Little Bird" />
  <div v-if="showHitbox" class="flight-hitbox" :style="spriteStyle" aria-hidden="true">
    <div v-for="box in flightHitbox" :key="box.y" class="hitbox-section" :class="{ 'tail-clearance': box.tailClearance }"
      :style="{ left: `${box.x}px`, top: `${box.y}px`, width: `${box.width}px`, height: `${box.height}px` }"></div>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { flightHitbox, rotorHub, spriteFrameSize as frameSize } from './flight-hitbox.js';

const props = defineProps({
  heading: { type: Number, default: 0 },
  rotor: { type: Number, default: 0 },
  animate: { type: Boolean, default: true },
  showHitbox: { type: Boolean, default: false },
});
const canvas = ref(null);
// The first body frame faces south (180°). Rotate the assembled sprite around
// its rotor hub so the same artwork can follow any compass heading.
const southFrame = 0;
const spriteStyle = computed(() => ({
  transform: `rotate(${props.heading - 180}deg)`,
  transformOrigin: `${rotorHub.x / frameSize * 100}% ${rotorHub.y / frameSize * 100}%`,
}));
let spriteData;
let atlasImage;
let resizeObserver;
let animationFrame = 0;

async function loadSprites() {
  const response = await fetch('/api/flight-vehicle-sprites.json');
  if (!response.ok) throw new Error(`Little Bird sprite metadata unavailable (${response.status}).`);
  spriteData = await response.json();
  atlasImage = new Image();
  atlasImage.src = '/api/atlas/4.png';
  await atlasImage.decode();
  scheduleDraw();
}

function draw(timestamp = 0) {
  animationFrame = 0;
  const element = canvas.value;
  if (!element || !spriteData || !atlasImage?.complete) return;
  const ratio = window.devicePixelRatio || 1;
  const width = Math.max(1, Math.round(element.clientWidth * ratio));
  const height = Math.max(1, Math.round(element.clientHeight * ratio));
  if (element.width !== width || element.height !== height) {
    element.width = width;
    element.height = height;
  }
  const context = element.getContext('2d');
  context.setTransform(width / frameSize, 0, 0, height / frameSize, 0, 0);
  context.clearRect(0, 0, frameSize, frameSize);
  context.imageSmoothingEnabled = false;
  const layers = spriteData.layers;
  const rotorFrames = props.rotor <= 0.5 ? layers.rotor.frames
    : props.rotor < 80 ? layers.rotorOnAlt.frames : layers.rotorOn.frames;
  const rotorFrame = props.rotor > 0.5 ? Math.floor(timestamp / 100) % rotorFrames.length : 0;
  const orderedLayers = [
    { frames: layers.hull.frames, index: southFrame },
    { frames: layers.interior.frames, index: southFrame },
    { frames: layers.interiorWall.frames, index: southFrame },
    { frames: layers.top.frames, index: southFrame },
    { frames: layers.stator.frames, index: southFrame },
    { frames: rotorFrames, index: rotorFrame },
  ];
  for (const layer of orderedLayers) {
    const frame = layer.frames[layer.index];
    if (!frame || frame.page !== 4) continue;
    context.drawImage(atlasImage,
      frame.x / spriteData.atlasScale, frame.y / spriteData.atlasScale,
      frame.width / spriteData.atlasScale, frame.height / spriteData.atlasScale,
      frame.offsetX, frame.offsetY, frame.width, frame.height);
  }
  if (props.rotor > 0.5) {
    // The installed atlas animation is subtle at training-display scale. Add
    // a faint rotor sweep and moving blade at the MH-6J's defined rotor hub.
    const rpm = props.rotor * 3.24;
    const angle = timestamp * (rpm * Math.PI * 2 / 60000);
    context.save();
    context.translate(rotorHub.x, rotorHub.y);
    context.rotate(angle);
    context.globalAlpha = Math.min(0.8, 0.35 + props.rotor / 220);
    context.fillRect(-82, -2, 164, 4);
    context.fillStyle = '#272e2a';
    context.fillRect(-82, -3, 12, 6);
    context.fillRect(70, -3, 12, 6);
    context.restore();
  }
  if (props.animate && props.rotor > 0.5) animationFrame = requestAnimationFrame(draw);
}

function scheduleDraw() {
  if (animationFrame) return;
  animationFrame = requestAnimationFrame(draw);
}

watch(() => props.rotor, scheduleDraw);
onMounted(() => {
  resizeObserver = new ResizeObserver(scheduleDraw);
  resizeObserver.observe(canvas.value);
  loadSprites().catch((error) => console.error('Could not load the in-game Little Bird sprite:', error));
});
onUnmounted(() => {
  resizeObserver?.disconnect();
  cancelAnimationFrame(animationFrame);
});
</script>

<style scoped>
.littlebird-sprite { position:absolute; inset:0; width:100%; height:100%; display:block; image-rendering:pixelated; }
.flight-hitbox { position:absolute; inset:0; pointer-events:none; }
.hitbox-section { position:absolute; box-sizing:border-box; border:2px solid #ffb8a8; background:#dd493130; }
.tail-clearance { border:2px dashed #ffdc83; background:#ffbf4745; }
</style>
