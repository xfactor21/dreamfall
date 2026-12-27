import {describe,expect,it} from 'vitest';
import {COOP_KINDS,MP_PROTOCOL} from '@dreamfall/protocol';
process.env.DREAMFALL_MP_EMBED='1'; // import without auto-starting
const {SERVER_COOP_KINDS,SERVER_MP_PROTOCOL}=await import('./index');

/** Dec 27 audit: the server's hand-copied coop allowlist silently
 *  dropped destructible/relic/queen/cinematic payloads, and there
 *  was no version handshake at all. The server keeps local literals
 *  (Render image copies only apps/server/src) — this test is the
 *  guard that they never drift from packages/protocol again. */
describe('server/protocol sync',()=>{
  it('protocol version matches',()=>{
    expect(SERVER_MP_PROTOCOL).toBe(MP_PROTOCOL);
  });
  it('coop relay kinds match exactly',()=>{
    expect([...SERVER_COOP_KINDS].sort())
      .toEqual([...COOP_KINDS].sort());
  });
});
