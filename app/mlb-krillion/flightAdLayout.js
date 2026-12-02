// Raptive can change an inline placement into a fixed player during a round.
const videoSelector = '.raptive-player-sticky,.adthrive-sticky-outstream,.adthrive-stickyoutstream-container,.adthrive-player-position,.adthrive-video-player,.adthrive-player-container,.raptive-player,[id^="cls-video-container-"],[aria-label="Raptive Video Player"],.jw-flag-floating .jw-wrapper,video';
const inlineSelector = '.adthrive-collapse';
const placements = videoSelector + ',' + inlineSelector;
export const flightAdSelector = '[data-gridiron-ad-rail],.adthrive-ad,.adthrive-sticky,' + videoSelector;

export function watchFlightAds(board) {
  const marker = 'data-grillion-video';
  const tagged = new Set();
  // Malformed creative markup can leave a literal script fragment in a text
  // node outside its placement. Ignore executable scripts and normal copy.
  const creativeText = /ads\.celtra\.com\/[^\s]+\/web\.js|req\.src\s*=\s*src;\s*img\.parentNode\.insertBefore/;
  function cleanText(root) {
    if (root.nodeType === Node.TEXT_NODE) {
      if (!root.parentElement?.closest('script,style,textarea,noscript') && creativeText.test(root.data)) {
        root.data = '';
      }
      return;
    }
    if (root.nodeType !== Node.ELEMENT_NODE || root.matches('script,style,noscript,textarea')) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) cleanText(walker.currentNode);
  }
  function measure() {
    const lane = board.querySelector('[data-flight-location]')?.getBoundingClientRect();
    const modes = new Map();
    let inset = 0;
    for (const element of document.querySelectorAll(placements)) {
      let box = element;
      while (box !== document.body && box !== board && !['sticky','fixed'].includes(getComputedStyle(box).position)) box = box.parentElement;
      if (box === document.body || box === board || box.contains(board)) box = element;
      if (box.contains(board)) continue;
      const rect = box.getBoundingClientRect();
      const docked = !document.body.classList.contains('adthrive-disable-video') && ['sticky','fixed'].includes(getComputedStyle(box).position) &&
        rect.width > 0 && rect.height > 0 && rect.width <= Math.min(440,innerWidth * .65) &&
        rect.height <= innerHeight * .45 && rect.top >= innerHeight / 2 &&
        rect.right >= innerWidth - 80 && rect.left < innerWidth && rect.top < innerHeight;
      modes.set(box, docked ? 'corner' : 'hidden');
      if (docked && lane && rect.right > lane.left && rect.left < lane.right)
        inset = Math.max(inset, Math.ceil(innerHeight - rect.top));
    }
    for (const old of tagged) if (!modes.has(old)) { old.removeAttribute(marker); tagged.delete(old); }
    for (const [box,mode] of modes) {
      if (box.getAttribute(marker) !== mode) box.setAttribute(marker,mode);
      tagged.add(box);
    }
    const value = inset + 'px';
    if (board.style.getPropertyValue('--flight-video-inset') !== value) board.style.setProperty('--flight-video-inset', value);
  }
  let frame = 0;
  function schedule() {
    if (!frame) frame = requestAnimationFrame(() => { frame = 0; measure(); });
  }
  cleanText(document.body);
  const observer = new MutationObserver(records => {
    let placementsChanged = false;
    for (const record of records) {
      if (record.type === 'characterData') { cleanText(record.target); continue; }
      for (const node of record.addedNodes) {
        cleanText(node);
        if (node.nodeType === Node.ELEMENT_NODE && (node.matches(placements) || node.querySelector(placements))) placementsChanged = true;
      }
    }
    if (placementsChanged) schedule();
  });
  observer.observe(document.body,{subtree:true,childList:true,characterData:true});
  measure();
  const timer = window.setInterval(measure, 400);
  window.addEventListener('resize', schedule);
  return () => {
    observer.disconnect();
    cancelAnimationFrame(frame);
    window.clearInterval(timer);
    window.removeEventListener('resize', schedule);
    for (const box of tagged) box.removeAttribute(marker);
    board.style.removeProperty('--flight-video-inset');
  };
}
