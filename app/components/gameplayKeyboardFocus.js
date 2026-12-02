import {isAdFocusTarget} from './adFocusTarget';
export function getActiveGameDialog(document) {
  return [...document.querySelectorAll('dialog[open], [role="dialog"], [role="alertdialog"], [aria-modal="true"]')].find(dialog => !isAdFocusTarget(dialog) && isPlayerInputVisible(dialog));
}

export function isPlayerInputVisible(input) {
  if (!input || input.closest('[inert],[aria-hidden="true"]')) return false;
  for (let node = input; node; node = node.parentElement) {
    const style = input.ownerDocument.defaultView.getComputedStyle(node);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
  }
  return true;
}

export function canAutoFocusPlayerInput(input) {
  if (!isPlayerInputVisible(input) || input.disabled) return false;
  const document = input.ownerDocument;
  const dialog = getActiveGameDialog(document);
  if (dialog && !dialog.contains(input)) return false;
  const active = document.activeElement;
  return active === input || !active?.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="combobox"]');
}

// Tab returns from game controls to the picker, without trapping focus inside it.
export function shouldFocusPlayerInput(event, input, { retainInputFocus = false } = {}) {
  if (!isPlayerInputVisible(input) || input.disabled || event.defaultPrevented || event.key !== 'Tab' ||
      event.shiftKey || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return false;
  const document = input.ownerDocument;
  const dialog = getActiveGameDialog(document);
  const active = document.activeElement;
  // MUI initially focuses the presentation container around its dialog paper.
  // Treat that exact container as belonging to this dialog, not as outside focus.
  const dialogContainerFocused = active === dialog?.parentElement &&
    active?.getAttribute('role') === 'presentation' && active?.getAttribute('tabindex') === '-1';
  if (dialog && (!dialog.contains(input) || (!dialog.contains(active) && !dialogContainerFocused))) return false;
  if (active === input) return retainInputFocus && !dialog;
  const editing = 'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="combobox"], [role="searchbox"]';
  if (active?.closest(editing) || event.target?.closest?.(editing)) return false;
  return true;
}
