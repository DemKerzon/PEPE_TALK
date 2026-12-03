// PEPE_TALK server: раздаёт сайт и хранит пользователей и сообщения. Без зависимостей.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const F = path.join(process.env.DATA_DIR || __dirname, 'data.json');
let D = { users: {}, tokens: {}, msgs: {} };
try { D = JSON.parse(fs.readFileSync(F)); } catch (e) {}
let dirty = false;
setInterval(() => { if (dirty) { fs.writeFileSync(F, JSON.stringify(D)); dirty = false; } }, 2000);

const hash = (p, s) => crypto.scryptSync(p, s, 32).toString('hex');
const send = (r, c, o) => { r.writeHead(c, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(o)); };

http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x'), R = u.pathname;
  if (!R.startsWith('/api/')) {
    r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return r.end(fs.readFileSync(path.join(__dirname, 'index.html')));
  }
  let b = '';
  q.on('data', c => { b += c; if (b.length > 5000) q.destroy(); });
  q.on('end', () => {
    let j = {}; try { j = JSON.parse(b || '{}'); } catch (e) {}
    const me = D.tokens[(q.headers.authorization || '').slice(7)];

    if (R === '/api/register' || R === '/api/login') {
      const l = String(j.l || '').toLowerCase(), p = String(j.p || '');
      if (!/^[a-zа-яё0-9_-]{3,20}$/.test(l) || p.length < 4 || p.length > 100)
        return send(r, 400, { e: 'Логин: 3–20 символов, пароль: минимум 4' });
      let x = D.users[l];
      if (R === '/api/register') {
        if (x || l === 'general') return send(r, 409, { e: 'Этот логин уже занят' });
        const s = crypto.randomBytes(8).toString('hex');
        D.users[l] = { s, h: hash(p, s), t: Date.now() };
      } else if (!x || x.h !== hash(p, x.s)) return send(r, 401, { e: 'Неверный логин или пароль' });
      const t = crypto.randomBytes(24).toString('hex');
      D.tokens[t] = l; dirty = true;
      return send(r, 200, { t, l });
    }

    if (!me) return send(r, 401, { e: 'auth' });
    const ck = c => c === 'general' ? c : (D.users[c] ? 'dm~' + [me, c].sort().join('~') : null);

    if (R === '/api/users') return send(r, 200, Object.keys(D.users).filter(x => x !== me).sort());
    if (R === '/api/msgs') {
      const k = ck(u.searchParams.get('c'));
      return send(r, 200, k ? (D.msgs[k] || []).slice(-100) : []);
    }
    if (R === '/api/send') {
      const k = ck(j.c), t = String(j.t || '').trim().slice(0, 1000);
      if (!k || !t) return send(r, 400, { e: 'bad' });
      (D.msgs[k] = D.msgs[k] || []).push({ u: me, t, ts: Date.now() });
      if (D.msgs[k].length > 2000) D.msgs[k].shift();
      dirty = true;
      return send(r, 200, { ok: 1 });
    }
    send(r, 404, {});
  });
}).listen(process.env.PORT || 3000, () => console.log('PEPE_TALK запущен на порту ' + (process.env.PORT || 3000)));
