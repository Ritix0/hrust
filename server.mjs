// Локальный сервер для «Хруст» с ежедневным автообновлением цен из Магнита и синхронизацией ПК/телефон
import http from 'http';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { runRefresh } from './scraper.mjs';
import { ensureRecipeIndex, getRecipesMeta, queryRecipesForWeb, getRecipeDetailById } from './recipe_search.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 3845;
const DB_PATH = path.join(__dirname, 'products-db.json');
const STATE_PATH = path.join(__dirname, 'state-db.json');

function getLocalNetworkUrls() {
  const ifaces = os.networkInterfaces();
  const out = [];
  for (const [name, list] of Object.entries(ifaces)) {
    for (const info of list || []) {
      if (info.family === 'IPv4' && !info.internal) {
        out.push({
          iface: name,
          address: info.address,
          url: `http://${info.address}:${PORT}/`
        });
      }
    }
  }
  return out;
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp'
};

let isRefreshing = false;
let lastError = null;

function readDbMeta() {
  const today = new Date().toISOString().slice(0, 10);
  if (!fs.existsSync(DB_PATH)) {
    return { updatedDate: null, updatedAt: null, count: 0, today, needsUpdate: true };
  }
  try {
    const db = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
    return {
      updatedDate: db.updatedDate || null,
      updatedAt: db.updatedAt || null,
      count: db.count || (db.products ? db.products.length : 0),
      today,
      needsUpdate: db.updatedDate !== today
    };
  } catch {
    return { updatedDate: null, updatedAt: null, count: 0, today, needsUpdate: true };
  }
}

async function triggerRefresh(force = false) {
  const meta = readDbMeta();
  if (!force && !meta.needsUpdate) {
    return { started: false, alreadyFresh: true, meta };
  }
  if (isRefreshing) {
    return { started: false, inProgress: true, meta };
  }
  isRefreshing = true;
  lastError = null;
  runRefresh()
    .catch((err) => {
      lastError = err.message || 'Ошибка обновления';
      console.error('[Автообновление] Ошибка:', err);
    })
    .finally(() => {
      isRefreshing = false;
    });
  return { started: true, meta };
}

const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || '/').split('?')[0];

  if (urlPath === '/api/status' && req.method === 'GET') {
    const meta = readDbMeta();
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ ...meta, isRefreshing, lastError }));
    return;
  }

  if (urlPath === '/api/network-info' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ port: PORT, urls: getLocalNetworkUrls() }));
    return;
  }

  // Синхронизация состояния (чеки, «Уже есть дома», отметки «Куплено») между ПК и телефоном
  if (urlPath === '/api/state' && req.method === 'GET') {
    if (!fs.existsSync(STATE_PATH)) {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ exists: false }));
      return;
    }
    try {
      const raw = fs.readFileSync(STATE_PATH, 'utf8');
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(raw);
    } catch {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ exists: false }));
    }
    return;
  }

  if (urlPath === '/api/state' && req.method === 'POST') {
    const chunks = [];
    for await (const ch of req) chunks.push(ch);
    try {
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
      if (!body || !body.state || typeof body.state !== 'object') {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: 'Некорректное состояние' }));
        return;
      }
      const nextRev = Number(body.rev) || Date.now();
      let prevRev = 0;
      if (fs.existsSync(STATE_PATH)) {
        try {
          const prev = JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'));
          prevRev = Number(prev?.rev) || 0;
        } catch {}
      }
      // Защита от перезаписи более новым изменением с другого устройства
      if (!body.force && prevRev > nextRev && body.state) {
        const currentRaw = fs.readFileSync(STATE_PATH, 'utf8');
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ ok: false, stale: true, current: JSON.parse(currentRaw) }));
        return;
      }
      const payload = {
        exists: true,
        rev: Math.max(nextRev, Date.now()),
        updatedAt: new Date().toISOString(),
        state: body.state
      };
      fs.writeFileSync(STATE_PATH, JSON.stringify(payload), 'utf8');
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ ok: true, rev: payload.rev, updatedAt: payload.updatedAt }));
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: err.message }));
    }
    return;
  }

  if (urlPath === '/api/products' && req.method === 'GET') {
    if (fs.existsSync(DB_PATH)) {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      fs.createReadStream(DB_PATH).pipe(res);
    } else {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ products: [] }));
    }
    return;
  }

  if (urlPath === '/api/refresh' && req.method === 'POST') {
    const force = (req.url || '').includes('force=1');
    const result = await triggerRefresh(force);
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(result));
    return;
  }

  // Метаданные категорий и подкатегорий рецептов
  if (urlPath === '/api/recipes/meta' && req.method === 'GET') {
    const meta = getRecipesMeta();
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(meta));
    return;
  }

  // Поиск и фильтрация рецептов (поддерживает GET и POST с массивом basketTerms)
  if (urlPath === '/api/recipes' && (req.method === 'GET' || req.method === 'POST')) {
    const u = new URL(req.url || '/api/recipes', `http://127.0.0.1:${PORT}`);
    const params = Object.fromEntries(u.searchParams.entries());
    if (req.method === 'POST') {
      const chunks = [];
      for await (const ch of req) chunks.push(ch);
      try {
        Object.assign(params, JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch {}
    }
    const result = queryRecipesForWeb(params);
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(result));
    return;
  }

  // Полный рецепт со всеми шагами и картинками шагов
  if (urlPath.startsWith('/api/recipes/') && req.method === 'GET') {
    const idStr = urlPath.slice('/api/recipes/'.length);
    const detail = getRecipeDetailById(idStr);
    if (!detail) {
      res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'Рецепт не найден' }));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(detail));
    return;
  }

  // Проксирование фото рецептов с img.povar.ru по HTTP (обходит таймаут 443 порта и автоапгрейд HTTPS в Edge)
  if (urlPath === '/api/recipe-img' && req.method === 'GET') {
    const u = new URL(req.url || '/api/recipe-img', `http://127.0.0.1:${PORT}`);
    const targetRaw = u.searchParams.get('u') || '';
    if (!/^https?:\/\/img\.povar\.ru\//i.test(targetRaw)) {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Invalid image host');
      return;
    }
    const targetHttp = targetRaw.replace(/^https:\/\//i, 'http://');
    const upstreamReq = http.get(
      targetHttp,
      {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          Referer: 'https://povar.ru/'
        }
      },
      (upstreamRes) => {
        if (upstreamRes.statusCode !== 200) {
          if (!res.headersSent) res.writeHead(upstreamRes.statusCode || 502);
          upstreamRes.resume();
          if (!res.writableEnded) res.end();
          return;
        }
        if (!res.headersSent) {
          res.writeHead(200, {
            'Content-Type': upstreamRes.headers['content-type'] || 'image/jpeg',
            'Cache-Control': 'public, max-age=86400'
          });
        }
        upstreamRes.pipe(res);
      }
    );
    upstreamReq.setTimeout(8000, () => upstreamReq.destroy());
    req.on('close', () => {
      if (!res.writableEnded) upstreamReq.destroy();
    });
    upstreamReq.on('error', () => {
      if (!res.headersSent) {
        res.writeHead(502);
      }
      if (!res.writableEnded) res.end();
    });
    return;
  }

  // Раздача статических файлов проекта
  const safeRel = path.normalize(urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, ''));
  const filePath = path.join(__dirname, safeRel);
  if (!filePath.startsWith(__dirname) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[Хруст] Локальный сервер запущен: http://127.0.0.1:${PORT}/`);
  const netUrls = getLocalNetworkUrls();
  if (netUrls.length > 0) {
    console.log(`[Хруст] Для входа с телефона в домашнем Wi-Fi: ${netUrls.map((u) => u.url).join(', ')}`);
  }
  setTimeout(() => {
    try {
      const idx = ensureRecipeIndex();
      console.log(`[Хруст] База рецептов проиндексирована: ${idx.meta.total} рецептов.`);
    } catch (err) {
      console.error('[Хруст] Не удалось проиндексировать рецепты:', err.message);
    }
  }, 50);
  const meta = readDbMeta();
  if (meta.needsUpdate) {
    console.log(`[Хруст] Цены за ${meta.updatedDate || 'нет даты'} устарели, запускаю ежедневное обновление...`);
    triggerRefresh(false);
  } else {
    console.log(`[Хруст] Цены актуальны на ${meta.today} (${meta.count} товаров).`);
  }
});
