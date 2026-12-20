// Сюда Telegram присылает обновления (webhook). Адрес: https://<проект>.vercel.app/api/telegram
const bot = require('../lib/bot.js');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(200).send('Nimbus bot webhook is running');
  if (!bot.TOKEN) return res.status(500).send('BOT_TOKEN is not set');
  // Пускаем только запросы от Telegram (секрет задаётся при setWebhook)
  if (req.headers['x-telegram-bot-api-secret-token'] !== bot.secretToken()) return res.status(401).send('unauthorized');

  try {
    const update = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    await bot.handleUpdate(update);
  } catch (e) {
    console.error(e);
  }
  // Всегда 200, иначе Telegram будет повторять одно и то же обновление
  res.status(200).json({ ok: true });
};
