// Closes a header panel on Escape or a click outside it (human test, 14 Dec: the flags panel stayed open).
import { useEffect, type RefObject } from 'react';

export function useDismiss(root: RefObject<HTMLElement | null>, open: boolean, close: () => void) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    const onDown = (e: PointerEvent) => root.current && !root.current.contains(e.target as Node) && close();
    window.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  });
}
