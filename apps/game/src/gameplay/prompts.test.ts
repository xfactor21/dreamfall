import {describe,it,expect} from 'vitest';
import {PromptGate,TUTORIAL_SHOW_MS,type PromptCandidate} from './prompts';

const tut=(id:string,relevant=true):PromptCandidate=>
  ({id,text:id,kind:'tutorial',relevant});
const status=(id:string,relevant=true):PromptCandidate=>
  ({id,text:id,kind:'status',relevant});

describe('context-triggered prompts (no random rotation)',()=>{
  it('irrelevant context shows nothing, however long you wait',()=>{
    const g=new PromptGate();
    for(let t=0;t<120_000;t+=1000)
      expect(g.update([tut('stem',false),tut('cover',false)],t))
        .toBeNull();
    expect(g.seenIds).toEqual([]);
  });
  it('tutorial shows once, expires, and never re-shows',()=>{
    const g=new PromptGate();const seen:string[]=[];
    expect(g.update([tut('stem')],0,id=>seen.push(id))?.id).toBe('stem');
    expect(g.update([tut('stem')],TUTORIAL_SHOW_MS-1)?.id).toBe('stem');
    expect(g.update([tut('stem')],TUTORIAL_SHOW_MS,
      id=>seen.push(id))).toBeNull();
    expect(seen).toEqual(['stem']);
    // Relevant again later (next mushroom, next session gate seeded
    // from save): still nothing.
    expect(g.update([tut('stem')],999_999)).toBeNull();
    const g2=new PromptGate(g.seenIds);
    expect(g2.update([tut('stem')],0)).toBeNull();
  });
  it('dismiss marks seen immediately and permanently',()=>{
    const g=new PromptGate();
    expect(g.update([tut('cover')],0)?.id).toBe('cover');
    expect(g.dismiss()).toBe('cover');
    expect(g.update([tut('cover')],100)).toBeNull();
    expect(g.dismiss()).toBeNull();
  });
  it('walking away mid-prompt does not burn the once-ever showing',()=>{
    const g=new PromptGate();
    expect(g.update([tut('stem')],0)?.id).toBe('stem');
    expect(g.update([tut('stem',false)],1000)).toBeNull();
    expect(g.hasSeen('stem')).toBe(false);
    // Relevant again: it gets its full showing, then is done.
    expect(g.update([tut('stem')],2000)?.id).toBe('stem');
    expect(g.update([tut('stem')],2000+TUTORIAL_SHOW_MS)).toBeNull();
    expect(g.hasSeen('stem')).toBe(true);
  });
  it('status wins the slot and does not consume the tutorial',()=>{
    const g=new PromptGate();
    expect(g.update([status('in-cover'),tut('stem')],0)?.id)
      .toBe('in-cover');
    expect(g.hasSeen('stem')).toBe(false);
    expect(g.update([status('in-cover',false),tut('stem')],100)?.id)
      .toBe('stem');
  });
  it('one at a time, priority order, no rotation through the list',()=>{
    const g=new PromptGate();
    const both=[tut('stem'),tut('cover')];
    // Stem holds the slot for its whole window; cover never flashes in.
    for(let t=0;t<TUTORIAL_SHOW_MS;t+=500)
      expect(g.update(both,t)?.id).toBe('stem');
    expect(g.update(both,TUTORIAL_SHOW_MS)?.id).toBe('cover');
    expect(g.update(both,TUTORIAL_SHOW_MS*2)).toBeNull();
    expect(g.seenIds.sort()).toEqual(['cover','stem']);
  });
  it('status repeats while true (state, not teaching)',()=>{
    const g=new PromptGate(['stem']);
    for(let t=0;t<60_000;t+=5000)
      expect(g.update([status('in-river'),tut('stem')],t)?.id)
        .toBe('in-river');
    expect(g.update([status('in-river',false)],61_000)).toBeNull();
  });
});
