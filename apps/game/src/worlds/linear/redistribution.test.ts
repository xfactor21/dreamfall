import {describe,it,expect} from 'vitest';
import {LINEAR_LEVELS,CH4_WONDERLAND} from './levels';
import {gateZBetween} from './topology';

/** Enemy redistribution (Chris Dec 26): the 0.24.16 flank/bridge/
 *  loop wings were empty while placements clustered x -14..16 on
 *  the route spine. 65 of 175 placements (37%) moved outward into
 *  flank lanes, bridge decks and loop wings inside their section
 *  z-band. This test pins the contract: counts per section/wave/
 *  type identical to pre-redistribution (difficulty unchanged),
 *  bosses/set-pieces unmoved, and the spread cannot regress to
 *  corridor stacking. Built-map walkability/reachability of every
 *  spawn stays in linear.test.ts's spawn audit; wall/bridge-deck
 *  clearance in geometry.test.ts. */

// Pre-redistribution composition per section: typeId/wave -> count.
const EXPECTED_COUNTS:Record<string,Record<string,number>>={
  'gear-yard':{'gear-rusher/w0':2,'brass-lancer/w0':1,'gear-rusher/w1':2,
    'brass-lancer/w1':1,'gear-rusher/w2':2,'brass-lancer/w2':1},
  'gearheart-clocktower':{'brass-lancer/w0':2,'gear-rusher/w0':1,
    'brass-lancer/w1':2,'gear-rusher/w1':1,'gear-rusher/w2':2,
    'brass-lancer/w2':1},
  'warden-stairs':{'tower-warden/w0':1,'gear-rusher/w0':2,
    'gear-rusher/w1':2},
  'crooked-gearworks':{'gear-rusher/w0':2,'brass-lancer/w0':1,
    'gear-rusher/w1':2,'brass-lancer/w1':1,'tower-warden/w2':1,
    'gear-rusher/w2':1,'brass-lancer/w2':1},
  'clocktower-defense':{'brass-lancer/w0':2,'gear-rusher/w0':2,
    'gear-rusher/w1':3,'brass-lancer/w1':1,'tower-warden/w2':1,
    'gear-rusher/w2':1,'brass-lancer/w2':1},
  'glyph-causeway':{'glyph-stalker/w0':2,'code-sniper/w0':1,
    'glyph-stalker/w1':1},
  'codefall-lake-waterfall':{'glyph-stalker/w0':2,'code-sniper/w0':1,
    'code-sniper/w1':2,'glyph-stalker/w1':1,'glyph-stalker/w2':2,
    'code-sniper/w2':1},
  'null-gate':{'null-brute/w0':1,'glyph-stalker/w0':2,
    'glyph-stalker/w1':2},
  'spire-overload':{'glyph-stalker/w0':2,'glyph-stalker/w1':3,
    'code-sniper/w2':1,'glyph-stalker/w2':1},
  'fern-hollow':{'spore-runner/w0':2,'root-ambusher/w0':1,
    'spore-runner/w1':1},
  'hollow-elder':{'root-ambusher/w0':2,'spore-runner/w0':1,
    'spore-runner/w1':2,'root-ambusher/w1':1,'spore-runner/w2':1,
    'root-ambusher/w2':1,'mother-guardian/w2':1},
  'resonance-roots':{'root-ambusher/w0':2,'spore-runner/w0':2},
  'mother-guardian':{'mother-guardian/w0':1,'spore-runner/w0':2,
    'root-ambusher/w0':1,'spore-runner/w1':2,'root-ambusher/w2':1},
  'hall-of-doors':{'card-knight/w0':2,'neon-royal-teapot/w0':1,
    'cheshire-drone/w1':2,'neon-royal-teapot/w2':1,'card-knight/w2':2,
    'cheshire-drone/w2':1},
  'mushroom-forest':{'neon-royal-teapot/w0':1,'card-knight/w0':2,
    'cheshire-drone/w1':3,'card-knight/w2':1,'cheshire-drone/w2':2,
    'cheshire-drone/w0':1},
  'mad-tea-party':{'mad-hatter/w0':1,'march-hare/w0':1,'card-knight/w0':1,
    'cheshire-drone/w0':1,'neon-royal-teapot/w1':1,
    'neon-royal-teapot/w2':1},
  'red-queen-castle':{'card-knight/w0':2,'cheshire-drone/w0':1,
    'card-knight/w1':3,'cheshire-drone/w1':1,'neon-royal-teapot/w1':1,
    'phantom-trickster/w1':1,'red-queen/w2':1,'card-knight/w2':2},
  'atelier-gardens':{'thread-wraith/w0':2,'echo-archer/w0':1,
    'thread-wraith/w1':1},
  'loom-of-echoes':{'thread-wraith/w0':2,'echo-archer/w0':1,
    'thread-wraith/w1':1,'echo-archer/w1':1,'thread-wraith/w2':1,
    'echo-archer/w2':1,'spool-golem/w2':1},
  'echo-gallery':{'spool-golem/w0':1,'thread-wraith/w0':1,
    'echo-archer/w0':1,'thread-wraith/w1':2,'echo-archer/w1':1,
    'thread-wraith/w2':1,'spool-golem/w2':1},
  'loom-heart':{'thread-wraith/w0':2,'echo-archer/w1':1,
    'thread-wraith/w1':1,'spool-golem/w2':1},
  'shattered-approach':{'shard-bat/w0':2,'monolith-acolyte/w0':1,
    'shard-bat/w1':1},
  'black-door-climb':{'shard-bat/w0':2,'monolith-acolyte/w0':1,
    'shard-bat/w1':2,'monolith-acolyte/w2':2,'husk-brute/w2':1},
  'broken-ring':{'husk-brute/w0':1,'shard-bat/w0':1,
    'monolith-acolyte/w0':1,'shard-bat/w1':2},
  'monolith-warden':{'husk-brute/w0':1,'monolith-acolyte/w0':2,
    'shard-bat/w0':2},
};

// Sections whose fight space is an interior/phase arena, so flank
// coverage is bounded by the room itself (tower x±10.4 with hazard
// side lanes, castle x±12.1 walls, tea ring + thinned count, loom
// shuttle/statue decks). They still spread within their phase
// areas; every other section fields >=2 flank placements.
const INTERIOR_SECTIONS=new Set(['gearheart-clocktower',
  'mad-tea-party','red-queen-castle','loom-of-echoes']);

describe('enemy redistribution (Chris Dec 26)',()=>{
  it('counts per section/wave/type unchanged (difficulty identical)',()=>{
    let total=0;
    for(const level of LINEAR_LEVELS)
      for(const s of level.sections){
        const counts:Record<string,number>={};
        for(const p of s.placements){
          const k=`${p.typeId}/w${p.wave??0}`;
          counts[k]=(counts[k]??0)+1;total++;
        }
        expect(counts,`${level.id}/${s.id}`)
          .toEqual(EXPECTED_COUNTS[s.id]);
      }
    expect(total).toBe(176); // +March Hare duo 0.24.23
  });

  it('spread: chapter mean |x| and flank coverage cannot regress',()=>{
    // Before: mean |x| 15.3/7.2/6.2/11.3/5.3/6.2, flank (|x|>=18)
    // 26/0/0/25/0/0%. After: 18.9/11.6/11.6/13.5/10.7/12.8 and
    // 44/28/29/39/24/36%. Floors sit below the after-values.
    const meanFloor=[18,10.5,10.5,12.5,9.5,11.5];
    const flankFloor=[0.4,0.22,0.22,0.32,0.18,0.3];
    let flankTotal=0,total=0;
    LINEAR_LEVELS.forEach((level,i)=>{
      const all=level.sections.flatMap(s=>s.placements);
      const mean=all.reduce((a,p)=>a+Math.abs(p.x),0)/all.length;
      const flank=all.filter(p=>Math.abs(p.x)>=18).length;
      flankTotal+=flank;total+=all.length;
      expect(mean,`ch${level.chapter} mean|x|`)
        .toBeGreaterThanOrEqual(meanFloor[i]!);
      expect(flank/all.length,`ch${level.chapter} flank share`)
        .toBeGreaterThanOrEqual(flankFloor[i]!);
    });
    expect(flankTotal/total).toBeGreaterThanOrEqual(0.3);
  });

  it('every open section fields >=2 flank placements (|x|>=15)',()=>{
    for(const level of LINEAR_LEVELS)
      for(const s of level.sections){
        const flank=s.placements
          .filter(p=>Math.abs(p.x)>=15).length;
        if(INTERIOR_SECTIONS.has(s.id))
          expect(flank,`${level.id}/${s.id} interior flank`)
            .toBeGreaterThanOrEqual(s.id==='gearheart-clocktower'?0:1);
        else
          expect(flank,`${level.id}/${s.id} flank placements`)
            .toBeGreaterThanOrEqual(2);
      }
  });

  it('placements stay south of their divider gate, in section band',()=>{
    for(const level of LINEAR_LEVELS)
      level.sections.forEach((s,i)=>{
        const next=level.sections[i+1];
        if(!next)return;
        const gz=gateZBetween(s,next);
        for(const p of s.placements)
          expect(p.z,`${level.id}/${s.id} ${p.typeId} (${p.x},${p.z})`)
            .toBeGreaterThan(gz+0.5);
      });
  });

  it('bridge-deck spawns sit at deck height on bridge vertices',()=>{
    // [chapter, x, z, deckY] — geometry.ts bridge vertices.
    const deckSpawns:[number,number,number,number][]=[
      [1,24,37,3.2],   // gear-yard east gear-bridge
      [2,28,10,2.6],   // east lake bridge sniper
      [3,16,-12,7],    // east canopy bridge runner
      [4,27,49,2.6],   // hall balcony Cheshire
      [4,21,21,1.4],   // teacup bridge Cheshire
      [4,25,14,2.2],   // teacup bridge tea-party Cheshire
      [5,-12,17,2.6],  // thread bridge A wraith
      [5,12,15,3],     // thread bridge B wraith
      [5,22,5,1.6],    // thread bridge A archer
      [5,26,-39,3.2],  // gallery bridge archer
      [6,-26,7,3],[6,26,7,3], // gravity shard bridge bats
      [6,25,-34,2.8],  // broken-ring east arc bat
    ];
    for(const [ch,x,z,y] of deckSpawns){
      const level=LINEAR_LEVELS[ch-1]!;
      const found=level.sections.flatMap(s=>s.placements)
        .some(p=>p.x===x&&p.z===z&&(p.y??0)===y);
      expect(found,`ch${ch} deck spawn (${x},${z},y${y})`).toBe(true);
    }
  });

  it('bosses and Ch.4 set-pieces unmoved',()=>{
    const at=(ch:number,section:string,typeId:string)=>
      LINEAR_LEVELS[ch-1]!.sections.find(s=>s.id===section)!
        .placements.filter(p=>p.typeId===typeId);
    expect(at(1,'warden-stairs','tower-warden')[0])
      .toMatchObject({x:6,z:-44,y:3.4,health:300});
    expect(at(2,'null-gate','null-brute')[0])
      .toMatchObject({x:-6,z:-44,y:3.4});
    expect(at(3,'mother-guardian','mother-guardian')[0])
      .toMatchObject({x:0,z:-68,health:420});
    expect(at(6,'monolith-warden','husk-brute')[0])
      .toMatchObject({x:0,z:-68,health:950,boss:true});
    // Wonderland canon: Hatter at the table, Queen in the hall,
    // thinned tea party (5), 12 Cheshires, teapot tiers/counts,
    // hall cluster south of the door ring (z>=42, gate z36).
    const tea=CH4_WONDERLAND.sections
      .find(s=>s.id==='mad-tea-party')!;
    expect(tea.placements).toHaveLength(5);
    expect(at(4,'mad-tea-party','mad-hatter')[0])
      .toMatchObject({x:7,z:5});
    expect(at(4,'red-queen-castle','red-queen')[0])
      .toMatchObject({x:0,z:-70,health:900,boss:true});
    const ch4=CH4_WONDERLAND.sections.flatMap(s=>s.placements);
    expect(ch4.filter(p=>p.typeId==='cheshire-drone')).toHaveLength(12);
    expect(ch4.filter(p=>p.typeId==='neon-royal-teapot')
      .map(p=>[p.x,p.z,p.wave??0,p.scale,p.health])).toEqual([
        [-8,42,0,1.9,300],[-8,52,2,2.5,420],[-29,63,0,2.5,420],
        [5,10.3,1,2.5,420],[-2,-3,2,3.2,420],[0,-46,1,3.9,640]]);
    const hall=CH4_WONDERLAND.sections[0]!;
    for(const p of hall.placements)
      expect(p.z,`hall ${p.typeId} south of door ring`)
        .toBeGreaterThanOrEqual(42);
  });
});
