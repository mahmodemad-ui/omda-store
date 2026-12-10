// omda-store — Cloudflare Pages advanced-mode worker
// GET  /api/products            catalogue (KV, falls back to /products.json)
// GET  /api/announcement        banner
// GET  /api/session             {ok:bool}
// POST /api/login               {code} -> cookie (code stored hashed in KV as admin:code)
// POST /api/setup               {code} -> first-run only, sets the code
// POST /api/admin/code          {old, code} -> change code
// POST /api/logout
// POST /api/admin/product       {product, image?}   (create/update)
// DELETE /api/admin/product?id=
// POST /api/admin/category      {name} | {name, remove:true}
// POST /api/admin/announcement  {text, link, active, until}
// GET  /img/<id>                stored image
// everything else -> static assets

const SESSION_MAX = 30 * 24 * 3600;
const CATALOG_KEY = 'catalog';
const ANN_KEY = 'announcement';

const jh = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
const json = (data, status = 200, extra = {}) =>
  new Response(JSON.stringify(data), { status, headers: { ...jh, ...extra } });

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

async function sign(secret, payload) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(payload)));
}

function same(a, b) {
  a = String(a); b = String(b);
  if (a.length !== b.length) return false;
  let out = 0;
  for (let i = 0; i < a.length; i++) out |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return out === 0;
}

function cookies(req) {
  const out = {};
  (req.headers.get('cookie') || '').split(';').forEach((p) => {
    const i = p.indexOf('=');
    if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim());
  });
  return out;
}

const CODE_KEY = 'admin:code';
const PBKDF2_ITER = 100000; // Workers WebCrypto caps PBKDF2 at 100k iterations

async function codeRecord(env) {
  const raw = await env.OMDA.get(CODE_KEY);
  if (!raw) return null;
  try {
    const r = JSON.parse(raw);
    return r && r.hash ? r : null;
  } catch (e) { return null; }
}

async function pbkdf2(code, saltHex, iter) {
  const salt = new Uint8Array((String(saltHex).match(/.{2}/g) || []).map((h) => parseInt(h, 16)));
  const key = await crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: iter || PBKDF2_ITER, hash: 'SHA-256' }, key, 256);
  return hex(bits);
}

async function verifyCode(env, code) {
  const rec = await codeRecord(env);
  if (rec) return same(await pbkdf2(code, rec.salt, rec.iter), rec.hash);
  if (env.ADMIN_CODE) return same(code, String(env.ADMIN_CODE));
  return false;
}

async function sessionSecret(env) {
  const rec = await codeRecord(env);
  if (rec) return 's:' + rec.hash;
  if (env.ADMIN_CODE) return 'e:' + String(env.ADMIN_CODE);
  return null;
}

async function saveCode(env, code) {
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  const hash = await pbkdf2(code, salt, PBKDF2_ITER);
  await env.OMDA.put(CODE_KEY, JSON.stringify({ salt, hash, iter: PBKDF2_ITER, ts: new Date().toISOString() }));
}

async function newSession(env) {
  const secret = await sessionSecret(env);
  if (!secret) return null;
  const exp = Math.floor(Date.now() / 1000) + SESSION_MAX;
  return `v1.${exp}.${await sign(secret, 'v1.' + exp)}`;
}

async function authed(req, env) {
  const c = cookies(req)['omda_admin'];
  if (!c) return false;
  const secret = await sessionSecret(env);
  if (!secret) return false;
  const parts = c.split('.');
  if (parts.length !== 3 || parts[0] !== 'v1') return false;
  if (Number(parts[1]) < Math.floor(Date.now() / 1000)) return false;
  return same(parts[2], await sign(secret, 'v1.' + parts[1]));
}

const cookieFor = (v) => `omda_admin=${v}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_MAX}`;

async function getCatalog(env, request) {
  const raw = await env.OMDA.get(CATALOG_KEY);
  if (raw) {
    try { return JSON.parse(raw); } catch (e) { /* fall through */ }
  }
  try {
    const res = await env.ASSETS.fetch(new Request(new URL('/products.json', request.url).toString()));
    if (res.ok) return await res.json();
  } catch (e) { /* ignore */ }
  return { shop: {}, categories: [], products: [] };
}

async function putCatalog(env, cat) {
  cat.updated = new Date().toISOString();
  await env.OMDA.put(CATALOG_KEY, JSON.stringify(cat));
}

const b64ToBytes = (b64) => {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};

const newId = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

async function bumpRate(env, ip) {
  const key = 'rl:' + ip;
  const n = Number((await env.OMDA.get(key)) || 0) + 1;
  await env.OMDA.put(key, String(n), { expirationTtl: 900 });
  return n;
}

function cleanProduct(p) {
  const out = {
    id: p.id || newId(),
    name: String(p.name || '').trim().slice(0, 120),
    company: String(p.company || '').trim().slice(0, 60),
    size: String(p.size || '').trim().slice(0, 60),
    category: String(p.category || '').trim().slice(0, 60),
    unit: String(p.unit || 'قطعة').trim().slice(0, 20) || 'قطعة',
  };
  if (p.price === null || p.price === '' || typeof p.price === 'undefined') out.price = null;
  else {
    const n = Number(p.price);
    out.price = isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
  }
  if (typeof p.stock === 'number' && isFinite(p.stock)) out.stock = Math.max(0, Math.floor(p.stock));
  if (p.image) out.image = String(p.image).slice(0, 300);
  if (p.note) out.note = String(p.note).slice(0, 200);
  return out;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    try {
      if (path === '/api/products' && method === 'GET') {
        const cat = await getCatalog(env, request);
        return json(cat, 200, { 'cache-control': 'public, max-age=10' });
      }

      if (path === '/api/announcement' && method === 'GET') {
        const raw = await env.OMDA.get(ANN_KEY);
        let a = null;
        try { a = raw ? JSON.parse(raw) : null; } catch (e) { a = null; }
        return json(a || { active: false }, 200, { 'cache-control': 'public, max-age=10' });
      }

      if (path === '/api/session' && method === 'GET') {
        const rec = await codeRecord(env);
        return json({ ok: await authed(request, env), needsSetup: !rec });
      }

      if (path === '/api/setup' && method === 'POST') {
        if (await codeRecord(env)) return json({ ok: false, error: 'الكود متحدد بالفعل' }, 409);
        const body = await request.json().catch(() => ({}));
        const code = String(body.code || '');
        if (code.length < 6) return json({ ok: false, error: 'الكود لازم 6 خانات على الأقل' }, 400);
        if (code.length > 64) return json({ ok: false, error: 'الكود طويل أوي' }, 400);
        const ip = request.headers.get('cf-connecting-ip') || 'unknown';
        if ((await bumpRate(env, 's:' + ip)) > 10) return json({ ok: false, error: 'محاولات كتير، استنى ربع ساعة' }, 429);
        try {
          await saveCode(env, code);
        } catch (e) {
          return json({ ok: false, error: 'حصلت مشكلة في حفظ الكود، جرّب تاني' }, 500);
        }
        const sess = await newSession(env);
        return json({ ok: true }, 200, { 'set-cookie': cookieFor(sess) });
      }

      if (path === '/api/login' && method === 'POST') {
        const body = await request.json().catch(() => ({}));
        const code = String(body.code || '').trim();
        if (!code) return json({ ok: false, error: 'اكتب الكود' }, 400);
        if (!(await codeRecord(env))) return json({ ok: false, needsSetup: true, error: 'لسه مفيش كود متحدد' }, 409);
        const ip = request.headers.get('cf-connecting-ip') || 'unknown';
        if ((await bumpRate(env, 'l:' + ip)) > 5) return json({ ok: false, error: 'محاولات كتير، استنى ربع ساعة' }, 429);
        if (!(await verifyCode(env, code))) return json({ ok: false, error: 'الكود غلط' }, 401);
        return json({ ok: true }, 200, { 'set-cookie': cookieFor(await newSession(env)) });
      }

      if (path === '/api/logout' && method === 'POST') {
        return json({ ok: true }, 200, { 'set-cookie': 'omda_admin=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0' });
      }

      if (path.startsWith('/api/admin/')) {
        if (!(await authed(request, env))) return json({ ok: false, error: 'مش مسجل دخول' }, 401);

        if (path === '/api/admin/product' && method === 'POST') {
          const body = await request.json().catch(() => ({}));
          const cat = await getCatalog(env, request);
          cat.products = Array.isArray(cat.products) ? cat.products : [];
          cat.categories = Array.isArray(cat.categories) ? cat.categories : [];

          let prod = cleanProduct(body.product || {});
          if (!prod.name) return json({ ok: false, error: 'اسم المنتج مطلوب' }, 400);
          if (!prod.category) prod.category = cat.categories[0] || 'منتجات';
          if (!cat.categories.includes(prod.category)) cat.categories.push(prod.category);

          const img = body.image;
          if (typeof img === 'string' && img.startsWith('data:image/')) {
            const b64 = img.slice(img.indexOf(',') + 1);
            if (b64.length > 400000) return json({ ok: false, error: 'الصورة كبيرة، جرّب صورة تانية' }, 400);
            const iid = 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
            await env.OMDA.put('img:' + iid, b64);
            prod.image = '/img/' + iid;
          }

          const at = cat.products.findIndex((p) => p.id === prod.id);
          const old = at >= 0 ? cat.products[at] : null;
          if (old) {
            if (!prod.image && old.image) prod.image = old.image;
            if (!prod.note && old.note) prod.note = old.note;
          }
          if (at >= 0) cat.products[at] = prod; else cat.products.push(prod);
          if (old && old.image && old.image !== prod.image && old.image.startsWith('/img/')) {
            try { await env.OMDA.delete('img:' + old.image.slice(5)); } catch (e) {}
          }
          await putCatalog(env, cat);
          return json({ ok: true, product: prod });
        }

        if (path === '/api/admin/product' && method === 'DELETE') {
          const id = url.searchParams.get('id');
          if (!id) return json({ ok: false, error: 'مفيش id' }, 400);
          const cat = await getCatalog(env, request);
          const at = cat.products.findIndex((p) => p.id === id);
          if (at < 0) return json({ ok: false, error: 'المنتج مش موجود' }, 404);
          const [gone] = cat.products.splice(at, 1);
          if (gone.image && gone.image.startsWith('/img/')) {
            try { await env.OMDA.delete('img:' + gone.image.slice(5)); } catch (e) {}
          }
          await putCatalog(env, cat);
          return json({ ok: true });
        }

        if (path === '/api/admin/category' && method === 'POST') {
          const body = await request.json().catch(() => ({}));
          const name = String(body.name || '').trim().slice(0, 60);
          if (!name) return json({ ok: false, error: 'اسم القسم مطلوب' }, 400);
          const cat = await getCatalog(env, request);
          cat.categories = Array.isArray(cat.categories) ? cat.categories : [];
          if (body.remove) {
            if ((cat.products || []).some((p) => p.category === name))
              return json({ ok: false, error: 'فيه منتجات في القسم ده، انقلها الأول' }, 400);
            cat.categories = cat.categories.filter((c) => c !== name);
          } else if (!cat.categories.includes(name)) {
            cat.categories.push(name);
          }
          await putCatalog(env, cat);
          return json({ ok: true, categories: cat.categories });
        }

        if (path === '/api/admin/announcement' && method === 'POST') {
          const body = await request.json().catch(() => ({}));
          const a = {
            text: String(body.text || '').trim().slice(0, 200),
            link: String(body.link || '').trim().slice(0, 300),
            active: !!body.active,
            until: body.until ? String(body.until).slice(0, 30) : '',
          };
          if (!a.text) return json({ ok: false, error: 'اكتب نص الإعلان' }, 400);
          if (a.link && !/^https?:\/\//i.test(a.link) && !/^wa\.me\//i.test(a.link))
            return json({ ok: false, error: 'اللينك لازم يبدأ بـ https://' }, 400);
          if (a.link && /^wa\.me\//i.test(a.link)) a.link = 'https://' + a.link;
          await env.OMDA.put(ANN_KEY, JSON.stringify(a));
          return json({ ok: true, announcement: a });
        }

        if (path === '/api/admin/code' && method === 'POST') {
          const body = await request.json().catch(() => ({}));
          const oldCode = String(body.old || '');
          const code = String(body.code || '');
          const ip = request.headers.get('cf-connecting-ip') || 'unknown';
          if ((await bumpRate(env, 'c:' + ip)) > 10) return json({ ok: false, error: 'محاولات كتير، استنى ربع ساعة' }, 429);
          if (!(await verifyCode(env, oldCode))) return json({ ok: false, error: 'الكود القديم غلط' }, 401);
          if (code.length < 6) return json({ ok: false, error: 'الكود الجديد لازم 6 خانات على الأقل' }, 400);
          if (code.length > 64) return json({ ok: false, error: 'الكود طويل أوي' }, 400);
          await saveCode(env, code);
          return json({ ok: true }, 200, { 'set-cookie': cookieFor(await newSession(env)) });
        }

        return json({ ok: false, error: 'مش معروف' }, 404);
      }

      if (path.startsWith('/img/') && method === 'GET') {
        const id = path.slice(5);
        const b64 = await env.OMDA.get('img:' + id);
        if (!b64) return new Response('not found', { status: 404 });
        return new Response(b64ToBytes(b64), {
          headers: { 'content-type': 'image/webp', 'cache-control': 'public, max-age=31536000, immutable' },
        });
      }
    } catch (e) {
      return json({ ok: false, error: 'خطأ في السيرفر: ' + (e && e.message ? e.message : e) }, 500);
    }

    return env.ASSETS.fetch(request);
  },
};
