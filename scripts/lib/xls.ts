// Minimal reader for old Excel (.xls, BIFF8) files: returns each sheet's
// cells as rows of strings and numbers. It reads only what LTA's station
// codes file uses: shared strings, inline strings and numbers.
// `cfb` opens the container. The BIFF8 record layout is from Microsoft's
// [MS-XLS] specification.
import CFB from 'cfb';
import { readFileSync } from 'node:fs';

export type Cell = string | number | null;
export interface Sheet {
  name: string;
  rows: Cell[][];
}

const BOF = 0x0809;
const EOF = 0x000a;
const BOUNDSHEET = 0x0085;
const SST = 0x00fc;
const CONTINUE = 0x003c;
const LABELSST = 0x00fd;
const LABEL = 0x0204;
const NUMBER = 0x0203;
const RK = 0x027e;
const MULRK = 0x00bd;

interface Rec {
  type: number;
  data: Buffer;
}

function records(buf: Buffer): Rec[] {
  const out: Rec[] = [];
  let p = 0;
  while (p + 4 <= buf.length) {
    const type = buf.readUInt16LE(p);
    const len = buf.readUInt16LE(p + 2);
    out.push({ type, data: buf.subarray(p + 4, p + 4 + len) });
    p += 4 + len;
  }
  return out;
}

/** Reads the shared string table, which may be split over CONTINUE records. */
function readSst(segments: Buffer[]): string[] {
  let seg = 0;
  let pos = 8; // skip total and unique counts
  const strings: string[] = [];
  const unique = segments[0].readUInt32LE(4);

  const need = () => {
    if (pos >= segments[seg].length) {
      seg++;
      pos = 0;
    }
  };
  const u8 = () => {
    need();
    return segments[seg][pos++];
  };
  const u16 = () => u8() | (u8() << 8);
  const u32 = () => (u16() | (u16() << 16)) >>> 0;
  const skip = (n: number) => {
    while (n > 0) {
      need();
      const k = Math.min(n, segments[seg].length - pos);
      pos += k;
      n -= k;
    }
  };

  for (let i = 0; i < unique; i++) {
    const cch = u16();
    let flags = u8();
    const rich = flags & 0x08 ? u16() : 0;
    const ext = flags & 0x04 ? u32() : 0;
    let s = '';
    let left = cch;
    while (left > 0) {
      if (pos >= segments[seg].length) {
        // A string that crosses into a CONTINUE record restarts with a flags byte.
        seg++;
        pos = 0;
        flags = segments[seg][pos++];
      }
      const wide = flags & 0x01;
      const avail = Math.floor((segments[seg].length - pos) / (wide ? 2 : 1));
      const take = Math.min(left, avail);
      const bytes = segments[seg].subarray(pos, pos + take * (wide ? 2 : 1));
      s += wide ? bytes.toString('utf16le') : bytes.toString('latin1');
      pos += bytes.length;
      left -= take;
    }
    skip(rich * 4 + ext);
    strings.push(s);
  }
  return strings;
}

function rkValue(rk: number): number {
  const div100 = rk & 1;
  let v: number;
  if (rk & 2) {
    v = rk >> 2;
  } else {
    const b = Buffer.alloc(8);
    b.writeUInt32LE(rk & 0xfffffffc, 4);
    v = b.readDoubleLE(0);
  }
  return div100 ? v / 100 : v;
}

/** Parses an .xls file's bytes into sheets of cells. */
export function parseXls(bytes: Buffer): Sheet[] {
  const container = CFB.read(bytes, { type: 'buffer' });
  const entry = CFB.find(container, 'Workbook') ?? CFB.find(container, 'Book');
  if (!entry) throw new Error('Not an Excel 97-2003 file: no Workbook stream');
  const recs = records(Buffer.from(entry.content as Uint8Array));

  const names: string[] = [];
  let sst: string[] = [];
  for (let i = 0; i < recs.length; i++) {
    const r = recs[i];
    if (r.type === BOUNDSHEET) {
      const cch = r.data[6];
      const wide = r.data[7] & 1;
      const raw = r.data.subarray(8, 8 + cch * (wide ? 2 : 1));
      names.push(wide ? raw.toString('utf16le') : raw.toString('latin1'));
    } else if (r.type === SST) {
      const segs = [r.data];
      while (recs[i + 1]?.type === CONTINUE) segs.push(recs[++i].data);
      sst = readSst(segs);
    }
  }

  const sheets: Sheet[] = [];
  let current: Sheet | null = null;
  const set = (row: number, col: number, v: Cell) => {
    if (!current) return;
    while (current.rows.length <= row) current.rows.push([]);
    const r = current.rows[row];
    while (r.length <= col) r.push(null);
    r[col] = v;
  };
  for (const r of recs) {
    if (r.type === BOF) {
      // 0x0010 marks a worksheet. The workbook globals use 0x0005.
      if (r.data.readUInt16LE(2) === 0x0010) {
        current = { name: names[sheets.length] ?? `Sheet${sheets.length + 1}`, rows: [] };
      }
      continue;
    }
    if (r.type === EOF) {
      if (current) sheets.push(current);
      current = null;
      continue;
    }
    if (!current) continue;
    const d = r.data;
    switch (r.type) {
      case LABELSST:
        set(d.readUInt16LE(0), d.readUInt16LE(2), sst[d.readUInt32LE(6)] ?? null);
        break;
      case LABEL: {
        const cch = d.readUInt16LE(6);
        const wide = d[8] & 1;
        const raw = d.subarray(9, 9 + cch * (wide ? 2 : 1));
        set(d.readUInt16LE(0), d.readUInt16LE(2), wide ? raw.toString('utf16le') : raw.toString('latin1'));
        break;
      }
      case NUMBER:
        set(d.readUInt16LE(0), d.readUInt16LE(2), d.readDoubleLE(6));
        break;
      case RK:
        set(d.readUInt16LE(0), d.readUInt16LE(2), rkValue(d.readUInt32LE(6)));
        break;
      case MULRK: {
        const row = d.readUInt16LE(0);
        const first = d.readUInt16LE(2);
        const n = (d.length - 6) / 6;
        for (let k = 0; k < n; k++) set(row, first + k, rkValue(d.readUInt32LE(4 + k * 6 + 2)));
        break;
      }
    }
  }
  return sheets;
}

export function readXls(path: string): Sheet[] {
  return parseXls(readFileSync(path));
}
