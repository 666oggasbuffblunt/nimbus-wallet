// Открой один раз в браузере: https://<проект>.vercel.app/api/setup
// Подключает webhook, кнопку «Кошелёк», команды и описание бота.
const bot = require('../lib/bot.js');

const page = (title, body) => `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title><style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:radial-gradient(60% 50% at 0 0,rgba(63,224,255,.2),transparent),radial-gradient(60% 50% at 100% 0,rgba(155,92,255,.25),transparent),#05060d;color:#eef1ff;font:16px/1.5 system-ui,-apple-system,sans-serif;padding:24px}
.card{max-width:440px;width:100%;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12);border-radius:24px;padding:28px}
h1{font-size:24px;margin:0 0 6px}p{color:#a9b0d4;margin:0 0 18px}ul{list-style:none;padding:0;margin:0 0 20px}
li{display:flex;justify-content:space-between;gap:12px;padding:10px 0;border-top:1px solid rgba(255,255,255,.08)}li small{color:#ff8fa3}
a.btn{display:block;text-align:center;padding:14px;border-radius:14px;color:#fff;text-decoration:none;font-weight:700;background:linear-gradient(135deg,#3fe0ff,#5b7cff 52%,#9b5cff)}
</style></head><body><div class="card">${body}</div></body></html>`;

module.exports = async (req, res) => {
  res.setHeader('content-type', 'text/html; charset=utf-8');
  res.setHeader('cache-control', 'no-store');

  if (!bot.TOKEN) {
    return res.status(200).send(page('Нужен токен', `<h1>⚠️ Нет токена бота</h1>
      <p>Добавь переменную <b>BOT_TOKEN</b> в Vercel → Settings → Environment Variables, затем Deployments → Redeploy и открой эту страницу снова.</p>`));
  }

  // Продакшен-домен проекта (системная переменная Vercel), иначе — домен из запроса
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL || req.headers['x-forwarded-host'] || req.headers.host;
  const { username, steps } = await bot.setup(host);
  const allOk = steps.every((s) => s.ok);
  const list = steps.map((s) => `<li><span>${s.ok ? '✅' : '❌'} ${bot.esc(s.label)}</span>${s.ok ? '' : `<small>${bot.esc(s.error)}</small>`}</li>`).join('');

  res.status(200).send(page(allOk ? 'Бот подключён' : 'Есть ошибки', allOk
    ? `<h1>🎉 Бот подключён</h1><p>@${bot.esc(username)} отвечает через <b>${bot.esc(host)}</b>. Открой его в Telegram и нажми /start.</p><ul>${list}</ul><a class="btn" href="https://t.me/${encodeURIComponent(username)}">Открыть @${bot.esc(username)}</a>`
    : `<h1>⚠️ Не всё получилось</h1><p>Проверь, что BOT_TOKEN скопирован полностью, сделай Redeploy и открой страницу снова.</p><ul>${list}</ul>`));
};
