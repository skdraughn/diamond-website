"use client";
import {useEffect,useRef} from 'react';
import {Box} from '@mui/material';
import {spatialNeighbor} from './spatialGameNavigation.js';
import KeyboardHint from './KeyboardHint';
import {watchGameControlFocus,reportGameFocusRecovery} from './gameplayFocusRecovery';
import {getActiveGameDialog} from './gameplayKeyboardFocus';

export function GameKey({label}) {
  return <Box component="span" data-game-key-hint="" sx={{display:'inline-flex',alignItems:'center',ml:1,lineHeight:1,'.MuiButton-endIcon &':{ml:0}}}>
    <KeyboardHint keyLabel={label} color="inherit"/>
  </Box>;
}

// Game shortcuts act only on controls inside this mounted scope. Native input,
// link and button behavior, dialogs, modifier keys and key repeats take priority.
export default function GameKeyboardScope({children,cellFocusSx}) {
  const root=useRef(null);
  useEffect(()=>{
    const scope=root.current;
    let stop, protectedControl;
    const protectControl=event=>{
      if(event.target===protectedControl)return;
      stop?.();stop=undefined;protectedControl=undefined;
      // Inputs have their own shared guard. Only the innermost keyboard scope
      // owns a focused board control, including selectors rendered in dialogs.
      if(event.target.closest('[data-game-keyboard-scope]')!==scope)return;
      if(event.target.matches('button[data-game-key],button[data-game-cell]')) {
        protectedControl=event.target;
        stop=watchGameControlFocus(event.target,{report:reportGameFocusRecovery});
      }
    };
    scope.addEventListener('focusin',protectControl);
    return ()=>{stop?.();scope.removeEventListener('focusin',protectControl);};
  },[]);

  useEffect(()=>{
    const keydown=event=>{
      if(event.defaultPrevented||event.repeat||event.isComposing||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
      if(getActiveGameDialog(document))return;
      const target=event.target;
      if(target?.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"])'))return;
      if(event.key==='Enter'&&target?.closest?.('button,a,[role="button"]'))return;
      if (!root.current || root.current.closest("[inert]")) return;
      const buttons=[...root.current.querySelectorAll('[data-game-key]')];
      const button=buttons.find(button=>button.dataset.gameKey.toLowerCase().split(/\s+/).includes(event.key.toLowerCase())&&!button.disabled&&!button.closest('[inert],[aria-hidden="true"]')&&button.getClientRects().length);
      const candidate=event.key==='Tab'&&!root.current.contains(document.activeElement)&&root.current.querySelector('[data-game-default]:not(:disabled)');
      const focus=candidate && candidate.getClientRects().length ? candidate : null;
      if(!button&&!focus)return;
      event.preventDefault();
      if(button)button.click();
      else focus.focus();
    };
    document.addEventListener('keydown',keydown);
    return()=>document.removeEventListener('keydown',keydown);
  },[]);
  const arrows=event=>{
    if(event.defaultPrevented||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
    const cell=event.target.closest?.('[data-game-cell]');
    const grid=cell?.closest('[data-game-columns]');
    if(!grid)return;
    if(grid.dataset.gameNavigation==='spatial' && ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)) {
      event.preventDefault();
      const cells=[...grid.querySelectorAll('[data-game-cell]')];
      const index=spatialNeighbor(cells.map(el=>{const {left,right,top,bottom}=el.getBoundingClientRect();return {left,right,top,bottom,disabled:el.disabled};}),cells.indexOf(cell),event.key);
      if(index>=0)cells[index].focus();
      return;
    }
    const columns=Number(grid.dataset.gameColumns);
    const offsets={ArrowLeft:-1,ArrowRight:1,ArrowUp:-columns,ArrowDown:columns};
    const offset=offsets[event.key];
    if(!offset)return;
    event.preventDefault();
    const cells=[...grid.querySelectorAll('[data-game-cell]')];
    let index=cells.indexOf(cell)+offset;
    while(index>=0&&index<cells.length){
      if(!cells[index].disabled){cells[index].focus();break;}
      index+=offset;
    }
  };
  return <Box ref={root} data-game-keyboard-scope="" onKeyDown={arrows} sx={{display:'contents',
    '& [data-game-cell]:focus-visible':{outline:'2px solid currentColor',outlineOffset:2,...cellFocusSx}}}>{children}</Box>;
}
