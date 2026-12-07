<template>
  <a :href="href" class="icon-text-link">
    <q-icon v-if="!iconAfter" :name="icon" aria-hidden="true" />
    <span><slot /></span>
    <q-icon v-if="iconAfter" :name="icon" aria-hidden="true" />
  </a>
</template>

<script setup>
defineProps({
  href: { type: String, required: true },
  icon: { type: String, required: true },
  iconAfter: Boolean,
});
</script>

<style scoped>
.icon-text-link {
  display: inline-flex;
  max-width: 100%;
  align-items: center;
  gap: .45em;
  padding-block-end: .1em;
  border-block-end: 1px solid currentColor;
  line-height: 1.25;
  text-decoration: none;
}
.icon-text-link .q-icon { flex: none; }
.icon-text-link span { min-width: 0; overflow-wrap: anywhere; }
</style>
