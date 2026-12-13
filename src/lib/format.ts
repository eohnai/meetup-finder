// Text for minutes and routes in the results. Pure: no DOM.
import { LINES, type LineId } from './types';

/** Whole minutes as text: "34 min", or "1 h 05 min" from 60 min up. */
export function formatMinutes(minutes: number): string {
  const m = Math.round(minutes);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`;
}

/** "1 stop" / "12 stops". */
export function stopsText(stops: number): string {
  return `${stops} ${stops === 1 ? 'stop' : 'stops'}`;
}

/** "no change" / "1 change" / "2 changes". */
export function changesText(changes: number): string {
  return changes === 0 ? 'no change' : `${changes} ${changes === 1 ? 'change' : 'changes'}`;
}

/** Short line name: the code people know for MRT lines ("NSL"), the full name for LRT lines. */
export function lineLabel(line: LineId): string {
  return line.endsWith('LRT') ? LINES[line].name : line;
}
