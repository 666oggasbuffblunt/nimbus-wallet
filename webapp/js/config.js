// ==== Настройки — меняй под себя ====

export const CONFIG = {
  // Название и подпись в шапке
  brand: 'Nimbus',
  tagline: 'TON wallet',

  // 'testnet' — тестовая сеть (монеты бесплатные и ничего не стоят)
  // 'mainnet' — реальная сеть с реальными деньгами
  network: 'mainnet',

  // Абсолютный URL манифеста TON Connect. По умолчанию берётся рядом с index.html.
  // Сам манифест (tonconnect-manifest.json) должен содержать ТВОЙ домен.
  manifestUrl: new URL('tonconnect-manifest.json', location.href).href,

  // Ссылка на Mini App, чтобы кошелёк возвращал пользователя обратно в Telegram
  // после подтверждения. Формат: 'https://t.me/<bot_username>/<app_short_name>'.
  // Оставь пустым, если ещё не создал Mini App через BotFather.
  twaReturnUrl: 'https://t.me/nimbuswallet_bot?startapp',

  // Необязательный ключ tonapi.io (без ключа ~1 запрос/сек — для теста хватает).
  // Если укажешь — используй именно client-side ключ с ограничением по домену.
  tonapiKey: 'AHSMU6LV3VFJVEYAAAAKAIWZ2YCXWW5XZWDQD7HYZZPMMN3EBXHOVPUZXWAC37NAOMAC34A',

  // Бот-кран тестовых TON
  faucetBot: 'testgiver_ton_bot',

  // Сколько TON держать в запасе на комиссию сети при «Макс.»
  feeReserveTon: '0.02',

  // Сколько TON прикладывать к переводу жетона (излишек вернётся обратно)
  jettonForwardTon: '0.05',
};

export const IS_TESTNET = CONFIG.network === 'testnet';

export const NET = IS_TESTNET
  ? { chain: '-3', api: 'https://testnet.tonapi.io', explorer: 'https://testnet.tonviewer.com', label: 'Testnet' }
  : { chain: '-239', api: 'https://tonapi.io', explorer: 'https://tonviewer.com', label: 'Mainnet' };
