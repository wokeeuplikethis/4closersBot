// Serverless-функция POST /api/order — только встроенный fetch и Web Crypto, без библиотек.
// (для хостингов с другой структурой файл можно положить как endpoints/order.js — код не меняется)
//
// Что делает:
//  1) проверяет подпись Telegram (initData): tg_id и username берутся из подписанных данных, а не «на слово»;
//  2) антиспам: одна заявка от одного tg_id не чаще раза в 60 секунд (иначе 429);
//  3) очищает все поля от управляющих символов, подделки строк, команд и упоминаний;
//  4) формирует сообщение и отправляет его менеджеру(ам) через Telegram Bot API;
//  5) клиенту в личку бота уходит подтверждение (если он запускал бота; ошибки игнорируются).
//
// Переменные окружения:
//  BOT_TOKEN        — токен бота (BotFather)                                   [обязательно]
//  CHAT_ID          — куда слать заявки: id чата/группы/менеджера;              [обязательно]
//                     несколько получателей — через запятую: 123456,-100987654
//  THREAD_ID        — id темы (топика) в группе-форуме                          [необязательно]
//  ALLOW_UNVERIFIED — "1" = принимать заявки без подписи Telegram (только для тестов; tg_id берётся из тела)
//
// Работает на Vercel (api/order.js, export POST — нужен "type": "module" в package.json)
// и на Cloudflare Pages (functions/api/order.js, onRequestPost).

const enc = new TextEncoder();
const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const json = (obj, status = 200, headers = {}) =>
  new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json', ...headers } });
const rub = (n) => Number(n).toLocaleString('ru-RU').replace(/[\u00a0\u202f]/g, ' ') + ' ₽';

const SPAM_MS = 60_000;
const SPAM_TEXT = 'Слишком много запросов. Подождите минуту';

/* ---------- очистка пользовательского текста ---------- */
// управляющие и «невидимые» символы, подмена направления текста (RTL-override и т.п.)
const BAD = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B\u200C\u200E\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g;
// «обезвреживание»: @упоминания и /команды не становятся кликабельными сущностями Telegram
const defang = (s) => s.replace(/@/g, '@\u200B').replace(/(^|[\s(\[])\/(?=[A-Za-z])/g, '$1/\u200B');
// однострочное поле: переводы строк превращаются в пробел (нельзя «дорисовать» чужие строки в заявке)
const oneLine = (v, n) => defang(String(v ?? '').replace(BAD, '').replace(/\s+/g, ' ').trim().slice(0, n));
const multiLine = (v, n) => defang(String(v ?? '').replace(/\r\n?/g, '\n').replace(BAD, '')
  .replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, n));

const USERNAME_RE = /^[A-Za-z0-9_]{5,32}$/;
const CITIES = { 'Москва': 1, 'Санкт-Петербург': 1 };
const CITY_TAGS = { 'МСК': 1, 'СПБ': 1 };
const DATE_RE = /^\d{2}\.\d{2}(\.\d{4})?$/;   // 15.05 или 15.05.2027
const TIME_RE = /^\d{2}:\d{2}$/;        // 14:00

/* ---------- проверка подписи Telegram Mini App ---------- */
async function hmac(key, data) {
  const k = await crypto.subtle.importKey('raw', typeof key === 'string' ? enc.encode(key) : key,
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(data)));
}
const toHex = (u8) => [...u8].map((b) => b.toString(16).padStart(2, '0')).join('');

// Возвращает { user } если подпись верна и данные свежие, иначе null
async function verifyInitData(initData, botToken, maxAgeSec = 86400) {
  if (!initData || initData.length > 4000) return null;
  const p = new URLSearchParams(initData);
  const hash = p.get('hash');
  if (!hash) return null;
  p.delete('hash');
  const check = [...p.entries()].map(([k, v]) => `${k}=${v}`).sort().join('\n');
  const calc = toHex(await hmac(await hmac('WebAppData', botToken), check));
  if (calc.length !== hash.length) return null;
  let diff = 0;
  for (let i = 0; i < calc.length; i++) diff |= calc.charCodeAt(i) ^ hash.charCodeAt(i);
  if (diff) return null;
  if (Date.now() / 1000 - Number(p.get('auth_date') || 0) > maxAgeSec) return null;
  try { return { user: JSON.parse(p.get('user') || '{}') || {} }; } catch { return null; }
}

/* ---------- антиспам ----------
   Кэш в памяти инстанса: tg_id → время последней заявки. В serverless он живёт, пока «тёплый» инстанс;
   если нужна строгая гарантия между инстансами — замените Map на KV/БД вашей платформы
   (get/set ключа "order:<tg_id>" с TTL 60 сек.) — логика проверки останется той же. */
const lastOrder = new Map();
function spamKey(uid, request) {
  if (uid) return 'tg:' + uid;
  const ip = (request.headers.get('x-forwarded-for') || request.headers.get('cf-connecting-ip') || '').split(',')[0].trim();
  return ip ? 'ip:' + ip : '';
}

/* ---------- основной обработчик ---------- */
async function handle(request, env) {
  const BOT_TOKEN = env.BOT_TOKEN;
  const CHATS = String(env.CHAT_ID || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (!BOT_TOKEN || !CHATS.length) return json({ ok: false, error: 'Server is not configured' }, 500);

  // тело запроса: ограничение размера, только объект JSON
  let raw;
  try { raw = await request.text(); } catch { return json({ ok: false, error: 'Bad request' }, 400); }
  if (raw.length > 20000) return json({ ok: false, error: 'Payload too large' }, 413);
  let d;
  try { d = JSON.parse(raw); } catch { return json({ ok: false, error: 'Bad JSON' }, 400); }
  if (!d || typeof d !== 'object' || Array.isArray(d)) return json({ ok: false, error: 'Bad JSON' }, 400);

  // кто это на самом деле: доверяем только подписанным данным Telegram
  const verified = await verifyInitData(typeof d.init_data === 'string' ? d.init_data : '', BOT_TOKEN);
  if (!verified && env.ALLOW_UNVERIFIED !== '1') {
    return json({ ok: false, error: 'Open the app from Telegram' }, 403);
  }
  const u = verified ? verified.user : { id: d.tg_id, username: d.tg_username };
  const uid = Number.isSafeInteger(Number(u.id)) && Number(u.id) > 0 ? Number(u.id) : 0;
  const tgUname = USERNAME_RE.test(String(u.username || '')) ? String(u.username) : '';

  // поля формы (контакт необязателен)
  const name = oneLine(d.name, 60);
  const inputContact = oneLine(d.input_contact, 100);
  const comment = multiLine(d.comment, 1000);
  if (!name) return json({ ok: false, error: 'name is required' }, 400);

  // состав заявки: чистим, сумму считаем сами, а не берём с клиента
  const services = (Array.isArray(d.services) ? d.services : []).slice(0, 20).map((s) => {
    s = s && typeof s === 'object' ? s : {};
    const lt = Number(s.line_total);
    const date = DATE_RE.test(s.date) && TIME_RE.test(s.time) ? s.date : '';      // дата и время — только вместе
    return {
      name: oneLine(s.name, 80), detail: oneLine(s.detail, 40),
      city: CITY_TAGS[s.city] ? s.city : '', from: s.from === true,
      date, time: date ? s.time : '',
      line_total: Number.isFinite(lt) ? Math.min(Math.max(lt, 0), 10_000_000) : 0
    };
  }).filter((s) => s.name);
  if (!services.length) return json({ ok: false, error: 'empty order' }, 400);
  const total = services.reduce((a, s) => a + s.line_total, 0);
  const totalFrom = services.some((s) => s.from);
  const cityLine = String(d.city ?? '').split('+').map((s) => s.trim()).filter((s) => CITIES[s]).join(' + ') || '—';

  // антиспам: не чаще одной заявки в 60 секунд от одного tg_id
  const key = spamKey(uid, request);
  if (key) {
    const last = lastOrder.get(key) || 0;
    if (Date.now() - last < SPAM_MS) {
      return json({ ok: false, error: SPAM_TEXT }, 429, { 'Retry-After': String(Math.ceil((SPAM_MS - (Date.now() - last)) / 1000)) });
    }
    lastOrder.set(key, Date.now());
    if (lastOrder.size > 2000) {                                     // чистим старые записи
      for (const [k, t] of lastOrder) if (Date.now() - t > SPAM_MS) lastOrder.delete(k);
    }
  }

  // номер и время (по Москве)
  const when = new Intl.DateTimeFormat('ru-RU', {
    timeZone: 'Europe/Moscow', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
  }).format(new Date());
  const orderId = '№' + when.slice(0, 5).replace('.', '') + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();

  // услуги: «- Аренда PRO ROOM (15.05, 14:00, 2 ч) — 2 400 ₽»; дата и время выводятся явно
  let list = '', shown = 0;
  for (const s of services) {
    const parts = [];
    if (s.date) parts.push(`${s.date}, ${s.time}`);
    if (s.detail) parts.push(s.detail);
    const line = `• ${esc(s.name)}${parts.length ? ' (' + esc(parts.join(', ')) + ')' : ''}${s.city ? ' [' + s.city + ']' : ''} — ${s.from ? 'от ' : ''}${rub(s.line_total)}`;
    if (list.length + line.length > 1800) break;                     // лимит Telegram — 4096 символов
    list += (list ? '\n' : '') + line; shown++;
  }
  if (shown < services.length) list += `\n… и ещё ${services.length - shown}`;

  // контакт: введённый клиентом текст + кликабельные @username и «Написать в TG»
  const tgParts = [];
  if (tgUname) tgParts.push(`<a href="https://t.me/${tgUname}">@${tgUname}</a>`);
  if (uid) tgParts.push(`<a href="tg://user?id=${uid}">Написать в TG</a>`);

  const text =
`🔔 <b>НОВАЯ ЗАЯВКА</b> ${orderId}
🕒 ${when} (МСК)

👤 <b>Имя:</b> ${esc(name)}
📞 <b>Контакт:</b> ${inputContact ? esc(inputContact) : '—'}
✈️ <b>Telegram:</b> ${tgParts.length ? tgParts.join(' · ') : 'не определён'}${verified || !uid ? '' : ' ⚠️ не подтверждено'}${uid ? '\n🆔 <b>ID:</b> <code>' + uid + '</code>' : ''}
🏙 <b>Город:</b> ${esc(cityLine)}

🎵 <b>Услуги:</b>
${list}

💰 <b>Итого:</b> ${totalFrom ? 'от ' : ''}${rub(total)}

💬 <b>Комментарий:</b> ${comment ? '\n<blockquote>' + esc(comment) + '</blockquote>' : '—'}`;

  // кнопки под заявкой (ссылки строим только из проверенных значений)
  const buttons = [];
  if (tgUname) buttons.push({ text: '💬 @' + tgUname, url: `https://t.me/${tgUname}` });
  else if (uid) buttons.push({ text: '💬 Написать в TG', url: `tg://user?id=${uid}` });
  const reply_markup = buttons.length ? { inline_keyboard: [buttons] } : undefined;

  const api = (method, body) => fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });

  // менеджерам
  const sent = await Promise.allSettled(CHATS.map(async (chat_id) => {
    const r = await api('sendMessage', {
      chat_id, text, parse_mode: 'HTML', disable_web_page_preview: true, reply_markup,
      ...(env.THREAD_ID ? { message_thread_id: Number(env.THREAD_ID) } : {})
    });
    if (!r.ok) throw new Error('Telegram ' + r.status);
  }));
  if (!sent.some((r) => r.status === 'fulfilled')) {
    if (key) lastOrder.delete(key);                                  // не дошло — даём повторить без ожидания
    return json({ ok: false, error: 'Telegram API error' }, 502);
  }

  // клиенту — подтверждение (если он не запускал бота, Telegram откажет — это нормально)
  if (verified && uid) {
    try {
      await api('sendMessage', {
        chat_id: uid, parse_mode: 'HTML', disable_web_page_preview: true,
        text: `✅ <b>Заявка ${orderId} принята</b>\n\n${list}\n\n💰 <b>Итого:</b> ${totalFrom ? 'от ' : ''}${rub(total)}\n\nМенеджер скоро свяжется с вами.`
      });
    } catch (_) { /* не критично */ }
  }

  return json({ ok: true, id: orderId });
}

// Vercel
export async function POST(request) { return handle(request, process.env); }
export function GET() { return json({ ok: false, error: 'Method Not Allowed' }, 405); }

// Cloudflare Pages Functions
export async function onRequestPost({ request, env }) { return handle(request, env); }
