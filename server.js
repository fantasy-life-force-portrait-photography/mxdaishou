'use strict';
/**
 * 游戏账号交易租赁平台 — 独立部署版
 * 零外部依赖：只需要 Node.js >= 16，`node server.js` 即可运行。
 * 数据保存在 data/db.json（可用 DATA_DIR 环境变量改目录），请定期备份。
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { URL } = require('url');

const PORT = parseInt(process.env.PORT || '3000', 10);
const HOST = process.env.HOST || '0.0.0.0';
const SESSION_SECRET = process.env.SESSION_SECRET || 'change-me-in-production';
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const PUBLIC_DIR = path.join(__dirname, 'public');
const SESSION_DAYS = 30;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';

if (SESSION_SECRET === 'change-me-in-production') {
  console.warn('[警告] 未设置 SESSION_SECRET 环境变量，正式上线前请在 .env 中设置一串随机字符。');
}

/* ---------------- 数据层（JSON 文件，原子写入） ---------------- */
let db = null;
function emptyDb() {
  return { users: [], sessions: [], listings: [], favorites: [], bargains: [], orders: [], messages: [], services: [], seq: {} };
}
function nextId(kind) {
  db.seq[kind] = (db.seq[kind] || 0) + 1;
  return db.seq[kind];
}
let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const tmp = DB_FILE + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(db));
      fs.renameSync(tmp, DB_FILE);
    } catch (e) { console.error('保存数据失败', e); }
  }, 30);
}
function load() {
  try {
    db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    for (const k of Object.keys(emptyDb())) if (!(k in db)) db[k] = emptyDb()[k];
  } catch (_) {
    db = emptyDb();
    seed();
    save();
  }
}

/* ---------------- 预置示例商品 ---------------- */
const GAMES = ['三角洲行动', '王者荣耀', '和平精英', '无畏契约', '无畏契约手游', '金铲铲之战', '穿越火线', '光遇', '暗区突围', '超自然行动组'];
const SERVERS = {
  '三角洲行动': ['weGame QQ', 'weGame 微信', 'Steam'],
  '王者荣耀': ['安卓 QQ', '安卓 微信', '苹果 QQ', '苹果 微信'],
  '和平精英': ['安卓 QQ', '安卓 微信', '苹果 QQ'],
  '无畏契约': ['国服 QQ', '国服 微信'],
  '无畏契约手游': ['安卓 QQ', '苹果 微信'],
  '金铲铲之战': ['安卓 微信', '苹果 QQ'],
  '穿越火线': ['QQ 一区', 'QQ 二区', '微信区'],
  '光遇': ['安卓 官服', '苹果 官服', '渠道服'],
  '暗区突围': ['安卓 QQ', '苹果 微信'],
  '超自然行动组': ['安卓 微信', '苹果 QQ'],
};
function seed() {
  const now = Date.now();
  const mk = (o) => {
    const id = nextId('listing');
    db.listings.push(Object.assign({
      id, sellerId: 0, sellerName: ['星尘电竞', '阿泽小铺', '老K代售', '柚子游戏', '北岛电竞'][id % 5],
      tags: ['找回包赔', '官方验号'], wants: 40 + ((id * 37) % 420), views: 300 + ((id * 131) % 5200),
      favCount: (id * 7) % 90, sales: (id * 13) % 800, deposit: 0, zone: '', desc: '账号资料齐全，可配合换绑，支持中介担保交易，下单前可先咨询卖家确认细节。',
      created: now - id * 3600 * 1000 * 5,
    }, o));
  };
  // 三角洲行动（重点品类，多放几个）
  mk({ category: 'account', game: '三角洲行动', server: 'weGame QQ', price: 288, title: '【总资产286M，哈夫币42,180K，典藏枪皮:2，近战:1，干员红皮:0，行动等级:60】', params: { '总资产': '286M', '哈夫币': '42,180K', '典藏枪皮': '2', '近战武器': '1', '干员红皮': '0', '行动等级': '60' } });
  mk({ category: 'account', game: '三角洲行动', server: 'weGame 微信', price: 2026, title: '【总资产1,169M，哈夫币1,010,434K，典藏枪皮:0，近战:2，干员红皮:0，行动等级:60】', params: { '总资产': '1,169M', '哈夫币': '1,010,434K', '典藏枪皮': '0', '近战武器': '2', '干员红皮': '0', '行动等级': '60' } });
  mk({ category: 'account', game: '三角洲行动', server: 'weGame QQ', price: 1450, title: '【总资产720M，哈夫币388,000K，典藏枪皮:5，近战:3，干员红皮:1，行动等级:60】刀皮齐全', params: { '总资产': '720M', '哈夫币': '388,000K', '典藏枪皮': '5', '近战武器': '3', '干员红皮': '1', '行动等级': '60' } });
  mk({ category: 'account', game: '三角洲行动', server: 'Steam', price: 7800, title: '【总资产2,400M，哈夫币2,100,000K，典藏枪皮:12，近战:6，干员红皮:4，行动等级:60】全红皮典藏号', params: { '总资产': '2,400M', '哈夫币': '2,100,000K', '典藏枪皮': '12', '近战武器': '6', '干员红皮': '4', '行动等级': '60' } });
  mk({ category: 'rent', game: '三角洲行动', server: 'weGame QQ', price: 10, deposit: 100, zone: '特价', title: '三角洲行动租号 行动等级60 哈夫币充足 可打烽火地带', params: { '行动等级': '60', '哈夫币': '85,000K', '可玩模式': '烽火地带/全面战场' } });
  mk({ category: 'rent', game: '三角洲行动', server: 'weGame 微信', price: 35, deposit: 500, zone: '大额', title: '三角洲行动大额账号出租 总资产900M 典藏枪皮8把', params: { '总资产': '900M', '典藏枪皮': '8', '行动等级': '60' } });
  mk({ category: 'rent', game: '三角洲行动', server: 'weGame QQ', price: 68, deposit: 1000, zone: '极品', title: '三角洲行动极品号出租 全干员红皮 刀皮捆绑包齐全', params: { '干员红皮': '全部', '近战武器': '6', '行动等级': '60' } });
  mk({ category: 'boost', game: '三角洲行动', server: 'weGame QQ', price: 199, title: '三角洲行动代练 烽火地带上分/任务全包 33任务可接', params: { '服务内容': '上分/任务/摸金', '交付时间': '协商' } });
  mk({ category: 'item', game: '三角洲行动', server: 'weGame QQ', price: 499, title: '三角洲行动 刀皮捆绑包 精选近战皮肤合集', params: { '道具类型': '近战皮肤', '交付方式': '账号内发放' } });
  mk({ category: 'item', game: '三角洲行动', server: 'weGame 微信', price: 0.5, title: '三角洲行动 AWM子弹回收/出售 5毛一发 量大可谈', params: { '道具类型': '弹药', '单价': '0.5元/发' } });

  const others = [
    ['王者荣耀', 'account', 899, '王者荣耀 V10全皮肤号 典藏12 水晶3 段位荣耀王者', { '贵族等级': 'V10', '皮肤数': '全皮肤', '典藏皮肤': '12', '段位': '荣耀王者' }],
    ['王者荣耀', 'account', 259, '王者荣耀 V8号 传说皮肤40+ 段位最强王者', { '贵族等级': 'V8', '传说皮肤': '40+', '段位': '最强王者' }],
    ['王者荣耀', 'rent', 8, '王者荣耀租号 V10全皮肤 排位/匹配可用', { '贵族等级': 'V10', '皮肤数': '全皮肤' }],
    ['王者荣耀', 'boost', 129, '王者荣耀代练 星耀到王者 包星包段位', { '服务内容': '排位上分', '交付时间': '1-3天' }],
    ['王者荣耀', 'item', 68, '王者荣耀 传说皮肤自选礼包 限时折扣', { '道具类型': '皮肤礼包' }],
    ['和平精英', 'account', 1680, '和平精英 粉装号 玛莎拉蒂载具 淘汰播报齐全', { '粉装': '多套', '载具皮肤': '玛莎拉蒂', '段位': '王牌' }],
    ['和平精英', 'rent', 6, '和平精英租号 粉装+载具皮肤 畅玩版', { '粉装': '有', '载具皮肤': '有' }],
    ['和平精英', 'boost', 99, '和平精英代练 王牌/战神上分 快速交付', { '服务内容': '段位上分' }],
    ['和平精英', 'item', 45, '和平精英 军需币/点券折扣充值', { '道具类型': '点券' }],
    ['无畏契约', 'account', 1180, '无畏契约 全英雄 冠军套装 段位超凡入圣', { '英雄': '全英雄', '皮肤': '冠军套装', '段位': '超凡入圣' }],
    ['无畏契约', 'rent', 12, '无畏契约租号 全皮肤枪械 竞技可用', { '皮肤': '全枪械皮肤' }],
    ['无畏契约', 'boost', 159, '无畏契约代练 定级/上分 陪练可选', { '服务内容': '竞技上分' }],
    ['无畏契约手游', 'account', 520, '无畏契约手游 全英雄 限定皮肤多', { '英雄': '全英雄', '限定皮肤': '多款' }],
    ['无畏契约手游', 'rent', 5, '无畏契约手游租号 皮肤齐全', { '皮肤': '齐全' }],
    ['金铲铲之战', 'account', 380, '金铲铲之战 小小英雄全图鉴 棋盘多', { '小小英雄': '全图鉴', '棋盘': '多款' }],
    ['金铲铲之战', 'boost', 79, '金铲铲之战代练 大师/宗师上分', { '服务内容': '排位上分' }],
    ['穿越火线', 'account', 660, '穿越火线 英雄武器多 王者之影 段位枪王', { '英雄武器': '多把', '段位': '枪王' }],
    ['穿越火线', 'item', 88, '穿越火线 CF点折扣充值 秒到账', { '道具类型': 'CF点' }],
    ['光遇', 'account', 430, '光遇 全图鉴毕业号 复刻齐全 白鸟斗篷', { '进度': '全图鉴', '斗篷': '白鸟' }],
    ['光遇', 'boost', 59, '光遇代跑 每日任务/蜡烛/心火', { '服务内容': '代跑任务' }],
    ['暗区突围', 'account', 540, '暗区突围 仓库价值高 柯恩币充足', { '仓库价值': '高', '柯恩币': '充足' }],
    ['暗区突围', 'rent', 9, '暗区突围租号 装备齐全 直接下图', { '装备': '齐全' }],
    ['超自然行动组', 'account', 310, '超自然行动组 皮肤齐全 段位高', { '皮肤': '齐全' }],
    ['超自然行动组', 'boost', 69, '超自然行动组代练 上分/任务', { '服务内容': '上分任务' }],
  ];
  for (const [game, category, price, title, params] of others) {
    mk({
      category, game, price, title, params,
      server: SERVERS[game][0],
      deposit: category === 'rent' ? Math.max(50, price * 10) : 0,
      zone: category === 'rent' ? (price >= 10 ? '大额' : '特价') : '',
    });
  }
}

/* ---------------- 工具 ---------------- */
function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}
function verifyPassword(password, salt, expected) {
  const actual = Buffer.from(hashPassword(password, salt), 'hex');
  const exp = Buffer.from(expected, 'hex');
  return actual.length === exp.length && crypto.timingSafeEqual(actual, exp);
}
function sessionHash(token) {
  return crypto.createHmac('sha256', SESSION_SECRET).update(token).digest('hex');
}
function parseCookies(req) {
  const out = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
function currentUser(req) {
  const token = parseCookies(req).sid;
  if (!token) return null;
  const s = db.sessions.find(x => x.hash === sessionHash(token) && x.expires > Date.now());
  if (!s) return null;
  return db.users.find(u => u.id === s.userId) || null;
}
function publicUser(u) {
  return { id: u.id, username: u.username, phoneMasked: u.phone.replace(/(\d{3})\d{4}(\d{4})/, '$1****$2'), balance: u.balance, created: u.created, role: u.role || 'user' };
}

/* ---------------- 管理员账号 ----------------
 * 只有设置了 ADMIN_PASSWORD 环境变量才会开通/同步管理员，避免公开代码里有默认弱口令。
 * admin 已存在时每次启动把密码同步为环境变量的值：忘了密码改环境变量重启即可重置。
 * 因此管理员改密码请改环境变量，不要只在站内改（重启会被环境变量覆盖）。 */
function ensureAdmin() {
  if (!ADMIN_PASSWORD) {
    console.warn('[提示] 未设置 ADMIN_PASSWORD 环境变量，管理员账号未开通。设置 ADMIN_PASSWORD=你的管理员密码 后重启即可开通 admin 账号。');
    return;
  }
  let admin = db.users.find(u => u.username === 'admin');
  const salt = crypto.randomBytes(16).toString('hex');
  if (!admin) {
    admin = { id: nextId('user'), username: 'admin', phone: '10000000000', salt, hash: hashPassword(ADMIN_PASSWORD, salt), balance: 0, created: Date.now(), role: 'admin' };
    db.users.push(admin);
    console.log('[管理员] admin 账号已开通，用用户名 admin + ADMIN_PASSWORD 的值登录。');
  } else {
    admin.role = 'admin';
    admin.salt = salt;
    admin.hash = hashPassword(ADMIN_PASSWORD, salt);
    console.log('[管理员] admin 密码已同步为 ADMIN_PASSWORD 环境变量的值。');
  }
  save();
}
function sendJson(res, code, obj, headers) {
  const body = JSON.stringify(obj);
  res.writeHead(code, Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, headers || {}));
  res.end(body);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > 1024 * 1024) { reject(new Error('请求过大')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => {
      try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); }
      catch (_) { reject(new Error('数据格式错误')); }
    });
    req.on('error', reject);
  });
}
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max || 200) : '');
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : NaN; };

function listingView(l, user) {
  const fav = user ? db.favorites.some(f => f.userId === user.id && f.listingId === l.id) : false;
  return Object.assign({}, l, { favorited: fav });
}

/* ---------------- API ---------------- */
async function api(req, res, url) {
  const p = url.pathname;
  const method = req.method;
  const user = currentUser(req);
  const needLogin = () => { sendJson(res, 401, { error: '请先登录' }); return true; };

  if (p === '/api/me' && method === 'GET') return sendJson(res, 200, { user: user ? publicUser(user) : null, games: GAMES, servers: SERVERS });

  if (p === '/api/register' && method === 'POST') {
    const b = await readBody(req);
    const username = str(b.username, 30), phone = str(b.phone, 20), password = String(b.password || ''), confirm = String(b.confirm || '');
    if (!/^[\w\u4e00-\u9fa5]{2,20}$/.test(username)) return sendJson(res, 400, { error: '用户名需为2-20位中文、字母、数字或下划线' });
    if (!/^1[3-9]\d{9}$/.test(phone)) return sendJson(res, 400, { error: '请输入正确的11位手机号' });
    if (password.length < 6 || password.length > 64) return sendJson(res, 400, { error: '密码需为6-64位' });
    if (password !== confirm) return sendJson(res, 400, { error: '两次输入的密码不一致' });
    if (!b.agree) return sendJson(res, 400, { error: '请先勾选同意用户协议与隐私政策' });
    if (username.toLowerCase() === 'admin') return sendJson(res, 400, { error: '该用户名已被注册' });
    if (db.users.some(u => u.username === username)) return sendJson(res, 400, { error: '该用户名已被注册' });
    if (db.users.some(u => u.phone === phone)) return sendJson(res, 400, { error: '该手机号已被注册' });
    const salt = crypto.randomBytes(16).toString('hex');
    const u = { id: nextId('user'), username, phone, salt, hash: hashPassword(password, salt), balance: 0, created: Date.now(), role: 'user' };
    db.users.push(u);
    db.messages.push({ id: nextId('message'), userId: u.id, peer: '系统消息', listingId: 0, from: 'system', text: '欢迎来到平台！交易请优先使用中介担保，谨防私下转账诈骗。', created: Date.now() });
    return startSession(req, res, u);
  }

  if (p === '/api/login' && method === 'POST') {
    const b = await readBody(req);
    const account = str(b.account, 40), password = String(b.password || '');
    const u = db.users.find(x => x.username === account || x.phone === account);
    if (!u || !verifyPassword(password, u.salt, u.hash)) return sendJson(res, 400, { error: '账号或密码不正确' });
    return startSession(req, res, u);
  }

  if (p === '/api/logout' && method === 'POST') {
    const token = parseCookies(req).sid;
    if (token) db.sessions = db.sessions.filter(s => s.hash !== sessionHash(token));
    save();
    return sendJson(res, 200, { ok: true }, { 'Set-Cookie': 'sid=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0' });
  }

  if (p === '/api/change-password' && method === 'POST') {
    if (!user) return needLogin();
    const b = await readBody(req);
    if (!verifyPassword(String(b.oldPassword || ''), user.salt, user.hash)) return sendJson(res, 400, { error: '原密码不正确' });
    const np = String(b.newPassword || '');
    if (np.length < 6 || np.length > 64) return sendJson(res, 400, { error: '新密码需为6-64位' });
    user.salt = crypto.randomBytes(16).toString('hex');
    user.hash = hashPassword(np, user.salt);
    save();
    return sendJson(res, 200, { ok: true });
  }

  if (p === '/api/listings' && method === 'GET') {
    const q = url.searchParams;
    let list = db.listings.slice();
    const category = q.get('category'), game = q.get('game'), kw = (q.get('q') || '').trim(), zone = q.get('zone');
    const qnum = (v) => (v == null || v === '' ? NaN : Number(v));
    const min = qnum(q.get('min')), max = qnum(q.get('max')), sort = q.get('sort') || 'default';
    if (category) list = list.filter(l => l.category === category);
    if (game && game !== '全部游戏') list = list.filter(l => l.game === game);
    if (zone) list = list.filter(l => l.zone === zone);
    if (kw) list = list.filter(l => (l.title + l.game + l.server).includes(kw));
    if (!Number.isNaN(min)) list = list.filter(l => l.price >= min);
    if (!Number.isNaN(max)) list = list.filter(l => l.price <= max);
    if (sort === 'price-asc') list.sort((a, b) => a.price - b.price);
    else if (sort === 'price-desc') list.sort((a, b) => b.price - a.price);
    else if (sort === 'hot') list.sort((a, b) => b.wants - a.wants);
    else list.sort((a, b) => b.created - a.created);
    return sendJson(res, 200, { listings: list.map(l => listingView(l, user)) });
  }

  const detailMatch = p.match(/^\/api\/listings\/(\d+)$/);
  if (detailMatch && method === 'GET') {
    const l = db.listings.find(x => x.id === Number(detailMatch[1]));
    if (!l) return sendJson(res, 404, { error: '商品不存在' });
    l.views += 1; save();
    return sendJson(res, 200, { listing: listingView(l, user) });
  }

  if (p === '/api/listings' && method === 'POST') {
    if (!user) return needLogin();
    const b = await readBody(req);
    const category = str(b.category, 20), game = str(b.game, 30), title = str(b.title, 120), server = str(b.server, 40);
    const price = num(b.price), deposit = num(b.deposit) || 0;
    if (!['account', 'rent', 'boost', 'item'].includes(category)) return sendJson(res, 400, { error: '请选择发布类型' });
    if (!GAMES.includes(game)) return sendJson(res, 400, { error: '请选择游戏' });
    if (title.length < 4) return sendJson(res, 400, { error: '标题至少4个字' });
    if (!server) return sendJson(res, 400, { error: '请选择区服' });
    if (Number.isNaN(price) || price < 0 || price > 10000000) return sendJson(res, 400, { error: '请输入正确的价格' });
    const l = {
      id: nextId('listing'), sellerId: user.id, sellerName: user.username, category, game, title, server,
      price, deposit: category === 'rent' ? deposit : 0, zone: category === 'rent' ? (price >= 30 ? '极品' : price >= 12 ? '大额' : '特价') : '',
      tags: ['找回包赔', '官方验号'], wants: 0, views: 0, favCount: 0, sales: 0,
      desc: str(b.desc, 500) || '卖家暂未填写详细描述，可咨询卖家了解。',
      params: { '游戏': game, '区服': server, '类型': { account: '卖账号', rent: '出租账号', boost: '代练服务', item: '道具装备' }[category] },
      created: Date.now(),
    };
    db.listings.unshift(l); save();
    return sendJson(res, 200, { listing: listingView(l, user) });
  }

  const favMatch = p.match(/^\/api\/favorites\/(\d+)$/);
  if (favMatch && method === 'POST') {
    if (!user) return needLogin();
    const id = Number(favMatch[1]);
    const l = db.listings.find(x => x.id === id);
    if (!l) return sendJson(res, 404, { error: '商品不存在' });
    const i = db.favorites.findIndex(f => f.userId === user.id && f.listingId === id);
    let favorited;
    if (i >= 0) { db.favorites.splice(i, 1); l.favCount = Math.max(0, l.favCount - 1); favorited = false; }
    else { db.favorites.push({ userId: user.id, listingId: id, created: Date.now() }); l.favCount += 1; favorited = true; }
    save();
    return sendJson(res, 200, { favorited, favCount: l.favCount });
  }

  if (p === '/api/bargains' && method === 'POST') {
    if (!user) return needLogin();
    const b = await readBody(req);
    const l = db.listings.find(x => x.id === Number(b.listingId));
    const price = num(b.price);
    if (!l) return sendJson(res, 404, { error: '商品不存在' });
    if (Number.isNaN(price) || price <= 0) return sendJson(res, 400, { error: '请输入正确的出价' });
    const bargain = { id: nextId('bargain'), userId: user.id, listingId: l.id, title: l.title, game: l.game, listPrice: l.price, price, status: '待卖家确认', created: Date.now() };
    db.bargains.unshift(bargain); save();
    return sendJson(res, 200, { bargain });
  }

  if (p === '/api/orders' && method === 'POST') {
    if (!user) return needLogin();
    const b = await readBody(req);
    const l = db.listings.find(x => x.id === Number(b.listingId));
    if (!l) return sendJson(res, 404, { error: '商品不存在' });
    if (l.sellerId === user.id) return sendJson(res, 400, { error: '不能购买自己发布的商品' });
    const order = { id: nextId('order'), userId: user.id, listingId: l.id, title: l.title, game: l.game, price: l.price, deposit: l.deposit || 0, status: '待付款（站内订单，未接真实支付）', created: Date.now() };
    db.orders.unshift(order); l.wants += 1; save();
    return sendJson(res, 200, { order });
  }

  if (p === '/api/messages' && method === 'GET') {
    if (!user) return needLogin();
    return sendJson(res, 200, { messages: db.messages.filter(m => m.userId === user.id).sort((a, b) => a.created - b.created) });
  }
  if (p === '/api/messages' && method === 'POST') {
    if (!user) return needLogin();
    const b = await readBody(req);
    const text = str(b.text, 500);
    if (!text) return sendJson(res, 400, { error: '消息不能为空' });
    const l = db.listings.find(x => x.id === Number(b.listingId));
    const peer = l ? l.sellerName : str(b.peer, 40) || '客服';
    const msg = { id: nextId('message'), userId: user.id, peer, listingId: l ? l.id : 0, from: 'user', text, created: Date.now() };
    db.messages.push(msg);
    const reply = { id: nextId('message'), userId: user.id, peer, listingId: l ? l.id : 0, from: 'seller', text: '您好，商品还在的。支持中介担保交易，有什么想了解的可以直接问我。', created: Date.now() + 1 };
    db.messages.push(reply);
    save();
    return sendJson(res, 200, { messages: [msg, reply] });
  }

  if (p === '/api/services' && method === 'POST') {
    if (!user) return needLogin();
    const b = await readBody(req);
    const type = str(b.type, 30);
    const allowed = ['中介担保', '极速回收', '租币出币', '账号估值', '分期月付', '查询黑号', '陪玩护航', '折扣充值', '客服咨询'];
    if (!allowed.includes(type)) return sendJson(res, 400, { error: '服务类型不正确' });
    const fields = {};
    for (const [k, v] of Object.entries(b.fields || {})) fields[str(k, 30)] = str(String(v), 300);
    const s = { id: nextId('service'), userId: user.id, type, game: GAMES.includes(b.game) ? b.game : '', fields, status: '已提交，等待处理', created: Date.now() };
    db.services.unshift(s); save();
    return sendJson(res, 200, { service: s });
  }

  if (p.startsWith('/api/my/') && method === 'GET') {
    if (!user) return needLogin();
    const kind = p.slice('/api/my/'.length);
    if (kind === 'orders') return sendJson(res, 200, { items: db.orders.filter(o => o.userId === user.id) });
    if (kind === 'bargains') return sendJson(res, 200, { items: db.bargains.filter(o => o.userId === user.id) });
    if (kind === 'services') return sendJson(res, 200, { items: db.services.filter(o => o.userId === user.id && o.type !== '中介担保') });
    if (kind === 'guarantees') return sendJson(res, 200, { items: db.services.filter(o => o.userId === user.id && o.type === '中介担保') });
    if (kind === 'listings') return sendJson(res, 200, { items: db.listings.filter(l => l.sellerId === user.id).map(l => listingView(l, user)) });
    if (kind === 'favorites') {
      const ids = db.favorites.filter(f => f.userId === user.id).map(f => f.listingId);
      return sendJson(res, 200, { items: db.listings.filter(l => ids.includes(l.id)).map(l => listingView(l, user)) });
    }
    if (kind === 'summary') return sendJson(res, 200, {
      orders: db.orders.filter(o => o.userId === user.id).length,
      favorites: db.favorites.filter(f => f.userId === user.id).length,
      listings: db.listings.filter(l => l.sellerId === user.id).length,
      guarantees: db.services.filter(o => o.userId === user.id && o.type === '中介担保').length,
      bargains: db.bargains.filter(o => o.userId === user.id).length,
      services: db.services.filter(o => o.userId === user.id && o.type !== '中介担保').length,
    });
  }

  /* ---------------- 管理员后台 API ---------------- */
  if (p.startsWith('/api/admin/')) {
    if (!user) return needLogin();
    if ((user.role || 'user') !== 'admin') return sendJson(res, 403, { error: '无管理员权限' });
    const usernameOf = (id) => { const u = db.users.find(x => x.id === id); return u ? u.username : '（已删除用户）'; };
    const validMoney = (v) => {
      if (typeof v !== 'number' && typeof v !== 'string') return NaN;
      if (typeof v === 'string' && v.trim() === '') return NaN;
      const n = Number(v);
      if (!Number.isFinite(n) || n < 0 || n > 100000000) return NaN;
      return Math.round(n * 100) / 100;
    };

    if (p === '/api/admin/overview' && method === 'GET') {
      return sendJson(res, 200, {
        userCount: db.users.length,
        listingCount: db.listings.length,
        orderCount: db.orders.length,
        orderTotal: Math.round(db.orders.reduce((s, o) => s + (o.price || 0), 0) * 100) / 100,
        balanceTotal: Math.round(db.users.reduce((s, u) => s + (u.balance || 0), 0) * 100) / 100,
        messageCount: db.messages.filter(m => m.from === 'user').length,
        serviceCount: db.services.length,
      });
    }

    if (p === '/api/admin/users' && method === 'GET') {
      return sendJson(res, 200, {
        users: db.users.slice().sort((a, b) => a.created - b.created).map(u => ({
          id: u.id, username: u.username, phone: u.phone, balance: u.balance, created: u.created, role: u.role || 'user',
          orderCount: db.orders.filter(o => o.userId === u.id).length,
          listingCount: db.listings.filter(l => l.sellerId === u.id).length,
        })),
      });
    }

    const balMatch = p.match(/^\/api\/admin\/users\/(\d+)\/balance$/);
    if (balMatch && method === 'POST') {
      const target = db.users.find(u => u.id === Number(balMatch[1]));
      if (!target) return sendJson(res, 404, { error: '用户不存在' });
      const b = await readBody(req);
      const balance = validMoney(b.balance);
      if (Number.isNaN(balance)) return sendJson(res, 400, { error: '余额需为大于等于0的数字' });
      target.balance = balance;
      save();
      return sendJson(res, 200, { user: { id: target.id, username: target.username, phone: target.phone, balance: target.balance, role: target.role || 'user' } });
    }

    if (p === '/api/admin/messages' && method === 'GET') {
      const messages = db.messages.slice().sort((a, b) => a.created - b.created).map(m => {
        const l = m.listingId ? db.listings.find(x => x.id === m.listingId) : null;
        return Object.assign({}, m, { username: usernameOf(m.userId), listingTitle: l ? l.title : '' });
      });
      return sendJson(res, 200, { messages });
    }

    if (p === '/api/admin/reply' && method === 'POST') {
      const b = await readBody(req);
      const target = db.users.find(u => u.id === Number(b.userId));
      if (!target) return sendJson(res, 404, { error: '用户不存在' });
      const text = str(b.text, 500);
      if (!text) return sendJson(res, 400, { error: '回复内容不能为空' });
      const peer = str(b.peer, 40) || '客服';
      const listingId = Number(b.listingId) || 0;
      const msg = { id: nextId('message'), userId: target.id, peer, listingId, from: 'seller', text, created: Date.now() };
      db.messages.push(msg);
      save();
      return sendJson(res, 200, { message: Object.assign({}, msg, { username: target.username }) });
    }

    if (p === '/api/admin/orders' && method === 'GET') {
      return sendJson(res, 200, { orders: db.orders.map(o => Object.assign({}, o, { username: usernameOf(o.userId) })) });
    }

    const orderMatch = p.match(/^\/api\/admin\/orders\/(\d+)$/);
    if (orderMatch && method === 'POST') {
      const order = db.orders.find(o => o.id === Number(orderMatch[1]));
      if (!order) return sendJson(res, 404, { error: '订单不存在' });
      const b = await readBody(req);
      let changed = false;
      if (b.price !== undefined) {
        const price = validMoney(b.price);
        if (Number.isNaN(price)) return sendJson(res, 400, { error: '订单金额需为大于等于0的数字' });
        order.price = price; changed = true;
      }
      if (b.status !== undefined) {
        const status = str(b.status, 60);
        if (!status) return sendJson(res, 400, { error: '订单状态不能为空' });
        order.status = status; changed = true;
      }
      if (!changed) return sendJson(res, 400, { error: '没有要修改的内容' });
      save();
      return sendJson(res, 200, { order: Object.assign({}, order, { username: usernameOf(order.userId) }) });
    }

    if (p === '/api/admin/listings' && method === 'GET') {
      return sendJson(res, 200, { listings: db.listings.map(l => listingView(l, user)) });
    }

    const listingMatch = p.match(/^\/api\/admin\/listings\/(\d+)$/);
    if (listingMatch && method === 'POST') {
      const listing = db.listings.find(l => l.id === Number(listingMatch[1]));
      if (!listing) return sendJson(res, 404, { error: '商品不存在' });
      const b = await readBody(req);
      const price = validMoney(b.price);
      if (Number.isNaN(price)) return sendJson(res, 400, { error: '商品价格需为大于等于0的数字' });
      listing.price = price;
      save();
      return sendJson(res, 200, { listing: listingView(listing, user) });
    }

    if (p === '/api/admin/services' && method === 'GET') {
      return sendJson(res, 200, { services: db.services.map(s => Object.assign({}, s, { username: usernameOf(s.userId) })) });
    }

    const serviceMatch = p.match(/^\/api\/admin\/services\/(\d+)$/);
    if (serviceMatch && method === 'POST') {
      const service = db.services.find(s => s.id === Number(serviceMatch[1]));
      if (!service) return sendJson(res, 404, { error: '服务申请不存在' });
      const b = await readBody(req);
      const status = str(b.status, 60);
      if (!status) return sendJson(res, 400, { error: '状态不能为空' });
      service.status = status;
      save();
      return sendJson(res, 200, { service: Object.assign({}, service, { username: usernameOf(service.userId) }) });
    }

    return sendJson(res, 404, { error: '接口不存在' });
  }

  return sendJson(res, 404, { error: '接口不存在' });
}

function startSession(req, res, u) {
  const token = crypto.randomBytes(32).toString('hex');
  db.sessions = db.sessions.filter(s => s.expires > Date.now());
  db.sessions.push({ hash: sessionHash(token), userId: u.id, expires: Date.now() + SESSION_DAYS * 86400 * 1000 });
  save();
  const secure = req.headers['x-forwarded-proto'] === 'https' || process.env.COOKIE_SECURE === '1';
  const cookie = `sid=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}` + (secure ? '; Secure' : '');
  return sendJson(res, 200, { user: publicUser(u) }, { 'Set-Cookie': cookie });
}

/* ---------------- 静态文件 ---------------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon' };
function serveStatic(req, res, url) {
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/') rel = '/index.html';
  const file = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!file.startsWith(PUBLIC_DIR)) { res.writeHead(403); return res.end('Forbidden'); }
  fs.readFile(file, (err, data) => {
    if (err) { // SPA 回退
      return fs.readFile(path.join(PUBLIC_DIR, 'index.html'), (e2, html) => {
        if (e2) { res.writeHead(404); return res.end('Not Found'); }
        res.writeHead(200, { 'Content-Type': MIME['.html'] }); res.end(html);
      });
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'public, max-age=3600' });
    res.end(data);
  });
}

load();
ensureAdmin();
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    return serveStatic(req, res, url);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) sendJson(res, 500, { error: e.message || '服务器错误' });
  }
});
server.listen(PORT, HOST, () => console.log(`平台已启动: http://${HOST}:${PORT}  数据目录: ${DATA_DIR}`));
