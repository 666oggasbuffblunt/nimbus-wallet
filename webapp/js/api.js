// Чтение данных из блокчейна через публичный API tonapi.io.
// Приложение только ЧИТАЕТ данные — все переводы подписывает кошелёк пользователя.

import { CONFIG, NET, IS_TESTNET } from './config.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Без ключа tonapi пропускает ~1 запрос/сек — выстраиваем запросы в очередь.
let queue = Promise.resolve();
const MIN_GAP_MS = CONFIG.tonapiKey ? 0 : 1100;
let lastCall = 0;

function schedule(fn) {
  const run = queue.then(async () => {
    const wait = lastCall + MIN_GAP_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastCall = Date.now();
    return fn();
  });
  queue = run.catch(() => {});
  return run;
}

async function get(path, { allow404 = false } = {}) {
  const headers = { Accept: 'application/json' };
  if (CONFIG.tonapiKey) headers.Authorization = `Bearer ${CONFIG.tonapiKey}`;

  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await schedule(() => fetch(NET.api + path, { headers }));
    if (res.ok) return res.json();
    if (res.status === 404 && allow404) return null;
    if (res.status === 429 || res.status >= 500) {
      await sleep(800 * 2 ** attempt);
      continue;
    }
    throw new Error(`API ${res.status}`);
  }
  throw new Error('API недоступно, попробуй позже');
}

const big = (v) => BigInt(String(v ?? 0).split('.')[0] || 0);

export async function getAccount(address) {
  const data = await get(`/v2/accounts/${encodeURIComponent(address)}`, { allow404: true });
  return {
    balance: big(data?.balance),
    status: data?.status || 'nonexist',
  };
}

// Для сортировки: стоимость в $, а без цены — просто количество токенов
const worth = (j) => (Number(j.balance) / 10 ** j.decimals) * (j.priceUsd ?? 1e-9);

export async function getJettons(address) {
  const q = IS_TESTNET ? '' : '?currencies=usd';
  const data = await get(`/v2/accounts/${encodeURIComponent(address)}/jettons${q}`, { allow404: true });
  return (data?.balances || [])
    .filter((b) => b.jetton?.verification !== 'blacklist' && !b.wallet_address?.is_scam)
    .map((b) => ({
      master: b.jetton.address,
      wallet: b.wallet_address.address,
      name: b.jetton.name || b.jetton.symbol || 'Token',
      symbol: b.jetton.symbol || '???',
      decimals: Number(b.jetton.decimals ?? 9),
      image: b.jetton.image || '',
      verified: b.jetton.verification === 'whitelist',
      balance: big(b.balance),
      priceUsd: b.price?.prices?.USD ?? null,
      diff24h: b.price?.diff_24h?.USD ?? null,
    }))
    .sort((a, b) => Number(b.verified) - Number(a.verified) || worth(b) - worth(a));
}

export async function getTonRate() {
  if (IS_TESTNET) return null; // у тестовых монет нет цены
  const data = await get('/v2/rates?tokens=ton&currencies=usd');
  const r = data?.rates?.TON;
  return r ? { usd: r.prices?.USD ?? null, diff24h: r.diff_24h?.USD ?? null } : null;
}

export async function getEvents(address, limit = 30) {
  const data = await get(`/v2/accounts/${encodeURIComponent(address)}/events?limit=${limit}`, { allow404: true });
  return data?.events || [];
}
