// Проверка serverless-бота (api/*.js) с подменённым Telegram API.
// Запуск: node tests/bot.test.cjs
const assert = require('node:assert/strict');
process.env.BOT_TOKEN = '123:TEST';
process.env.VERCEL_PROJECT_PRODUCTION_URL = 'nimbus-wallet.vercel.app';

const calls = [];
global.fetch = async (url, opts) => {
  const method = url.split('/').pop();
  const body = JSON.parse(opts.body);
  calls.push({ method, body });
  const result = method === 'getMe' ? { username: 'nimbuswallet_bot' } : true;
  return { status: 200, json: async () => ({ ok: true, result }) };
};

const telegram = require('../api/telegram.js');
const setupFn = require('../api/setup.js');
const bot = require('../lib/bot.js');

function mockRes() {
  const r = { code: 0, body: '', headers: {} };
  r.status = (c) => ((r.code = c), r);
  r.send = (b) => ((r.body = b), r);
  r.json = (b) => ((r.body = JSON.stringify(b)), r);
  r.setHeader = (k, v) => (r.headers[k] = v);
  return r;
}
const post = (update, secret = bot.secretToken()) => {
  const res = mockRes();
  return telegram({ method: 'POST', headers: { 'x-telegram-bot-api-secret-token': secret }, body: update }, res).then(() => res);
};
let n = 0;
const ok = (s) => (n++, console.log('✓', s));

(async () => {
  // 1. /api/setup
  let res = mockRes();
  await setupFn({ headers: { host: 'x.vercel.app' } }, res);
  const hook = calls.find((c) => c.method === 'setWebhook').body;
  assert.equal(hook.url, 'https://nimbus-wallet.vercel.app/api/telegram');
  assert.equal(hook.secret_token, bot.secretToken());
  assert.match(hook.secret_token, /^[A-Za-z0-9_-]{1,256}$/);
  assert.equal(calls.find((c) => c.method === 'setChatMenuButton').body.menu_button.web_app.url, 'https://666oggasbuffblunt.github.io/nimbus-wallet/');
  assert.match(res.body, /Бот подключён/);
  ok('setup: webhook, меню, команды, описание (' + calls.map((c) => c.method).join(', ') + ')');
  assert.ok(calls.find((c) => c.method === 'setMyShortDescription').body.short_description.length <= 120);
  assert.ok(calls.find((c) => c.method === 'setMyDescription').body.description.length <= 512);
  ok('описания укладываются в лимиты Telegram');

  // 2. чужой запрос без секрета
  calls.length = 0;
  res = await post({ message: { chat: { id: 1, type: 'private' }, text: '/start' } }, 'wrong');
  assert.equal(res.code, 401);
  assert.equal(calls.length, 0);
  ok('запрос без секрета Telegram отклоняется (401)');

  // 3. /start
  res = await post({ message: { chat: { id: 7, type: 'private' }, from: { first_name: 'Тоша<b>' }, text: '/start' } });
  assert.equal(res.code, 200);
  const photo = calls.at(-1);
  assert.equal(photo.method, 'sendPhoto');
  assert.equal(photo.body.photo, 'https://666oggasbuffblunt.github.io/nimbus-wallet/assets/banner.png');
  assert.ok(photo.body.caption.includes('Тоша&lt;b&gt;'));
  assert.ok(photo.body.caption.length <= 1024);
  assert.equal(photo.body.reply_markup.inline_keyboard[0][0].web_app.url, 'https://666oggasbuffblunt.github.io/nimbus-wallet/');
  ok('/start → баннер + приветствие + кнопка кошелька, имя экранировано');

  // 4. кнопки справки
  for (const topic of ['testnet', 'how', 'safety', 'back']) {
    calls.length = 0;
    await post({ callback_query: { id: 'q', data: 'help:' + topic, from: { first_name: 'A' }, message: { message_id: 5, chat: { id: 7 }, photo: [{}] } } });
    assert.deepEqual(calls.map((c) => c.method), ['editMessageCaption', 'answerCallbackQuery']);
    assert.ok(calls[0].body.caption.length <= 1024);
  }
  ok('кнопки «Тестовые TON», «Как это работает», «Безопасность», «Назад»');

  // 5. команды и прочее
  for (const [text, method] of [['/wallet', 'sendMessage'], ['/help@nimbuswallet_bot', 'sendMessage'], ['/safety', 'sendMessage'], ['привет', 'sendMessage']]) {
    calls.length = 0;
    await post({ message: { chat: { id: 7, type: 'private' }, text } });
    assert.equal(calls[0].method, method);
  }
  calls.length = 0;
  await post({ message: { chat: { id: -100, type: 'supergroup' }, text: 'всем привет' } });
  assert.equal(calls.length, 0);
  ok('/wallet, /help, /safety, свободный текст; в группах молчит на обычные сообщения');

  // 6. GET и ошибки Telegram не роняют функцию
  res = mockRes();
  await telegram({ method: 'GET', headers: {} }, res);
  assert.equal(res.code, 200);
  global.fetch = async () => { throw new Error('network down'); };
  res = await post({ message: { chat: { id: 7, type: 'private' }, text: '/start' } });
  assert.equal(res.code, 200);
  ok('GET отвечает 200; сбой Telegram API не ломает webhook (всегда 200)');

  console.log(`\nВсе проверки бота пройдены: ${n}`);
})().catch((e) => { console.error(e); process.exit(1); });
