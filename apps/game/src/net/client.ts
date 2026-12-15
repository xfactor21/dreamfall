
/** Net seam (Phase 4 Colyseus). Interface only — offline bots until then. */
import type {ClientMessage,ServerMessage} from '@dreamfall/protocol';
export interface NetClient{connect(url:string):Promise<void>;send(m:ClientMessage):void;onMessage(fn:(m:ServerMessage)=>void):void;close():void}
export const offlineNet:NetClient={async connect(){},send(){},onMessage(){},close(){}};
