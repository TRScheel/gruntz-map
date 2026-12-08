<template>
  <article ref="gaugeElement" class="flight-gauge" :class="[`gauge-${size}`, { 'is-unpowered': !powered }]" :aria-label="powered ? `${label}: ${display} ${unit}` : `${label}: no power`" tabindex="0"
    @mouseenter="showTooltip" @mouseleave="hideTooltip" @focus="showTooltip" @blur="hideTooltip">
    <div class="gauge-label">{{ label }}</div>
    <svg viewBox="0 0 180 180" role="img" :aria-label="`${label} gauge, ${display}`">
      <circle cx="90" cy="90" r="84" class="bezel" />
      <circle cx="90" cy="90" r="73" class="face" />
      <path v-for="range in gaugeBands" :key="`${range.from}-${range.to}`" :d="arcPath(70, range.from, range.to)" class="band" :class="range.className" />
      <g v-if="face === 'compass'">
        <g v-for="tick in compassTicks" :key="tick">
          <line x1="90" :y1="tick % 3 === 0 ? 15 : 20" x2="90" y2="tick % 3 === 0 ? 29 : 25" :class="tick % 3 === 0 ? 'tick-major' : 'tick-minor'" :transform="`rotate(${tick * 10} 90 90)`" />
        </g>
        <text v-for="point in compassPoints" :key="point.label" :x="point.x" :y="point.y" class="compass-label" text-anchor="middle">{{ point.label }}</text>
      </g>
      <g v-if="face === 'compass'" :transform="`rotate(${value} 90 90)`">
        <path d="M90 30 L81 90 L90 82 L99 90 Z" class="compass-needle compass-needle-north" />
        <path d="M81 90 L90 108 L99 90 L90 97 Z" class="compass-needle compass-needle-south" />
      </g>
      <g v-if="face !== 'compass'" v-for="tick in ticks" :key="tick.value" :transform="`rotate(${angle(tick.value)} 90 90)`">
        <line x1="90" :y1="tick.major ? 17 : 21" x2="90" :y2="tick.major ? 31 : 27" :class="tick.major ? 'tick-major' : 'tick-minor'" />
        <text v-if="tick.major" x="90" y="45" class="tick-label" text-anchor="middle" :transform="`rotate(${-angle(tick.value)} 90 45)`">{{ tick.value / labelDivisor }}</text>
      </g>
      <g v-if="face !== 'compass'" :transform="`rotate(${angle(value)} 90 90)`">
        <path d="M90 31 L86 91 L90 98 L94 91 Z" class="needle" />
      </g>
      <circle cx="90" cy="90" r="7" class="hub" />
      <text x="90" y="125" class="gauge-value" text-anchor="middle">{{ display }}</text>
      <text x="90" y="145" class="gauge-unit" text-anchor="middle">{{ unit }}</text>
      <g v-if="!powered" class="power-off-mark"><rect x="20" y="20" width="140" height="140" rx="62" /><text x="90" y="94" text-anchor="middle">NO POWER</text></g>
    </svg>
    <div v-if="tooltipOpen" class="gauge-tooltip" role="tooltip" :style="tooltipPosition">
      <strong>{{ label }} · {{ powered ? `${display} ${unit}` : 'NO POWER' }}</strong>
      <p>{{ description }}</p>
      <p class="gauge-meaning">{{ meaning }}</p>
    </div>
  </article>
</template>

<script setup>
import { computed, ref } from 'vue';

const props = defineProps({
  label: { type: String, required: true }, value: { type: Number, required: true },
  min: { type: Number, default: 0 }, max: { type: Number, required: true },
  unit: { type: String, default: '' }, majorStep: { type: Number, default: 20 },
  decimals: { type: Number, default: 0 }, band: { type: Array, default: null },
  bandClass: { type: String, default: '' }, size: { type: String, default: 'small' },
  bands: { type: Array, default: () => [] },
  face: { type: String, default: 'arc' },
  labelDivisor: { type: Number, default: 1 },
  description: { type: String, default: '' },
  meaning: { type: String, default: '' },
  powered: { type: Boolean, default: true },
});

const gaugeElement = ref(null);
const tooltipOpen = ref(false);
const tooltipPosition = ref({});
const bounded = computed(() => Math.min(props.max, Math.max(props.min, props.value)));
const gaugeBands = computed(() => props.bands.length
  ? props.bands
  : props.band ? [{ from: props.band[0], to: props.band[1], className: props.bandClass }] : []);
const display = computed(() => props.powered ? bounded.value.toFixed(props.decimals) : '--');
function showTooltip() {
  const bounds = gaugeElement.value?.getBoundingClientRect();
  if (bounds) {
    const width = Math.min(300, window.innerWidth - 24);
    const left = Math.max(12, Math.min(window.innerWidth - width - 12, bounds.left + bounds.width / 2 - width / 2));
    const estimatedHeight = 150;
    const top = bounds.bottom + estimatedHeight + 12 < window.innerHeight
      ? bounds.bottom + 8
      : Math.max(12, bounds.top - estimatedHeight - 8);
    tooltipPosition.value = { left: `${left}px`, top: `${top}px`, width: `${width}px` };
  }
  tooltipOpen.value = true;
}
function hideTooltip() { tooltipOpen.value = false; }
const angle = (value) => -135 + ((value - props.min) / (props.max - props.min)) * 270;
const ticks = computed(() => {
  const result = [];
  const minorStep = props.majorStep / 4;
  for (let value = props.min; value <= props.max + 0.001; value += minorStep) {
    result.push({ value: Number(value.toFixed(2)), major: Math.abs(value / props.majorStep - Math.round(value / props.majorStep)) < 0.001 });
  }
  return result;
});
const compassTicks = Array.from({ length: 36 }, (_, index) => index);
const compassPoints = [
  { label: 'N', x: 90, y: 39 }, { label: 'E', x: 143, y: 94 },
  { label: 'S', x: 90, y: 151 }, { label: 'W', x: 37, y: 94 },
];
const point = (radius, degrees) => {
  const radians = ((degrees - 90) * Math.PI) / 180;
  return [90 + radius * Math.cos(radians), 90 + radius * Math.sin(radians)];
};
function arcPath(radius, from, to) {
  const start = point(radius, angle(from));
  const end = point(radius, angle(to));
  const large = Math.abs(angle(to) - angle(from)) > 180 ? 1 : 0;
  return `M ${start[0]} ${start[1]} A ${radius} ${radius} 0 ${large} 1 ${end[0]} ${end[1]}`;
}
</script>

<style scoped>
.flight-gauge { min-width:0; display:grid; justify-items:center; gap:2px; padding:4px; border:2px solid #283136; border-radius:50%; background:radial-gradient(circle at 42% 32%,#20292d,#101619 63%,#080d10 70%); color:#e9f3eb; box-shadow:0 2px 0 #3d484b,0 5px 12px #000b,inset 0 0 0 3px #151c1f; aspect-ratio:1; }
.gauge-label { width:100%; min-height:2.3em; display:grid; place-items:center; color:#8eb79a; font-size:.68rem; font-weight:800; letter-spacing:.1em; line-height:1.15; text-align:center; text-transform:uppercase; }
svg { width:100%; max-width:180px; overflow:visible; }
.bezel { fill:#20292b; stroke:#465359; stroke-width:3; }
.face { fill:#11171b; stroke:#060a0c; stroke-width:3; }
.tick-major,.tick-minor { stroke:#dae3e3; stroke-width:2.5; }
.tick-minor { stroke:#849193; stroke-width:1.3; }
.tick-label { fill:#cad3d3; font-size:8px; font-weight:700; }
.compass-label { fill:#e1e8e6; font:800 12px ui-monospace,monospace; }
.compass-needle { stroke:#11171b; stroke-width:1.5; stroke-linejoin:round; }
.compass-needle-north { fill:#f1f5f3; }
.compass-needle-south { fill:#e15d4d; }
.needle { fill:#f1f5f3; filter:drop-shadow(1px 2px 1px #000); }
.hub { fill:#566368; stroke:#b9c5c5; stroke-width:1.5; }
.gauge-value { fill:#f4f8f5; font:700 18px ui-monospace,monospace; }
.power-off-mark rect { fill:#05090b; fill-opacity:.94; stroke:#59615e; stroke-width:2; }
.power-off-mark text { fill:#b5c1bb; font:800 11px ui-monospace,monospace; letter-spacing:1px; }
.gauge-unit { fill:#82968a; font:700 8px ui-monospace,monospace; letter-spacing:1.2px; }
.gauge-tooltip { position:fixed; z-index:30; box-sizing:border-box; padding:12px 14px; border:2px solid #6fbd82; background:#07120c; color:#e4efe3; box-shadow:0 6px 20px #000c; font:500 12px/1.45 Inter,Arial,sans-serif; text-align:left; image-rendering:auto; pointer-events:none; }
.gauge-tooltip strong { display:block; margin-bottom:5px; color:#a5f2b4; font:800 12px ui-monospace,monospace; letter-spacing:.04em; }
.gauge-tooltip p { margin:4px 0 0; }
.gauge-tooltip .gauge-meaning { color:#f4dfa0; }
.band { fill:none; stroke:#4ecb7b; stroke-width:5; stroke-linecap:butt; opacity:.9; }
.band-green { stroke:#4ecb7b; }.band-red { stroke:#e24a47; }.band-amber { stroke:#f0ae3d; }
.gauge-large { padding:6px; border-width:3px; }
.gauge-large svg { max-width:270px; }
.gauge-large .gauge-label { display:none; }
.gauge-large .tick-label { font-size:9px; }
.gauge-large .gauge-value { font-size:16px; }
.gauge-large .gauge-unit { font-size:7px; }
.gauge-small { width:min(100%,164px); justify-self:center; }
.gauge-small .gauge-label { display:none; }
</style>
