import {StrictMode,useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {App} from './ui/App';
import './ui/styles.css';

/** PWA shell: service-worker registration (offline shell + GLB cache, see
 *  public/sw.js), install prompt, fullscreen+landscape lock, update prompt.
 *  Everything degrades silently: file:// single-file builds, browsers
 *  without SW/Fullscreen/orientation-lock, and the installed app itself
 *  (already fullscreen landscape via the manifest) just skip the chrome. */

interface BeforeInstallPromptEvent extends Event{
  prompt:()=>Promise<void>;
  userChoice:Promise<{outcome:'accepted'|'dismissed'}>;
}
const DISMISS_KEY='dreamfall.installDismissedAt';
const DISMISS_MS=14*24*60*60*1000;
const isStandalone=()=>
  matchMedia('(display-mode: fullscreen)').matches||
  matchMedia('(display-mode: standalone)').matches||
  (navigator as {standalone?:boolean}).standalone===true;
const isIos=()=>/iphone|ipad|ipod/i.test(navigator.userAgent)&&
  !(window as {MSStream?:unknown}).MSStream;
const recentlyDismissed=()=>{
  try{
    const at=Number(localStorage.getItem(DISMISS_KEY));
    return Number.isFinite(at)&&Date.now()-at<DISMISS_MS;
  }catch{return false}
};

/** Fullscreen + landscape lock. Must run from a user gesture; every step is
 *  best-effort (iOS Safari has neither API for web pages — install instead). */
async function goFullscreenLandscape(){
  try{
    if(!document.fullscreenElement){
      const el=document.documentElement as HTMLElement&{
        requestFullscreen:(opts?:{navigationUI?:string})=>Promise<void>};
      await el.requestFullscreen({navigationUI:'hide'});
    }
  }catch{/* unsupported or denied — game still plays windowed */}
  try{
    const orientation=screen.orientation as ScreenOrientation&{
      lock?:(o:string)=>Promise<void>};
    await orientation.lock?.('landscape');
  }catch{/* lock needs fullscreen on Android; ignored elsewhere */}
}

function PwaChrome(){
  const [installEvent,setInstallEvent]=
    useState<BeforeInstallPromptEvent|null>(null);
  const [dismissed,setDismissed]=useState(recentlyDismissed);
  const [installed,setInstalled]=useState(isStandalone);
  const [updateReady,setUpdateReady]=useState(false);
  const [isFullscreen,setIsFullscreen]=useState(!!document.fullscreenElement);
  const registration=useRef<ServiceWorkerRegistration|null>(null);
  const reloading=useRef(false);

  useEffect(()=>{
    const onPrompt=(e:Event)=>{
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
    };
    const onInstalled=()=>{setInstalled(true);setInstallEvent(null)};
    const onFullscreen=()=>setIsFullscreen(!!document.fullscreenElement);
    addEventListener('beforeinstallprompt',onPrompt);
    addEventListener('appinstalled',onInstalled);
    document.addEventListener('fullscreenchange',onFullscreen);

    // Offline shell. Production http(s) only: dev HMR and the double-click
    // single-file build must never be intercepted by a stale worker.
    if(import.meta.env.PROD&&'serviceWorker' in navigator&&
       /^https?:$/.test(location.protocol)){
      navigator.serviceWorker.register('/sw.js').then((reg)=>{
        registration.current=reg;
        if(reg.waiting&&navigator.serviceWorker.controller)
          setUpdateReady(true);
        reg.addEventListener('updatefound',()=>{
          const worker=reg.installing;
          worker?.addEventListener('statechange',()=>{
            if(worker.state==='installed'&&
               navigator.serviceWorker.controller)setUpdateReady(true);
          });
        });
      }).catch(()=>{/* offline shell is an enhancement, never a blocker */});
      navigator.serviceWorker.addEventListener('controllerchange',()=>{
        if(reloading.current)location.reload();
      });
    }
    return()=>{
      removeEventListener('beforeinstallprompt',onPrompt);
      removeEventListener('appinstalled',onInstalled);
      document.removeEventListener('fullscreenchange',onFullscreen);
    };
  },[]);

  const dismiss=()=>{
    setDismissed(true);
    try{localStorage.setItem(DISMISS_KEY,String(Date.now()))}catch{/* private mode */}
  };
  const install=async()=>{
    if(!installEvent)return;
    await installEvent.prompt();
    const choice=await installEvent.userChoice.catch(()=>null);
    setInstallEvent(null);
    if(choice?.outcome!=='accepted')dismiss();
  };
  const applyUpdate=()=>{
    reloading.current=true;
    registration.current?.waiting?.postMessage({type:'SKIP_WAITING'});
    // Fallback if the waiting worker already activated.
    setTimeout(()=>{if(reloading.current)location.reload()},1500);
  };

  const showInstall=!installed&&!dismissed&&(!!installEvent||isIos());
  return(<>
    {/* Portrait phones: nudge, never block (menu still works portrait). */}
    <div className="pwa-rotate" aria-hidden="true">
      ⟳ ROTATE FOR FULLSCREEN LANDSCAPE
    </div>
    {!installed&&!isFullscreen&&(
      <button type="button" className="pwa-fullscreen"
        onClick={()=>void goFullscreenLandscape()}
        aria-label="Enter fullscreen landscape">⛶ FULLSCREEN</button>
    )}
    {(showInstall||updateReady)&&(
      <div className="pwa-banner" role="dialog" aria-label="Install DREAMFALL">
        <img src="/icons/icon-192.png" alt="" width={44} height={44}/>
        <div className="pwa-banner-text">
          <b>{updateReady?'UPDATE READY':'INSTALL DREAMFALL'}</b>
          <small>{updateReady
            ?'A new build is cached — reload to play it.'
            :installEvent
              ?'Fullscreen landscape, offline play, home-screen icon.'
              :'Tap Share, then “Add to Home Screen” for fullscreen offline play.'}
          </small>
        </div>
        {updateReady
          ?<button type="button" className="pwa-install"
             onClick={applyUpdate}>RELOAD</button>
          :installEvent&&<button type="button" className="pwa-install"
             onClick={()=>void install()}>INSTALL</button>}
        {!updateReady&&!isFullscreen&&(
          <button type="button" className="pwa-ghost"
            onClick={()=>void goFullscreenLandscape()}>FULLSCREEN</button>
        )}
        <button type="button" className="pwa-close" onClick={dismiss}
          aria-label="Dismiss install prompt">✕</button>
      </div>
    )}
  </>);
}


/** Splash video (brand/splash.mp4): base operator + epic Card Knight
 *  back-to-back, shard icon drop, DREAMFALL ARENA logo reveal, planet.X
 *  sign-off, 120 BPM synth. Skippable (tap/click/any key), muted autoplay
 *  (browser policy), reduced-motion skips it, never blocks the menu. */
function Splash(){
  const [gone,setGone]=useState(()=>matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [fading,setFading]=useState(false);
  useEffect(()=>{
    if(gone)return;
    const end=()=>{setFading(true);setTimeout(()=>setGone(true),450)};
    const timer=setTimeout(end,6800);
    const skip=()=>{clearTimeout(timer);end()};
    addEventListener('keydown',skip);addEventListener('pointerdown',skip);
    return()=>{clearTimeout(timer);removeEventListener('keydown',skip);
      removeEventListener('pointerdown',skip)};
  },[gone]);
  if(gone)return null;
  return(<div className={'splash'+(fading?' splash-fade':'')} role="presentation">
    <video src="/brand/splash.mp4" poster="/brand/splash-poster.jpg"
      autoPlay muted playsInline preload="auto"
      onEnded={()=>{setFading(true);setTimeout(()=>setGone(true),450)}}
      onError={()=>setGone(true)}/>
    <span className="splash-skip">TAP TO SKIP</span>
  </div>);
}

createRoot(document.getElementById('root')!).render(
  <StrictMode><App/><PwaChrome/><Splash/></StrictMode>);
