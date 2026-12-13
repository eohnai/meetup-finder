// The share link in the page: the Copy link button, the address bar kept in
// step with the friends, the rule and the chosen station, and the state read
// back from the URL when the page opens.
import './share.css';
import type { Finder } from './finder';
import { decodeState, encodeState, isUnknown, shareCode, type ShareState } from './lib/share';
import type { Station } from './lib/types';

/** How long "Link copied" stays on show. */
const COPIED_MS = 3000;
export const NOT_FOUND = 'Station not found';

export function setUpShare(finder: Finder): void {
  const form = document.getElementById('finder');
  if (!form) throw new Error('#finder missing');
  const btn = form.querySelector<HTMLButtonElement>('[data-testid="copy-link"]')!;
  const status = form.querySelector<HTMLElement>('[data-testid="copy-status"]')!;
  const field = form.querySelector<HTMLInputElement>('[data-testid="copy-field"]')!;

  let byId = new Map<string, Station>();
  let ready = false;
  /** True while the state from the URL is put on the page, so the hash is not rewritten meanwhile. */
  let loading = false;
  let timer = 0;

  finder.onChange(() => {
    btn.disabled = finder.chosen() === null;
    if (loading) return;
    // The link on show is out of date now.
    field.hidden = true;
    if (status.textContent !== 'Link copied') status.textContent = '';
    if (ready) writeHash();
  });
  btn.disabled = finder.chosen() === null;

  finder.stationsReady.then(
    (list) => {
      byId = new Map(list.map((s) => [s.id, s]));
      ready = true;
      return applyHash();
    },
    () => {}, // the finder shows the error
  );
  // A hash typed or pasted into the address bar of the open page.
  window.addEventListener('hashchange', () => {
    if (ready) void applyHash();
  });

  btn.addEventListener('click', async () => {
    const url = pageUrl() + encodeState(current());
    try {
      await navigator.clipboard.writeText(url);
      field.hidden = true;
      status.textContent = 'Link copied';
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (status.textContent === 'Link copied') status.textContent = '';
      }, COPIED_MS);
    } catch {
      // No clipboard (refused, or not a secure page): show the link to copy by hand.
      clearTimeout(timer);
      field.value = url;
      field.hidden = false;
      status.textContent = 'Copy the link below.';
      field.focus();
      field.select();
    }
  });
  field.addEventListener('focus', () => field.select());

  /** Friends, rule and chosen station as they are on the page now. */
  function current(): ShareState {
    const codeOf = (id: string | null) => {
      const station = id ? byId.get(id) : undefined;
      return station ? shareCode(station) : '';
    };
    return {
      friends: finder.picker.friends().map((f) => ({ name: f.name, code: codeOf(f.stationId) })),
      rule: finder.rule(),
      chosen: codeOf(finder.chosen()) || null,
    };
  }

  /** Put the state in the address bar, without a new history entry. A blank page gets no hash. */
  function writeHash(): void {
    const state = current();
    const blank = state.rule === 'max' && state.friends.every((f) => !f.name.trim() && !f.code);
    const url = pageUrl() + (blank ? '' : encodeState(state));
    if (url !== location.href) history.replaceState(history.state, '', url);
  }

  /** Fill the friends and the rule from the URL, run Find, and show the chosen station. */
  async function applyHash(): Promise<void> {
    const state = decodeState(location.hash, [...byId.values()]);
    if (!state) return;
    loading = true;
    try {
      finder.picker.load(
        state.friends.map((f) =>
          isUnknown(f) ? { name: f.name, station: null, text: f.code, message: NOT_FOUND } : { name: f.name, station: f.station },
        ),
      );
      finder.setRule(state.rule);
      // Find uses only friends with a known station. With fewer than 2, the
      // usual reason under Find says what is missing.
      await finder.find();
      if (state.chosen) finder.chooseStation(state.chosen.id);
    } finally {
      loading = false;
      btn.disabled = finder.chosen() === null;
    }
  }
}

/** The page URL without the hash. Works under any host and sub-path. */
function pageUrl(): string {
  return location.href.split('#')[0];
}
