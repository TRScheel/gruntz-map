import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compileMapSearch, describeMapSearchCandidate, mapSearchDisplayName, normalizeMapSearch,
} from '../src/map-search.js';

function matches(query, def, name, category = 'items') {
  const search = compileMapSearch(normalizeMapSearch(query));
  return search(describeMapSearchCandidate({ def, name, category }));
}

test('medical aliases find care supplies and leave named fixtures searchable on their own', () => {
  const airlock = 'Obj.Structure.Machinery.Door.Airlock.Medical';
  for (const query of ['medical', ' MEDS ', 'medical supplies', 'med gear']) {
    assert.equal(matches(query, 'Obj.Item.Tool.Surgery.Scalpel', 'scalpel'), true);
    assert.equal(matches(query, 'Obj.Item.ReagentContainer.Pill.Dexalin', 'pill'), true);
    assert.equal(matches(query, airlock, 'Medical Airlock', 'structures'), false);
    assert.equal(matches(query, 'Obj.Structure.Barricade.Handrail', 'handrail', 'structures'), false);
    assert.equal(matches(query, 'Obj.Item.Bedsheet.Medical', 'bedsheet'), false);
    assert.equal(matches(query, 'Obj.Item.Shard', 'glass shard'), false);
    assert.equal(matches(query, 'Obj.Item.Tool.Stamp.Cmo', 'chief medical officer stamp'), false);
  }
  assert.equal(matches('medical airlock', airlock, 'Medical Airlock', 'structures'), true);
  assert.equal(matches('handrails', 'Obj.Structure.Barricade.Handrail', 'handrail', 'structures'), true);
});

test('C4 aliases find stock plastic variants and keep other charges separately searchable', () => {
  for (const query of ['C4', 'c-4', 'c 4', 'plastic explosive', 'Plastic Explosives', 'explosive - plastic', 'plastic charge']) {
    for (const suffix of ['', '.Armed', '.Hybrisa.Mining']) {
      assert.equal(matches(query, 'Obj.Item.Explosive.Plastic' + suffix, 'plastic explosives'), true);
    }
    assert.equal(matches(query, 'Obj.Item.Explosive.Plastic.BreachingCharge', 'breaching charge'), false);
    assert.equal(matches(query, 'Obj.Item.Explosive.Plastic.BreachingCharge.Rubber', 'X17 riot charge'), false);
  }
  assert.equal(matches('X-17', 'Obj.Item.Explosive.Plastic.BreachingCharge.Rubber', 'X17 riot charge'), true);
});

test('visible words, definitions and categories stay distinct', () => {
  assert.equal(matches('bar', 'Obj.Item.Tool.Crowbar', 'crowbar'), false);
  assert.equal(matches('bar', 'Obj.Item.Food.Bar', 'MEAT Bar'), true);
  assert.equal(matches('constructor', 'Obj.Item.Tool.Crowbar', 'crowbar'), false);
  assert.equal(matches('autoname', 'Obj.Structure.Camera.Autoname', 'camera', 'structures'), false);
  assert.equal(matches('Obj.Structure.Camera.Autoname', 'Obj.Structure.Camera.Autoname', 'camera', 'structures'), true);
  assert.equal(matches('tool', 'Obj.Item.Tool.Pen', 'pen'), false);
  assert.equal(matches('gear', 'Obj.Item.Clothing.Mask.Cigarette', 'cigarette'), false);
  assert.equal(matches('weapon', 'Obj.Item.Weapon.Twohanded.FoldedMetalChair', 'folding chair'), false);
  assert.equal(matches('M-41A', 'Obj.Item.Weapon.Gun.Rifle.M41A', 'M41A pulse rifle'), true);
  assert.equal(matches('M-41A', 'Obj.Item.AmmoMagazine.Rifle.M41A', 'M41A magazine'), false);
  assert.equal(matches('M-41A mag', 'Obj.Item.AmmoMagazine.Rifle.Ap', 'M41A AP magazine'), true);
  assert.equal(matches('M41A magazine', 'Obj.Item.AmmoBox.Magazine.M41ae2', 'M41AE2 magazine'), false);
  assert.equal(matches('magazine', 'Obj.Item.AmmoBox.Magazine.Misc.Mre.Upp', 'box of PAVN rations'), false);
  assert.equal(matches('trench', 'Obj.Item.Clothing.Suit.Trench', 'trench coat'), false);
  assert.equal(matches('water bottle', 'Obj.Item.ReagentContainer.Food.Drinks.Cans.Waterbottle', 'Bottled Spring Water'), true);
  assert.equal(matches('LZ', 'Obj.DockingPort.Stationary.MarineDropship.Lz2', 'LZ2 Landing Zone', 'structures'), true);
});

test('wire finds wirecutters and loose wire without opening up substring matches', () => {
  assert.equal(matches('wire', 'Obj.Item.Tool.Wirecutters', 'wirecutters'), true);
  assert.equal(matches('wire', 'Obj.Item.Tool.Wirecutters.Tactical', 'tactical wirecutters'), true);
  assert.equal(matches('wire', 'Obj.Item.Stack.Wire', 'heavy duty wire'), true);
  assert.equal(matches('wire', 'Obj.Structure.WirelessRadio', 'wireless radio', 'structures'), false);
  assert.equal(matches('wire cutters', 'Obj.Item.Stack.Wire', 'heavy duty wire'), false);
});

test('health aliases preserve drug qualifiers and identify generically named pills', () => {
  const dexalin = 'Obj.Item.ReagentContainer.Pill.Dexalin';
  const dexalinPlus = 'Obj.Item.ReagentContainer.Hypospray.Autoinjector.DexalinP';
  assert.equal(matches('dex', dexalin, 'pill'), true);
  assert.equal(matches('dex', dexalinPlus, 'dexalin plus autoinjector'), false);
  assert.equal(matches('dex +', dexalinPlus, 'dexalin plus autoinjector'), true);
  assert.equal(matches('oxy', 'Obj.Structure.ReagentDispensers.Tank.Oxygen', 'oxygen tank', 'structures'), false);
  assert.equal(matches(' O− blood ', 'Obj.Item.ReagentContainer.Blood.Ominus', 'O- blood pack'), true);
  assert.equal(matches('O- blood', 'Obj.Item.ReagentContainer.Blood.Empty', 'empty blood pack'), false);
  assert.equal(mapSearchDisplayName({ def: dexalin, name: 'pill' }), 'dexalin pill');
});

test('cash amounts match only the requested denomination', () => {
  for (const query of ['$50', '$ 50', '50 spacecash', '50 dollars']) {
    assert.equal(compileMapSearch(normalizeMapSearch(query))({ category: 'cash', denomination: 50 }), true);
    assert.equal(compileMapSearch(normalizeMapSearch(query))({ category: 'cash', denomination: 200 }), false);
  }
  assert.equal(matches('money', 'Obj.Item.Spacecash.Ewallet', 'cash card'), false);
  assert.equal(matches('moneybag', 'Obj.Item.Storage.Moneybag', 'Money bag'), true);
});
