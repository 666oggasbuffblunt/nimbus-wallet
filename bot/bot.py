"""
Nimbus Wallet — Telegram-бот, который открывает Mini App кошелька.

Бот НЕ хранит деньги, ключи и балансы. Он только показывает приветствие,
справку и кнопку, открывающую веб-приложение (папка ../webapp).
Все переводы пользователь подтверждает в своём кошельке через TON Connect.
"""

import asyncio
import html
import logging
import os
import sys
from pathlib import Path

from aiogram import Bot, Dispatcher, F, Router
from aiogram.client.default import DefaultBotProperties
from aiogram.enums import ParseMode
from aiogram.filters import Command, CommandStart
from aiogram.types import (
    BotCommand,
    CallbackQuery,
    FSInputFile,
    InlineKeyboardButton,
    InlineKeyboardMarkup,
    MenuButtonWebApp,
    Message,
    WebAppInfo,
)
from dotenv import load_dotenv

load_dotenv()

BOT_TOKEN = os.getenv("BOT_TOKEN", "").strip()
WEBAPP_URL = os.getenv("WEBAPP_URL", "").strip()
BRAND = os.getenv("BRAND_NAME", "Nimbus Wallet").strip()
NETWORK = os.getenv("TON_NETWORK", "testnet").strip().lower()
IS_TESTNET = NETWORK != "mainnet"
BANNER = Path(__file__).parent / "assets" / "banner.png"

router = Router()


# ---------------------------------------------------------------- тексты

def welcome_text(name: str) -> str:
    network_line = (
        "🧪 Сейчас кошелёк работает в <b>тестовой сети TON</b>: монеты бесплатные "
        "и ничего не стоят — можно спокойно пробовать."
        if IS_TESTNET
        else "🌐 Кошелёк работает в основной сети TON."
    )
    return (
        f"Привет, <b>{html.escape(name)}</b>! 👋\n\n"
        f"<b>{html.escape(BRAND)}</b> — некастодиальный TON-кошелёк прямо в Telegram.\n\n"
        "🔐 Ключи и seed-фраза остаются в твоём кошельке (Tonkeeper, MyTonWallet и др.) — "
        "мы их никогда не видим и не просим.\n"
        "✍️ Каждый перевод ты подтверждаешь сам.\n"
        "💸 Платишь только сетевую комиссию TON, у нас комиссий нет.\n\n"
        f"{network_line}"
    )


HELP_TESTNET = (
    "<b>💧 Как получить тестовые TON</b>\n\n"
    "1. Создай тестовый кошелёк. В Tonkeeper: «Добавить кошелёк» → «Testnet». "
    "Если такого пункта нет, включи режим разработчика в настройках приложения "
    "(путь зависит от версии).\n"
    "2. Открой кошелёк здесь и нажми «Получить» — скопируй адрес.\n"
    "3. Отправь адрес боту @testgiver_ton_bot — он пришлёт бесплатные тестовые TON.\n\n"
    "Тестовые монеты ничего не стоят, их нельзя продать или вывести на биржу."
)

HELP_HOW = (
    "<b>❓ Как это работает</b>\n\n"
    "• <b>Подключение.</b> Нажимаешь «Подключить кошелёк» и подтверждаешь вход "
    "в своём кошельке через TON Connect. Мы получаем только твой публичный адрес.\n"
    "• <b>Баланс и история</b> берутся прямо из блокчейна TON.\n"
    "• <b>Получить</b> — твой собственный адрес и QR-код. Деньги идут сразу тебе, "
    "а не нам.\n"
    "• <b>Отправить</b> — приложение готовит перевод, а подписываешь его ты "
    "в своём кошельке. Без твоей подписи ничего не уйдёт.\n"
    "• <b>Комиссия</b> — только сетевая, около 0.005 TON. Её получают валидаторы сети."
)

HELP_SAFETY = (
    "<b>🛡 Безопасность</b>\n\n"
    "Мы <b>никогда</b> не попросим:\n"
    "• seed-фразу или приватный ключ;\n"
    "• оплатить «комиссию за вывод», «активацию», «верификацию» или «страховку», "
    "чтобы получить бонус или вывести деньги;\n"
    "• перевести средства «на проверку».\n\n"
    "Если какой-то бот показывает тебе подаренный баланс и просит заплатить, "
    "чтобы его вывести, — это мошенники. Настоящий кошелёк показывает только то, "
    "что лежит в блокчейне на твоём адресе."
)


# ---------------------------------------------------------------- клавиатуры

def main_keyboard() -> InlineKeyboardMarkup:
    rows = [[InlineKeyboardButton(text="🚀 Открыть кошелёк", web_app=WebAppInfo(url=WEBAPP_URL))]]
    second = [InlineKeyboardButton(text="❓ Как это работает", callback_data="help:how")]
    if IS_TESTNET:
        second.insert(0, InlineKeyboardButton(text="💧 Тестовые TON", callback_data="help:testnet"))
    rows.append(second)
    rows.append([InlineKeyboardButton(text="🛡 Безопасность", callback_data="help:safety")])
    return InlineKeyboardMarkup(inline_keyboard=rows)


def back_keyboard(extra: list[InlineKeyboardButton] | None = None) -> InlineKeyboardMarkup:
    rows = [extra] if extra else []
    rows.append([InlineKeyboardButton(text="🚀 Открыть кошелёк", web_app=WebAppInfo(url=WEBAPP_URL))])
    rows.append([InlineKeyboardButton(text="← Назад", callback_data="help:back")])
    return InlineKeyboardMarkup(inline_keyboard=rows)


# ---------------------------------------------------------------- хендлеры

@router.message(CommandStart())
async def cmd_start(message: Message) -> None:
    name = message.from_user.first_name if message.from_user else "друг"
    text = welcome_text(name)
    if BANNER.exists():
        await message.answer_photo(FSInputFile(BANNER), caption=text, reply_markup=main_keyboard())
    else:
        await message.answer(text, reply_markup=main_keyboard())


@router.message(Command("wallet"))
async def cmd_wallet(message: Message) -> None:
    kb = InlineKeyboardMarkup(
        inline_keyboard=[[InlineKeyboardButton(text="🚀 Открыть кошелёк", web_app=WebAppInfo(url=WEBAPP_URL))]]
    )
    await message.answer("Твой кошелёк — по кнопке ниже 👇", reply_markup=kb)


@router.message(Command("help"))
async def cmd_help(message: Message) -> None:
    await message.answer(HELP_HOW, reply_markup=back_keyboard())


@router.message(Command("safety"))
async def cmd_safety(message: Message) -> None:
    await message.answer(HELP_SAFETY, reply_markup=back_keyboard())


async def show(callback: CallbackQuery, text: str, markup: InlineKeyboardMarkup) -> None:
    """Меняет текст текущего сообщения (подпись под баннером или обычный текст)."""
    msg = callback.message
    if msg is None:
        return
    if msg.photo:
        await msg.edit_caption(caption=text, reply_markup=markup)
    else:
        await msg.edit_text(text, reply_markup=markup)


@router.callback_query(F.data.startswith("help:"))
async def on_help(callback: CallbackQuery) -> None:
    topic = callback.data.split(":", 1)[1]
    if topic == "testnet":
        faucet = [InlineKeyboardButton(text="💧 Открыть @testgiver_ton_bot", url="https://t.me/testgiver_ton_bot")]
        await show(callback, HELP_TESTNET, back_keyboard(faucet))
    elif topic == "how":
        await show(callback, HELP_HOW, back_keyboard())
    elif topic == "safety":
        await show(callback, HELP_SAFETY, back_keyboard())
    else:
        name = callback.from_user.first_name if callback.from_user else "друг"
        await show(callback, welcome_text(name), main_keyboard())
    await callback.answer()


@router.message()
async def fallback(message: Message) -> None:
    await message.answer("Открой кошелёк кнопкой ниже или набери /help 🙂", reply_markup=main_keyboard())


# ---------------------------------------------------------------- запуск

async def on_startup(bot: Bot) -> None:
    await bot.set_my_commands(
        [
            BotCommand(command="start", description="Главное меню"),
            BotCommand(command="wallet", description="Открыть кошелёк"),
            BotCommand(command="help", description="Как это работает"),
            BotCommand(command="safety", description="Безопасность"),
        ]
    )
    # Кнопка «Кошелёк» слева от поля ввода — открывает Mini App
    await bot.set_chat_menu_button(menu_button=MenuButtonWebApp(text="Кошелёк", web_app=WebAppInfo(url=WEBAPP_URL)))
    # Текст «Что умеет этот бот?» — честно, без выдуманных цифр
    await bot.set_my_description(
        f"{BRAND} — некастодиальный TON-кошелёк в Telegram. Подключи свой кошелёк через TON Connect: "
        "ключи остаются у тебя, каждый перевод подтверждаешь сам. "
        + ("Работает в тестовой сети — пробуй без риска." if IS_TESTNET else "")
    )
    await bot.set_my_short_description(f"{BRAND}: TON-кошелёк в Telegram. Ключи — только у тебя.")
    me = await bot.get_me()
    logging.info("Бот @%s запущен, Mini App: %s, сеть: %s", me.username, WEBAPP_URL, NETWORK)


def check_config() -> None:
    errors = []
    if not BOT_TOKEN:
        errors.append("BOT_TOKEN не задан — получи токен у @BotFather")
    if not WEBAPP_URL.startswith("https://"):
        errors.append("WEBAPP_URL должен быть https:// адресом, где лежит папка webapp")
    if errors:
        sys.exit("Ошибка настройки (.env):\n  - " + "\n  - ".join(errors))


async def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    check_config()
    bot = Bot(BOT_TOKEN, default=DefaultBotProperties(parse_mode=ParseMode.HTML))
    dp = Dispatcher()
    dp.include_router(router)
    dp.startup.register(on_startup)
    await dp.start_polling(bot)


if __name__ == "__main__":
    asyncio.run(main())
