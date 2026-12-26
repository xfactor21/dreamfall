import {describe,it,expect} from 'vitest';
import {LINEAR_LEVELS,validateLinearLevel} from './levels';
import {GEOMETRY_BY_CHAPTER,geometryForChapter,geometryMetrics,
  distToPolyline,distToWall} from './geometry';
import {gateZBetween} from './topology';
import ch4Placement from './ch4-wonderland-placement.json';
import ch1Placement from './ch1-gearheart-placement.json';

/** 0.24.16 geometry rebuild (Chris Dec 26): sheet footprints, not
 *  straight corridors. These tests pin the SHAPE (a 42 m corridor
 *  route/bounds would fail), route/gate continuity, flank/fallback
 *  existence, canon preservation and anchor clearance. Built-map
 *  traversability/containment stays in linear.test.ts audit graph. */
describe('0.24.16 sheet geometry shapes',()=>{
  it('every chapter: wide footprint, curved route, flanks, bridges',()=>{
    for(const level of LINEAR_LEVELS){
      const geo=geometryForChapter(level.chapter);
      const m=geometryMetrics(geo);
      expect(level.bounds,level.id).toEqual(geo.bounds);
      expect(level.route,level.id).toBe(geo.route);
      expect(m.boundsWidth,level.id).toBeGreaterThanOrEqual(66);
      expect(m.routeXExtent,level.id).toBeGreaterThanOrEqual(44);
      expect(m.maxAbsRouteX,level.id).toBeGreaterThanOrEqual(22);
      expect(m.curvature,level.id).toBeGreaterThanOrEqual(8);
      expect(m.routeLength,level.id).toBeGreaterThanOrEqual(200);
      expect(m.flankCount,level.id).toBeGreaterThanOrEqual(3);
      expect(m.wallCount,level.id).toBeGreaterThanOrEqual(12);
      expect(m.bridgeCount,level.id).toBeGreaterThanOrEqual(1);
      expect(m.maxBridgeY,level.id).toBeGreaterThanOrEqual(2.2);
      expect(validateLinearLevel(level),level.id).toEqual([]);
    }
    expect(LINEAR_LEVELS.map(l=>
      GEOMETRY_BY_CHAPTER[l.chapter]!.shape)).toEqual([
      's-curve','lake-basin','loop','maze-flank',
      'crossing-bridges','ring']);
  });

  it('route continuity: start→finish, anchors on route, gates crossed once in order',()=>{
    for(const level of LINEAR_LEVELS){
      const geo=geometryForChapter(level.chapter);
      const first=geo.route[0]!,last=geo.route.at(-1)!;
      expect(Math.hypot(first.x-level.start.x,first.z-level.start.z),
        level.id).toBeLessThanOrEqual(4);
      expect(Math.hypot(last.x-level.finish.x,last.z-level.finish.z),
        level.id).toBeLessThanOrEqual(4);
      // Every section waypoint is on/near the main route (anchors
      // preserved, route reshaped through them).
      for(const s of level.sections)
        expect(distToPolyline(s.waypoint.x,s.waypoint.z,geo.route),
          `${level.id}/${s.id} waypoint off route`)
          .toBeLessThanOrEqual(s.waypoint.radius+2);
      // Divider gates: route crosses each gateZ heading north at
      // least once, and gate crossings happen in section order
      // (first crossing index strictly increases).
      let prevIdx=-1;
      level.sections.forEach((s,i)=>{
        const next=level.sections[i+1];
        if(!next)return;
        const gz=gateZBetween(s,next);
        let crossIdx=-1;
        for(let r=1;r<geo.route.length;r++){
          const a=geo.route[r-1]!,b=geo.route[r]!;
          if(a.z>gz&&b.z<=gz){crossIdx=r;break}
        }
        expect(crossIdx,`${level.id}/${s.id} route never crosses gate z${gz}`)
          .toBeGreaterThan(prevIdx);
        prevIdx=crossIdx;
      });
      // Route + flanks + bridges + walls all inside bounds.
      const b=geo.bounds;
      const inside=(x:number,z:number)=>
        x>=b.minX-1&&x<=b.maxX+1&&z>=b.minZ-1&&z<=b.maxZ+1;
      for(const pt of geo.route)
        expect(inside(pt.x,pt.z),`${level.id} route pt outside`).toBe(true);
      for(const flank of geo.flanks)
        for(const pt of flank.points)
          expect(inside(pt.x,pt.z),`${flank.id} outside`).toBe(true);
      for(const bridge of geo.bridges){
        expect(bridge.fallback.length,bridge.id).toBeGreaterThan(8);
        for(const pt of bridge.points)
          expect(inside(pt.x,pt.z),`${bridge.id} outside`).toBe(true);
        // Deck steps: no rise a player cannot step/climb between
        // sampled deck solids (<=0.85 m per 1.2 m sample).
        for(let i=1;i<bridge.points.length;i++){
          const a=bridge.points[i-1]!,c=bridge.points[i]!;
          const len=Math.hypot(c.x-a.x,c.z-a.z);
          const perSample=Math.abs(c.y-a.y)/Math.max(1,len/1.2);
          expect(perSample,`${bridge.id} deck step`).toBeLessThanOrEqual(0.85);
        }
      }
    }
  });

  it('flanks rejoin / loop inside their section (never past a closed gate alone)',()=>{
    for(const level of LINEAR_LEVELS){
      const geo=geometryForChapter(level.chapter);
      const gateZs=level.sections.slice(0,-1).map((s,i)=>
        gateZBetween(s,level.sections[i+1]!));
      for(const flank of geo.flanks){
        expect(flank.points.length,flank.id).toBeGreaterThanOrEqual(3);
        // Entry and exit sit on/near the main route (rejoin), or
        // the flank is a closed loop back to its entry.
        const entry=flank.points[0]!,exit=flank.points.at(-1)!;
        const entryNear=distToPolyline(entry.x,entry.z,geo.route);
        const exitNear=distToPolyline(exit.x,exit.z,geo.route);
        const closed=Math.hypot(entry.x-exit.x,entry.z-exit.z)<=6;
        // Exit may also rejoin at a section checkpoint (canopy
        // ring halves land back at the Elder door checkpoint).
        const checkpoints=level.sections.flatMap(s=>
          [s.checkpoint,...(s.phases??[]).map(ph=>ph.checkpoint)]);
        const exitAtCheckpoint=checkpoints.some(cp=>
          Math.hypot(cp.x-exit.x,cp.z-exit.z)<=3);
        expect(entryNear<=7||closed,`${flank.id} entry off route`)
          .toBe(true);
        expect(exitNear<=7||closed||exitAtCheckpoint,
          `${flank.id} exit does not rejoin`).toBe(true);
        // A flank may cross a divider line only where the main
        // route crosses that same gate (within the gate gap), so
        // it can never bypass a closed divider on its own.
        for(const gz of gateZs){
          for(let i=1;i<flank.points.length;i++){
            const a=flank.points[i-1]!,c=flank.points[i]!;
            if((a.z-gz)*(c.z-gz)>=0)continue;
            const t=(a.z-gz)/(a.z-c.z);
            const crossX=a.x+(c.x-a.x)*t;
            // main-route crossing x at this gate
            let routeX:number|null=null;
            for(let r=1;r<geo.route.length;r++){
              const ra=geo.route[r-1]!,rb=geo.route[r]!;
              if((ra.z-gz)*(rb.z-gz)<0){
                const rt=(ra.z-gz)/(ra.z-rb.z);
                routeX=ra.x+(rb.x-ra.x)*rt;break;
              }
            }
            expect(routeX,`${flank.id} crosses gate z${gz} alone`)
              .not.toBeNull();
            // Authored gate gaps (map.ts): default routeX±3.6,
            // Ch.1 Gearworks/rim gaps, Ch.4 canon gaps.
            const gateIdx=gateZs.indexOf(gz);
            const authored:Record<number,[number,number][]>={
              1:[[routeX??0,3.6],[routeX??0,3.6],[34,5],[49,6]],
              4:[[-24,8.5],[6,15],[0,5.5]]};
            const [gapX,gapHalf]=authored[level.chapter]?.[gateIdx]
              ??[routeX??0,3.6];
            expect(Math.abs(crossX-gapX),
              `${flank.id} gate z${gz} crossing x${crossX.toFixed(1)} outside gap ${gapX}±${gapHalf}`)
              .toBeLessThanOrEqual(gapHalf);
          }
        }
      }
    }
  });

  it('shape signatures: loop closure, ring, X crossing, basin, maze',()=>{
    // Ch3: east+west canopy flanks + heart/entry form a closed
    // ring around the Elder (points on all four sides of centre).
    const ch3=geometryForChapter(3);
    const ringPts=ch3.flanks.filter(f=>f.id.includes('canopy'))
      .flatMap(f=>f.points);
    expect(Math.max(...ringPts.map(p=>p.x))).toBeGreaterThanOrEqual(24);
    expect(Math.min(...ringPts.map(p=>p.x))).toBeLessThanOrEqual(-24);
    expect(Math.max(...ringPts.map(p=>p.z))).toBeGreaterThanOrEqual(24);
    expect(Math.min(...ringPts.map(p=>p.z))).toBeLessThanOrEqual(-16);
    // Ch6: main route east arc + west flank arc enclose the ring
    // centre (0,-36): points east, west, south and north of it.
    const ch6=geometryForChapter(6);
    const ring6=[...ch6.route.filter(p=>p.z<-24&&p.z>-47),
      ...ch6.flanks.find(f=>f.id==='ch6-ring-west')!.points];
    expect(Math.max(...ring6.map(p=>p.x))).toBeGreaterThanOrEqual(22);
    expect(Math.min(...ring6.map(p=>p.x))).toBeLessThanOrEqual(-22);
    expect(Math.max(...ring6.map(p=>p.z))).toBeGreaterThanOrEqual(-28);
    expect(Math.min(...ring6.map(p=>p.z))).toBeLessThanOrEqual(-43);
    // Ch5: the two thread bridges cross (segments intersect in
    // plan) with vertical separation at the crossing.
    const ch5=geometryForChapter(5);
    const [ba,bb]=ch5.bridges;
    const centreA=ba!.points.reduce((best,pt)=>
      Math.hypot(pt.x,pt.z-12)<Math.hypot(best.x,best.z-12)?pt:best);
    const centreB=bb!.points.reduce((best,pt)=>
      Math.hypot(pt.x,pt.z-12)<Math.hypot(best.x,best.z-12)?pt:best);
    expect(Math.hypot(centreA.x,centreA.z-12)).toBeLessThanOrEqual(2);
    expect(Math.hypot(centreB.x,centreB.z-12)).toBeLessThanOrEqual(2);
    expect(Math.abs(centreB.y-centreA.y)).toBeGreaterThanOrEqual(0.7);
    // Bridge A runs NW→SE, B runs NE→SW (the X).
    expect(ba!.points[0]!.x).toBeLessThan(0);
    expect(ba!.points.at(-1)!.x).toBeGreaterThan(0);
    expect(bb!.points[0]!.x).toBeGreaterThan(0);
    expect(bb!.points.at(-1)!.x).toBeLessThan(0);
    // Ch2: lake shards in/around the basin + rim walls enclose it.
    const ch2=geometryForChapter(2);
    const lake=LINEAR_LEVELS[1]!.sections
      .find(s=>s.id==='codefall-lake-waterfall')!;
    expect(lake.pickups).toHaveLength(7);
    for(const pk of lake.pickups!)
      expect(Math.hypot(pk.x/31,(pk.z-8)/21)).toBeLessThan(1.05);
    expect(ch2.walls.filter(w=>w.label.includes('basin rim')).length)
      .toBeGreaterThanOrEqual(20);
    // Ch4: maze walls east + west flank walls, canon untouched.
    const ch4=geometryForChapter(4);
    expect(ch4.walls.some(w=>w.ax>=20)).toBe(true);
    expect(ch4.walls.some(w=>w.ax<=-14)).toBe(true);
    expect(ch4.bounds.minX).toBe(-32); // canon west wing
    expect(ch4.bounds.maxX).toBeGreaterThan(20); // east maze added
    // Ch1: S-curve — route x sign flips at least twice south of
    // the tower (west yard → east portcullis → centre door).
    const ch1South=geometryForChapter(1).route.filter(p=>p.z>28);
    const signs=ch1South.map(p=>Math.sign(p.x)).filter(s=>s!==0);
    let flips=0;
    for(let i=1;i<signs.length;i++)if(signs[i]!==signs[i-1])flips++;
    expect(flips).toBeGreaterThanOrEqual(2);
  });

  it('canon preservation: Wonderland 59 items, Gearheart anchors',()=>{
    expect(ch4Placement.items).toHaveLength(59);
    const items=new Map(ch4Placement.items.map(i=>[i.id,i]));
    expect(items.get('tea-table')).toMatchObject(
      {x:-3,z:5,w:4,d:36.5,rotDeg:180});
    expect(items.get('door-gate')).toMatchObject({x:-26,z:37,w:9});
    // No new teapot item in canon data; teapot placements in level
    // data unchanged in count (hall 2 + forest 1 + tea 2 + castle 1).
    const ch4=LINEAR_LEVELS[3]!;
    expect(ch4.sections.flatMap(s=>s.placements)
      .filter(pl=>pl.typeId==='neon-royal-teapot')).toHaveLength(6);
    // Geometry walls never sit on a canon item centre.
    const geo4=geometryForChapter(4);
    for(const item of ch4Placement.items)
      for(const w of geo4.walls)
        expect(distToWall(item.x,item.z,w),
          `wall ${w.label} on canon ${item.id}`)
          .toBeGreaterThan(1.2);
    // Ch1 authored route points all still in the level route.
    const ch1=LINEAR_LEVELS[0]!;
    expect(ch1Placement.items).toHaveLength(30);
    for(const pt of ch1Placement.route)
      expect(ch1.route.some(r=>r.x===pt.x&&r.z===pt.z),
        `${pt.x},${pt.z}`).toBe(true);
    for(const item of ch1Placement.items)
      for(const w of geometryForChapter(1).walls)
        expect(distToWall(item.x,item.z,w),
          `wall ${w.label} on authored ${item.id}`)
          .toBeGreaterThan(1.2);
  });

  it('anchor clearance: walls/bridges never bury spawns, checkpoints, shrines, pickups',()=>{
    for(const level of LINEAR_LEVELS){
      const geo=geometryForChapter(level.chapter);
      const anchors:{x:number;z:number;what:string}[]=[];
      for(const s of level.sections){
        anchors.push({x:s.checkpoint.x,z:s.checkpoint.z,
          what:`${s.id} checkpoint`});
        for(const ph of s.phases??[])
          anchors.push({x:ph.checkpoint.x,z:ph.checkpoint.z,
            what:`${s.id}/${ph.id} checkpoint`});
        for(const pl of s.placements)
          if((pl.y??0)<1)
            anchors.push({x:pl.x,z:pl.z,what:`${s.id} ${pl.typeId}`});
        for(const pk of s.pickups??[])
          anchors.push({x:pk.x,z:pk.z,what:`${s.id} pickup`});
      }
      const shrine=level.schematic.unlockable.grant.shrine;
      anchors.push({x:shrine.x,z:shrine.z,what:'relic shrine'});
      anchors.push({x:level.start.spawn.x,z:level.start.spawn.z,
        what:'start spawn'});
      // Spawns near a divider line must sit inside the gate gap
      // (the wall itself is a solid 1.3 m thick at gateZ).
      const gateZs=level.sections.slice(0,-1).map((s,i)=>
        gateZBetween(s,level.sections[i+1]!));
      level.sections.forEach((s,i)=>{
        const next=level.sections[i+1]; if(!next)return;
        const gz=gateZBetween(s,next);
        let routeX=0;
        for(let r=1;r<geo.route.length;r++){
          const ra=geo.route[r-1]!,rb=geo.route[r]!;
          if((ra.z-gz)*(rb.z-gz)<0){
            routeX=ra.x+(rb.x-ra.x)*((ra.z-gz)/(ra.z-rb.z));break;
          }
        }
        const authored:Record<number,[number,number][]>={
          1:[[routeX,3.6],[routeX,3.6],[34,5],[49,6]],
          4:[[-24,8.5],[6,15],[0,5.5]]};
        const [gapX,gapHalf]=authored[level.chapter]?.[i]??[routeX,3.6];
        for(const sec of level.sections)
          for(const pl of sec.placements)
            if(Math.abs(pl.z-gz)<1.15)
              expect(Math.abs(pl.x-gapX),
                `${level.id} spawn ${pl.typeId} (${pl.x},${pl.z}) in divider wall z${gz} gap ${gapX}±${gapHalf}`)
                .toBeLessThanOrEqual(gapHalf-0.4);
        void gateZs;
      });
      // Bridge decks must not hang at head height over a spawn.
      for(const bridge of geo.bridges)
        for(const s of level.sections)
          for(const pl of s.placements){
            const spawnY=pl.y??0;
            for(let i=1;i<bridge.points.length;i++){
              const a=bridge.points[i-1]!,b=bridge.points[i]!;
              const dx=b.x-a.x,dz=b.z-a.z;
              const tt=Math.max(0,Math.min(1,
                ((pl.x-a.x)*dx+(pl.z-a.z)*dz)/((dx*dx+dz*dz)||1)));
              const cx=a.x+dx*tt,cz=a.z+dz*tt;
              const deckY=a.y+(b.y-a.y)*tt;
              const dist=Math.hypot(pl.x-cx,pl.z-cz);
              if(deckY-spawnY>0.95&&deckY-spawnY<3.4)
                expect(dist,
                  `${level.id} bridge ${bridge.id} deck y${deckY.toFixed(1)} over spawn ${pl.typeId} (${pl.x},${pl.z},y${spawnY})`)
                  .toBeGreaterThan(bridge.width/2+0.5);
            }
          }
      for(const a of anchors)
        for(const w of geo.walls)
          expect(distToWall(a.x,a.z,w),
            `${level.id} wall "${w.label}" buries ${a.what} (${a.x},${a.z})`)
            .toBeGreaterThan(1.1);
    }
  });
});
