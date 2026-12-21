// Cloudflare Pages Function. No database, visitor cookies, form logs or customer autoresponders.
// The only recipient is configured on the server. Never use submitted text as mail headers.
const SITE = 'https://puerhdirect.ru';
const ORIGINS = new Set([SITE, 'https://www.puerhdirect.ru']);
const SENDER = 'inquiry@puerhdirect.ru';
// Mail forwarding is managed at the domain. Never address a notification to
// the underlying personal inbox or add it as a fallback recipient.
const RECIPIENT = 'info@puerhdirect.ru';
const LIMIT = 64 * 1024;
const MINUTE = 60_000;
const MAX_PENDING = 1024;
const MAX_WINDOWS = 2048;
const LIMITS = {
  'Request reference': 36, 'Request type': 50, 'Request entry': 20, 'Order type': 60, 'Quote for': 60,
  Delivery: 70, Name: 120, Phone: 40, email: 254, 'Inquiry topic': 200, Product: 300, SKU: 150,
  'Selected samples': 2000, 'Items and quantities': 18000, Destination: 160, 'Postal code': 16,
  Message: 2000, Page: 60, Article: 225, 'Article channel': 30, Material: 20, startedAt: 13, elapsedMs: 9, botcheck: 20,
};
const CHOICES = {
  'Request entry': ['header','product','sticky','catalog','article','content','footer','service','direct'],
  'Order type': ['Оптовая закупка', 'Под своей маркой', 'Для себя'],
  'Quote for': ['Оптовая цена','Платные образцы','Цена партии и образцы','Цена для себя','Цена и образцы'],
  Delivery: ['Прошу рассчитать доставку', 'Передать моему перевозчику'],
  Material: ['vk','vk_channel','catalog_pdf','telegram'],
  'Article channel': ['Сообщество VK','Канал VK'],
};
const REFERENCE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const SLUG = /^[a-z0-9-]{1,150}$/;
const MULTI = new Set(['Message','Selected samples','Items and quantities']);

function response(status, result = { ok: false }, deliveryState) {
  const headers = { 'content-type':'application/json; charset=utf-8', 'cache-control':'private, no-store', 'x-content-type-options':'nosniff' };
  if (deliveryState) headers['x-inquiry-state'] = deliveryState;
  if (status === 405) headers.allow = 'POST';
  if (status === 429) headers['retry-after'] = '60';
  return new Response(JSON.stringify(result), { status, headers });
}

// Only fixed labels leave the function. No mail addresses, provider messages or credentials.
function mailConfig(env) {
  if (!/^[a-f0-9]{32}$/i.test(env?.CF_ACCOUNT_ID || '') || !env.EMAIL_API_TOKEN?.trim()) return 'unavailable';
  return env.EMAIL_TO === RECIPIENT ? 'configured' : 'destination-mismatch';
}

async function rejection(res) {
  let code, tag;
  try {
    const error = (await res.json())?.errors?.[0];
    code = Number(error?.code);
    tag = error?.message;
  } catch { /* Do not echo the response. */ }
  if (code === 10101 || code === 10103) return 'authentication-failed';
  if (code === 10105 || code === 10203 || code === 10207) return 'sending-disabled';
  if (code === 10208 || tag === 'email.sending.error.email.recipient_plan_restricted') return 'recipient-restricted';
  if (code === 10205) return 'address-suppressed';
  if (code === 10204) return 'sender-unavailable';
  if (res.status === 429) return 'provider-busy';
  if ([401,403].includes(res.status)) return 'provider-denied';
  return 'provider-rejected';
}

class Invalid extends Error {
  constructor(status = 400) { super(); this.status = status; }
}
function check(condition, status) { if (!condition) throw new Invalid(status); }

function validEmail(email) {
  if (typeof email !== 'string' || email.length > 254 || /[\s\x00-\x1f\x7f<>()\[\],:;"/\\?#%]/u.test(email)) return false;
  const [local, host, extra] = email.split('@');
  if (!local || !host || extra !== undefined || local.length > 64 || local.startsWith('.') || local.endsWith('.') || local.includes('..')) return false;
  if (!/^[a-z0-9.!$&'*+=^_\x60{|}~-]+$/i.test(local)) return false;
  const labels = host.split('.');
  return labels.length >= 2 && labels.every(s => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(s));
}

// Check actual bytes, including streamed requests without Content-Length, before parsing.
async function readFields(request) {
  const type = request.headers.get('content-type') || '';
  check(/^multipart\/form-data\s*;\s*boundary=/i.test(type), 415);
  const size = Number(request.headers.get('content-length'));
  check(Number.isFinite(size) && size >= 0 && size <= LIMIT, 413);
  const reader = request.body?.getReader();
  check(reader);
  const chunks = [];
  let count = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    count += value.byteLength;
    if (count > LIMIT) { await reader.cancel(); throw new Invalid(413); }
    chunks.push(value);
  }
  const bytes = new Uint8Array(count);
  let offset = 0;
  for (const part of chunks) { bytes.set(part, offset); offset += part.length; }
  let form;
  try { form = await new Response(bytes, { headers: { 'Content-Type':type } }).formData(); }
  catch { throw new Invalid(); }
  const fields = Object.create(null);
  for (const [key, raw] of form) {
    check(Object.hasOwn(LIMITS,key) && !Object.hasOwn(fields,key) && typeof raw === 'string');
    const value = raw.replace(/\r\n/g, '\n');
    check(value.length <= LIMITS[key] && !/[\x00-\x08\x0b-\x1f\x7f\u2028\u2029]/u.test(value));
    check(MULTI.has(key) || !/[\n\t]/.test(value));
    fields[key] = value.trim();
  }
  return fields;
}

function validate(f, now) {
  check(!f.botcheck && REFERENCE.test(f['Request reference']) && f.Name);
  // Current clients report elapsed time from their monotonic clock, capped at a day.
  // Accept the old timestamp contract for clients still on a previous deployment.
  if (Object.hasOwn(f,'elapsedMs')) {
    check(!Object.hasOwn(f,'startedAt') && /^\d{4,8}$/.test(f.elapsedMs));
    check(Number(f.elapsedMs) >= 1000 && Number(f.elapsedMs) <= 24*60*MINUTE);
  } else {
    check(/^\d{13}$/.test(f.startedAt));
    const age = now - Number(f.startedAt);
    // Old tabs may be older than a day or ahead of server time. A negative
    // wall-clock difference does not measure how fast a form was filled.
    check(age < 0 || age >= 1000);
  }
  check(f.Phone || f.email);
  if (f.Phone) check(/^[+()\d\s.-]+$/.test(f.Phone) && /^\d{7,15}$/.test(f.Phone.replace(/\D/g,'')));
  if (f.email) check(validEmail(f.email));
  for (const [key, options] of Object.entries(CHOICES)) if (f[key]) check(options.includes(f[key]));
  check(f['Order type'] && f['Quote for']);
  if (f['Quote for'] !== 'Платные образцы') {
    check((f['Order type'] === 'Для себя') === ['Цена для себя','Цена и образцы'].includes(f['Quote for']));
  }
  if (f.Article) check(/^https:\/\/puerhdirect\.ru\/blog\/[a-z0-9-]+\/$/.test(f.Article));
  if (f['Article channel']) check(f.Article);
  const samples = f.Page === SITE + '/sample/';
  if (samples) {
    check(f['Request type'] === 'Запрос образцов' && !['Оптовая цена','Цена для себя'].includes(f['Quote for']));
    check(f['Selected samples'] && !f.SKU && !f.Product && !f['Items and quantities']);
    const lines = f['Selected samples'].split('\n');
    const codes = lines.map(line => line.split(' — ')[0]);
    check(lines.length <= 5 && new Set(codes).size === lines.length);
    check(lines.every((l,i) => SLUG.test(codes[i]) && l.startsWith(codes[i]+' — ') && l.length > codes[i].length+3));
  } else {
    check(f.Page === SITE + '/contact/' && f['Request type'] === 'Запрос с сайта' && !f['Selected samples']);
    check(!!f.SKU === !!f.Product && !!f.SKU === !!f['Items and quantities']);
    if (f.SKU) {
      check(SLUG.test(f.SKU));
      const lines = f['Items and quantities'].split('\n');
      const ids = lines.map(line => line.match(/^.{1,300} \(([a-z0-9-]{1,150})\) — .{1,44}$/u)?.[1]);
      check(lines.length <= 100 && ids.every(Boolean) && ids[0] === f.SKU && new Set(ids).size === lines.length);
    }
  }
  return samples;
}

const LABELS = [
  ['Request reference','Номер запроса'],['Name','Имя'],['Phone','Телефон'],['email','Email'],
  ['Order type','Вид заказа'],['Quote for','Что нужно'],['Inquiry topic','Тема'],
  ['Items and quantities','Чай и количество'],['Selected samples','Образцы'],
  ['Delivery','Передача заказа'],['Destination','Страна и город'],['Postal code','Индекс'],
  ['Page','Страница'],['Request entry','Место перехода'],['Article','Статья'],
  ['Article channel','Канал статьи'],['Material','Источник'],['Message','Комментарий покупателя'],
];

function buildMail(f, samples) {
  const lines = [f['Request type'], ''];
  for (const [key,label] of LABELS) {
    if (!f[key]) continue;
    const display = key === 'Request reference' ? 'Request reference' : label;
    lines.push(display + ':' + (MULTI.has(key) ? '\n  ' + f[key].split('\n').join('\n  ') : ' ' + f[key]));
  }
  return {
    from: SENDER, to: RECIPIENT, ...(f.email ? { reply_to: f.email } : {}),
    subject: (samples ? 'Новый запрос образцов с puerhdirect.ru' : 'Новый запрос с puerhdirect.ru') + ' [' + f['Request reference'] + ']',
    text: lines.join('\n'),
  };
}

function outcome(data, receiver) {
  const r = data?.result;
  if (data?.success !== true || !r || (data.errors !== undefined && (!Array.isArray(data.errors) || data.errors.length))) return null;
  if (typeof r.message_id !== 'string' || !r.message_id.trim() || /[\x00-\x1f\x7f]/.test(r.message_id)) return null;
  if (!Array.isArray(r.permanent_bounces) || r.permanent_bounces.length || (r.suppressed_recipients !== undefined && (!Array.isArray(r.suppressed_recipients) || r.suppressed_recipients.length))) return null;
  const groups = [r.delivered, r.queued];
  if (!groups.every(Array.isArray) || r.delivered.length + r.queued.length !== 1) return null;
  const target = r.delivered[0] ?? r.queued[0];
  if (typeof target !== 'string' || target.toLowerCase() !== receiver.toLowerCase()) return null;
  return r.delivered.length ? 'delivered' : 'accepted';
}

async function send(env, mail, sendFetch) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const result = await sendFetch('https://api.cloudflare.com/client/v4/accounts/'+env.CF_ACCOUNT_ID+'/email/sending/send', {
      // workerd supports manual or follow. Reject a 3xx below, before any
      // redirect can forward the token or message to a different host.
      method:'POST',redirect:'manual',signal:controller.signal,
      headers:{'Content-Type':'application/json','Authorization':'Bearer '+env.EMAIL_API_TOKEN.trim()},
      body:JSON.stringify(mail),
    });
    if (!result.ok) return result.status >= 500 ? {code:504} : {code:503, reason:await rejection(result)};
    const status = outcome(await result.json(), mail.to);
    return status ? {code:200,status} : {code:504};
  } catch { return { code:504 }; }
  finally { clearTimeout(timer); }
}

async function digest(value) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(hash)].map(n => n.toString(16).padStart(2,'0')).join('');
}

// In-memory only, bounded and local to the serving isolate. This is not an inbox.
// Keep only a digest, dispatch time and receipt so a lost acknowledgement does not trigger a duplicate.
export function createInquiryHandler({sendFetch = (...args) => fetch(...args), clock = Date.now} = {}) {
  // Maintenance-only HEAD. No messages, recipient lookup or quota details.
  // Never trust a caller-supplied URL, request body or headers for this fetch.
  let cachedHealth;
  async function mailHealth(env) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    try {
      const res = await sendFetch('https://api.cloudflare.com/client/v4/accounts/' + env.CF_ACCOUNT_ID + '/email/sending/limits', {
        method:'GET', redirect:'manual', signal:controller.signal,
        headers:{Authorization:'Bearer ' + env.EMAIL_API_TOKEN.trim()},
      });
      if (!res.ok) return [401,403].includes(res.status) ? 'service-denied' : 'service-unknown';
      const data = await res.json();
      if (data?.success !== true || !data.result) return 'service-unknown';
      if (data.result.usage?.over_quota === true) return 'service-limited';
      if (data.result.recipient_mode === 'verified_only') return 'service-verified-only';
      return data.result.recipient_mode === 'arbitrary' ? 'service-authorized' : 'service-unknown';
    } catch { return 'service-unknown'; }
    finally { clearTimeout(timer); }
  }
  const attempts = new Map(), windows = new Map();
  function clean(map,now) { for (const [k,v] of map) if (v.until <= now) map.delete(k); }
  return async function handle(context) {
    const {request,env} = context;
    try {
      if (request.method === 'HEAD' && request.url === SITE + '/api/inquiry' &&
          request.headers.get('x-inquiry-check') === 'mail' && mailConfig(env) === 'configured') {
        const now = clock();
        if (!cachedHealth || now >= cachedHealth.until) {
          cachedHealth = {until:now + 15*MINUTE, result:mailHealth(env)};
        }
        return new Response(null, {status:405, headers:{
          'cache-control':'private, no-store', allow:'POST', 'x-inquiry-state':await cachedHealth.result,
        }});
      }
      if (request.method !== 'POST') return response(405, undefined, mailConfig(env));
      const url = new URL(request.url);
      check(ORIGINS.has(url.origin) && url.pathname === '/api/inquiry' && !url.search,403);
      check(request.headers.get('origin') === url.origin,403);
      const fetchSite = request.headers.get('sec-fetch-site');
      if (fetchSite) check(fetchSite === 'same-origin',403);
      const now = clock();
      clean(attempts,now);clean(windows,now);
      const client = await digest(request.headers.get('cf-connecting-ip') || 'unknown');
      const window = windows.get(client) || {until:now+MINUTE,count:0};
      check(windows.has(client) || windows.size < MAX_WINDOWS,429);
      windows.set(client,window);check(++window.count<=12,429);
      const fields = await readFields(request);
      const samples = validate(fields,now);
      const id = fields['Request reference'];
      const ready = mailConfig(env);
      if (ready !== 'configured') return response(503, undefined, ready);
      // Timing and attribution may change on a retry. They do not change the order.
      const fingerprint = await digest(JSON.stringify(Object.entries(fields).filter(([key]) =>
        !['startedAt','elapsedMs','Article','Article channel','Material','Request entry'].includes(key)).sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0)));
      const previous = attempts.get(id);
      if (previous && previous.fingerprint !== fingerprint) return response(409);
      // A retry after an ambiguous outcome requires an explicit user decision.
      // Never replace an in-flight or successful receipt, including concurrent retries.
      if (previous && request.headers.get('x-inquiry-retry') === 'checked' &&
          (await previous.result).code === 504 && attempts.get(id) === previous) {
        attempts.delete(id);
      }
      if (!attempts.has(id)) {
        // Keep recent receipts for a full day when capacity permits. The
        // bounded cache can retire the oldest settled entry after 15 minutes.
        if (attempts.size >= MAX_PENDING) {
          const oldest = attempts.entries().next().value;
          if (oldest && oldest[1].started + 15*MINUTE <= now) attempts.delete(oldest[0]);
        }
        check(attempts.size<MAX_PENDING,429);
        const result = send(env,buildMail(fields,samples),sendFetch);
        attempts.set(id,{fingerprint,result,started:now,until:now+24*60*MINUTE});
        // Keep the very same 15s delivery alive if the buyer closes the tab.
        // Still await it below: scheduling a task is never a successful receipt.
        context.waitUntil?.(result);
      }
      const saved = attempts.get(id);
      const receipt = await saved.result;
      if (receipt.code === 503 && attempts.get(id) === saved) attempts.delete(id);
      if (receipt.code !== 200) return response(receipt.code, undefined, receipt.reason);
      return response(200,{ok:true,status:receipt.status,requestId:id});
    } catch (err) { return response(err instanceof Invalid ? err.status : 500); }
  };
}

export const onRequest = createInquiryHandler();
