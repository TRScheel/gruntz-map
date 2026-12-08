<template>
  <canvas ref="canvas" class="littlebird-sprite" role="img" aria-label="In-game MH-6J Little Bird" />
</template>

<script setup>
import { onMounted, onUnmounted, ref, watch } from 'vue';

const props = defineProps({ heading: { type: Number, default: 0 }, rotor: { type: Number, default: 0 } });
const canvas = ref(null);
const frameSize = 288;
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
  draw();
}

function draw(timestamp = 0) {
  animationFrame = 0;
  const element = canvas.value;
  if (!element || !spriteData || !atlasImage?.complete) return;
  const bounds = element.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  const width = Math.max(1, Math.round(bounds.width * ratio));
  const height = Math.max(1, Math.round(bounds.height * ratio));
  if (element.width !== width || element.height !== height) {
    element.width = width;
    element.height = height;
  }
  const context = element.getContext('2d');
  context.setTransform(ratio * bounds.width / frameSize, 0, 0, ratio * bounds.height / frameSize, 0, 0);
  context.clearRect(0, 0, frameSize, frameSize);
  context.imageSmoothingEnabled = false;
  // The MH-6J atlas's first direction faces south; rotate the heading index
  // so the rendered nose and compass agree at every cardinal direction.
  const direction = ((Math.round(props.heading / 90) + 2) % 4 + 4) % 4;
  const layers = spriteData.layers;
  const rotorFrames = props.rotor <= 0.5 ? layers.rotor.frames
    : props.rotor < 80 ? layers.rotorOnAlt.frames : layers.rotorOn.frames;
  const rotorFrame = props.rotor > 0.5 ? Math.floor(timestamp / 100) % rotorFrames.length : 0;
  const orderedLayers = [
    { frames: layers.hull.frames, index: direction },
    { frames: layers.interior.frames, index: direction },
    { frames: layers.interiorWall.frames, index: direction },
    { frames: layers.top.frames, index: direction },
    { frames: layers.stator.frames, index: direction },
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
    context.globalAlpha = Math.min(0.3, props.rotor / 330);
    context.fillStyle = '#d9ded0';
    context.beginPath();
    context.ellipse(144, 109, 76, 20, 0, 0, Math.PI * 2);
    context.fill();
    context.translate(144, 109);
    context.rotate(angle);
    context.globalAlpha = Math.min(0.8, 0.35 + props.rotor / 220);
    context.fillRect(-82, -2, 164, 4);
    context.fillStyle = '#272e2a';
    context.fillRect(-82, -3, 12, 6);
    context.fillRect(70, -3, 12, 6);
    context.restore();
  }
  if (props.rotor > 0.5) animationFrame = requestAnimationFrame(draw);
}

function scheduleDraw() {
  if (animationFrame) return;
  animationFrame = requestAnimationFrame(draw);
}

watch(() => [props.heading, props.rotor], scheduleDraw);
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
</style>
