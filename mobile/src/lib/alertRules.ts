/** The rule behind each kind of alert, in plain words, from api/alerts.py. Numbers come from config. */
import type { AlertKind } from '../api/types';
import { FLOOD_CLEAR_CM, FLOOD_WARN_CM, RISE_CM, RISE_SETTLED_CM, RISE_WINDOW_MIN } from '../config';

export function ruleFor(kind: AlertKind): string {
  switch (kind) {
    case 'flood_warning':
      return `A drain sensor measured the water at or above ${FLOOD_WARN_CM} cm. The warning ends once the water is back below ${FLOOD_CLEAR_CM} cm.`;
    case 'anomaly':
      return `A drain sensor saw the water rise ${RISE_CM} cm or more in ${RISE_WINDOW_MIN} minutes, which is usually the first sign of a storm. It ends when the rise over ${RISE_WINDOW_MIN} minutes is under ${RISE_SETTLED_CM} cm.`;
    case 'bin_due':
      return 'A rule noticed that a bin is nearly full and due for collection.';
  }
}
