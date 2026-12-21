import type {World} from '@dreamfall/content';
import {MapArt} from './MapArt';

/** Big level-select card (campaign + royale share it): full-card
 *  recreated map art, dark overlay for legibility, name + brief
 *  description + parameter chips. Click/tap (or controller A on the
 *  card) selects; the explicit action button plays. Keeping select and
 *  play as two targets means browsing maps never drops you into a
 *  match by accident — and the selected card's ▶ is one more tap. */
export function MapCard({world,kicker,title,desc,chips,badge,selected,locked,
  actionLabel,onSelect,onAction,route}:{
  world:World;kicker:string;title:string;desc:string;chips:string[];
  badge?:string;selected?:boolean;locked?:boolean;
  actionLabel:string;onSelect:()=>void;onAction:()=>void;
  route?:React.ReactNode;
}){
  return(<article className={`map-card${selected?' sel':''}${locked?' locked':''}`}
    style={{'--map-accent':world.trim[0]} as React.CSSProperties}>
    <MapArt world={world}/>
    <div className="map-card-shade"/>
    <button type="button" className="map-card-hit" onClick={onSelect}
      aria-pressed={!!selected}
      aria-label={`Select ${title}${locked?' (locked)':''}`}/>
    {badge&&<span className="map-card-badge">{badge}</span>}
    {selected&&<span className="map-card-check" aria-hidden="true">✓ SELECTED</span>}
    {route&&<div className="map-card-route">{route}</div>}
    <div className="map-card-body">
      <small className="map-card-kicker">{kicker}</small>
      <b className="map-card-title">{locked?'🔒 ':''}{title}</b>
      <p className="map-card-desc">{desc}</p>
      <div className="map-card-foot">
        <span className="chip-row">{chips.map(c=><i key={c}>{c}</i>)}</span>
        <button type="button" className="map-card-play" onClick={onAction}>
          {actionLabel}</button>
      </div>
    </div>
  </article>);
}
/** 6 maps, 3 across × 2 down on desktop (2×3 on tablet, 1 column on
 *  small phones so the art stays big). */
export function MapGrid({children,label}:{children:React.ReactNode;label:string}){
  return(<div className="map-grid" role="group" aria-label={label}>{children}</div>);
}
