import {isAdFocusTarget} from './adFocusTarget';
import {getActiveGameDialog,isPlayerInputVisible} from './gameplayKeyboardFocus';

// Event-driven: never poll or reclaim focus simply because a window becomes active.
export function watchGameControlFocus(input,{report=()=>{}}={}) {
  if (!input) return ()=>{};
  const doc=input.ownerDocument,win=doc.defaultView;
  let owned=doc.activeElement===input,timer=null,logs=0,recovered=false;
  const log=(result,reason)=>{if(logs++<20)report({result,reason});};
  const release=()=>{owned=false;if(timer!==null)win.clearTimeout(timer);timer=null;};
  const check=()=>{
    timer=null;
    if(!owned)return;
    const target=doc.activeElement;
    if(target===input && doc.hasFocus())return;
    owned=false;
    if(!isAdFocusTarget(target))return;
    const dialog=getActiveGameDialog(doc);
    // :hover covers a click inside a cross-origin frame, whose pointer events
    // cannot bubble to this document. A stationary pointer is conservatively
    // treated as intentional too.
    const pointerOnAd=target.matches(':hover') || [...doc.querySelectorAll(':hover')].some(isAdFocusTarget);
    if(doc.visibilityState!=='visible'||!doc.hasFocus())return log('skipped','page-inactive');
    if(pointerOnAd)return log('skipped','pointer-on-ad');
    if(!input.isConnected||input.disabled||!isPlayerInputVisible(input))return log('skipped','input-unavailable');
    if(dialog&&!dialog.contains(input))return log('skipped','app-dialog');
    if(recovered)return log('skipped','awaiting-user-input');
    recovered=true;
    input.focus({preventScroll:true});
    owned=doc.activeElement===input;
    log(owned?'recovered':'skipped','unexpected-ad-focus');
  };
  const schedule=()=>{if(owned&&timer===null)timer=win.setTimeout(check,0);};
  const focusIn=event=>{
    if(event.target===input){owned=true;return;}
    if(isAdFocusTarget(event.target))schedule();else release();
  };
  const pointerDown=event=>{
    if(event.target===input){recovered=false;owned=true;}else release();
  };
  const keyDown=event=>{
    if(event.key==='Escape'||event.key==='Tab'||event.metaKey||event.ctrlKey||event.altKey){release();return;}
    if(event.target===input){owned=true;recovered=false;}
  };
  const visibility=()=>{if(doc.visibilityState!=='visible')release();};
  doc.addEventListener('focusin',focusIn,true);
  doc.addEventListener('pointerdown',pointerDown,true);
  doc.addEventListener('keydown',keyDown,true);
  doc.addEventListener('visibilitychange',visibility);
  input.addEventListener('blur',schedule);
  win.addEventListener('blur',schedule);
  return ()=>{
    release();doc.removeEventListener('focusin',focusIn,true);doc.removeEventListener('pointerdown',pointerDown,true);
    doc.removeEventListener('keydown',keyDown,true);doc.removeEventListener('visibilitychange',visibility);
    input.removeEventListener('blur',schedule);win.removeEventListener('blur',schedule);
  };
}

export function reportGameFocusRecovery(event) {
  if(process.env.NEXT_PUBLIC_GRIDIRON_FINISHED_PAGES==='1')console.debug('[game-focus]',event);
}
