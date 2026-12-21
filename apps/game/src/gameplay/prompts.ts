/** Context-triggered tutorial prompts (Chris playtest 0.14.0: the old
 *  env prompt "scrolls through a couple things — like shooting the ring
 *  of a mushroom — at times when not needed").
 *
 *  Two kinds, deliberately different:
 *  - 'status': a live effect on you right now (in cover, submerged,
 *    riding a gravity pulse). Shown while true, hides when it ends.
 *    Repeating is correct — it is state, not teaching.
 *  - 'tutorial': teaching (shoot the glowing stem, tuck behind cover).
 *    Shown ONCE EVER per prompt id, only while its context is actually
 *    relevant (Game builds candidates with proximity/first-encounter
 *    conditions — e.g. stem prompt needs a destructible near AND a live
 *    enemy near enough for the drop to matter), for at most
 *    TUTORIAL_SHOW_MS, and dismissible early. Never rotates, never
 *    re-shows after it has been seen or dismissed.
 *
 *  Priority: a live status always wins the slot; a tutorial hidden
 *  behind a status is NOT consumed — its once-ever showing waits until
 *  it can actually be read. Seen ids persist via the save (Game opts
 *  seenPrompts / onPromptSeen), so once means once across sessions. */
export type PromptKind='status'|'tutorial';
export interface PromptCandidate{
  id:string;text:string;kind:PromptKind;
  /** Context relevance right now (proximity / first encounter / state). */
  relevant:boolean;
}
export interface ActivePrompt{id:string;text:string;kind:PromptKind}
export const TUTORIAL_SHOW_MS=6000;

export class PromptGate{
  private seen:Set<string>;
  private showing:{id:string;sinceMs:number}|null=null;
  constructor(seenIds:readonly string[]=[]){this.seen=new Set(seenIds)}
  get seenIds():string[]{return[...this.seen]}
  hasSeen(id:string){return this.seen.has(id)}

  /** Dismiss the showing tutorial (✕ tap). Marks it seen forever. */
  dismiss():string|null{
    if(!this.showing)return null;
    const{id}=this.showing;this.showing=null;this.seen.add(id);return id;
  }

  /** Pick the one prompt to display this frame. `onSeen` fires once
   *  when a tutorial finishes (expired, dismissed via context loss is
   *  NOT finished — see below) so the caller can persist it. */
  update(candidates:readonly PromptCandidate[],nowMs:number,
      onSeen?:(id:string)=>void):ActivePrompt|null{
    const status=candidates.find(c=>c.kind==='status'&&c.relevant);
    if(status)return{id:status.id,text:status.text,kind:'status'};

    if(this.showing){
      const cur=candidates.find(c=>c.id===this.showing!.id);
      const expired=nowMs-this.showing.sinceMs>=TUTORIAL_SHOW_MS;
      if(expired){
        const{id}=this.showing;this.showing=null;this.seen.add(id);
        onSeen?.(id);
      }else if(cur?.relevant){
        return{id:cur.id,text:cur.text,kind:'tutorial'};
      }else{
        // Context ended before it could be read (walked away): do not
        // burn the once-ever showing — it may trigger again when the
        // context is relevant again. No rotation: nothing else takes
        // its place this frame unless independently relevant+unseen.
        this.showing=null;
      }
    }
    const next=candidates.find(c=>c.kind==='tutorial'&&c.relevant
      &&!this.seen.has(c.id));
    if(!next)return null;
    this.showing={id:next.id,sinceMs:nowMs};
    return{id:next.id,text:next.text,kind:'tutorial'};
  }
}
