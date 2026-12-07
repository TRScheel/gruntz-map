import assert from 'node:assert/strict';
import test from 'node:test';
import { validateLoadoutDocument } from '../src/loadout-documents.js';
import { readLoadoutRecipeOutputs } from '../src/loadout-recipe-output.js';
import { duplicatePackedGear, loadoutSourceOptions, fillLoadoutSource, planLoadoutSources } from '../src/loadout-sources.js';
import { storageAccepts, storageIsFull } from '../src/loadout-storage.js';

const attachment = { id: 'Obj.Item.Attachable.Example', slug: 'attachment', name: 'Rail sight', attachmentSlot: 1 };
const spare = { id: 'Obj.Item.Attachable.Spare', slug: 'spare', name: 'Alternate rail sight', attachmentSlot: 1 };
const catalog = new Map([[attachment.slug, attachment], [spare.slug, spare]]);
const included = { id: 'atm-rifle.scope', slug: 'attachment', kind: 'Attach', count: 1, stock: 1 };
const products = {
  atmMaps: ['map'],
  qmMaps: [],
  items: {
    rifle: { offers: [{ id: 'atm-rifle', packId: 'pack-rifle', kind: 'atm', label: 'Rifle kit', price: 400, stock: 1, includes: [included] }] },
    attachment: { offers: [{ id: 'atm-attachment', packId: 'pack-attachment', kind: 'atm', label: 'Rail sight', price: 90, stock: 1 }] },
    spare: { offers: [{ id: 'atm-spare', packId: 'pack-spare', kind: 'atm', label: 'Alternate rail sight', price: 100, stock: 1 }] },
  },
};

test('bundle attachments fill once and their price is included in the parent purchase', () => {
  const rifle = { slug: 'rifle', name: 'Rifle', sourceId: 'atm-rifle' };
  const [atm] = loadoutSourceOptions(rifle, products, 'map', new Map());
  fillLoadoutSource(rifle, atm, catalog);
  fillLoadoutSource(rifle, atm, catalog);
  assert.equal(rifle.children.length, 1);
  const plan = planLoadoutSources({ rightHand: rifle }, products, 'map', new Map());
  assert.equal(plan.byItem.get(rifle.children[0]).label, 'Included with Rifle');
  assert.equal(plan.costs.atm, 400);

  fillLoadoutSource(rifle, { id: 'map' }, catalog);
  assert.equal(rifle.children, undefined);
  rifle.children = [{ name: spare.name, slug: spare.slug, kind: 'Attach' }];
  fillLoadoutSource(rifle, atm, catalog);
  assert.equal(rifle.children.length, 1);
  assert.equal(rifle.children[0].slug, spare.slug);
  assert.equal(planLoadoutSources({ rightHand: rifle }, products, 'map', new Map()).costs.atm, 500);
});

test('duplicate packed gear keeps its nested items and clears claims to free starting gear', () => {
  const sample = { slug: 'bag', name: 'Bag', kind: 'With', spawned: true, includedFrom: 'atm-kit', children: [
    { slug: 'pill', name: 'Coag pill', kind: 'With', sourceId: 'spawn', recipe: { name: 'Coag', form: 'pill', mixture: { Coagulex: 150 } } },
  ] };
  const copy = duplicatePackedGear(sample);
  assert.equal(copy.spawned, false);
  assert.equal(copy.includedFrom, undefined);
  assert.equal(copy.children[0].sourceId, undefined);
  copy.children[0].recipe.mixture.Coagulex = 200;
  assert.equal(sample.children[0].recipe.mixture.Coagulex, 150);
});

test('packing obeys space and pill-bottle item restrictions', () => {
  const pill = { id: 'Obj.Item.ReagentContainer.Pill.Custom1', slug: 'pill', size: 'Tiny' };
  const bottle = { id: 'Obj.Item.ReagentContainer.Glass.Bottle', slug: 'bottle', size: 'Small' };
  const storage = { space: 2, holds: ['Obj.Item.ReagentContainer.Pill'], maxSize: 'Small' };
  const items = new Map([[pill.slug, pill]]);
  const sources = new Map();
  const packed = [{ slug: pill.slug, kind: 'With' }];
  assert.equal(storageAccepts(storage, pill, packed, items, sources), true);
  assert.equal(storageAccepts(storage, bottle, [], items, sources), false);
  assert.equal(storageIsFull(storage, [...packed, ...packed], items, sources), true);
});

test('saved recipes replay into doses that survive loadout export and import', () => {
  const recipes = [{ id: 'lab', name: 'Lab', loadouts: [{ document: {
    kind: 'gruntzmapper-chemistry-recipe', version: 1, name: 'Coag',
    steps: [
      { action: 'mix', reagents: [{ name: 'Coagulation Factor', amount: 2 }, { name: 'Iron', amount: 2 }, { name: 'Sodium', amount: 2 }] },
      { action: 'pills', count: 2, amount: 1.5 },
      { action: 'bottles', count: 1, amount: 3 },
    ],
  } }] }];
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => JSON.stringify(recipes) } });
  try {
    const [pill, bottle] = readLoadoutRecipeOutputs();
    assert.deepEqual(pill.recipe.mixture, { Coagulex: 150 });
    assert.deepEqual(bottle.recipe.mixture, { Coagulex: 300 });
    const saved = validateLoadoutDocument({
      kind: 'gruntzmapper-loadout', version: 1, draft: { leftHand: { ...pill, kind: 'With' } },
    }, [{ id: 'leftHand' }]);
    assert.deepEqual(saved.draft.leftHand.recipe.mixture, pill.recipe.mixture);
    assert.equal(loadoutSourceOptions(saved.draft.leftHand, products, 'map', new Map())[0].kind, 'craft');
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
    else delete globalThis.localStorage;
  }
});

test('export matches magazines to gun variants by their declared family', async () => {
  const { createItemComparisons } = await import('../scripts/item-comparisons.mjs');
  const rifleId = 'Obj.Item.Weapon.Gun.Rifle.Example.Army';
  const magId = 'Obj.Item.AmmoMagazine.Rifle.Example';
  const sightId = 'Obj.Item.Attachable.Example';
  const parse = (body) => Object.fromEntries([...body.matchAll(/(\w+)="([^"]*)"/g)].map(([, key, value]) => [key, value]));
  const definitions = new Map([
    [rifleId, { declaration: `<Entity><Item/><Gun><Feed Chamber="BoxMag"/><Attach Id="${sightId}"/></Gun></Entity>` }],
    [magId, { declaration: '<Entity><Item/><Magazine GunType="Obj.Item.Weapon.Gun.Rifle.Example"/></Entity>' }],
    [sightId, { declaration: '<Entity><Item/><Attachment Slot="0"/></Entity>' }],
  ]);
  const { loadout } = createItemComparisons({ items: [
    { id: rifleId, slug: 'rifle', name: 'Example rifle' },
    { id: magId, slug: 'magazine', name: 'Example magazine' },
    { id: sightId, slug: 'sight', name: 'Example muzzle attachment' },
  ] }, definitions, parse);
  const rifle = loadout.find(({ id }) => id === rifleId);
  assert.deepEqual(rifle.compatibleMagazines, [magId]);
  assert.deepEqual(rifle.compatibleAttachments, [sightId]);
  assert.equal(loadout.find(({ id }) => id === sightId).attachmentSlot, 0);
});
