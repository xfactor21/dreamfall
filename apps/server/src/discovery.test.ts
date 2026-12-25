import {describe,expect,it} from 'vitest';
import {DISCOVERY_MAGIC,buildDiscoveryReply,isDiscoveryRequest,
  parseDiscoveryReply} from './discovery';

describe('LAN discovery protocol',()=>{
  it('recognizes only the exact magic request',()=>{
    expect(isDiscoveryRequest(DISCOVERY_MAGIC)).toBe(true);
    expect(isDiscoveryRequest(Buffer.from(DISCOVERY_MAGIC+'\n'))).toBe(true);
    expect(isDiscoveryRequest('DREAMFALL_DISCOVER v2')).toBe(false);
    expect(isDiscoveryRequest('')).toBe(false);
  });
  it('round-trips a reply and builds the ws url from packet address',()=>{
    const text=buildDiscoveryReply({service:'dreamfall-mp',name:'CHRIS-PC',
      port:8932,rooms:1,players:2,version:'0.24.7'});
    expect(parseDiscoveryReply(text,'192.168.1.42')).toEqual({
      service:'dreamfall-mp',name:'CHRIS-PC',port:8932,rooms:1,players:2,
      version:'0.24.7',address:'192.168.1.42',
      url:'ws://192.168.1.42:8932'});
  });
  it('rejects junk, wrong service, bad ports and hostile addresses',()=>{
    expect(parseDiscoveryReply('nope','192.168.1.2')).toBeNull();
    expect(parseDiscoveryReply('{"service":"other","port":8932}',
      '192.168.1.2')).toBeNull();
    expect(parseDiscoveryReply('{"service":"dreamfall-mp","port":0}',
      '192.168.1.2')).toBeNull();
    expect(parseDiscoveryReply('{"service":"dreamfall-mp","port":70000}',
      '192.168.1.2')).toBeNull();
    expect(parseDiscoveryReply('{"service":"dreamfall-mp","port":8932}',
      'evil.example.com')).toBeNull();
  });
});
