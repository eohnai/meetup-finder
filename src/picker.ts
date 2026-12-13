// The friends list in the left panel. Each friend is a row with a name field
// and a station search box (an ARIA combobox with a listbox of suggestions).
// Rows keep their DOM while they are in the list, so focus is never lost.
import {
  addBlocker,
  addFriend,
  displayName,
  friendColor,
  MAX_FRIENDS,
  MIN_FRIENDS,
  removeFriend,
  type Friend,
} from './lib/friends';
import { lineOfCode, normalize, searchStations } from './lib/stations';
import { LINES, type Station } from './lib/types';

export interface Picker {
  /** The friends in list order. */
  friends(): readonly Friend[];
  /** Turn the station boxes on once the station list has loaded. */
  setStations(stations: readonly Station[]): void;
  /**
   * Replace every friend, e.g. with the friends from a share link. Keeps at
   * most 6, and adds empty friends up to 2. Calls onChange once.
   */
  load(entries: readonly LoadedFriend[]): void;
}

/** A friend to put in the list with Picker.load. */
export interface LoadedFriend {
  name: string;
  /** The starting station, or null for none. */
  station: Station | null;
  /** Text for the station box when there is no station, e.g. an unknown code. */
  text?: string;
  /** Message under the row, e.g. "Station not found". */
  message?: string;
}

interface Row {
  friend: Friend;
  li: HTMLLIElement;
  name: HTMLInputElement;
  station: HTMLInputElement;
  pills: HTMLElement;
  list: HTMLUListElement;
  msg: HTMLElement;
  remove: HTMLButtonElement;
  /** Suggestions on show. */
  options: Station[];
  /** Index of the highlighted suggestion, or -1. */
  active: number;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

export function createPicker(form: HTMLElement, onChange: () => void): Picker {
  const listEl = form.querySelector<HTMLUListElement>('[data-testid="friends"]')!;
  const addBtn = form.querySelector<HTMLButtonElement>('[data-testid="add-friend"]')!;
  const addReason = form.querySelector<HTMLElement>('[data-testid="add-friend-reason"]')!;
  const countEl = form.querySelector<HTMLElement>('[data-testid="friend-count"]')!;

  let stations: readonly Station[] = [];
  let friends: Friend[] = addFriend(addFriend([]));
  const rows = new Map<number, Row>();

  for (const f of friends) listEl.append(buildRow(f).li);
  refresh();

  addBtn.addEventListener('click', () => {
    if (addBlocker(friends)) return;
    friends = addFriend(friends);
    const row = buildRow(friends[friends.length - 1]);
    listEl.append(row.li);
    refresh();
    row.name.focus();
    onChange();
  });

  function buildRow(friend: Friend): Row {
    const s = friend.slot;
    const li = document.createElement('li');
    li.className = 'friend';
    li.dataset.slot = String(s);
    li.style.setProperty('--c', friendColor(friend));

    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.dataset.testid = 'friend-color';
    dot.setAttribute('aria-hidden', 'true');

    const name = document.createElement('input');
    name.className = 'name';
    name.id = `name-${s}`;
    name.placeholder = `Friend ${s}`;
    name.autocomplete = 'off';
    name.spellcheck = false;
    name.maxLength = 24;

    const field = document.createElement('div');
    field.className = 'field station-field';
    field.append(icon('M11 5a6 6 0 1 0 0 12a6 6 0 1 0 0-12M20 20l-4.5-4.5'));
    const station = document.createElement('input');
    station.id = `station-${s}`;
    station.className = 'station';
    station.setAttribute('role', 'combobox');
    station.setAttribute('aria-autocomplete', 'list');
    station.setAttribute('aria-expanded', 'false');
    station.setAttribute('aria-controls', `suggestions-${s}`);
    station.autocomplete = 'off';
    station.spellcheck = false;
    station.disabled = stations.length === 0;
    station.placeholder = station.disabled ? 'Loading stations…' : 'Station or code';
    const pills = document.createElement('span');
    pills.className = 'pills';
    field.append(station, pills);

    const list = document.createElement('ul');
    list.id = `suggestions-${s}`;
    list.className = 'sugg';
    list.setAttribute('role', 'listbox');
    list.hidden = true;

    const msg = document.createElement('p');
    msg.className = 'row-msg';
    msg.setAttribute('aria-live', 'polite');

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'icon-btn remove';
    remove.append(icon('M6 6l12 12M18 6L6 18'));

    // Tab order: name, station, remove.
    li.append(dot, name, field, remove, list, msg);
    const row: Row = { friend, li, name, station, pills, list, msg, remove, options: [], active: -1 };
    rows.set(s, row);

    name.addEventListener('input', () => {
      friend.name = name.value;
      label(row);
      onChange();
    });

    station.addEventListener('input', () => {
      if (friend.stationId) {
        friend.stationId = null;
        pills.replaceChildren();
        refresh();
        onChange();
      }
      suggest(row);
    });

    station.addEventListener('keydown', (e) => {
      const open = !list.hidden;
      switch (e.key) {
        case 'ArrowDown':
          e.preventDefault();
          if (!open) suggest(row);
          if (row.options.length) highlight(row, (row.active + 1) % row.options.length);
          break;
        case 'ArrowUp':
          e.preventDefault();
          if (!open) suggest(row);
          if (row.options.length) highlight(row, row.active <= 0 ? row.options.length - 1 : row.active - 1);
          break;
        case 'Enter':
          // With the list open, Enter picks the highlighted station, or the
          // first one. With it closed, Enter submits the form as usual.
          if (open && row.options.length) {
            e.preventDefault();
            pick(row, row.options[Math.max(row.active, 0)]);
          }
          break;
        case 'Escape':
          if (open) {
            e.preventDefault();
            e.stopPropagation();
            close(row);
          }
          break;
      }
    });

    station.addEventListener('blur', () => {
      close(row);
      // Typed a full name or code but did not choose it: take it.
      if (!friend.stationId && station.value.trim()) {
        const q = normalize(station.value);
        const exact = searchStations(station.value, stations, 1)[0];
        if (exact && (normalize(exact.name) === q || exact.codes.some((c) => normalize(c) === q))) pick(row, exact);
      }
    });

    // Keep focus in the box when an option is pressed, so blur does not close the list first.
    list.addEventListener('mousedown', (e) => e.preventDefault());
    list.addEventListener('click', (e) => {
      const opt = (e.target as Element).closest<HTMLElement>('[role="option"]');
      if (opt) pick(row, row.options[Number(opt.dataset.index)]);
    });

    remove.addEventListener('click', () => {
      const index = friends.indexOf(friend);
      friends = removeFriend(friends, s);
      rows.delete(s);
      li.remove();
      refresh();
      // Move focus to the friend that took this place, or to Add friend.
      const next = friends[index] ?? friends[index - 1];
      (next ? rows.get(next.slot)!.name : addBtn).focus();
      onChange();
    });

    return row;
  }

  function suggest(row: Row): void {
    const query = row.station.value.trim();
    row.options = row.friend.stationId ? [] : searchStations(query, stations);
    row.active = -1;
    if (!query || row.friend.stationId) {
      setMsg(row, '');
      return close(row);
    }
    if (row.options.length === 0) {
      setMsg(row, `No station matches "${query}"`);
      return close(row);
    }
    setMsg(row, '');
    row.list.replaceChildren(
      ...row.options.map((st, i) => {
        const li = document.createElement('li');
        li.id = `suggestions-${row.friend.slot}-${i}`;
        li.setAttribute('role', 'option');
        li.setAttribute('aria-selected', 'false');
        li.dataset.index = String(i);
        li.dataset.station = st.id;
        const nameEl = document.createElement('span');
        nameEl.className = 'opt-name';
        nameEl.textContent = st.name;
        // Spaces keep the spoken name readable: "Bishan NS17 CC15".
        li.append(nameEl, ' ', codePills(st));
        return li;
      }),
    );
    row.list.hidden = false;
    row.station.setAttribute('aria-expanded', 'true');
    row.station.removeAttribute('aria-activedescendant');
    row.list.scrollIntoView({ block: 'nearest' });
  }

  function highlight(row: Row, index: number): void {
    row.active = index;
    row.list.querySelectorAll<HTMLElement>('[role="option"]').forEach((opt, i) => {
      opt.setAttribute('aria-selected', String(i === index));
      if (i === index) {
        row.station.setAttribute('aria-activedescendant', opt.id);
        opt.scrollIntoView({ block: 'nearest' });
      }
    });
  }

  function close(row: Row): void {
    row.list.hidden = true;
    row.active = -1;
    row.station.setAttribute('aria-expanded', 'false');
    row.station.removeAttribute('aria-activedescendant');
  }

  function pick(row: Row, st: Station | undefined): void {
    if (!st) return;
    row.friend.stationId = st.id;
    row.station.value = st.name;
    row.pills.replaceChildren(codePills(st));
    setMsg(row, '');
    close(row);
    refresh();
    onChange();
  }

  function setMsg(row: Row, text: string): void {
    row.msg.textContent = text;
    row.msg.hidden = !text;
  }

  /** Accessible names that include the friend's name. */
  function label(row: Row): void {
    const who = displayName(row.friend);
    row.station.setAttribute('aria-label', `Starting station for ${who}`);
    row.list.setAttribute('aria-label', `Stations for ${who}`);
    row.remove.setAttribute('aria-label', `Remove ${who}`);
  }

  /** Update position-based test ids, labels, the count and Add friend. */
  function refresh(): void {
    friends.forEach((f, i) => {
      const row = rows.get(f.slot)!;
      row.li.dataset.testid = `friend-${i}`;
      row.name.dataset.testid = `name-${i}`;
      row.name.setAttribute('aria-label', `Name of friend ${i + 1}`);
      row.station.dataset.testid = `start-${i}`;
      row.list.dataset.testid = `suggestions-${i}`;
      row.msg.dataset.testid = `station-msg-${i}`;
      row.remove.dataset.testid = `remove-${i}`;
      label(row);
    });
    countEl.textContent = String(friends.length);
    const blocked = addBlocker(friends);
    addBtn.disabled = blocked !== null;
    addReason.textContent = blocked ?? '';
    addReason.hidden = blocked === null;
  }

  return {
    friends: () => friends,
    setStations(list) {
      stations = list;
      for (const row of rows.values()) {
        row.station.disabled = false;
        row.station.placeholder = 'Station or code';
      }
    },
    load(entries) {
      for (const row of rows.values()) row.li.remove();
      rows.clear();
      friends = [];
      const kept = entries.slice(0, MAX_FRIENDS);
      while (friends.length < Math.max(kept.length, MIN_FRIENDS)) friends = addFriend(friends);
      friends.forEach((f, i) => {
        const entry = kept[i];
        f.name = entry?.name ?? '';
        f.stationId = entry?.station?.id ?? null;
        const row = buildRow(f);
        listEl.append(row.li);
        row.name.value = f.name;
        if (entry?.station) {
          row.station.value = entry.station.name;
          row.pills.replaceChildren(codePills(entry.station));
        } else {
          row.station.value = entry?.text ?? '';
        }
        setMsg(row, entry?.message ?? '');
      });
      refresh();
      onChange();
    },
  };
}

/** The station's line code pills, coloured by line. */
export function codePills(st: Station): HTMLElement {
  const wrap = document.createElement('span');
  wrap.className = 'codes';
  for (const code of st.codes) {
    const pill = document.createElement('span');
    pill.className = 'pill';
    const line = lineOfCode(code);
    if (line) {
      pill.style.background = LINES[line].color;
      if (line === 'CCL') pill.classList.add('light');
    }
    pill.textContent = code;
    if (wrap.childNodes.length) wrap.append(' ');
    wrap.append(pill);
  }
  return wrap;
}

function icon(d: string): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'i');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', d);
  svg.append(path);
  return svg;
}
