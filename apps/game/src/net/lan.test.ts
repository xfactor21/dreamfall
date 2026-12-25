import {describe,expect,it} from 'vitest';
import {lanBridge,lanGameLabel} from './lan';

describe('LAN bridge (exe-only capability)',()=>{
  it('is absent outside Electron (web build hides LAN buttons)',()=>{
    expect(lanBridge()).toBeNull();
  });
  it('labels discovered hosts with rooms/players/version',()=>{
    expect(lanGameLabel({name:'CHRIS-PC',address:'192.168.1.42',
      port:8932,url:'ws://192.168.1.42:8932',rooms:1,players:2,
      version:'0.24.7'})).toBe(
      '📡 CHRIS-PC · 192.168.1.42:8932 · 1 room · 2 playing · v0.24.7');
    expect(lanGameLabel({name:'HOST',address:'10.0.0.5',port:8932,
      url:'ws://10.0.0.5:8932',rooms:0,players:0,version:''})).toBe(
      '📡 HOST · 10.0.0.5:8932');
  });
});
