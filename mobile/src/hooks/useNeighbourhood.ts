import { useState } from 'react';
import { browserStore } from '../api/cache';
import { DEFAULT_NEIGHBOURHOOD, NEIGHBOURHOODS } from '../config';

const KEY = 'smartcity:neighbourhood';

function isKnown(id: string | null | undefined): id is string {
  return NEIGHBOURHOODS.some((n) => n.id === id);
}

/** The resident's chosen neighbourhood, remembered on this phone. No exact location is read. */
export function useNeighbourhood(): [string, (id: string) => void] {
  const [neighbourhood, setNeighbourhood] = useState(() => {
    const saved = browserStore()?.getItem(KEY);
    return isKnown(saved) ? saved : DEFAULT_NEIGHBOURHOOD;
  });

  function choose(id: string) {
    setNeighbourhood(id);
    try {
      browserStore()?.setItem(KEY, id);
    } catch {
      // Not remembered next time: fine.
    }
  }

  return [neighbourhood, choose];
}
