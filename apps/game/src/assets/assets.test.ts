import {describe, expect, it} from 'vitest';
import * as THREE from 'three';
import {OPERATORS, WEAPONS, WEAPON_LOOKS} from '@dreamfall/content';
import {
  ASSET_MANIFEST, SCULTA_PROPS, allAssetRefs, assetEntry, assetIds,
  parseAssetId, resolveAssetUrl, scultaPropIds, scultaPropUrl,
  extraAssetEntry,
} from './manifest';
import {createAssetLoader, normalizeToHeight, applyWeaponLods,
  setWeaponLodLevel, WEAPON_LOD_DISTANCES} from './loader';
import {proceduralFallback} from './fallback';

const meshCount = (g: THREE.Object3D) => {
  let n = 0; g.traverse((o) => { if (o instanceof THREE.Mesh) n++; }); return n;
};

describe('asset manifest', () => {
  it('covers 18 operators, 28 weapons, 16 looks, 9 enemies, 9 props', () => {
    expect(assetIds('operator')).toHaveLength(18); // +Mila 0.24.22
    expect(assetIds('weapon')).toHaveLength(28); // +Heart-X
    expect(assetIds('weaponLook')).toHaveLength(16);
    expect(assetIds('enemy')).toHaveLength(9);
    expect(assetIds('prop')).toHaveLength(9); // +3 Mila plushies
    expect(assetIds('banner')).toHaveLength(6);
    expect(assetIds('terrain')).toHaveLength(25); // +8 castle shell 0.24.12, +3 drawbridge 0.24.28
    expect(ASSET_MANIFEST.counts.total).toBe(77); // +Mila +Heart-X 0.24.22
  });
  it('matches content ids (operators, weapons, looks)', () => {
    expect(assetIds('operator').sort()).toEqual(OPERATORS.map((o) => o.id).sort());
    expect(assetIds('weapon').sort()).toEqual(WEAPONS.map((w) => w.id).sort());
    expect(assetIds('weaponLook').sort()).toEqual(WEAPON_LOOKS.map((l) => l.id).sort());
    for (const look of WEAPON_LOOKS)
      expect(assetEntry('weaponLook', look.id)?.weaponId).toBe(look.weaponId);
  });
  it('has 3 enemies per level and well-formed .glb paths', () => {
    for (const level of ['clock', 'burrow', 'void'])
      expect(Object.values(ASSET_MANIFEST.enemies)
        .filter((e) => e.level === level)).toHaveLength(3);
    for (const ref of allAssetRefs()) {
      const entry = assetEntry(ref.category, ref.id)!;
      expect(entry.path).toMatch(/^(operators|weapons|enemies|props)(\/(banners|terrain|extras))?\/[\w-]+\.glb$/);
      expect(entry.url).toBe(`models/${entry.path}`);
      expect(entry.bytes).toBeGreaterThan(1000);
    }
  });
  it('registers authored comparison models (HQ/teapot/stock)', () => {
    const extras = ASSET_MANIFEST.extras.wonderlandEnemies as unknown as
      Record<string, {path: string; authored?: boolean;
        animations?: readonly string[]}>;
    expect(extras['cheshire-hq']?.path).toBe('enemies/cheshire-hq.glb');
    expect(extras['cheshire-hq']?.authored).toBe(true);
    expect(extras['cheshire-hq']?.animations)
      .toEqual(expect.arrayContaining(['Idle', 'Walk', 'Attack', 'Hit', 'Death']));
    expect(extras['neon-royal-teapot']?.path)
      .toBe('enemies/neon-royal-teapot.glb');
    expect(extras['neon-royal-teapot']?.authored).toBe(true);
    const stock = assetEntry('operator', 'xfactor-stock') as unknown as
      {path: string; authored?: boolean;
        animations?: readonly string[]} | undefined;
    expect(stock?.path).toBe('operators/xfactor-stock.glb');
    expect(stock?.authored).toBe(true);
    // 0.24.9 xFactor B2 0.04: full 16-clip suite.
    expect(stock?.animations).toHaveLength(16);
    expect(stock?.animations).toEqual(expect.arrayContaining(
      ['Idle', 'Run', 'Jump_Start', 'Weapon_Aim', 'Weapon_Fire',
       'Weapon_Reload', 'Death', 'WallLean', 'RooftopCrouch']));
    const chris = assetEntry('operator', 'chris') as unknown as
      {authored?: boolean; animations?: readonly string[]} | undefined;
    expect(chris?.authored).toBe(true);
    // 0.24.17 Chris v0.05: 16 clips (+Code_Deploy/Music_Overdrive).
    expect(chris?.animations).toHaveLength(16);
    expect(chris?.animations).toEqual(expect.arrayContaining(
      ['Idle', 'Run', 'Jump_Start', 'Weapon_Aim', 'Weapon_Fire',
       'Weapon_Reload', 'Death', 'Code_Deploy', 'Music_Overdrive']));
    expect(ASSET_MANIFEST.counts.extras).toBe(42); // 0.24.28: +3 drawbridge LODs
    // 0.24.3 tea table (4 clips) + split cover cups.
    const props = ASSET_MANIFEST.extras.wonderlandProps as unknown as
      Record<string, {path: string; authored?: boolean;
        animations?: readonly string[]}>;
    expect(props['wonderland-tea-party']?.authored).toBe(true);
    expect(props['wonderland-tea-party']?.animations).toEqual(
      expect.arrayContaining(
        ['idle','cups_rattle','table_shake','chair_tip']));
    expect(assetEntry('terrain','wonderland-tea-cups')?.path)
      .toBe('props/terrain/wonderland-tea-cups.glb');
    expect(assetIds('operatorPreview')).toEqual([]);
    // 0.24.28 castle pack v0.4.0 final pass under the same 8
    // shell ids + animated drawbridge LOD0/1/2. Manifest
    // triangles count unique meshes; kit draw tris are ext
    // 67142/31180/2628, hall 19775/9735/2317, causeway
    // 1536/350, drawbridge 5712/1468/152.
    const castle=(id:string)=>assetEntry('terrain',id) as unknown as
      {authored?:boolean;animations?:readonly string[];
       triangles:number;bytes:number};
    for(const id of['wonderland-castle-exterior-lod0',
        'wonderland-castle-exterior'])
      expect(castle(id).animations,id).toEqual(expect.arrayContaining(
        ['gate_bars_retract','gate_bars_drop','banner_cloth_P',
         'heart_crest_pulse','suit_spire_rotate']));
    expect(castle('wonderland-castle-exterior-lod2').animations)
      .toEqual([]);
    for(const id of['wonderland-castle-hall-lod0',
        'wonderland-castle-hall'])
      expect(castle(id).animations,id).toEqual(expect.arrayContaining(
        ['banner_cloth_P','chandelier_sway_P',
         'light_shaft_breathe']));
    expect(castle('wonderland-castle-hall-lod2').animations)
      .toEqual([]);
    expect(castle('wonderland-castle-causeway').animations)
      .toEqual([]);
    for(const id of['wonderland-castle-drawbridge-lod0',
        'wonderland-castle-drawbridge'])
      expect(castle(id).animations,id).toEqual(expect.arrayContaining(
        ['drawbridge_lower','drawbridge_raise']));
    expect(castle('wonderland-castle-drawbridge-lod2').animations)
      .toEqual([]);
    expect(castle('wonderland-castle-exterior-lod0').triangles)
      .toBe(67142);
    expect(castle('wonderland-castle-exterior').triangles)
      .toBe(31180);
    expect(castle('wonderland-castle-exterior-lod2').triangles)
      .toBe(2628);
    expect(castle('wonderland-castle-hall-lod0').triangles)
      .toBe(18815);
    expect(castle('wonderland-castle-hall').triangles).toBe(7635);
    expect(castle('wonderland-castle-hall-lod2').triangles)
      .toBe(2317);
    expect(castle('wonderland-castle-causeway').triangles).toBe(1536);
    expect(castle('wonderland-castle-causeway-lod2').triangles)
      .toBe(350);
    // 0.24.10 Gearbound v3: playable clock, 16 clips, separated
    // Gear Repeater with Fire/Reload/Idle.
    const clock = assetEntry('operator', 'clock') as unknown as
      {path: string; authored?: boolean;
        animations?: readonly string[]} | undefined;
    expect(clock?.path).toBe('operators/clock.glb');
    expect(clock?.authored).toBe(true);
    expect(clock?.animations).toHaveLength(16);
    expect(clock?.animations).toEqual(expect.arrayContaining(
      ['Idle', 'Run', 'Jump_Start', 'Weapon_Aim', 'Weapon_Fire',
       'Weapon_Reload', 'Melee_GearFist', 'Guard', 'Death', 'Victory']));
    const repeater = assetEntry('weapon', 'gear-repeater') as unknown as
      {path: string; authored?: boolean;
        animations?: readonly string[]} | undefined;
    expect(repeater?.path).toBe('weapons/gear-repeater.glb');
    expect(repeater?.authored).toBe(true);
    expect(repeater?.animations).toEqual(
      expect.arrayContaining(['Fire', 'Reload', 'Idle']));
    // Weapons pack v3 nine + limited v4 three view GLBs.
    const views = ASSET_MANIFEST.extras.weaponViews as unknown as
      Record<string, {path: string; authored?: boolean;
        animations?: readonly string[]}>;
    expect(Object.keys(views).sort()).toEqual(
      ['chrono-loom','comet-bazooka','crown-of-teeth','echo-burst-rifle',
       'glitch-smg','monolith-lance','nightmare-sword','prism-beam',
       'pulse-rifle','scattergun','void-aquarium']);
    for (const [id, e] of Object.entries(views)) {
      expect(e.path, id).toBe(`weapons/${id}-view.glb`);
      expect(e.authored, id).toBe(true);
      expect(e.animations, id).toEqual(expect.arrayContaining(
        ['equip','fire','reload','inspect','idle']));
    }
    expect(views['nightmare-sword']?.animations).toEqual(
      expect.arrayContaining(['swing1','swing2','swing3','lunge']));
    expect(views['chrono-loom']?.animations).toEqual(
      expect.arrayContaining(['rewind']));
    expect(views['void-aquarium']?.animations).toEqual(
      expect.arrayContaining(['alt_fire']));
    expect(views['crown-of-teeth']?.animations).toEqual(
      expect.arrayContaining(['swing1','swing2','swing3','royal_drop']));
    // Limited world GLBs ride the roster weapons table now.
    for (const id of ['chrono-loom','void-aquarium','crown-of-teeth'])
      expect(assetEntry('weapon', id)?.path).toBe(`weapons/${id}.glb`);
    expect(assetIds('weaponView')).toHaveLength(11);
    // Chris models: Shadow Spade Knight (0.20, supplied zip), Trickster
    for (const id of ['card-knight-sentry','phantom-trickster']) {
      expect(extras[id]?.path).toBe(`enemies/${id}.glb`);
      expect(extras[id]?.authored).toBe(true);
      expect(extras[id]?.animations).toEqual(expect.arrayContaining(
        ['Idle','Walk','Attack','Hit','Death']));
    }
    expect(extras['phantom-trickster']?.animations).toEqual(
      expect.arrayContaining(['Attack_Scepter','Attack_Cloak','Teleport']));
  });
  it('0.24.19 queen 8 clips, alice 12, skin models resolvable', () => {
    const extras = ASSET_MANIFEST.extras.wonderlandEnemies as unknown as
      Record<string, {authored?: boolean; animations?: readonly string[];
        bytes?: number; triangles?: number}>;
    expect(extras['red-queen']?.authored).toBe(true);
    expect(extras['red-queen']?.animations).toHaveLength(8);
    expect(extras['red-queen']?.animations).toEqual(expect.arrayContaining(
      ['idle_regal','idle_enraged','glide','heartrend_arc',
       'royal_decree_volley','thorn_snare_slam','stagger','death_kneel']));
    // LOD0 53,999 + merged Heartrend 7,999 tris, meshopt+WebP shipped.
    expect(extras['red-queen']?.triangles).toBe(61998);
    expect(extras['red-queen']?.bytes).toBe(1546920);
    const alice = assetEntry('operator','alice-b') as unknown as
      {authored?: boolean; animations?: readonly string[]};
    expect(alice.authored).toBe(true);
    expect(alice.animations).toHaveLength(12);
    // Skin category resolves extras without touching canonical counts.
    expect(assetIds('skin').sort()).toEqual(['alice-mirror','card-knight-hearts','card-knight-spades','xfactor-alt']);
    expect(assetEntry('skin','xfactor-alt')?.path)
      .toBe('operators/xfactor-alt.glb');
    const alt = assetEntry('skin','xfactor-alt') as unknown as
      {authored?: boolean; animations?: readonly string[]};
    expect(alt.authored).toBe(true);
    expect(alt.animations).toHaveLength(14);
    expect(alt.animations).toEqual(expect.arrayContaining(
      ['Idle','Run','Jump_Start','Weapon_Aim','Weapon_Fire','Death']));
    expect(assetEntry('skin','card-knight-spades')?.path)
      .toBe('operators/card-knight-spades.glb');
    expect(assetEntry('skin','alice-mirror')?.path)
      .toBe('enemies/alice-mirror.glb');
    expect(parseAssetId('skin:card-knight-spades'))
      .toEqual({category:'skin',id:'card-knight-spades'});
    expect(resolveAssetUrl({category:'skin',id:'alice-mirror'},'/models/'))
      .toBe('/models/enemies/alice-mirror.glb');
    expect(extraAssetEntry('red-queen')?.path).toBe('enemies/red-queen.glb');
    expect(ASSET_MANIFEST.counts.total).toBe(77); // +Mila +Heart-X 0.24.22
  });
  it('parses asset ids and resolves urls', () => {
    expect(parseAssetId('operator:ego')).toEqual({category: 'operator', id: 'ego'});
    expect(parseAssetId('enemy:nope')).toBeUndefined();
    expect(parseAssetId('banner:bn-x')).toEqual({category:'banner',id:'bn-x'});
    expect(parseAssetId('terrain:dream-gate')).toEqual({category:'terrain',id:'dream-gate'});
    expect(parseAssetId('ego')).toBeUndefined();
    expect(resolveAssetUrl({category: 'operator', id: 'ego'}, '/models/'))
      .toBe('/models/operators/ego.glb');
    expect(resolveAssetUrl({category: 'prop', id: 'jump-pad'}, 'https://cdn.example/m'))
      .toBe('https://cdn.example/m/props/jump-pad.glb');
  });
});

describe('procedural fallbacks', () => {
  it('builds a non-empty group for every manifest asset', () => {
    for (const ref of allAssetRefs())
      expect(meshCount(proceduralFallback(ref)), `${ref.category}:${ref.id}`)
        .toBeGreaterThan(2);
  });
  it('operator fallback stands ~1.9m+ at origin facing +Z', () => {
    const box = new THREE.Box3().setFromObject(
      proceduralFallback({category: 'operator', id: 'ego'}));
    expect(box.min.y).toBeGreaterThan(-0.05);
    expect(box.max.y).toBeGreaterThan(1.9);
  });
});

describe('asset loader', () => {
  it('returns glb clones and caches the master', async () => {
    let calls = 0;
    const loader = createAssetLoader({
      baseUrl: '/models/',
      loadGltf: async () => {
        calls++;
        const g = new THREE.Group();
        g.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1)));
        return g;
      },
    });
    const a = await loader.loadOperator('ego');
    const b = await loader.loadOperator('ego');
    expect(a.source).toBe('glb');
    expect(a.url).toBe('/models/operators/ego.glb');
    expect(calls).toBe(1);
    expect(a.group).not.toBe(b.group);
    expect(meshCount(a.group)).toBe(1);
  });
  it('falls back procedurally when the GLB fails, and retries next load', async () => {
    let calls = 0;
    const loader = createAssetLoader({
      loadGltf: async () => { calls++; throw new Error('404'); },
    });
    const a = await loader.loadEnemy('cog-sentry');
    expect(a.source).toBe('fallback');
    expect(meshCount(a.group)).toBeGreaterThan(2);
    await loader.loadEnemy('cog-sentry');
    expect(calls).toBe(2); // failure not cached
  });
  it('weapon look wins over base weapon; unknown id falls back', async () => {
    const seen: string[] = [];
    const loader = createAssetLoader({
      baseUrl: '/models/',
      loadGltf: async (url) => { seen.push(url); return new THREE.Group(); },
    });
    await loader.loadWeapon('pulse-rifle', 'w-neonx');
    await loader.loadWeapon('pulse-rifle');
    expect(seen).toEqual(['/models/weapons/w-neonx.glb', '/models/weapons/pulse-rifle.glb']);
    const unknown = await loader.loadById('operator:does-not-exist');
    expect(unknown.source).toBe('fallback');
    await expect(loader.load({category: 'operator', id: 'nope'}, {fallback: false}))
      .rejects.toThrow();
  });
  it('normalizeToHeight scales and grounds a group', () => {
    const g = new THREE.Group();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 1));
    mesh.position.y = 3; g.add(mesh);
    normalizeToHeight(g, 1);
    const box = new THREE.Box3().setFromObject(g);
    expect(box.max.y - box.min.y).toBeCloseTo(1, 5);
    expect(box.min.y).toBeCloseTo(0, 5);
  });
});

describe('weapons pack LOD switching (v3)', () => {
  const fakeWorldGlb = () => {
    const root = new THREE.Group();
    const weapon = new THREE.Group(); weapon.name = 'weapon_pulse-rifle';
    for (const n of ['LOD0', 'LOD1', 'LOD2']) {
      const lod = new THREE.Group(); lod.name = n;
      lod.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1)));
      weapon.add(lod);
    }
    root.add(weapon);
    return root;
  };
  it('wraps LOD0/1/2 in one THREE.LOD, only LOD0 visible', () => {
    const g = fakeWorldGlb();
    expect(applyWeaponLods(g)).toBe(true);
    let lod: THREE.LOD | undefined;
    g.traverse((o) => { if (o instanceof THREE.LOD) lod = o; });
    expect(lod).toBeTruthy();
    expect(lod!.levels.map((l) => l.distance))
      .toEqual([...WEAPON_LOD_DISTANCES]);
    expect(lod!.levels.map((l) => l.object.visible))
      .toEqual([true, false, false]);
    expect(setWeaponLodLevel(g, 2)).toBe(true);
    expect(lod!.levels.map((l) => l.object.visible))
      .toEqual([false, false, true]);
    expect(lod!.autoUpdate).toBe(false);
    expect(setWeaponLodLevel(g, null)).toBe(true);
    expect(lod!.autoUpdate).toBe(true);
  });
  it('view GLB (LOD0 only) is left unwrapped and visible', () => {
    const g = new THREE.Group();
    const lod0 = new THREE.Group(); lod0.name = 'LOD0';
    lod0.visible = false; g.add(lod0);
    expect(applyWeaponLods(g)).toBe(false);
    expect(lod0.visible).toBe(true);
  });
  it('loader applies LOD wrap to weapon clones', async () => {
    const loader = createAssetLoader({
      baseUrl: '/models/',
      loadGltf: async () => fakeWorldGlb(),
    });
    const loaded = await loader.loadWeapon('pulse-rifle');
    expect(loaded.group.userData.weaponLod).toBe(true);
    const view = await loader.loadWeaponView('chrono-loom');
    expect(view.source).toBe('glb');
    const world = await loader.loadWeapon('chrono-loom');
    expect(world.source).toBe('glb');
  });
});

describe('sculta props (0.10)', () => {
  it('registers 5 supplemental props outside canonical counts', () => {
    expect(scultaPropIds().sort()).toEqual(
      ['barricade', 'dream-crate', 'gear-console', 'lantern', 'weapon-rack']);
    for (const id of scultaPropIds()) {
      expect(SCULTA_PROPS[id]!.path).toBe(`props/sculta/${id}.glb`);
      expect(SCULTA_PROPS[id]!.height).toBeGreaterThan(0.5);
    }
    expect(scultaPropUrl('dream-crate', '/models/'))
      .toBe('/models/props/sculta/dream-crate.glb');
    expect(scultaPropUrl('nope')).toBeUndefined();
    expect(ASSET_MANIFEST.counts.total).toBe(77); // +Mila +Heart-X 0.24.22 // canonical untouched
  });
});
