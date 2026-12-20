import { CONFIG, NET, IS_TESTNET } from './config.js';
import * as api from './api.js';
import {
  parseAddress, isValidAddress, toFriendly, sameAddress, shortAddress,
  parseUnits, formatUnits, prettyAmount, commentPayload, jettonTransferPayload, parseTonLink,
} from './ton.js';

/* ================================================================
   Утилиты
   ================================================================ */

// null, если страница открыта не в Telegram (например, в обычном браузере)
const tg = window.Telegram?.WebApp && window.Telegram.WebApp.platform !== 'unknown' ? window.Telegram.WebApp : null;
const TCU = window.TON_CONNECT_UI;

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const svg = (body, extra = '') =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${body}</svg>`;

const I = {
  down: svg('<path d="M12 4.5v15M6 13.5l6 6 6-6"/>'),
  up: svg('<path d="M12 19.5v-15M6 10.5l6-6 6 6"/>'),
  swap: svg('<path d="M4 8.5h14.5L15 5M20 15.5H5.5L9 19"/>'),
  drop: svg('<path d="M12 3.5c3.6 4.3 6 7.6 6 10.4a6 6 0 0 1-12 0c0-2.8 2.4-6.1 6-10.4z"/><path d="M9.5 14.5a2.5 2.5 0 0 0 2.5 2.5"/>'),
  copy: svg('<rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M5 15V6.5A2.5 2.5 0 0 1 7.5 4H15"/>'),
  share: svg('<path d="M12 15V4M7.5 8.5 12 4l4.5 4.5"/><path d="M5 12.5v5A2.5 2.5 0 0 0 7.5 20h9a2.5 2.5 0 0 0 2.5-2.5v-5"/>'),
  wallet: svg('<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H17a2 2 0 0 1 2 2v1"/><rect x="4" y="8" width="16.5" height="11" rx="2.5"/><circle cx="16.3" cy="13.5" r="1.1" fill="currentColor"/>'),
  clock: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  refresh: svg('<path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4.5v4.5h-4.5"/>'),
  chevDown: svg('<path d="m7 10 5 5 5-5"/>'),
  chevRight: svg('<path d="m10 7 5 5-5 5"/>'),
  back: svg('<path d="M15 6l-6 6 6 6"/>'),
  close: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  scan: svg('<path d="M4 8.5V6.5A2.5 2.5 0 0 1 6.5 4h2M15.5 4h2A2.5 2.5 0 0 1 20 6.5v2M20 15.5v2a2.5 2.5 0 0 1-2.5 2.5h-2M8.5 20h-2A2.5 2.5 0 0 1 4 17.5v-2M7.5 12h9"/>'),
  paste: svg('<rect x="6" y="5" width="12" height="16" rx="2.5"/><path d="M9.5 3.5h5v3h-5z"/>'),
  external: svg('<path d="M14 4.5h5.5V10M19.5 4.5 11 13"/><path d="M18 14v3.5a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 4 17.5v-9A2.5 2.5 0 0 1 6.5 6H10"/>'),
  logout: svg('<path d="M14.5 4.5h3a2.5 2.5 0 0 1 2.5 2.5v10a2.5 2.5 0 0 1-2.5 2.5h-3M10 16l-4-4 4-4M6 12h10"/>'),
  shield: svg('<path d="M12 3.5 19 6v5.6c0 4.3-2.9 7.7-7 9.4-4.1-1.7-7-5.1-7-9.4V6z"/><path d="m9 12 2.2 2.2L15.5 10"/>'),
  key: svg('<circle cx="8" cy="15" r="4"/><path d="m10.9 12.1 8.6-8.6M16.5 6.5l2.5 2.5M14 9l1.8 1.8"/>'),
  bolt: svg('<path d="M13 3.5 5.5 13.5H11l-1 7 7.5-10H12z"/>'),
  check: svg('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
  verified: svg('<path d="M12 3.2l2.2 1.6 2.7-.2.9 2.6 2.2 1.6-.9 2.6.9 2.6-2.2 1.6-.9 2.6-2.7-.2L12 20.8l-2.2-1.6-2.7.2-.9-2.6-2.2-1.6.9-2.6-.9-2.6 2.2-1.6.9-2.6 2.7.2z" fill="currentColor" stroke="none"/><path d="m8.8 12.2 2.2 2.2 4.2-4.4" stroke="#05060d" stroke-width="2.2"/>'),
  inArrow: svg('<path d="M17 7 7 17M7 9.5V17h7.5"/>'),
  outArrow: svg('<path d="M7 17 17 7M9.5 7H17v7.5"/>'),
  dots: svg('<circle cx="6" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="18" cy="12" r="1.3" fill="currentColor"/>'),
  info: svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6v.1"/>'),
  alert: svg('<path d="M12 4 21 19.5H3z"/><path d="M12 10v4.5M12 17.3v.1"/>'),
  globe: svg('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.3 2.4 3.5 5.2 3.5 8.5s-1.2 6.1-3.5 8.5c-2.3-2.4-3.5-5.2-3.5-8.5s1.2-6.1 3.5-8.5z"/>'),
};

const haptic = {
  tap: () => tg?.HapticFeedback?.impactOccurred?.('light'),
  select: () => tg?.HapticFeedback?.selectionChanged?.(),
  ok: () => tg?.HapticFeedback?.notificationOccurred?.('success'),
  err: () => tg?.HapticFeedback?.notificationOccurred?.('error'),
};

function openExternal(url) {
  if (tg?.openLink) tg.openLink(url);
  else window.open(url, '_blank', 'noopener');
}
function openTelegram(url) {
  if (tg?.openTelegramLink) tg.openTelegramLink(url);
  else window.open(url, '_blank', 'noopener');
}

async function copyText(text, msg = 'Скопировано') {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = Object.assign(document.createElement('textarea'), { value: text });
    ta.style.cssText = 'position:fixed;opacity:0';
    document.body.append(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
  haptic.ok();
  toast(msg, 'ok');
}

function toast(text, kind = 'info', ms = 2600) {
  const icon = kind === 'ok' ? I.check : kind === 'error' ? I.alert : I.info;
  const el = document.createElement('div');
  el.className = `toast toast--${kind}`;
  el.innerHTML = `${icon}<span>${esc(text)}</span>`;
  $('#toasts').append(el);
  setTimeout(() => {
    el.classList.add('is-leaving');
    setTimeout(() => el.remove(), 300);
  }, ms);
}

/* ---------- Форматирование ---------- */

const toNumber = (amount, decimals) => Number(amount) / 10 ** decimals;

const usdFmt = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 });
const fmtUsd = (v) => usdFmt.format(v).replace(/,/g, '\u2009');

function fmtPrice(v) {
  if (v == null) return '';
  if (v >= 1) return fmtUsd(v);
  return '$' + v.toPrecision(3);
}

function diffHtml(diff) {
  if (!diff) return '';
  const s = String(diff).replace('−', '-');
  const neg = s.trim().startsWith('-');
  return `<span class="${neg ? 'down' : 'up'}">${esc(s.trim())}</span>`;
}

function addrHtml(addr) {
  return `<b>${esc(addr.slice(0, 4))}</b>${esc(addr.slice(4, -4))}<b>${esc(addr.slice(-4))}</b>`;
}

function avatarStyle(raw) {
  try {
    const h = parseAddress(raw).hash;
    const a = Math.round((h[0] / 255) * 360);
    const b = (a + 60 + Math.round((h[1] / 255) * 120)) % 360;
    return `background: linear-gradient(135deg, hsl(${a} 90% 62%), hsl(${b} 85% 55%))`;
  } catch {
    return '';
  }
}

function tokenHtml(asset, cls = '') {
  const letter = esc((asset.symbol || '?').slice(0, 1).toUpperCase());
  const fallback = `<span class="token__letter">${letter}</span>`;
  const img = asset.image ? `<img src="${esc(asset.image)}" alt="" loading="lazy" data-letter="${letter}">` : fallback;
  return `<span class="token ${cls}">${img}</span>`;
}

// Если иконка токена не загрузилась — показываем первую букву тикера
document.addEventListener('error', (e) => {
  const img = e.target;
  if (img?.tagName === 'IMG' && img.dataset.letter != null) {
    const span = document.createElement('span');
    span.className = 'token__letter';
    span.textContent = img.dataset.letter;
    img.replaceWith(span);
  }
}, true);

function friendlyOf(raw, isWallet = true) {
  try {
    return toFriendly(raw, { bounceable: !isWallet, testOnly: IS_TESTNET });
  } catch {
    return raw || '';
  }
}

/* ================================================================
   Состояние
   ================================================================ */

const TON = { key: 'TON', isTon: true, name: 'Toncoin', symbol: 'TON', decimals: 9, image: 'assets/ton.svg' };

const state = {
  wallet: null,
  raw: null,
  friendly: null,
  ton: 0n,
  tonLoaded: false,
  jettons: [],
  jettonsLoaded: false,
  rate: null,
  events: null,
  loading: false,
  tab: 'wallet',
};

const tonAsset = () => ({ ...TON, balance: state.ton, priceUsd: state.rate?.usd ?? null, diff24h: state.rate?.diff24h ?? null });
const allAssets = () => [tonAsset(), ...state.jettons.map((j) => ({ ...j, key: j.master }))];
const findAsset = (key) => allAssets().find((a) => a.key === key) || tonAsset();
const wrongNetwork = () => state.wallet && state.wallet.account.chain !== NET.chain;
const walletName = () => state.wallet?.name || state.wallet?.device?.appName || 'кошельке';

/* ================================================================
   Инициализация
   ================================================================ */

let tc = null;

function init() {
  document.title = `${CONFIG.brand} — ${CONFIG.tagline}`;
  $$('[data-brand]').forEach((el) => (el.textContent = CONFIG.brand));
  $$('[data-tagline]').forEach((el) => (el.textContent = CONFIG.tagline));
  $$('[data-net]').forEach((el) => {
    el.textContent = NET.label;
    el.classList.toggle('is-test', IS_TESTNET);
  });
  $$('[data-icon]').forEach((el) => (el.innerHTML = I[el.dataset.icon] || ''));

  renderFeatures();
  renderActions();
  bindStatic();
  initTelegram();
  initTonConnect();
}

function initTelegram() {
  if (!tg) return;
  tg.ready();
  tg.expand();
  try {
    tg.setHeaderColor('#05060d');
    tg.setBackgroundColor('#05060d');
    tg.setBottomBarColor?.('#05060d');
  } catch {}
  if (tg.isVersionAtLeast?.('7.7')) tg.disableVerticalSwipes?.();
  tg.BackButton?.onClick(() => closeSheet());
}

function initTonConnect() {
  if (!TCU) {
    toast('Не удалось загрузить TON Connect. Проверь интернет.', 'error', 6000);
    return;
  }
  const options = {
    manifestUrl: CONFIG.manifestUrl,
    language: 'ru',
    uiPreferences: {
      theme: TCU.THEME.DARK,
      borderRadius: 'm',
      colorsSet: {
        [TCU.THEME.DARK]: {
          connectButton: { background: '#5b7cff', foreground: '#ffffff' },
          accent: '#3fe0ff',
          telegramButton: '#5b7cff',
          background: { primary: '#0d1024', secondary: '#151a36', segment: '#151a36', tint: '#1c2347', qr: '#ffffff' },
          text: { primary: '#eef1ff', secondary: '#8a91b4' },
        },
      },
    },
  };
  if (CONFIG.twaReturnUrl) options.actionsConfiguration = { twaReturnUrl: CONFIG.twaReturnUrl };

  tc = new TCU.TonConnectUI(options);
  tc.onStatusChange(
    (wallet) => (wallet ? onConnected(wallet) : onDisconnected()),
    (err) => console.warn('TonConnect', err),
  );
  tc.connectionRestored.finally(() => {
    document.body.classList.remove('is-booting');
    $('#btn-connect').disabled = false;
    if (!tc.connected) onDisconnected();
  });
}

/* ================================================================
   Экраны
   ================================================================ */

function renderFeatures() {
  const items = [
    [I.key, 'Ключи только у тебя', 'Seed-фраза хранится в твоём кошельке. Мы её не видим и никогда не попросим.'],
    [I.shield, 'Каждый перевод — с твоей подписью', 'Ни одна транзакция не уйдёт без подтверждения в кошельке.'],
    [I.bolt, 'Никаких скрытых комиссий', 'Платишь только сетевую комиссию TON — около 0.005 TON за перевод.'],
  ];
  $('#features').innerHTML = items
    .map(([icon, t, d]) => `<li class="feature"><span class="feature__icon">${icon}</span><div><b>${t}</b><span>${d}</span></div></li>`)
    .join('');
  $('#connect-fineprint').textContent = IS_TESTNET
    ? 'Сейчас работает в тестовой сети TON — монеты бесплатные, пробуй без риска.'
    : 'Мы не храним ключи и не имеем доступа к твоим средствам.';
}

function renderActions() {
  const list = [
    ['receive', I.down, 'Получить', true],
    ['send', I.up, 'Отправить', true],
    ['swap', I.swap, 'Обменять', false],
  ];
  if (IS_TESTNET) list.push(['faucet', I.drop, 'Тест-TON', false]);
  const el = $('#actions');
  el.style.setProperty('--n', list.length);
  el.innerHTML = list
    .map(([id, icon, label, primary]) => `<button class="action ${primary ? 'action--primary' : ''}" data-action="${id}"><span class="action__icon">${icon}</span><span>${label}</span></button>`)
    .join('');
}

function bindStatic() {
  $('#btn-connect').addEventListener('click', () => {
    haptic.tap();
    tc?.openModal();
  });
  $('#btn-account').addEventListener('click', () => {
    haptic.tap();
    openAccount();
  });
  $('#btn-copy-addr').addEventListener('click', () => copyText(state.friendly, 'Адрес скопирован'));

  $('#actions').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    haptic.tap();
    ({ receive: openReceive, send: () => openSend(), swap: openSwap, faucet: openFaucet })[btn.dataset.action]?.();
  });

  $('#assets').addEventListener('click', (e) => {
    const row = e.target.closest('[data-asset]');
    if (row) {
      haptic.tap();
      openAssetSheet(row.dataset.asset);
    }
    if (e.target.closest('[data-faucet]')) openFaucet();
  });

  $('#history').addEventListener('click', (e) => {
    const row = e.target.closest('[data-event]');
    if (row) openExternal(`${NET.explorer}/transaction/${row.dataset.event}`);
    if (e.target.closest('[data-faucet]')) openFaucet();
  });

  $$('.js-refresh').forEach((b) =>
    b.addEventListener('click', () => {
      haptic.tap();
      refresh();
    }),
  );

  $('#tabbar').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-tab]');
    if (btn && btn.dataset.tab !== state.tab) {
      haptic.select();
      switchTab(btn.dataset.tab);
    }
  });

  $('#sheet-backdrop').addEventListener('click', closeSheet);
  bindSheetDrag();

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && state.raw) refresh({ silent: true });
  });
  setInterval(() => {
    if (document.visibilityState === 'visible' && state.raw && !state.loading) refresh({ silent: true });
  }, 30000);
}

function switchTab(tab) {
  state.tab = tab;
  $('#tabbar').dataset.active = tab;
  $$('.tabbar__btn').forEach((b) => b.classList.toggle('is-active', b.dataset.tab === tab));
  $$('.tab').forEach((t) => t.classList.toggle('is-active', t.id === `tab-${tab}`));
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function onConnected(wallet) {
  const changed = state.raw !== wallet.account.address;
  state.wallet = wallet;
  state.raw = wallet.account.address;
  state.friendly = friendlyOf(state.raw, true);

  if (changed) {
    Object.assign(state, { ton: 0n, tonLoaded: false, jettons: [], jettonsLoaded: false, rate: null, events: null });
    $('#balance-value').dataset.value = '0';
  }

  $('#screen-connect').hidden = true;
  $('#screen-main').hidden = false;
  $('#avatar').setAttribute('style', avatarStyle(state.raw));
  $('#account-addr').textContent = shortAddress(state.friendly);
  $('#addr-pill-text').textContent = shortAddress(state.friendly, 6, 6);

  renderNetBanner();
  renderBalance();
  renderAssets();
  renderHistory();
  refresh();
}

function onDisconnected() {
  Object.assign(state, { wallet: null, raw: null, friendly: null, ton: 0n, tonLoaded: false, jettons: [], jettonsLoaded: false, events: null });
  closeSheet();
  $('#screen-main').hidden = true;
  $('#screen-connect').hidden = false;
  switchTab('wallet');
}

function renderNetBanner() {
  const el = $('#net-banner');
  if (!wrongNetwork()) {
    el.hidden = true;
    return;
  }
  const walletNet = state.wallet.account.chain === '-3' ? 'Testnet' : 'Mainnet';
  el.hidden = false;
  el.innerHTML = `${I.alert}<div>Кошелёк подключён к сети <b>${walletNet}</b>, а приложение работает в <b>${NET.label}</b>. Переключи кошелёк на ${NET.label.toLowerCase()} и подключи заново — иначе переводы не пройдут.
    <div><button class="btn btn--ghost" id="btn-reconnect">Переподключить</button></div></div>`;
  $('#btn-reconnect').onclick = async () => {
    await tc.disconnect().catch(() => {});
    tc.openModal();
  };
}

/* ================================================================
   Данные
   ================================================================ */

async function refresh({ silent = false } = {}) {
  if (!state.raw || state.loading) return;
  state.loading = true;
  $$('.js-refresh').forEach((b) => b.classList.add('is-spinning'));
  const addr = state.raw;

  try {
    const acc = await api.getAccount(addr);
    if (addr !== state.raw) return;
    state.ton = acc.balance;
    state.tonLoaded = true;
    renderBalance();
    renderAssets();

    const jettons = await api.getJettons(addr);
    const rate = await api.getTonRate();
    if (addr !== state.raw) return;
    state.jettons = jettons;
    state.jettonsLoaded = true;
    state.rate = rate;
    renderBalance();
    renderAssets();

    const events = await api.getEvents(addr);
    if (addr !== state.raw) return;
    state.events = events;
    renderHistory();
  } catch (e) {
    console.warn(e);
    if (!silent) toast('Не удалось обновить данные', 'error');
  } finally {
    state.loading = false;
    $$('.js-refresh').forEach((b) => b.classList.remove('is-spinning'));
  }
}

/* ================================================================
   Рендер: баланс, активы, история
   ================================================================ */

function totalUsd() {
  if (IS_TESTNET || !state.rate?.usd) return null;
  let sum = toNumber(state.ton, 9) * state.rate.usd;
  for (const j of state.jettons) if (j.priceUsd) sum += toNumber(j.balance, j.decimals) * j.priceUsd;
  return sum;
}

function animateNumber(el, to, decimals) {
  const from = Number(el.dataset.value || 0);
  el.dataset.value = String(to);
  const fmt = (v) => {
    const f = Math.floor(v * 10 ** decimals) / 10 ** decimals;
    const [i, d] = f.toFixed(decimals).split('.');
    return `<span class="int">${i.replace(/\B(?=(\d{3})+(?!\d))/g, '\u2009')}</span>${d ? `<span class="frac">.${d}</span>` : ''}`;
  };
  cancelAnimationFrame(el._raf);
  if (from === to || !el.querySelector('.int')) {
    el.innerHTML = fmt(to);
    return;
  }
  const t0 = performance.now();
  const step = (t) => {
    const p = Math.min(1, (t - t0) / 800);
    el.innerHTML = fmt(from + (to - from) * (1 - (1 - p) ** 3));
    if (p < 1) el._raf = requestAnimationFrame(step);
  };
  el._raf = requestAnimationFrame(step);
}

function renderBalance() {
  const valueEl = $('#balance-value');
  if (!state.tonLoaded) {
    valueEl.innerHTML = '<span class="skeleton skeleton--num"></span>';
    $('#balance-prefix').textContent = '';
    $('#balance-unit').textContent = '';
    $('#balance-sub').innerHTML = '&nbsp;';
    return;
  }

  const usd = totalUsd();
  if (usd != null) {
    $('#balance-label').textContent = 'Общий баланс';
    $('#balance-prefix').textContent = '$';
    $('#balance-unit').textContent = '';
    animateNumber(valueEl, usd, 2);
    $('#balance-sub').innerHTML = `${esc(prettyAmount(state.ton))} TON · ${diffHtml(state.rate?.diff24h)} за 24ч`;
  } else {
    const ton = toNumber(state.ton, 9);
    $('#balance-label').textContent = 'Баланс';
    $('#balance-prefix').textContent = '';
    $('#balance-unit').textContent = 'TON';
    animateNumber(valueEl, ton, ton > 0 && ton < 1 ? 4 : 2);
    $('#balance-sub').textContent = IS_TESTNET ? 'Тестовые монеты · без реальной стоимости' : '';
  }
}

function skeletonRows(n) {
  return Array.from({ length: n }, () =>
    `<div class="sk-row"><span class="skeleton skeleton--circle"></span><div class="sk-row__lines"><span class="skeleton skeleton--line" style="width:45%"></span><span class="skeleton skeleton--line" style="width:28%"></span></div></div>`,
  ).join('');
}

function assetRowHtml(a) {
  const amount = `${esc(prettyAmount(a.balance, a.decimals))} ${esc(a.symbol)}`;
  const fiat = a.priceUsd != null ? `≈ ${fmtUsd(toNumber(a.balance, a.decimals) * a.priceUsd)}` : '';
  const meta = a.priceUsd != null
    ? `${fmtPrice(a.priceUsd)} ${diffHtml(a.diff24h)}`
    : a.isTon ? (IS_TESTNET ? 'Тестовая сеть' : 'Toncoin') : 'Жетон';
  return `<button class="asset" data-asset="${esc(a.key)}">
      ${tokenHtml(a)}
      <div class="asset__main">
        <div class="asset__name">${esc(a.name)}${a.verified ? `<span class="verified" title="Проверенный токен">${I.verified}</span>` : ''}</div>
        <div class="asset__meta">${meta}</div>
      </div>
      <div class="asset__right">
        <div class="asset__amount">${amount}</div>
        ${fiat ? `<div class="asset__fiat">${fiat}</div>` : ''}
      </div>
    </button>`;
}

function renderAssets() {
  const el = $('#assets');
  if (!state.tonLoaded) {
    el.innerHTML = skeletonRows(3);
    return;
  }
  let html = assetRowHtml(tonAsset());
  if (!state.jettonsLoaded) html += skeletonRows(1);
  else html += state.jettons.map((j) => assetRowHtml({ ...j, key: j.master })).join('');

  if (state.ton === 0n && state.jettonsLoaded && state.jettons.length === 0) {
    html += `<div class="empty">
        <div class="empty__art">${I.drop}</div>
        <b>Пока пусто</b>
        <p>${IS_TESTNET ? 'Получи бесплатные тестовые TON в боте-кране — и попробуй отправить их другу.' : 'Пополни кошелёк — нажми «Получить» и отправь TON на свой адрес.'}</p>
        ${IS_TESTNET ? `<button class="btn btn--primary" data-faucet>${I.drop} Получить тестовые TON</button>` : ''}
      </div>`;
  }
  el.innerHTML = html;
}

function describeEvent(ev) {
  const actions = ev.actions || [];
  const a = actions.find((x) => x.type === 'TonTransfer' || x.type === 'JettonTransfer') || actions[0];
  if (!a) return null;
  const base = {
    id: ev.event_id,
    ts: ev.timestamp,
    pending: Boolean(ev.in_progress),
    failed: a.status === 'failed',
    extra: actions.length - 1,
  };

  const transfer = a.TonTransfer || a.JettonTransfer;
  if (transfer) {
    const isJetton = a.type === 'JettonTransfer';
    const incoming = transfer.recipient && sameAddress(transfer.recipient.address, state.raw);
    const other = incoming ? transfer.sender : transfer.recipient;
    const jet = transfer.jetton || {};
    return {
      ...base,
      dir: incoming ? 'in' : 'out',
      title: incoming ? 'Получено' : 'Отправлено',
      party: other ? other.name || shortAddress(friendlyOf(other.address, other.is_wallet !== false)) : isJetton ? (incoming ? 'выпуск' : 'сжигание') : '',
      amount: BigInt(String(transfer.amount ?? 0)),
      decimals: isJetton ? Number(jet.decimals ?? 9) : 9,
      symbol: isJetton ? jet.symbol || 'JETTON' : 'TON',
      comment: transfer.comment || '',
    };
  }

  const p = a.simple_preview || {};
  return { ...base, dir: 'other', title: p.name || a.type, party: p.description || '', amount: null, comment: '' };
}

function dayTitle(ts) {
  const d = new Date(ts * 1000);
  const today = new Date();
  const yest = new Date(Date.now() - 864e5);
  const same = (x, y) => x.toDateString() === y.toDateString();
  if (same(d, today)) return 'Сегодня';
  if (same(d, yest)) return 'Вчера';
  return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: d.getFullYear() === today.getFullYear() ? undefined : 'numeric' });
}

function renderHistory() {
  const el = $('#history');
  if (!state.raw) return;
  if (state.events == null) {
    el.innerHTML = `<div class="card">${skeletonRows(4)}</div>`;
    return;
  }
  const items = state.events.filter((e) => !e.is_scam).map(describeEvent).filter(Boolean);
  if (!items.length) {
    el.innerHTML = `<div class="card empty">
        <div class="empty__art">${I.clock}</div>
        <b>Здесь появятся переводы</b>
        <p>Все входящие и исходящие транзакции этого адреса.</p>
        ${IS_TESTNET ? `<button class="btn btn--primary" data-faucet>${I.drop} Получить тестовые TON</button>` : ''}
      </div>`;
    return;
  }

  const groups = new Map();
  for (const it of items) {
    const k = dayTitle(it.ts);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(it);
  }

  el.innerHTML = [...groups]
    .map(([day, list]) => `<section class="day"><div class="day__title">${esc(day)}</div><div class="card">${list.map(txHtml).join('')}</div></section>`)
    .join('');
}

function txHtml(t) {
  const time = new Date(t.ts * 1000).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  const icon = t.dir === 'in' ? I.inArrow : t.dir === 'out' ? I.outArrow : I.dots;
  const sign = t.dir === 'in' ? '+' : t.dir === 'out' ? '−' : '';
  const status = t.pending ? '<span class="pill pill--pending">в обработке</span>' : t.failed ? '<span class="pill pill--failed">ошибка</span>' : '';
  const party = t.party ? `${t.dir === 'in' ? 'от ' : t.dir === 'out' ? 'на ' : ''}${esc(t.party)} · ` : '';
  return `<button class="tx tx--${t.dir} ${t.failed ? 'is-failed' : ''}" data-event="${esc(t.id)}">
      <span class="tx__icon">${icon}</span>
      <div class="tx__main">
        <div class="tx__title">${esc(t.title)}</div>
        <div class="tx__sub">${party}${time}${t.extra > 0 ? ` · +${t.extra}` : ''}</div>
        ${t.comment ? `<div class="tx__comment">${esc(t.comment)}</div>` : ''}
      </div>
      <div class="tx__amount">
        ${t.amount != null ? `${sign}${esc(prettyAmount(t.amount, t.decimals))} <small>${esc(t.symbol)}</small>` : ''}
        ${status ? `<div>${status}</div>` : ''}
      </div>
    </button>`;
}

/* ================================================================
   Шторка
   ================================================================ */

let sheetCloseCb = null;

function openSheet(html, { onMount, onClose } = {}) {
  const sheet = $('#sheet');
  const bd = $('#sheet-backdrop');
  const wasOpen = sheet.classList.contains('is-open');
  setSheet(html, onMount);
  sheetCloseCb = onClose || null;
  if (!wasOpen) {
    sheet.hidden = false;
    bd.hidden = false;
    sheet.getBoundingClientRect(); // reflow, чтобы сработала анимация
    sheet.classList.add('is-open');
    bd.classList.add('is-open');
    tg?.BackButton?.show();
  }
}

function setSheet(html, onMount) {
  const body = $('#sheet-body');
  body.innerHTML = html;
  body.style.animation = 'none';
  body.offsetHeight;
  body.style.animation = '';
  $('#sheet').scrollTop = 0;
  $$('[data-close]', body).forEach((b) => b.addEventListener('click', closeSheet));
  onMount?.(body);
}

function closeSheet() {
  const sheet = $('#sheet');
  const bd = $('#sheet-backdrop');
  if (!sheet.classList.contains('is-open')) return;
  sheet.classList.remove('is-open');
  bd.classList.remove('is-open');
  sheet.style.transform = '';
  tg?.BackButton?.hide();
  const cb = sheetCloseCb;
  sheetCloseCb = null;
  cb?.();
  setTimeout(() => {
    if (!sheet.classList.contains('is-open')) {
      sheet.hidden = true;
      bd.hidden = true;
      $('#sheet-body').innerHTML = '';
    }
  }, 420);
}

function bindSheetDrag() {
  const sheet = $('#sheet');
  const grab = $('.sheet__grab');
  let y0 = null;
  let dy = 0;
  grab.addEventListener('touchstart', (e) => {
    y0 = e.touches[0].clientY;
    dy = 0;
    sheet.classList.add('is-dragging');
  }, { passive: true });
  grab.addEventListener('touchmove', (e) => {
    if (y0 == null) return;
    dy = Math.max(0, e.touches[0].clientY - y0);
    sheet.style.transform = `translateY(${dy}px)`;
  }, { passive: true });
  grab.addEventListener('touchend', () => {
    sheet.classList.remove('is-dragging');
    if (dy > 90) closeSheet();
    else sheet.style.transform = '';
    y0 = null;
  });
}

const sheetHead = (title, { back, chip = !back } = {}) =>
  `<div class="sheet__head">
    ${back ? `<button class="icon-btn icon-btn--ghost back-btn" data-back>${I.back}</button>` : ''}
    <h3>${title}</h3>
    ${chip ? `<span class="chip chip--net ${IS_TESTNET ? 'is-test' : ''}">${NET.label}</span>` : ''}
  </div>`;

/* ================================================================
   Получить
   ================================================================ */

function qrSvg(text) {
  const qr = window.qrcode(0, 'H');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  const s = 10;
  const size = n * s;
  const logoMods = Math.ceil(n * 0.24) | 1;
  const l0 = Math.floor((n - logoMods) / 2);
  const inLogo = (r, c) => r >= l0 - 1 && r <= l0 + logoMods && c >= l0 - 1 && c <= l0 + logoMods;
  const inFinder = (r, c) => (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);

  let dots = '';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!qr.isDark(r, c) || inFinder(r, c) || inLogo(r, c)) continue;
      dots += `<circle cx="${c * s + s / 2}" cy="${r * s + s / 2}" r="${s / 2}"/>`; // r=0.5: точки вплотную — так QR надёжно читают все сканеры
    }
  }
  const finder = (x, y) =>
    `<rect x="${x + s / 2}" y="${y + s / 2}" width="${s * 6}" height="${s * 6}" rx="${s * 1.9}" fill="none" stroke="url(#qg)" stroke-width="${s}"/>` +
    `<rect x="${x + s * 2}" y="${y + s * 2}" width="${s * 3}" height="${s * 3}" rx="${s}" fill="url(#qg)"/>`;
  const lp = l0 * s;
  const ls = logoMods * s;

  return `<svg viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="QR-код адреса">
    <defs><linearGradient id="qg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0f2a6e"/><stop offset=".5" stop-color="#2a3aa8"/><stop offset="1" stop-color="#4b1fa8"/></linearGradient></defs>
    <g fill="url(#qg)">${dots}</g>
    ${finder(0, 0)}${finder((n - 7) * s, 0)}${finder(0, (n - 7) * s)}
    <image href="assets/logo.svg" x="${lp}" y="${lp}" width="${ls}" height="${ls}"/>
  </svg>`;
}

function openReceive() {
  const link = `ton://transfer/${state.friendly}`;
  openSheet(
    `${sheetHead('Получить')}
     <p class="sheet__sub">Отправь TON или жетоны сети TON на этот адрес — или покажи QR-код.</p>
     <div class="qr">${qrSvg(link)}</div>
     <button class="addr-box" id="rc-addr">${addrHtml(state.friendly)}</button>
     <div class="row2">
       <button class="btn btn--primary" id="rc-copy">${I.copy} Копировать</button>
       <button class="btn btn--ghost" id="rc-share">${I.share} Поделиться</button>
     </div>
     ${IS_TESTNET
       ? `<div class="note note--warn">${I.alert}<div>Это адрес в <b>тестовой сети</b>. Не отправляй сюда настоящие TON с биржи — в тестнете они не появятся.</div></div>`
       : `<div class="note">${I.info}<div>Принимай только TON и жетоны сети TON. Монеты из других сетей (BTC, ETH, TRON) будут потеряны.</div></div>`}`,
    {
      onMount: (b) => {
        const copy = () => copyText(state.friendly, 'Адрес скопирован');
        $('#rc-addr', b).onclick = copy;
        $('#rc-copy', b).onclick = copy;
        $('#rc-share', b).onclick = () => shareAddress();
      },
    },
  );
}

async function shareAddress() {
  const text = `Мой TON-адрес${IS_TESTNET ? ' (testnet)' : ''}: ${state.friendly}`;
  if (navigator.share) {
    try {
      await navigator.share({ text });
      return;
    } catch {}
  }
  if (tg) openTelegram(`https://t.me/share/url?url=${encodeURIComponent(state.friendly)}&text=${encodeURIComponent(IS_TESTNET ? 'Мой TON-адрес (testnet)' : 'Мой TON-адрес')}`);
  else copyText(state.friendly, 'Адрес скопирован');
}

/* ================================================================
   Отправить
   ================================================================ */

const draft = { asset: 'TON', to: '', amount: '', comment: '', touched: {} };

function openSend(preset = {}) {
  if (!state.tonLoaded) {
    toast('Загружаем баланс…');
    return;
  }
  Object.assign(draft, { asset: 'TON', to: '', amount: '', comment: '', touched: {} }, preset);
  renderSendForm(true);
}

function renderSendForm(fresh = false) {
  const assets = allAssets();
  const canScan = Boolean(tg?.showScanQrPopup && tg.isVersionAtLeast?.('6.4'));
  const html = `${sheetHead('Отправить')}
    <div class="asset-picker" id="sd-assets">
      ${assets.map((a) => `<button class="asset-chip ${a.key === draft.asset ? 'is-active' : ''}" data-key="${esc(a.key)}">${tokenHtml(a)}<span>${esc(a.symbol)}</span><small>${esc(prettyAmount(a.balance, a.decimals))}</small></button>`).join('')}
    </div>

    <div class="label">Получатель</div>
    <div class="field field--mono" id="sd-to-field">
      <input id="sd-to" placeholder="Адрес TON: UQ… / EQ…" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" value="${esc(draft.to)}">
      <button class="icon-btn" id="sd-paste" aria-label="Вставить">${I.paste}</button>
      ${canScan ? `<button class="icon-btn" id="sd-scan" aria-label="Сканировать QR">${I.scan}</button>` : ''}
    </div>
    <div class="hint" id="sd-to-hint"></div>

    <div class="label">Сумма <span class="label__aside" id="sd-avail"></span></div>
    <div class="field field--amount" id="sd-amount-field">
      <input id="sd-amount" inputmode="decimal" placeholder="0" autocomplete="off" value="${esc(draft.amount)}">
      <span class="unit" id="sd-unit"></span>
    </div>
    <div class="hint" id="sd-amount-hint"></div>

    <div class="label">Комментарий <span class="label__aside">необязательно</span></div>
    <div class="field">
      <input id="sd-comment" maxlength="120" placeholder="Например: за кофе ☕" value="${esc(draft.comment)}">
    </div>
    <div class="hint">Комментарий виден всем в блокчейне.</div>

    <button class="btn btn--primary btn--xl btn--block mt" id="sd-next" disabled>Продолжить</button>`;

  const mount = (b) => {
    $('#sd-assets', b).onclick = (e) => {
      const chip = e.target.closest('[data-key]');
      if (!chip || chip.dataset.key === draft.asset) return;
      haptic.select();
      draft.asset = chip.dataset.key;
      draft.amount = '';
      $$('.asset-chip', b).forEach((c) => c.classList.toggle('is-active', c === chip));
      $('#sd-amount', b).value = '';
      validateSend();
    };
    const bindInput = (id, key) =>
      $(id, b).addEventListener('input', (e) => {
        draft[key] = e.target.value;
        draft.touched[key] = true;
        validateSend();
      });
    bindInput('#sd-to', 'to');
    bindInput('#sd-amount', 'amount');
    bindInput('#sd-comment', 'comment');

    $('#sd-paste', b).onclick = async () => {
      try {
        const text = (await navigator.clipboard.readText()).trim();
        applyScanned(text) || toast('В буфере нет адреса TON', 'error');
      } catch {
        toast('Вставь адрес вручную — нет доступа к буферу');
      }
    };
    const scan = $('#sd-scan', b);
    if (scan) {
      scan.onclick = () =>
        tg.showScanQrPopup({ text: 'Наведи камеру на QR-код TON-адреса' }, (data) => {
          if (applyScanned(data)) {
            haptic.ok();
            return true;
          }
          return false;
        });
    }
    $('#sd-next', b).onclick = () => {
      const v = validateSend(true);
      if (v.ok) renderConfirm(v);
    };
    validateSend();
  };

  if (fresh) openSheet(html, { onMount: mount });
  else setSheet(html, mount);
}

function applyScanned(text) {
  const link = parseTonLink(text);
  if (!link || !isValidAddress(link.address)) return false;
  draft.to = link.address;
  draft.touched.to = true;
  $('#sd-to').value = link.address;
  if (link.amount && /^\d+$/.test(link.amount) && !link.jetton) {
    draft.asset = 'TON';
    draft.amount = formatUnits(BigInt(link.amount), 9).replace(/\u2009/g, '');
    $('#sd-amount').value = draft.amount;
    $$('.asset-chip').forEach((c) => c.classList.toggle('is-active', c.dataset.key === 'TON'));
  }
  if (link.text) {
    draft.comment = link.text.slice(0, 120);
    $('#sd-comment').value = draft.comment;
  }
  validateSend();
  return true;
}

function validateSend(force = false) {
  const asset = findAsset(draft.asset);
  const reserve = parseUnits(CONFIG.feeReserveTon);
  const jettonFee = parseUnits(CONFIG.jettonForwardTon) + parseUnits('0.01');
  const res = { ok: false, asset };

  // Доступно / Макс.
  const max = asset.isTon ? (state.ton > reserve ? state.ton - reserve : 0n) : asset.balance;
  const avail = $('#sd-avail');
  if (avail) {
    avail.innerHTML = `Доступно ${esc(prettyAmount(asset.balance, asset.decimals))} · <button type="button" id="sd-max">Макс.</button>`;
    $('#sd-max').onclick = () => {
      haptic.tap();
      draft.amount = formatUnits(max, asset.decimals).replace(/\u2009/g, '');
      draft.touched.amount = true;
      $('#sd-amount').value = draft.amount;
      validateSend();
    };
  }
  $('#sd-unit') && ($('#sd-unit').textContent = asset.symbol);

  // Адрес
  let toErr = '';
  let toWarn = '';
  let parsed = null;
  if (!draft.to.trim()) toErr = 'Введи адрес получателя';
  else {
    try {
      parsed = parseAddress(draft.to);
      if (sameAddress(draft.to, state.raw)) toWarn = 'Это твой собственный адрес';
      else if (parsed.isFriendly && parsed.testOnly !== IS_TESTNET)
        toWarn = IS_TESTNET ? 'Адрес в формате mainnet — убедись, что у получателя тестнет' : 'Адрес помечен как тестовый — проверь, что это не testnet-кошелёк';
    } catch (e) {
      toErr = e.message;
    }
  }

  // Сумма
  let amountErr = '';
  let amountWarn = '';
  let amount = 0n;
  if (!draft.amount.trim()) amountErr = 'Введи сумму';
  else {
    try {
      amount = parseUnits(draft.amount, asset.decimals);
      if (amount <= 0n) amountErr = 'Сумма должна быть больше нуля';
      else if (amount > asset.balance) amountErr = 'Недостаточно средств';
      else if (asset.isTon && amount > state.ton - parseUnits('0.005')) amountErr = 'Не хватит на комиссию сети — оставь ~0.01 TON';
      else if (asset.isTon && amount > max) amountWarn = 'Почти весь баланс — комиссии может не хватить';
      else if (!asset.isTon && state.ton < jettonFee) amountErr = `Для перевода жетона нужно ~${formatUnits(jettonFee)} TON на комиссию`;
    } catch (e) {
      amountErr = e.message;
    }
  }
  if (!amountErr && asset.priceUsd != null && amount > 0n) amountWarn ||= `≈ ${fmtUsd(toNumber(amount, asset.decimals) * asset.priceUsd)}`;

  const showTo = force || draft.touched.to;
  const showAmount = force || draft.touched.amount;
  setHint('#sd-to', showTo && toErr ? ['error', toErr] : toWarn ? ['warn', toWarn] : parsed ? ['ok', '✓ Адрес корректный'] : null);
  setHint('#sd-amount', showAmount && amountErr ? ['error', amountErr] : amountWarn ? [amountWarn.startsWith('≈') ? '' : 'warn', amountWarn] : null);

  res.ok = !toErr && !amountErr && !wrongNetwork();
  const next = $('#sd-next');
  if (next) {
    next.disabled = !res.ok;
    next.textContent = wrongNetwork() ? `Переключи кошелёк на ${NET.label}` : 'Продолжить';
  }
  Object.assign(res, { parsed, amount });
  return res;
}

function setHint(inputSel, hint) {
  const field = $(`${inputSel}-field`);
  const el = $(`${inputSel}-hint`);
  if (!el) return;
  el.className = 'hint' + (hint?.[0] ? ` is-${hint[0]}` : '');
  el.textContent = hint?.[1] || '';
  field?.classList.toggle('is-error', hint?.[0] === 'error');
}

function renderConfirm(v) {
  const { asset, amount, parsed } = v;
  const toInput = draft.to.trim();
  const comment = draft.comment.trim();
  const fiat = asset.priceUsd != null ? `≈ ${fmtUsd(toNumber(amount, asset.decimals) * asset.priceUsd)}` : IS_TESTNET ? 'тестовые монеты' : '';
  const fee = asset.isTon ? '≈ 0.005 TON' : `≈ ${CONFIG.jettonForwardTon} TON · излишек вернётся`;

  // Для перевода TON: non-bounceable, если адрес задан в raw-формате
  let destination = parsed.isFriendly ? toInput.replace(/\+/g, '-').replace(/\//g, '_') : toFriendly(parsed, { bounceable: false, testOnly: IS_TESTNET });

  setSheet(
    `${sheetHead('Проверь перевод', { back: true })}
     <div class="confirm-amount">
       ${tokenHtml(asset, 'token--lg')}
       <div class="big">${esc(prettyAmount(amount, asset.decimals))} <small>${esc(asset.symbol)}</small></div>
       ${fiat ? `<div class="sub">${esc(fiat)}</div>` : ''}
     </div>
     <div class="card kv">
       <div class="kv__row"><span>Получатель</span><b class="mono">${esc(shortAddress(destination, 6, 6))}</b></div>
       <div class="kv__row"><span>Сеть</span><b>TON ${NET.label}</b></div>
       ${comment ? `<div class="kv__row"><span>Комментарий</span><b>${esc(comment)}</b></div>` : ''}
       <div class="kv__row"><span>Комиссия сети</span><b>${esc(fee)}</b></div>
       <div class="kv__row"><span>Комиссия ${esc(CONFIG.brand)}</span><b class="up">0 TON</b></div>
     </div>
     <div id="cf-note"></div>
     <button class="btn btn--primary btn--xl btn--block mt" id="cf-send"><span class="spinner"></span><span class="btn__label">Подтвердить в кошельке</span></button>
     <p class="fineprint">Перевод подписывается в ${esc(walletName())}. Транзакции в блокчейне необратимы — проверь адрес.</p>`,
    (b) => {
      $('[data-back]', b).onclick = () => renderSendForm();

      // Если получатель — ещё не активированный кошелёк, bounceable-перевод вернётся обратно.
      if (asset.isTon && parsed.isFriendly && parsed.bounceable) {
        api.getAccount(toInput).then((acc) => {
          if (acc.status !== 'active' && $('#cf-send')) {
            destination = toFriendly(parsed, { bounceable: false, testOnly: IS_TESTNET });
            $('#cf-note').innerHTML = `<div class="note">${I.info}<div>Кошелёк получателя ещё не активирован — это нормально для новых кошельков. Отправим в формате, который не вернёт монеты обратно.</div></div>`;
          }
        }).catch(() => {});
      }

      $('#cf-send', b).onclick = async (e) => {
        const btn = e.currentTarget;
        btn.classList.add('is-loading');
        $('.btn__label', btn).textContent = 'Ждём подтверждения…';
        haptic.tap();
        try {
          const message = asset.isTon
            ? { address: destination, amount: amount.toString(), ...(comment ? { payload: commentPayload(comment) } : {}) }
            : {
                address: toFriendly(asset.wallet, { bounceable: true, testOnly: IS_TESTNET }),
                amount: parseUnits(CONFIG.jettonForwardTon).toString(),
                payload: jettonTransferPayload({ amount, to: parsed, responseTo: state.raw, comment }),
              };
          await tc.sendTransaction(
            { validUntil: Math.floor(Date.now() / 1000) + 300, network: NET.chain, messages: [message] },
            { modals: ['before'], notifications: [] },
          );
          haptic.ok();
          renderSuccess(asset, amount);
          [6000, 15000, 30000].forEach((ms) => setTimeout(() => refresh({ silent: true }), ms));
        } catch (err) {
          haptic.err();
          btn.classList.remove('is-loading');
          $('.btn__label', btn).textContent = 'Подтвердить в кошельке';
          if (err instanceof TCU.UserRejectsError) toast('Перевод отменён');
          else toast(err?.message ? `Ошибка: ${err.message}` : 'Не удалось отправить', 'error', 4000);
        }
      };
    },
  );
}

function renderSuccess(asset, amount) {
  setSheet(
    `<div class="success">
       <div class="success__ring">${I.check}</div>
       <h3>Отправлено!</h3>
       <p>${esc(prettyAmount(amount, asset.decimals))} ${esc(asset.symbol)} уходят получателю. Обычно это занимает 5–15 секунд — баланс обновится сам.</p>
     </div>
     <button class="btn btn--primary btn--xl btn--block mt" data-close>Готово</button>
     <button class="btn btn--ghost btn--block mt" id="sc-explorer">${I.external} Открыть в обозревателе</button>`,
    (b) => {
      $('#sc-explorer', b).onclick = () => openExternal(`${NET.explorer}/${state.friendly}`);
    },
  );
}

/* ================================================================
   Актив, аккаунт, обмен, кран
   ================================================================ */

function openAssetSheet(key) {
  const a = findAsset(key);
  const fiat = a.priceUsd != null ? fmtUsd(toNumber(a.balance, a.decimals) * a.priceUsd) : IS_TESTNET ? 'Тестовые монеты' : '';
  openSheet(
    `<div class="asset-hero">
       ${tokenHtml(a, 'token--lg')}
       <h3>${esc(a.name)}</h3>
       <div class="big">${esc(prettyAmount(a.balance, a.decimals))} <small>${esc(a.symbol)}</small></div>
       ${fiat ? `<div class="sub">${esc(fiat)}</div>` : ''}
     </div>
     <div class="row2">
       <button class="btn btn--primary" id="as-send">${I.up} Отправить</button>
       <button class="btn btn--ghost" id="as-receive">${I.down} Получить</button>
     </div>
     <div class="card kv">
       ${a.priceUsd != null ? `<div class="kv__row"><span>Цена</span><b>${fmtPrice(a.priceUsd)} ${diffHtml(a.diff24h)}</b></div>` : ''}
       <div class="kv__row"><span>Сеть</span><b>TON ${NET.label}</b></div>
       ${a.isTon ? '' : `<div class="kv__row"><span>Контракт</span><b class="mono" id="as-master">${esc(shortAddress(friendlyOf(a.master, false), 6, 6))}</b></div>`}
       ${a.isTon ? '' : `<div class="kv__row"><span>Статус</span><b>${a.verified ? '<span class="up">Проверенный</span>' : 'Не проверен'}</b></div>`}
     </div>
     <button class="btn btn--ghost btn--block mt" id="as-explorer">${I.external} Открыть в Tonviewer</button>`,
    {
      onMount: (b) => {
        $('#as-send', b).onclick = () => openSend({ asset: a.key });
        $('#as-receive', b).onclick = openReceive;
        $('#as-explorer', b).onclick = () => openExternal(`${NET.explorer}/${a.isTon ? state.friendly : friendlyOf(a.master, false)}`);
        const m = $('#as-master', b);
        if (m) m.onclick = () => copyText(friendlyOf(a.master, false), 'Адрес контракта скопирован');
      },
    },
  );
}

function openAccount() {
  openSheet(
    `<div class="acct">
       <div class="avatar avatar--xl" style="${avatarStyle(state.raw)}"></div>
       <h3>${esc(walletName() === 'кошельке' ? 'Кошелёк' : walletName())}</h3>
       <span class="chip chip--net ${IS_TESTNET ? 'is-test' : ''}">${NET.label}</span>
     </div>
     <button class="addr-box" id="ac-addr">${addrHtml(state.friendly)}</button>
     <div class="card menu">
       <button class="menu__item" id="ac-copy">${I.copy}<span>Скопировать адрес</span>${I.chevRight}</button>
       <button class="menu__item" id="ac-explorer">${I.globe}<span>Открыть в Tonviewer</span>${I.chevRight}</button>
       ${IS_TESTNET ? `<button class="menu__item" id="ac-faucet">${I.drop}<span>Получить тестовые TON</span>${I.chevRight}</button>` : ''}
     </div>
     <button class="btn btn--danger btn--block mt" id="ac-logout">${I.logout} Отключить кошелёк</button>
     <p class="fineprint">${esc(CONFIG.brand)} не хранит ключи и не имеет доступа к средствам. Отключение не влияет на баланс.</p>`,
    {
      onMount: (b) => {
        const copy = () => copyText(state.friendly, 'Адрес скопирован');
        $('#ac-addr', b).onclick = copy;
        $('#ac-copy', b).onclick = copy;
        $('#ac-explorer', b).onclick = () => openExternal(`${NET.explorer}/${state.friendly}`);
        const f = $('#ac-faucet', b);
        if (f) f.onclick = openFaucet;
        $('#ac-logout', b).onclick = async () => {
          haptic.tap();
          closeSheet();
          await tc.disconnect().catch(() => {});
        };
      },
    },
  );
}

function openSwap() {
  if (IS_TESTNET) {
    toast('Обмен доступен только в mainnet — в тестнете у DEX нет ликвидности', 'info', 3600);
    return;
  }
  openExternal('https://app.ston.fi/swap');
}

function openFaucet() {
  if (state.friendly) copyText(state.friendly, 'Адрес скопирован — вставь его в боте');
  setTimeout(() => openTelegram(`https://t.me/${CONFIG.faucetBot}`), 400);
}

/* ================================================================ */

init();
