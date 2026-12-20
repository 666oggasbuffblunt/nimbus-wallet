// Минимальные TON-примитивы без зависимостей:
// адреса (raw <-> user-friendly), суммы, сборка ячеек и BOC для payload'ов.
// Проверено против @ton/core (см. tests/ton.test.mjs).

/* ----------------------------- base64 ----------------------------- */

function bytesToBase64(bytes) {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

function base64ToBytes(str) {
  const norm = str.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(norm);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const toUrlSafe = (b64) => b64.replace(/\+/g, '-').replace(/\//g, '_');

function hexToBytes(hex) {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
  return out;
}

export function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/* ------------------------------ CRC ------------------------------- */

// CRC-16/XMODEM — контрольная сумма user-friendly адресов
function crc16(bytes) {
  let crc = 0;
  for (const b of bytes) {
    crc ^= b << 8;
    for (let i = 0; i < 8; i++) {
      crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
      crc &= 0xffff;
    }
  }
  return crc;
}

// CRC-32C (Castagnoli) — контрольная сумма BOC
function crc32c(bytes) {
  let crc = 0xffffffff;
  for (const b of bytes) {
    crc ^= b;
    for (let k = 0; k < 8; k++) crc = crc & 1 ? (crc >>> 1) ^ 0x82f63b78 : crc >>> 1;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/* ---------------------------- Адреса ------------------------------ */

const TAG_BOUNCEABLE = 0x11;
const TAG_NON_BOUNCEABLE = 0x51;
const TAG_TEST_ONLY = 0x80;

/**
 * Разбирает адрес в любом формате: raw ("0:abcd…") или user-friendly (EQ…/UQ…/kQ…/0Q…).
 * Возвращает { workchain, hash, isFriendly, bounceable, testOnly } или бросает Error.
 */
export function parseAddress(input) {
  const str = String(input || '').trim();

  if (/^-?\d+:[0-9a-fA-F]{64}$/.test(str)) {
    const [wc, hex] = str.split(':');
    return { workchain: Number(wc), hash: hexToBytes(hex.toLowerCase()), isFriendly: false, bounceable: true, testOnly: false };
  }

  if (!/^[A-Za-z0-9+/_-]{48}$/.test(str)) throw new Error('Неверный формат адреса');

  const data = base64ToBytes(str);
  if (data.length !== 36) throw new Error('Неверная длина адреса');

  const checksum = (data[34] << 8) | data[35];
  if (crc16(data.subarray(0, 34)) !== checksum) throw new Error('Неверная контрольная сумма адреса');

  let tag = data[0];
  const testOnly = Boolean(tag & TAG_TEST_ONLY);
  if (testOnly) tag ^= TAG_TEST_ONLY;
  if (tag !== TAG_BOUNCEABLE && tag !== TAG_NON_BOUNCEABLE) throw new Error('Неизвестный тип адреса');

  const workchain = data[1] === 0xff ? -1 : data[1];
  return {
    workchain,
    hash: data.slice(2, 34),
    isFriendly: true,
    bounceable: tag === TAG_BOUNCEABLE,
    testOnly,
  };
}

export function isValidAddress(input) {
  try {
    parseAddress(input);
    return true;
  } catch {
    return false;
  }
}

/** Адрес -> user-friendly (base64url). По умолчанию non-bounceable — так принято для кошельков. */
export function toFriendly(addr, { bounceable = false, testOnly = false } = {}) {
  const a = typeof addr === 'string' ? parseAddress(addr) : addr;
  const data = new Uint8Array(36);
  data[0] = (bounceable ? TAG_BOUNCEABLE : TAG_NON_BOUNCEABLE) | (testOnly ? TAG_TEST_ONLY : 0);
  data[1] = a.workchain & 0xff;
  data.set(a.hash, 2);
  const crc = crc16(data.subarray(0, 34));
  data[34] = crc >> 8;
  data[35] = crc & 0xff;
  return toUrlSafe(bytesToBase64(data));
}

export function toRaw(addr) {
  const a = typeof addr === 'string' ? parseAddress(addr) : addr;
  return `${a.workchain}:${bytesToHex(a.hash)}`;
}

export function sameAddress(a, b) {
  try {
    return toRaw(a) === toRaw(b);
  } catch {
    return false;
  }
}

export function shortAddress(addr, head = 4, tail = 4) {
  if (!addr) return '';
  return addr.length <= head + tail + 1 ? addr : `${addr.slice(0, head)}…${addr.slice(-tail)}`;
}

/* ----------------------------- Суммы ------------------------------ */

/** "1.5" -> 1500000000n (decimals = 9). Бросает Error при неверном вводе. */
export function parseUnits(value, decimals = 9) {
  const str = String(value).trim().replace(',', '.');
  if (!/^\d*(\.\d*)?$/.test(str) || str === '' || str === '.') throw new Error('Неверная сумма');
  const [int, frac = ''] = str.split('.');
  if (frac.length > decimals) throw new Error(`Максимум ${decimals} знаков после запятой`);
  return BigInt(int || '0') * 10n ** BigInt(decimals) + BigInt((frac + '0'.repeat(decimals)).slice(0, decimals) || '0');
}

/** 1500000000n -> "1.5". maxFrac обрезает (не округляет) дробную часть. */
export function formatUnits(value, decimals = 9, maxFrac = decimals) {
  let v = BigInt(value);
  const neg = v < 0n;
  if (neg) v = -v;
  const base = 10n ** BigInt(decimals);
  const int = v / base;
  let frac = (v % base).toString().padStart(decimals, '0').slice(0, maxFrac).replace(/0+$/, '');
  const intStr = int.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u2009');
  return `${neg ? '-' : ''}${intStr}${frac ? '.' + frac : ''}`;
}

/** Число в «человеческом» виде с адаптивной точностью. */
export function prettyAmount(value, decimals = 9) {
  const v = BigInt(value);
  const abs = v < 0n ? -v : v;
  const one = 10n ** BigInt(decimals);
  if (abs === 0n) return '0';
  if (abs >= 1000n * one) return formatUnits(v, decimals, 2);
  if (abs >= one) return formatUnits(v, decimals, 4);
  return formatUnits(v, decimals, Math.min(decimals, 6)) || '0';
}

/* ------------------------- Ячейки и BOC --------------------------- */

const MAX_BITS = 1023;

export class Builder {
  constructor() {
    this.bits = [];
    this.refs = [];
  }
  get freeBits() {
    return MAX_BITS - this.bits.length;
  }
  bit(b) {
    if (this.bits.length >= MAX_BITS) throw new Error('Cell overflow');
    this.bits.push(b ? 1 : 0);
    return this;
  }
  uint(value, n) {
    let v = BigInt(value);
    if (v < 0n || v >= 1n << BigInt(n)) throw new Error(`uint${n} out of range`);
    for (let i = n - 1; i >= 0; i--) this.bit((v >> BigInt(i)) & 1n);
    return this;
  }
  int(value, n) {
    let v = BigInt(value);
    if (v < 0n) v += 1n << BigInt(n);
    return this.uint(v, n);
  }
  bytes(u8) {
    for (const b of u8) this.uint(b, 8);
    return this;
  }
  coins(amount) {
    const v = BigInt(amount);
    if (v === 0n) return this.uint(0, 4);
    let len = 0;
    for (let t = v; t > 0n; t >>= 8n) len++;
    if (len > 15) throw new Error('Coins overflow');
    return this.uint(len, 4).uint(v, len * 8);
  }
  address(addr) {
    if (!addr) return this.uint(0, 2); // addr_none$00
    const a = typeof addr === 'string' ? parseAddress(addr) : addr;
    // addr_std$10 anycast:(Maybe Anycast)=0 workchain_id:int8 address:bits256
    return this.uint(2, 2).bit(0).int(a.workchain, 8).bytes(a.hash);
  }
  ref(cell) {
    if (this.refs.length >= 4) throw new Error('Too many refs');
    this.refs.push(cell);
    return this;
  }
  end() {
    return { bits: this.bits.slice(), refs: this.refs.slice() };
  }
}

function cellDescriptorBytes(cell, refIndex, sizeBytes) {
  const n = cell.bits.length;
  const d1 = cell.refs.length;
  const d2 = Math.floor(n / 8) + Math.ceil(n / 8);
  const padded = cell.bits.slice();
  if (n % 8) {
    padded.push(1);
    while (padded.length % 8) padded.push(0);
  }
  const out = [d1, d2];
  for (let i = 0; i < padded.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j++) byte = (byte << 1) | padded[i + j];
    out.push(byte);
  }
  for (const r of cell.refs) out.push(...uintBytes(refIndex.get(r), sizeBytes));
  return out;
}

function uintBytes(v, n) {
  const out = [];
  for (let i = n - 1; i >= 0; i--) out.push((v >>> (8 * i)) & 0xff);
  return out;
}

const bytesFor = (v) => Math.max(1, Math.ceil(Math.max(1, Math.ceil(Math.log2(v + 1))) / 8));

/** Сериализует дерево ячеек в BOC (с crc32c), возвращает base64. */
export function toBoc(root) {
  const cells = [];
  const visit = (c) => {
    cells.push(c);
    c.refs.forEach(visit);
  };
  visit(root);

  const refIndex = new Map(cells.map((c, i) => [c, i]));
  const sizeBytes = bytesFor(cells.length);
  const serialized = cells.map((c) => cellDescriptorBytes(c, refIndex, sizeBytes));
  const totalSize = serialized.reduce((s, c) => s + c.length, 0);
  const offBytes = bytesFor(totalSize);

  const out = [
    0xb5, 0xee, 0x9c, 0x72,
    0x40 | sizeBytes, // has_idx=0, has_crc32c=1, has_cache_bits=0, flags=0
    offBytes,
    ...uintBytes(cells.length, sizeBytes),
    ...uintBytes(1, sizeBytes), // roots
    ...uintBytes(0, sizeBytes), // absent
    ...uintBytes(totalSize, offBytes),
    ...uintBytes(0, sizeBytes), // root index
  ];
  for (const s of serialized) out.push(...s);

  const crc = crc32c(out);
  out.push(crc & 0xff, (crc >>> 8) & 0xff, (crc >>> 16) & 0xff, (crc >>> 24) & 0xff);
  return bytesToBase64(new Uint8Array(out));
}

/* --------------------------- Payload'ы ---------------------------- */

/** Ячейка текстового комментария (op = 0) в snake-формате. */
export function commentCell(text) {
  const bytes = new TextEncoder().encode(text);
  const chunks = [];
  let offset = 123; // в первой ячейке 32 бита op + 123 байта
  chunks.push(bytes.subarray(0, offset));
  while (offset < bytes.length) {
    chunks.push(bytes.subarray(offset, offset + 127));
    offset += 127;
  }
  let tail = null;
  for (let i = chunks.length - 1; i >= 0; i--) {
    const b = new Builder();
    if (i === 0) b.uint(0, 32);
    b.bytes(chunks[i]);
    if (tail) b.ref(tail);
    tail = b.end();
  }
  return tail;
}

export function commentPayload(text) {
  return toBoc(commentCell(text));
}

/**
 * Тело перевода жетона (TEP-74 transfer#0f8a7ea5).
 * Сообщение с этим телом отправляется на jetton-wallet ОТПРАВИТЕЛЯ.
 */
export function jettonTransferPayload({ amount, to, responseTo, comment, forwardTonAmount = 1n, queryId }) {
  const b = new Builder()
    .uint(0x0f8a7ea5, 32)
    .uint(queryId ?? BigInt(Date.now()), 64)
    .coins(amount)
    .address(to)
    .address(responseTo)
    .bit(0) // custom_payload: none
    .coins(forwardTonAmount);
  if (comment) b.bit(1).ref(commentCell(comment));
  else b.bit(0);
  return toBoc(b.end());
}

/** Разбирает ton://transfer/<addr>?amount=…&text=… (из QR-кода). */
export function parseTonLink(str) {
  const s = String(str || '').trim();
  const m = s.match(/^(?:ton:\/\/transfer\/|https:\/\/app\.tonkeeper\.com\/transfer\/)([^?]+)(?:\?(.*))?$/i);
  if (!m) return isValidAddress(s) ? { address: s } : null;
  const params = new URLSearchParams(m[2] || '');
  return {
    address: decodeURIComponent(m[1]),
    amount: params.get('amount') || undefined, // в нанотонах
    text: params.get('text') || undefined,
    jetton: params.get('jetton') || undefined,
  };
}
