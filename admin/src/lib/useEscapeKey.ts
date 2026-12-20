import { useEffect, useRef } from 'react';

/** Open windows, newest last. Escape only closes the newest one (e.g. a confirm box on top of a photo window). */
const stack: Array<{ current: () => void }> = [];

function onKeyDown(e: KeyboardEvent) {
  if (e.key !== 'Escape' || !stack.length) return;
  e.preventDefault();
  stack[stack.length - 1].current();
}

/**
 * Close a window with the Escape key while `active` is true.
 * Used for windows where closing loses nothing (search, confirmations, picture viewers, menus).
 */
export function useEscapeKey(active: boolean, onEscape: () => void) {
  const handler = useRef(onEscape);
  handler.current = onEscape;

  useEffect(() => {
    if (!active) return;
    const entry = { current: () => handler.current() };
    stack.push(entry);
    if (stack.length === 1) window.addEventListener('keydown', onKeyDown);
    return () => {
      const i = stack.indexOf(entry);
      if (i >= 0) stack.splice(i, 1);
      if (!stack.length) window.removeEventListener('keydown', onKeyDown);
    };
  }, [active]);
}
