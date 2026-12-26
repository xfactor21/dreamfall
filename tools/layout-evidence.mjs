#!/usr/bin/env node
/** 0.24.16 top-down layout evidence: renders each chapter's sheet
 *  geometry (bounds, zones, walls, bridges, flanks, route, gates,
 *  section anchors, placements, landmarks) as SVG from the ACTUAL
 *  game data (geometry.ts + levels.ts, transpiled on the fly with
 *  the repo's typescript devDep — no duplicated coordinates).
 *
 *  Usage: node tools/layout-evidence.mjs [outDir]
 *  Default outDir: ~/workspace/your_files/dreamfall-0.24.16-layouts
 *  Also emits layouts.json (metrics + raw geometry) for PNG renders. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import ts from 'typescript';

const repo=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const outDir=process.argv[2]
  ??path.join(os.homedir(),'workspace/your_files/dreamfall-0.24.16-layouts');
fs.mkdirSync(outDir,{recursive:true});

// Transpile the pure-data module chain to a temp dir as .mjs.
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'dreamfall-layout-'));
const modules={
  'geometry':'apps/game/src/worlds/linear/geometry.ts',
  'schematic':'apps/game/src/worlds/linear/schematic.ts',
  'enemies':'apps/game/src/worlds/linear/enemies.ts',
  'missions':'apps/game/src/gameplay/missions.ts',
  'topology':'apps/game/src/worlds/linear/topology.ts',
  'levels':'apps/game/src/worlds/linear/levels.ts',
};
for(const [name,rel] of Object.entries(modules)){
  const src=fs.readFileSync(path.join(repo,rel),'utf8');
  let js=ts.transpileModule(src,{compilerOptions:{
    module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
  js=js.replace(/from\s+['"](?:\.\/|\.\.\/\.\.\/gameplay\/)([a-z]+)['"]/g,
    "from './$1.mjs'");
  fs.writeFileSync(path.join(tmp,`${name}.mjs`),js);
}
const {LINEAR_LEVELS}=await import(pathToFileURL(path.join(tmp,'levels.mjs')));
const {geometryForChapter,geometryMetrics}=await import(
  pathToFileURL(path.join(tmp,'geometry.mjs')));
const {gateZBetween}=await import(pathToFileURL(path.join(tmp,'topology.mjs')));

const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');
const CHAPTER_COLORS=['#ffc440','#22d3ee','#78ffaa','#ff2d95','#a855f7','#ff2d5f'];

function renderChapter(level,width=760){
  const geo=geometryForChapter(level.chapter);
  const m=geometryMetrics(geo);
  const b=geo.bounds;
  const pad=46,header=86,footer=64;
  const scale=(width-pad*2)/(b.maxX-b.minX);
  const mapH=(b.maxZ-b.minZ)*scale;
  const height=Math.round(header+mapH+footer);
  const X=x=>pad+(x-b.minX)*scale;
  const Y=z=>header+(z-b.minZ)*scale; // north (-z) up, start south at bottom
  const pts=arr=>arr.map(p=>`${X(p.x).toFixed(1)},${Y(p.z).toFixed(1)}`).join(' ');
  const out=[];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="system-ui,sans-serif">`);
  out.push(`<rect width="${width}" height="${height}" fill="#0b0618"/>`);
  out.push(`<text x="${pad}" y="30" fill="#fff" font-size="21" font-weight="800">CH ${level.chapter} · ${esc(level.title.toUpperCase())} — ${esc(geo.shape)}</text>`);
  out.push(`<text x="${pad}" y="52" fill="#a5f3fc" font-size="12.5">${esc(geo.shapeLabel)}</text>`);
  out.push(`<text x="${pad}" y="70" fill="#c4b5fd" font-size="12">bounds ${m.boundsWidth}×${m.boundsDepth}m · route ${m.routeLength.toFixed(0)}m · route x-extent ${m.routeXExtent.toFixed(0)}m · curvature ${m.curvature.toFixed(1)} rad · ${m.flankCount} flanks · ${m.wallCount} walls · ${m.bridgeCount} bridges (max y ${m.maxBridgeY}) · north ↑</text>`);
  // bounds + grid every 20m
  out.push(`<rect x="${X(b.minX)}" y="${Y(b.maxZ)}" width="${(b.maxX-b.minX)*scale}" height="${mapH}" fill="#150b2e" stroke="#e9d5ff" stroke-width="2"/>`);
  for(let gx=Math.ceil(b.minX/20)*20;gx<=b.maxX;gx+=20)
    out.push(`<line x1="${X(gx)}" y1="${Y(b.maxZ)}" x2="${X(gx)}" y2="${Y(b.minZ)}" stroke="#2a1a4d" stroke-width="1"/><text x="${X(gx)+2}" y="${Y(b.maxZ)+12}" fill="#6d5aa8" font-size="9">${gx}</text>`);
  for(let gz=Math.ceil(b.minZ/20)*20;gz<=b.maxZ;gz+=20)
    out.push(`<line x1="${X(b.minX)}" y1="${Y(gz)}" x2="${X(b.maxX)}" y2="${Y(gz)}" stroke="#2a1a4d" stroke-width="1"/><text x="${X(b.minX)+2}" y="${Y(gz)-3}" fill="#6d5aa8" font-size="9">z${gz}</text>`);
  // zones
  for(const zone of geo.zones){
    out.push(`<rect x="${X(zone.cx-zone.w/2)}" y="${Y(zone.cz-zone.d/2)}" width="${zone.w*scale}" height="${zone.d*scale}" fill="${zone.color}" fill-opacity="0.13" stroke="${zone.color}" stroke-opacity="0.55" stroke-dasharray="5 4"/>`);
    out.push(`<text x="${X(zone.cx-zone.w/2)+5}" y="${Y(zone.cz-zone.d/2)+15}" fill="${zone.color}" font-size="11" font-weight="700">${esc(zone.sec)} ${esc(zone.label)}</text>`);
  }
  // divider gates (full-width line, gap at route crossing)
  level.sections.forEach((s,i)=>{
    const next=level.sections[i+1]; if(!next)return;
    const gz=gateZBetween(s,next);
    out.push(`<line x1="${X(b.minX)}" y1="${Y(gz)}" x2="${X(b.maxX)}" y2="${Y(gz)}" stroke="#facc15" stroke-width="1.6" stroke-dasharray="7 5" opacity="0.85"/>`);
    out.push(`<text x="${X(b.maxX)-4}" y="${Y(gz)-4}" fill="#facc15" font-size="10" text-anchor="end">gate z${gz} · ${esc(s.id)} → ${esc(next.id)}</text>`);
  });
  // walls
  for(const w of geo.walls)
    out.push(`<line x1="${X(w.ax)}" y1="${Y(w.az)}" x2="${X(w.bx)}" y2="${Y(w.bz)}" stroke="#e7e5e4" stroke-width="${Math.max(2,w.h*0.9)}" stroke-linecap="round" opacity="0.92"><title>${esc(w.label)} h${w.h}</title></line>`);
  // bridges
  for(const bridge of geo.bridges){
    out.push(`<polyline points="${pts(bridge.points)}" fill="none" stroke="#fb923c" stroke-width="${Math.max(3,bridge.width*scale*0.6)}" stroke-linecap="round" stroke-linejoin="round" opacity="0.9"><title>${esc(bridge.label)}</title></polyline>`);
    const mid=bridge.points[Math.floor(bridge.points.length/2)];
    out.push(`<text x="${Math.min(X(mid.x)+6,width-190)}" y="${Y(mid.z)-6}" fill="#fdba74" font-size="10.5" font-weight="700">${esc(bridge.label)} y${mid.y}</text>`);
  }
  // flanks
  for(const flank of geo.flanks)
    out.push(`<polyline points="${pts(flank.points)}" fill="none" stroke="#22d3ee" stroke-width="2.4" stroke-dasharray="6 4" stroke-linejoin="round" opacity="0.95"><title>${esc(flank.label)}</title></polyline>`);
  // placements (small dots)
  for(const s of level.sections)for(const pl of s.placements)
    out.push(`<circle cx="${X(pl.x)}" cy="${Y(pl.z)}" r="2.6" fill="#f87171" opacity="0.85"><title>${esc(pl.typeId)}</title></circle>`);
  // route
  out.push(`<polyline points="${pts(geo.route)}" fill="none" stroke="${CHAPTER_COLORS[level.chapter-1]}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>`);
  geo.route.forEach((p,i)=>{
    out.push(`<circle cx="${X(p.x)}" cy="${Y(p.z)}" r="3.2" fill="#fff" stroke="#111" stroke-width="1"/>`);
    if(i%4===0)out.push(`<text x="${X(p.x)+5}" y="${Y(p.z)+3}" fill="#fff" font-size="9">${i}</text>`);
  });
  // section waypoints + checkpoints
  for(const s of level.sections){
    out.push(`<circle cx="${X(s.waypoint.x)}" cy="${Y(s.waypoint.z)}" r="${Math.max(6,s.waypoint.radius*scale)}" fill="none" stroke="#fff" stroke-width="1.6" opacity="0.8"/>`);
    out.push(`<text x="${X(s.waypoint.x)+8}" y="${Y(s.waypoint.z)-8}" fill="#fff" font-size="11" font-weight="800">${esc(s.title)} (${s.waypoint.x},${s.waypoint.z},y${s.waypoint.y})</text>`);
    out.push(`<rect x="${X(s.checkpoint.x)-4}" y="${Y(s.checkpoint.z)-4}" width="8" height="8" fill="#4ade80" stroke="#052e16"/>`);
  }
  // landmarks
  for(const lm of geo.landmarks){
    out.push(`<path d="M ${X(lm.x)} ${Y(lm.z)-8} L ${X(lm.x)+5} ${Y(lm.z)} L ${X(lm.x)} ${Y(lm.z)+8} L ${X(lm.x)-5} ${Y(lm.z)} Z" fill="#ff2d95" stroke="#fff"/>`);
    out.push(`<text x="${X(lm.x)+8}" y="${Y(lm.z)+12}" fill="#fbcfe8" font-size="10.5">${esc(lm.label)}</text>`);
  }
  // start/finish
  out.push(`<circle cx="${X(level.start.x)}" cy="${Y(level.start.z)}" r="8" fill="#4ade80" stroke="#fff" stroke-width="2"/><text x="${X(level.start.x)+11}" y="${Y(level.start.z)+4}" fill="#bbf7d0" font-size="12" font-weight="800">A · ${esc(level.start.label)}</text>`);
  out.push(`<circle cx="${X(level.finish.x)}" cy="${Y(level.finish.z)}" r="8" fill="#ff2d95" stroke="#fff" stroke-width="2"/><text x="${X(level.finish.x)+11}" y="${Y(level.finish.z)+4}" fill="#fbcfe8" font-size="12" font-weight="800">B · ${esc(level.finish.label)}</text>`);
  // legend
  const ly=header+mapH+26;
  out.push(`<text x="${pad}" y="${ly}" fill="#e9d5ff" font-size="11.5">— route (numbered) · - - flank · ▬ bridge (orange) · ▬ wall · - - divider gate · ○ section ring · ■ checkpoint · • enemy placement · ◆ landmark</text>`);
  out.push(`<text x="${pad}" y="${ly+20}" fill="#8b7bb8" font-size="11">Rendered from geometry.ts + levels.ts (0.24.16). Top-down, north up. Placements/anchors preserved; routes/walls reshaped around them.</text>`);
  out.push('</svg>');
  return{svg:out.join('\n'),metrics:m,height};
}

const summary=[];
const svgs=[];
for(const level of LINEAR_LEVELS){
  const {svg,metrics}=renderChapter(level);
  const file=`ch${level.chapter}-${level.id}-layout.svg`;
  fs.writeFileSync(path.join(outDir,file),svg);
  svgs.push({level,svg});
  summary.push({chapter:level.chapter,id:level.id,title:level.title,
    shape:geometryForChapter(level.chapter).shape,
    shapeLabel:geometryForChapter(level.chapter).shapeLabel,
    bounds:level.bounds,metrics,
    sections:level.sections.map(s=>s.id),
    placements:level.sections.reduce((a,s)=>a+s.placements.length,0),
    file});
  console.log(file,JSON.stringify(metrics));
}
// Contact sheet: 2 cols x 3 rows of the chapter SVGs (nested svg).
{
  const cellW=760,cellH=1180;
  const parts=[`<svg xmlns="http://www.w3.org/2000/svg" width="${cellW*2}" height="${cellH*3}" viewBox="0 0 ${cellW*2} ${cellH*3}">`,
    `<rect width="${cellW*2}" height="${cellH*3}" fill="#070312"/>`];
  svgs.forEach(({svg},i)=>{
    const x=(i%2)*cellW,y=Math.floor(i/2)*cellH;
    const inner=svg.replace(/<svg[^>]*>/,
      `<svg x="${x}" y="${y}" width="${cellW}" height="${cellH}" viewBox="0 0 760 ${cellH}" preserveAspectRatio="xMidYMin meet">`);
    parts.push(inner);
  });
  parts.push('</svg>');
  fs.writeFileSync(path.join(outDir,'contact-sheet.svg'),parts.join('\n'));
}
fs.writeFileSync(path.join(outDir,'layouts.json'),
  JSON.stringify({version:'0.24.16',chapters:summary,
    geometry:Object.fromEntries(LINEAR_LEVELS.map(l=>
      [l.chapter,geometryForChapter(l.chapter)]))},null,2));
console.log('wrote',outDir);
