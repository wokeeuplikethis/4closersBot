// Serverless-функция POST /api/order — без библиотек, только встроенный fetch.
// Переменные окружения: BOT_TOKEN, CHAT_ID
//
// Работает на:
//  • Vercel (api/order.js, Web Standard: export POST)  — нужен "type": "module" в package.json
//  • Cloudflare Pages (functions/api/order.js → onRequestPost)  — переменные берутся из env

const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json' } });

async function handle(request, env) {
  const BOT_TOKEN = env.BOT_TOKEN;
  const CHAT_ID = env.CHAT_ID;
  if (!BOT_TOKEN || !CHAT_ID) return json({ ok: false, error: 'Server is not configured' }, 500);

  let d;
  try { d = await request.json(); } catch { return json({ ok: false, error: 'Bad JSON' }, 400); }

  const name = String(d.name || '').trim().slice(0, 100);
  const contact = String(d.contact || '').trim().slice(0, 100);
  if (!name || !contact) return json({ ok: false, error: 'name and contact are required' }, 400);

  const services = Array.isArray(d.services) ? d.services.slice(0, 20) : [];
  const list = services.length
    ? services.map((s) => `• ${esc(s.name)}${s.detail ? ' (' + esc(s.detail) + ')' : ''} — ${s.from ? 'от ' : ''}${esc(s.line_total)} ₽`).join('\n')
    : '—';
  const client = d.tg_username
    ? `@${esc(d.tg_username)}`
    : (d.tg_name ? esc(d.tg_name) : 'не определён');

  // parse_mode=HTML: пользовательский текст безопасно экранируется (в Markdown легко «сломать» сообщение)
  const text =
`🔔 <b>Новая заявка 4CLOSERS</b>

👤 <b>Имя:</b> ${esc(name)}
📞 <b>Контакт:</b> ${esc(contact)}
🏙 <b>Город:</b> ${esc(d.city)}
💬 <b>Комментарий:</b> ${esc(String(d.comment || '—').slice(0, 1000))}

🛒 <b>Услуги:</b>
${list}

💰 <b>Итого:</b> ${d.total_from ? 'от ' : ''}${esc(d.total)} ₽
🆔 <b>Клиент в Telegram:</b> ${client}`;

  const tgRes = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: CHAT_ID, text, parse_mode: 'HTML', disable_web_page_preview: true })
  });
  if (!tgRes.ok) return json({ ok: false, error: 'Telegram API error' }, 502);
  return json({ ok: true });
}

// Vercel
export async function POST(request) { return handle(request, process.env); }
export function GET() { return json({ ok: false, error: 'Method Not Allowed' }, 405); }

// Cloudflare Pages Functions
export async function onRequestPost({ request, env }) { return handle(request, env); }
