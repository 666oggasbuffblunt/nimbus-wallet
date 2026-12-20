// Nimbus Wallet — Telegram-бот без сервера (webhook для Vercel).
// Та же логика, что в bot/bot.py, но работает как serverless-функция:
// Telegram сам присылает сообщения на https://<проект>.vercel.app/api/telegram.
//
// Переменные окружения (Vercel → Settings → Environment Variables):
//   BOT_TOKEN    — токен от @BotFather (обязательно)
//   WEBAPP_URL   — адрес кошелька (по умолчанию GitHub Pages этого проекта)
//   BRAND_NAME   — название в текстах (по умолчанию Nimbus Wallet)
//   TON_NETWORK  — testnet или mainnet (по умолчанию testnet)

const crypto = require('crypto');

const TOKEN = (process.env.BOT_TOKEN || '').trim();
const WEBAPP_URL = (process.env.WEBAPP_URL || 'https://666oggasbuffblunt.github.io/nimbus-wallet/').trim().replace(/\/?$/, '/');
const BRAND = (process.env.BRAND_NAME || 'Nimbus Wallet').trim();
const IS_TESTNET = (process.env.TON_NETWORK || 'mainnet').trim().toLowerCase() !== 'mainnet';
const BANNER_URL = WEBAPP_URL + 'assets/banner.png';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** Секрет для заголовка X-Telegram-Bot-Api-Secret-Token — выводится из токена, отдельно хранить не нужно. */
const secretToken = () => crypto.createHash('sha256').update('nimbus-webhook:' + TOKEN).digest('hex').slice(0, 48);

async function api(method, payload = {}) {
  const res = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({ ok: false, description: `HTTP ${res.status}` }));
  if (!data.ok) console.warn(`[telegram] ${method}: ${data.description}`);
  return data;
}

/* ------------------------------------------------------------ тексты */

function welcomeText(name) {
  const network = IS_TESTNET
    ? '🧪 Сейчас кошелёк работает в <b>тестовой сети TON</b>: монеты бесплатные и ничего не стоят — можно спокойно пробовать.'
    : '🌐 Кошелёк работает в основной сети TON.';
  return (
    `Привет, <b>${esc(name)}</b>! 👋\n\n` +
    `<b>${esc(BRAND)}</b> — некастодиальный TON-кошелёк прямо в Telegram.\n\n` +
    '🔐 Ключи и seed-фраза остаются в твоём кошельке (Tonkeeper, MyTonWallet и др.) — мы их никогда не видим и не просим.\n' +
    '✍️ Каждый перевод ты подтверждаешь сам.\n' +
    '💸 Платишь только сетевую комиссию TON, у нас комиссий нет.\n\n' +
    network
  );
}

const HELP_TESTNET =
  '<b>💧 Как получить тестовые TON</b>\n\n' +
  '1. Создай тестовый кошелёк. В Tonkeeper: «Добавить кошелёк» → «Testnet». Если такого пункта нет, включи режим разработчика в настройках приложения (путь зависит от версии).\n' +
  '2. Открой кошелёк здесь и нажми «Получить» — скопируй адрес.\n' +
  '3. Отправь адрес боту @testgiver_ton_bot — он пришлёт бесплатные тестовые TON.\n\n' +
  'Тестовые монеты ничего не стоят, их нельзя продать или вывести на биржу.';

const HELP_HOW =
  '<b>❓ Как это работает</b>\n\n' +
  '• <b>Подключение.</b> Нажимаешь «Подключить кошелёк» и подтверждаешь вход в своём кошельке через TON Connect. Мы получаем только твой публичный адрес.\n' +
  '• <b>Баланс и история</b> берутся прямо из блокчейна TON.\n' +
  '• <b>Получить</b> — твой собственный адрес и QR-код. Деньги идут сразу тебе, а не нам.\n' +
  '• <b>Отправить</b> — приложение готовит перевод, а подписываешь его ты в своём кошельке. Без твоей подписи ничего не уйдёт.\n' +
  '• <b>Комиссия</b> — только сетевая, около 0.005 TON. Её получают валидаторы сети.';

const HELP_SAFETY =
  '<b>🛡 Безопасность</b>\n\n' +
  'Мы <b>никогда</b> не попросим:\n' +
  '• seed-фразу или приватный ключ;\n' +
  '• оплатить «комиссию за вывод», «активацию», «верификацию» или «страховку», чтобы получить бонус или вывести деньги;\n' +
  '• перевести средства «на проверку».\n\n' +
  'Если какой-то бот показывает тебе подаренный баланс и просит заплатить, чтобы его вывести, — это мошенники. ' +
  'Настоящий кошелёк показывает только то, что лежит в блокчейне на твоём адресе.';

/* ------------------------------------------------------------ клавиатуры */

const openBtn = () => ({ text: '🚀 Открыть кошелёк', web_app: { url: WEBAPP_URL } });

function mainKb() {
  const second = [{ text: '❓ Как это работает', callback_data: 'help:how' }];
  if (IS_TESTNET) second.unshift({ text: '💧 Тестовые TON', callback_data: 'help:testnet' });
  return { inline_keyboard: [[openBtn()], second, [{ text: '🛡 Безопасность', callback_data: 'help:safety' }]] };
}

function backKb(extra) {
  const rows = extra ? [extra] : [];
  rows.push([openBtn()], [{ text: '← Назад', callback_data: 'help:back' }]);
  return { inline_keyboard: rows };
}

/* ------------------------------------------------------------ обработка */

async function sendWelcome(chatId, name) {
  const r = await api('sendPhoto', { chat_id: chatId, photo: BANNER_URL, caption: welcomeText(name), parse_mode: 'HTML', reply_markup: mainKb() });
  if (!r.ok) await api('sendMessage', { chat_id: chatId, text: welcomeText(name), parse_mode: 'HTML', reply_markup: mainKb() });
}

async function handleMessage(m) {
  const chatId = m.chat.id;
  const text = (m.text || '').trim();
  const cmd = text.startsWith('/') ? text.split(/[\s@]/)[0].toLowerCase() : '';
  const name = m.from?.first_name || 'друг';

  if (m.chat.type !== 'private' && !cmd) return; // в группах реагируем только на команды

  switch (cmd) {
    case '/start':
      return sendWelcome(chatId, name);
    case '/wallet':
      return api('sendMessage', { chat_id: chatId, text: 'Твой кошелёк — по кнопке ниже 👇', reply_markup: { inline_keyboard: [[openBtn()]] } });
    case '/help':
      return api('sendMessage', { chat_id: chatId, text: HELP_HOW, parse_mode: 'HTML', reply_markup: backKb() });
    case '/safety':
      return api('sendMessage', { chat_id: chatId, text: HELP_SAFETY, parse_mode: 'HTML', reply_markup: backKb() });
    default:
      return api('sendMessage', { chat_id: chatId, text: 'Открой кошелёк кнопкой ниже или набери /help 🙂', reply_markup: mainKb() });
  }
}

async function handleCallback(q) {
  const msg = q.message;
  const topic = String(q.data || '').split(':')[1];
  let text;
  let kb;
  if (topic === 'testnet') {
    text = HELP_TESTNET;
    kb = backKb([{ text: '💧 Открыть @testgiver_ton_bot', url: 'https://t.me/testgiver_ton_bot' }]);
  } else if (topic === 'how') {
    [text, kb] = [HELP_HOW, backKb()];
  } else if (topic === 'safety') {
    [text, kb] = [HELP_SAFETY, backKb()];
  } else {
    [text, kb] = [welcomeText(q.from?.first_name || 'друг'), mainKb()];
  }

  if (msg) {
    const target = { chat_id: msg.chat.id, message_id: msg.message_id, parse_mode: 'HTML', reply_markup: kb };
    if (msg.photo) await api('editMessageCaption', { ...target, caption: text });
    else await api('editMessageText', { ...target, text });
  }
  await api('answerCallbackQuery', { callback_query_id: q.id });
}

async function handleUpdate(update) {
  if (update.message) return handleMessage(update.message);
  if (update.callback_query) return handleCallback(update.callback_query);
}

/* ------------------------------------------------------------ настройка */

/** Подключает webhook и настраивает профиль бота. Вызывается один раз через /api/setup. */
async function setup(host) {
  const steps = [];
  const run = async (label, method, payload) => {
    const r = await api(method, payload);
    steps.push({ label, ok: Boolean(r.ok), error: r.ok ? '' : r.description || 'ошибка' });
    return r;
  };

  const me = await run('Токен бота', 'getMe');
  await run('Webhook', 'setWebhook', {
    url: `https://${host}/api/telegram`,
    secret_token: secretToken(),
    allowed_updates: ['message', 'callback_query'],
    drop_pending_updates: true,
  });
  await run('Команды', 'setMyCommands', {
    commands: [
      { command: 'start', description: 'Главное меню' },
      { command: 'wallet', description: 'Открыть кошелёк' },
      { command: 'help', description: 'Как это работает' },
      { command: 'safety', description: 'Безопасность' },
    ],
  });
  await run('Кнопка «Кошелёк» в меню', 'setChatMenuButton', { menu_button: { type: 'web_app', text: 'Кошелёк', web_app: { url: WEBAPP_URL } } });
  await run('Описание', 'setMyDescription', {
    description:
      `${BRAND} — некастодиальный TON-кошелёк в Telegram. Подключи свой кошелёк через TON Connect: ` +
      'ключи остаются у тебя, каждый перевод подтверждаешь сам.' +
      (IS_TESTNET ? ' Работает в тестовой сети — пробуй без риска.' : ''),
  });
  await run('Короткое описание', 'setMyShortDescription', { short_description: `${BRAND}: TON-кошелёк в Telegram. Ключи — только у тебя.` });

  return { username: me.result?.username || null, steps };
}

module.exports = { TOKEN, WEBAPP_URL, secretToken, handleUpdate, setup, esc };
