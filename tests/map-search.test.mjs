import test from 'node:test';
import assert from 'node:assert/strict';
import {
  describeMapSearchCandidate, mapSearchDisplayName, normalizeMapSearch, prepareMapSearch,
} from '../src/map-search.js';

function matches(query, def, name, category = 'items') {
  const { rank } = prepareMapSearch(normalizeMapSearch(query));
  return rank(describeMapSearchCandidate({ def, name, category })) >= 0;
}

test('medical aliases find care supplies while fixtures require an advanced prop filter', () => {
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
  assert.equal(matches('medical airlock', airlock, 'Medical Airlock', 'structures'), false);
  assert.equal(matches('b:c:props;medical airlock', airlock, 'Medical Airlock', 'structures'), true);
  assert.equal(matches('b:c:props;handrails', 'Obj.Structure.Barricade.Handrail', 'handrail', 'structures'), true);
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
  assert.equal(matches('bar', 'Obj.Item.Tool.Crowbar', 'crowbar'), true);
  assert.equal(matches('bar', 'Obj.Item.Food.Bar', 'MEAT Bar'), true);
  assert.equal(matches('constructor', 'Obj.Item.Tool.Crowbar', 'crowbar'), false);
  assert.equal(matches('autoname', 'Obj.Structure.Camera.Autoname', 'camera', 'structures'), false);
  assert.equal(matches('Obj.Item.Tool.Crowbar', 'Obj.Item.Tool.Crowbar', 'crowbar'), true);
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

test('wire finds wirecutters and loose wire while excluding props', () => {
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
    assert.equal(prepareMapSearch(normalizeMapSearch(query)).rank({ category: 'cash', denomination: 50 }) >= 0, true);
    assert.equal(prepareMapSearch(normalizeMapSearch(query)).rank({ category: 'cash', denomination: 200 }), -1);
  }
  assert.equal(matches('money', 'Obj.Item.Spacecash.Ewallet', 'cash card'), false);
  assert.equal(matches('moneybag', 'Obj.Item.Storage.Moneybag', 'Money bag'), true);
});

test('cash searches include registers as random till amounts', () => {
  const register = describeMapSearchCandidate({
    def: 'Obj.Structure.Prop.CashRegister',
    name: 'digital cash register',
    category: 'structures',
    cashRegister: { minimumCount: 500, maximumCount: 1000, referencePlayers: 50, minimumPlayers: 50 },
  });
  assert(prepareMapSearch(normalizeMapSearch('cash')).rank(register) >= 0);
  assert.equal(mapSearchDisplayName(register), 'digital cash register · random cash amount (50-player reference; minimum 50 players)');
  assert.equal(prepareMapSearch(normalizeMapSearch('cash')).rank(describeMapSearchCandidate({
    def: 'Obj.Structure.Prop.CashRegister.Broken', name: 'digital cash register', category: 'structures',
  })), -1);
});

test('visible names rank exact first, whole words second, and partial matches third', () => {
  const { rank } = prepareMapSearch(normalizeMapSearch('wire'));
  const classify = (name) => describeMapSearchCandidate({ def: 'Obj.Item.Tool.Wire', category: 'items', name });
  assert.deepEqual(['wire', 'heavy duty wire', 'wirecutters', 'pliers'].map((name) => rank(classify(name))), [2, 1, 0, -1]);
});

test('advanced search combines categories, alternatives, exclusions and required conditions', () => {
  const rifle = 'Obj.Item.Weapon.Gun.Rifle.M41A';
  const round = 'Obj.Item.AmmoMagazine.Rifle.M41A';
  assert.equal(matches('b: c: guns ; m4', rifle, 'M41A pulse rifle'), true);
  assert.equal(matches('b:c:guns;m4', round, 'M41A magazine'), false);
  assert.equal(matches('m4,p90,--c:guns', rifle, 'M41A pulse rifle'), true);
  assert.equal(matches('m4,p90,--c:guns', round, 'M41A magazine'), false);
  assert.equal(matches('c:magazines,-empty', round, 'empty M41A magazine'), false);
  assert.equal(matches('c:magazines,-empty', round, 'M41A magazine'), true);
  assert.equal(matches('n:medical', 'Obj.Item.Tool.Stamp.Cmo', 'chief medical officer stamp'), true);
});

test('only positive prop categories opt into placed fixtures and invalid filters give feedback', () => {
  const door = describeMapSearchCandidate({
    def: 'Obj.Structure.Machinery.Door.Airlock.Medical', name: 'Medical Airlock', category: 'structures', fixture: 'door',
  });
  for (const query of ['medical airlock', 'n:airlock', 'airlock,-c:props', 'airlock,c:items']) {
    assert.equal(prepareMapSearch(normalizeMapSearch(query)).rank(door), -1, query);
  }
  for (const query of ['b:c:doors;med', 'b:c:structures;airlock', 'airlock,--c:props', 'c:props']) {
    assert.equal(prepareMapSearch(normalizeMapSearch(query)).rank(door) >= 0, true, query);
  }
  for (const query of ['b:c:guns', 'c:unknown', 'm:steel', 'c:', 'c:guns,']) {
    const search = prepareMapSearch(normalizeMapSearch(query));
    assert(search.error, query);
    assert.equal(search.rank(door), -1, query);
  }
});

test('category prefixes match all applicable categories without replacing exact categories', () => {
  const rifle = 'Obj.Item.Weapon.Gun.Rifle.M41A';
  const vest = 'Obj.Item.Clothing.Suit.Armor.Vest';
  assert.equal(matches('c:g', rifle, 'M41A pulse rifle'), true);
  assert.equal(matches('c:g', vest, 'armored vest'), true);
  assert.equal(matches('c:g', 'Obj.Item.AmmoMagazine.Rifle.M41A', 'M41A magazine'), false);
  assert.equal(matches('c:gun', vest, 'armored vest'), false);
  assert.equal(matches('b:c:ge;vest', vest, 'armored vest'), true);
});
