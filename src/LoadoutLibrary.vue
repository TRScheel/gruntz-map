<template>
  <q-dialog :model-value="modelValue" :aria-labelledby="titleId" @update:model-value="$emit('update:modelValue', $event)">
    <q-card dark class="loadout-library">
      <q-card-section><h2 :id="titleId">{{ title }}</h2></q-card-section>
      <q-card-section class="loadout-library-columns">
        <section class="loadout-library-folders">
          <h3>Folders</h3>
          <q-list dense>
            <q-item clickable tag="button" type="button" :active="!folderId" @click="folderId = ''">All folders</q-item>
            <div v-for="folder in folders" :key="folder.id" class="loadout-library-folder-row">
              <q-item clickable tag="button" type="button" :active="folderId === folder.id" @click="folderId = folder.id">
                <q-item-section>{{ folder.name }}</q-item-section><q-item-section side>{{ folder.loadouts.length }}</q-item-section>
              </q-item>
              <q-btn v-if="recipes" flat dense round icon="delete_outline" :aria-label="`Delete folder ${folder.name}`" @click="deleteFolderTarget = folder" />
            </div>
          </q-list>
          <q-input v-model="newFolder" label="New folder name" maxlength="120" dense dark outlined @keyup.enter="createFolder" />
          <q-btn flat no-caps icon="create_new_folder" label="Create folder" :disable="!newFolder.trim()" @click="createFolder" />
        </section>
        <section>
          <h3>{{ selectedFolder?.name || `Saved ${plural}` }}</h3>
          <p v-if="!entries.length">No saved {{ plural }} in this view.</p>
          <ul v-else class="loadout-library-entries">
            <li v-for="{ entry, folder } in entries" :key="entry.id">
              <div><strong>{{ entry.document.name }}</strong><small v-if="!selectedFolder">{{ folder.name }}</small></div>
              <div class="loadout-library-actions">
                <q-btn color="positive" unelevated dense no-caps label="Load" :aria-label="`Load ${entry.document.name}`" @click="load(entry.document)" />
                <q-btn v-if="recipes" outline dense no-caps label="Overwrite" :aria-label="`Overwrite ${entry.document.name} with current recipe`"
                  :disable="!current" @click="overwriteTarget = { folderId: folder.id, entryId: entry.id, entry }" />
                <q-btn flat dense round icon="link" :aria-label="`Share ${entry.document.name}`" @click="$emit('share', entry.document)" />
                <q-btn flat dense round icon="download" :aria-label="`Export ${entry.document.name}`" @click="downloadJson(entry.document, entry.document.name)" />
                <q-btn v-if="recipes" flat dense round icon="delete_outline" :aria-label="`Delete recipe ${entry.document.name}`"
                  @click="deleteRecipeTarget = { folderId: folder.id, entryId: entry.id, entry }" />
              </div>
            </li>
          </ul>
          <div class="loadout-library-actions">
            <q-btn flat no-caps label="Import JSON" icon="upload_file" @click="fileInput?.click()" />
            <q-btn flat no-caps label="Export current JSON" icon="download" :disable="!current" @click="downloadJson(current, current.name)" />
            <q-btn v-if="selectedFolder?.loadouts.length" flat no-caps label="Export folder" icon="folder_zip" @click="exportFolder" />
            <input ref="fileInput" type="file" accept=".json,application/json" hidden @change="importFile" />
          </div>
          <form class="loadout-library-save" @submit.prevent="saveCurrent">
            <q-input v-model="name" :label="nameLabel" :placeholder="current?.name" maxlength="120" dense dark outlined />
            <q-btn type="submit" color="positive" unelevated no-caps icon="save" :label="`Save current ${singular}`" :disable="!current" />
          </form>
        </section>
      </q-card-section>
      <q-card-actions align="right"><q-btn v-close-popup flat no-caps label="Close" /></q-card-actions>
    </q-card>
  </q-dialog>
  <q-dialog v-if="recipes" :model-value="Boolean(overwriteTarget)" @update:model-value="value => { if (!value) overwriteTarget = null; }">
    <q-card dark class="loadout-library-confirm">
      <q-card-section><h2>Overwrite {{ overwriteTarget?.entry.document.name }}?</h2><p>Replace its saved steps and containers with the current recipe. The saved recipe keeps its existing name.</p></q-card-section>
      <q-card-actions align="right">
        <q-btn flat no-caps label="Cancel" @click="overwriteTarget = null" />
        <q-btn color="positive" unelevated no-caps label="Overwrite recipe" @click="overwriteCurrent" />
      </q-card-actions>
    </q-card>
  </q-dialog>
  <q-dialog v-if="recipes" :model-value="Boolean(deleteRecipeTarget)" @update:model-value="value => { if (!value) deleteRecipeTarget = null; }">
    <q-card dark class="loadout-library-confirm">
      <q-card-section><h2>Delete {{ deleteRecipeTarget?.entry.document.name }}?</h2><p>This saved recipe will be removed from its folder.</p></q-card-section>
      <q-card-actions align="right">
        <q-btn flat no-caps label="Cancel" @click="deleteRecipeTarget = null" />
        <q-btn color="negative" unelevated no-caps label="Delete recipe" @click="deleteRecipe" />
      </q-card-actions>
    </q-card>
  </q-dialog>
  <q-dialog v-if="recipes" :model-value="Boolean(deleteFolderTarget)" @update:model-value="value => { if (!value) deleteFolderTarget = null; }">
    <q-card dark class="loadout-library-confirm">
      <q-card-section><h2>Delete folder {{ deleteFolderTarget?.name }}?</h2><p>This also removes {{ deleteFolderTarget?.loadouts.length || 0 }} saved {{ deleteFolderTarget?.loadouts.length === 1 ? 'recipe' : 'recipes' }} in the folder.</p></q-card-section>
      <q-card-actions align="right">
        <q-btn flat no-caps label="Cancel" @click="deleteFolderTarget = null" />
        <q-btn color="negative" unelevated no-caps label="Delete folder" @click="deleteFolder" />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { computed, ref } from 'vue';
import { useQuasar } from 'quasar';
import { downloadLoadoutJson, readLoadoutFolders, validateLoadoutDocument, writeLoadoutFolders } from './loadout-documents.js';
import { readDocumentFile } from './shared-document.js';
import { downloadPurchaseJson, readPurchaseFolders, validatePurchasePlan, writePurchaseFolders } from './purchase-orders.js';

import { downloadRecipeJson, readRecipeFolders, validateRecipe, writeRecipeFolders } from './chemistry-recipes.js';

const props = defineProps({ modelValue: Boolean, current: Object, slots: Array, recipes: Boolean, purchasePlans: Boolean });
const singular = props.recipes ? 'recipe' : props.purchasePlans ? 'purchase plan' : 'loadout';
const plural = `${singular}s`;
const title = props.recipes ? 'Load / Save Recipes' : props.purchasePlans ? 'Load / Save Purchase Plans' : 'Load / Save Loadouts';
const nameLabel = props.recipes ? 'Recipe name' : props.purchasePlans ? 'Plan name' : 'Loadout name';
const titleId = `${singular.replaceAll(' ', '-')}-library-title`;
const folderKey = props.purchasePlans ? 'plans' : plural;
const folderKind = props.recipes ? 'gruntzmapper-chemistry-recipe-folder' : props.purchasePlans
  ? 'gruntzmapper-purchase-folder' : 'gruntzmapper-loadout-folder';
const downloadJson = props.recipes ? downloadRecipeJson : props.purchasePlans ? downloadPurchaseJson : downloadLoadoutJson;
const readFolders = props.recipes ? readRecipeFolders : props.purchasePlans ? readPurchaseFolders : readLoadoutFolders;
const writeFolders = props.recipes ? writeRecipeFolders : props.purchasePlans ? writePurchaseFolders : writeLoadoutFolders;
const validate = props.recipes ? validateRecipe : props.purchasePlans ? validatePurchasePlan : (document) => validateLoadoutDocument(document, props.slots);
const emit = defineEmits(['update:modelValue', 'load', 'saved', 'share']);
const $q = useQuasar();
const folders = ref(readFolders());
const folderId = ref('');
const newFolder = ref('');
const name = ref('');
const fileInput = ref(null);
const overwriteTarget = ref(null);
const deleteRecipeTarget = ref(null);
const deleteFolderTarget = ref(null);
const selectedFolder = computed(() => folders.value.find((folder) => folder.id === folderId.value));
const entries = computed(() => (selectedFolder.value ? [selectedFolder.value] : folders.value)
  .flatMap((folder) => folder.loadouts.map((entry) => ({ entry, folder }))));
const newId = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const reportError = (error) => $q.notify({ message: error.message, color: 'negative', position: 'bottom' });

function persist(next) {
  writeFolders(next);
  folders.value = next;
}

function uniqueName(requested) {
  const names = new Set(folders.value.map(({ name }) => name.toLowerCase()));
  let result = requested;
  for (let suffix = 2; names.has(result.toLowerCase()); suffix++) result = `${requested} (${suffix})`;
  return result;
}

function createFolder() {
  const trimmed = newFolder.value.trim();
  if (!trimmed) return;
  try {
    const folder = { id: newId(), name: uniqueName(trimmed), loadouts: [] };
    persist([...folders.value, folder]);
    folderId.value = folder.id;
    newFolder.value = '';
  } catch (error) { reportError(error); }
}

function save(document) {
  const fallback = folders.value.find(({ name }) => name.toLowerCase() === 'uncategorized');
  const target = selectedFolder.value || fallback || { id: newId(), name: 'Uncategorized', loadouts: [] };
  const updated = { ...target, loadouts: [{ id: newId(), document }, ...target.loadouts] };
  const existing = folders.value.some(({ id }) => id === updated.id);
  persist(existing ? folders.value.map((folder) => folder.id === updated.id ? updated : folder) : [...folders.value, updated]);
  folderId.value = updated.id;
}

function saveCurrent() {
  if (!props.current) return;
  try {
    const document = validate({ ...props.current, name: name.value.trim() || props.current.name });
    save(document);
    name.value = '';
    emit('saved', document.name);
    $q.notify({ message: `Saved ${document.name}.`, color: 'positive', position: 'bottom' });
  } catch (error) { reportError(error); }
}

function overwriteCurrent() {
  const target = overwriteTarget.value;
  if (!target || !props.current) return;
  try {
    const document = validate({ ...props.current, name: target.entry.document.name });
    persist(folders.value.map((folder) => folder.id === target.folderId ? {
      ...folder,
      loadouts: folder.loadouts.map((entry) => entry.id === target.entryId ? { ...entry, document } : entry),
    } : folder));
    overwriteTarget.value = null;
    $q.notify({ message: `Overwrote ${document.name}.`, color: 'positive', position: 'bottom' });
  } catch (error) { reportError(error); }
}

function deleteRecipe() {
  const target = deleteRecipeTarget.value;
  if (!target) return;
  const folder = folders.value.find(({ id }) => id === target.folderId);
  if (!folder) return;
  const next = folders.value.map((entry) => entry.id === target.folderId
    ? { ...entry, loadouts: entry.loadouts.filter(({ id }) => id !== target.entryId) } : entry);
  persist(next);
  deleteRecipeTarget.value = null;
  $q.notify({ message: `Deleted ${target.entry.document.name}.`, color: 'positive', position: 'bottom' });
}

function deleteFolder() {
  const target = deleteFolderTarget.value;
  if (!target) return;
  persist(folders.value.filter(({ id }) => id !== target.id));
  if (folderId.value === target.id) folderId.value = '';
  deleteFolderTarget.value = null;
  $q.notify({ message: `Deleted folder ${target.name}.`, color: 'positive', position: 'bottom' });
}

function load(document) {
  try {
    emit('load', validate(document));
    emit('update:modelValue', false);
  } catch (error) { reportError(error); }
}

function exportFolder() {
  const folder = selectedFolder.value;
  downloadJson({
    kind: folderKind, version: 1, name: folder.name, [folderKey]: folder.loadouts.map(({ document }) => document),
  }, folder.name);
}

async function importFile(event) {
  const [file] = event.target.files;
  event.target.value = '';
  if (!file) return;
  try {
    const data = await readDocumentFile(file, singular);
    if (data?.kind === folderKind) {
      if (data.version !== 1 || !Array.isArray(data[folderKey]) || data[folderKey].length > 1000) throw new Error(`This is not a supported ${singular} folder.`);
      const folder = {
        id: newId(), name: uniqueName(typeof data.name === 'string' && data.name.trim() ? data.name.trim().slice(0, 120) : 'Imported'),
        loadouts: data[folderKey].map((document) => ({ id: newId(), document: validate(document) })),
      };
      persist([...folders.value, folder]);
      folderId.value = folder.id;
    } else {
      const document = validate(data);
      save(document);
      load(document);
    }
  } catch (error) { reportError(error); }
}
</script>

<style scoped>
.loadout-library { width:min(100%, 840px); max-width:calc(100vw - 32px); background:var(--color-surface-dialog); }
h2,h3 { margin:0 0 var(--space-2); line-height:1.25; }
h2 { font-size:1.25rem; }
h3 { font-size:1rem; }
.loadout-library-columns { display:grid; grid-template-columns:minmax(140px,1fr) minmax(0,2.5fr); gap:var(--space-4); }
.loadout-library-folders .q-item { width:100%; font:inherit; color:inherit; background:transparent; border:0; cursor:pointer; text-align:left; }
.loadout-library-folder-row { display:flex; align-items:center; }
.loadout-library-folder-row .q-item { flex:1; min-width:0; }
.loadout-library-confirm { width:min(100%, 520px); max-width:calc(100vw - 32px); background:var(--color-surface-dialog); }
.loadout-library-confirm p { color:var(--color-text-soft); }
.loadout-library-folders .q-item--active { color:var(--color-positive-outline); background:var(--color-surface-control); }
.loadout-library-folders .q-field { margin-top:var(--space-3); }
.loadout-library-entries { display:grid; gap:var(--space-2); margin:0; padding:0; list-style:none; }
.loadout-library-entries li { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:var(--space-2); padding:var(--space-2); border:1px solid var(--color-border-subtle); border-radius:var(--radius-control); overflow-wrap:anywhere; }
.loadout-library-entries small { display:block; color:var(--color-text-soft); }
.loadout-library-actions { display:flex; flex-wrap:wrap; align-items:center; gap:var(--space-1); }
.loadout-library-save { display:flex; flex-wrap:wrap; gap:var(--space-2); margin-top:var(--space-3); }
.loadout-library-save .q-field { flex:1 1 180px; }
@media (max-width:650px) { .loadout-library-columns { grid-template-columns:1fr; } }
</style>
