'use strict';
/* 游戏账号交易租赁平台 — 前端（原生 JS，无依赖） */
const $ = (s, el) => (el || document).querySelector(s);
const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => '¥' + (Number.isInteger(n) ? n.toLocaleString() : Number(n).toFixed(2));
const fmtDate = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

let ME = null, GAMES = [], SERVERS = {};
let route = { name: 'home' };
let pendingRoute = null; // 登录后返回

async function api(path, opts) {
  const res = await fetch(path, Object.assign({ headers: { 'Content-Type': 'application/json' } }, opts || {}));
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || '请求失败');
  return data;
}
const post = (path, body) => api(path, { method: 'POST', body: JSON.stringify(body || {}) });

let toastTimer;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}
function modal(html) {
  $('#modal').innerHTML = `<div class="modal-mask" id="mask"><div class="modal-sheet">${html}</div></div>`;
  $('#mask').addEventListener('click', e => { if (e.target.id === 'mask') closeModal(); });
}
function closeModal() { $('#modal').innerHTML = ''; }

/* ---------- 游戏原创图标（SVG 绘制） ---------- */
const GAME_STYLE = {
  '全部游戏': ['linear-gradient(135deg,#5b5bd6,#7b5cff)', '<rect x="6" y="6" width="9" height="9" rx="2.5" fill="#fff"/><rect x="19" y="6" width="9" height="9" rx="2.5" fill="#ffd66e"/><rect x="6" y="19" width="9" height="9" rx="2.5" fill="#6ee7c8"/><rect x="19" y="19" width="9" height="9" rx="2.5" fill="#ff9db1"/>'],
  '三角洲行动': ['linear-gradient(135deg,#17351f,#3f7a3a)', '<path d="M17 5 L30 27 L4 27 Z" fill="none" stroke="#c8f169" stroke-width="3.4" stroke-linejoin="round"/><path d="M17 15 L22.5 24 L11.5 24 Z" fill="#c8f169"/>'],
  '王者荣耀': ['linear-gradient(135deg,#7a1020,#c81e3a)', '<path d="M5 24 L8 11 L14 18 L17 8 L20 18 L26 11 L29 24 Z" fill="#ffd66e"/><rect x="6" y="25" width="22" height="3.4" rx="1.7" fill="#ffd66e"/>'],
  '和平精英': ['linear-gradient(135deg,#8a5a17,#d99a2b)', '<path d="M6 22 a11 10 0 0 1 22 0 Z" fill="#3c4a2e"/><rect x="4" y="21" width="26" height="4" rx="2" fill="#2c3622"/><rect x="13" y="13" width="8" height="5" rx="2" fill="#ffd66e"/>'],
  '无畏契约': ['linear-gradient(135deg,#101018,#3a0d16)', '<path d="M5 7 L14 7 L17 18 L20 7 L29 7 L19.5 28 L14.5 28 Z" fill="#ff4655"/>'],
  '无畏契约手游': ['linear-gradient(135deg,#1c1030,#5b2a86)', '<path d="M6 7 L14 7 L17 17 L20 7 L28 7 L19.5 27 L14.5 27 Z" fill="#c084fc"/><circle cx="26" cy="25" r="3" fill="#ffd66e"/>'],
  '金铲铲之战': ['linear-gradient(135deg,#8a6d1a,#e0b62e)', '<path d="M21 4 l4 4 -9 9 -4 -4 Z" fill="#fff3c4"/><path d="M12 15 c-5 1 -8 5 -8 9 0 4 3 6 6 6 4 0 8 -3 9 -8 l-3 -3 -4 -4 Z" fill="#ffd66e"/>'],
  '穿越火线': ['linear-gradient(135deg,#3a3a44,#14141c)', '<circle cx="17" cy="17" r="10" fill="none" stroke="#ffb020" stroke-width="3"/><circle cx="17" cy="17" r="2.6" fill="#ff5a3c"/><path d="M17 2v7M17 25v7M2 17h7M25 17h7" stroke="#ffb020" stroke-width="3" stroke-linecap="round"/>'],
  '光遇': ['linear-gradient(135deg,#2a4a7a,#7ab8e6)', '<circle cx="17" cy="11" r="4.5" fill="#fff7d6"/><path d="M17 17 c-6 3 -9 8 -10 13 4 -2 7 -2 10 0 3 -2 6 -2 10 0 -1 -5 -4 -10 -10 -13Z" fill="#ffffff"/>'],
  '暗区突围': ['linear-gradient(135deg,#22262e,#4a5568)', '<rect x="7" y="12" width="20" height="13" rx="3" fill="#9fb4c8"/><rect x="13" y="7" width="8" height="6" rx="2" fill="none" stroke="#9fb4c8" stroke-width="2.6"/><circle cx="17" cy="18.5" r="2.6" fill="#ffd66e"/>'],
  '超自然行动组': ['linear-gradient(135deg,#123a3a,#1f8a70)', '<circle cx="17" cy="17" r="11" fill="none" stroke="#6ee7c8" stroke-width="3"/><path d="M17 9 l2.2 5.8 L25 17 l-5.8 2.2 L17 25 l-2.2 -5.8 L9 17 l5.8 -2.2 Z" fill="#d9fff2"/>'],
};
function gameTile(game, cls) {
  const st = GAME_STYLE[game] || GAME_STYLE['全部游戏'];
  return `<span class="${cls || 'tile'}" style="background:${st[0]}"><svg viewBox="0 0 34 34" aria-hidden="true">${st[1]}</svg></span>`;
}
function thumbHtml(l) {
  const st = GAME_STYLE[l.game] || GAME_STYLE['全部游戏'];
  return `<div class="thumb" style="background:${st[0]}"><svg viewBox="0 0 34 34">${st[1]}</svg><span class="gname">${esc(l.game)}</span></div>`;
}
function gameIconBtn(game, on, onclick) {
  return `<button class="game-ic ${on ? 'on' : ''}" onclick="${onclick}">${gameTile(game)}<span>${esc(game)}</span></button>`;
}

/* ---------- 全局导航 ---------- */
const CAT_TABS = [['home', '主页'], ['account', '账号'], ['rent', '租号'], ['boost', '代练'], ['item', '道具装备']];
function topbar(active, kw) {
  return `<div class="topbar">
    <div class="tabs">${CAT_TABS.map(([k, label]) => `<button class="${active === k ? 'on' : ''}" onclick="go('${k}')">${label}</button>`).join('')}
    <button class="service-fab" title="客服" onclick="openService('客服咨询')">🎧</button></div>
    <div class="searchbar"><div class="box">🔍<input id="kw" placeholder="把问题交给我吧" value="${esc(kw || '')}" onkeydown="if(event.key==='Enter')doSearch()"></div>
    <button class="go" onclick="doSearch()">搜索</button></div></div>`;
}
function tabbar(active) {
  const items = [['home', '🏠', '首页'], ['market', '👥', '自由市场'], ['publish', '发', ''], ['messages', '💬', '消息'], ['mine', '👤', '我的']];
  $('#tabbar').innerHTML = items.map(([k, icon, label]) =>
    k === 'publish'
      ? `<button class="publish" onclick="go('publish')"><span class="ti">发</span></button>`
      : `<button class="${active === k ? 'on' : ''}" onclick="go('${k}')"><span class="ti">${icon}</span>${label}</button>`).join('');
  $('#tabbar').style.display = '';
}
function hideTabbar() { $('#tabbar').style.display = 'none'; }

function go(name, params) {
  route = Object.assign({ name }, params || {});
  window.scrollTo(0, 0);
  render();
}
function requireLogin(next) {
  if (ME) return true;
  pendingRoute = next || route;
  toast('请先登录');
  go('login');
  return false;
}
function doSearch() {
  const kw = $('#kw').value.trim();
  go('search', { kw });
}

/* ---------- 商品卡片 ---------- */
function cardHtml(l) {
  const price = l.category === 'rent'
    ? `<span class="price">${money(l.price)}<small>/天</small></span><span style="font-size:12px;color:var(--muted)">押金 ${money(l.deposit || 0)}</span>`
    : `<span class="price">${money(l.price)}</span>` + (l.category === 'boost' ? `<span style="font-size:12px;color:var(--muted)">已售 ${l.sales}</span>` : '');
  return `<button class="card" onclick="go('detail',{id:${l.id}})">
    ${thumbHtml(l)}
    <div class="body">
      <div class="tags">${(l.tags || []).map((t, i) => `<span class="tag ${i ? 'blue' : ''}">${esc(t)}</span>`).join('')}</div>
      <h3>${esc(l.title)}</h3>
      <div class="meta">${gameTile(l.game, 'mini-tile')}${esc(l.game)} · ${esc(l.server)}</div>
      <div class="price-row">${price}<span class="heat">${l.favCount}人收藏 · ${l.wants}人想要</span></div>
    </div></button>`;
}
async function fetchListings(params) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params || {})) if (v !== '' && v != null) qs.set(k, v);
  const data = await api('/api/listings?' + qs.toString());
  return data.listings;
}
function listHtml(list) {
  return list.length ? list.map(cardHtml).join('') : '<div class="empty">没有找到符合条件的商品，换个筛选试试</div>';
}
function sortbarHtml(state) {
  return `<div class="sortbar">
    <button class="${state.sort === 'default' ? 'on' : ''}" onclick="setSort('default')">综合排序</button>
    <button class="${state.sort === 'price-asc' ? 'on' : ''}" onclick="setSort('price-asc')">价格↑</button>
    <button class="${state.sort === 'price-desc' ? 'on' : ''}" onclick="setSort('price-desc')">价格↓</button>
    <button class="${state.sort === 'hot' ? 'on' : ''}" onclick="setSort('hot')">最想要</button>
    <span class="sp"></span>
    <button class="${state.showFilter ? 'on' : ''}" onclick="toggleFilter()">筛选 ▾</button></div>
  ${state.showFilter ? `<div class="price-filter"><input id="minp" type="number" placeholder="最低价" value="${esc(state.min || '')}"><span>—</span><input id="maxp" type="number" placeholder="最高价" value="${esc(state.max || '')}"><button onclick="applyPrice()">确定</button></div>` : ''}`;
}
let listState = { game: '全部游戏', sort: 'default', min: '', max: '', showFilter: false, zone: '' };
function setSort(s) { listState.sort = s; render(); }
function toggleFilter() { listState.showFilter = !listState.showFilter; render(); }
function applyPrice() { listState.min = $('#minp').value; listState.max = $('#maxp').value; render(); }
function setGame(g) { listState.game = g; render(); }
function setZone(z) { listState.zone = listState.zone === z ? '' : z; render(); }
function chipsHtml() {
  return `<div class="chips">${['全部游戏', ...GAMES].map(g =>
    `<button class="chip ${listState.game === g ? 'on' : ''}" onclick="setGame('${g}')">${gameTile(g)}${esc(g)}</button>`).join('')}</div>`;
}
function gameRowHtml() {
  return `<div class="game-row">${['全部游戏', ...GAMES].map(g => gameIconBtn(g, listState.game === g, `setGame('${g}')`)).join('')}</div>`;
}

/* ---------- 首页 ---------- */
const ENTRIES = [
  ['中介担保', '🛡️', '#5b5bd6', "openService('中介担保')"],
  ['账号选购', '🎮', '#ff7a45', "go('account')"],
  ['极速回收', '♻️', '#22b573', "openService('极速回收')"],
  ['租币出币', '🪙', '#f5a623', "openService('租币出币')"],
  ['账号估值', '📊', '#3a8dde', "openService('账号估值')"],
  ['分期月付', '💳', '#e65c9e', "openService('分期月付')"],
  ['查询黑号', '🔎', '#55556a', "openService('查询黑号')"],
  ['陪玩护航', '🎧', '#7b5cff', "openService('陪玩护航')"],
  ['道具装备', '⚔️', '#d94f30', "go('item')"],
  ['折扣充值', '🎁', '#e62e6e', "openService('折扣充值')"],
];
async function viewHome() {
  tabbar('home');
  const list = await fetchListings({ game: listState.game, sort: listState.sort, min: listState.min, max: listState.max });
  $('#app').innerHTML = topbar('home') + `
    <div class="entries">${ENTRIES.map(([label, icon, color, fn]) =>
      `<button class="entry" onclick="${fn}"><span class="ic" style="background:${color}">${icon}</span>${label}</button>`).join('')}</div>
    <div class="banner"><h2>双旦狂欢 · 下单抽好礼</h2><p>红包、手机等好礼等你抽 · 活动期间下单自动参与</p></div>
    ${gameRowHtml()}
    <div class="act-cards">
      <button class="act-card" style="background:linear-gradient(135deg,#3f7a3a,#17351f)" onclick="doSearchKw('AWM')"><b>限时福利</b><span>AWM子弹回收，5毛一发</span></button>
      <button class="act-card" style="background:linear-gradient(135deg,#e65c9e,#7b2d8b)" onclick="openService('客服咨询')"><b>星推官</b><span>宣传领红包</span></button>
      <button class="act-card" style="background:linear-gradient(135deg,#3a3a44,#14141c)" onclick="doSearchKw('刀皮')"><b>刀皮捆绑包</b><span>精选刀皮合集</span></button>
    </div>
    ${chipsHtml()}
    ${sortbarHtml(listState)}
    <div>${listHtml(list)}</div>
    <div class="footer-note">游戏账号交易租赁平台<br>交易请优先使用中介担保，谨防私下转账诈骗</div>`;
}
function doSearchKw(kw) { go('search', { kw }); }

/* ---------- 分类页 ---------- */
const CAT_INFO = {
  account: { label: '账号', banner: null },
  rent: { label: '租号', banner: ['租号专区', '大额 / 特价 / 极品账号专区，按天租用', 'linear-gradient(120deg,#17351f,#3f7a3a)'] },
  boost: { label: '代练', banner: ['代练专区', '专业代练 · 快速上分', 'linear-gradient(120deg,#2b2b6e,#7b5cff)'] },
  item: { label: '道具装备', banner: ['道具装备', '皮肤 / 弹药 / 点券，折扣直充', 'linear-gradient(120deg,#7a1020,#d94f30)'] },
};
async function viewCategory(cat) {
  tabbar('home');
  const info = CAT_INFO[cat];
  const list = await fetchListings({ category: cat, game: listState.game, sort: listState.sort, min: listState.min, max: listState.max, zone: cat === 'rent' ? listState.zone : '' });
  $('#app').innerHTML = topbar(cat) + `
    ${info.banner ? `<div class="sub-banner" style="background:${info.banner[2]}"><h2>${info.banner[0]}</h2><p>${info.banner[1]}</p></div>` : ''}
    ${gameRowHtml()}
    ${cat === 'rent' ? `<div class="zone-cards">${[['大额', '#f5a623'], ['特价', '#22b573'], ['极品', '#7b5cff']].map(([z, c]) =>
      `<button class="zone-card ${listState.zone === z ? 'on' : ''}" style="background:${c}" onclick="setZone('${z}')">${z}账号专区</button>`).join('')}</div>` : ''}
    ${sortbarHtml(listState)}
    <div>${listHtml(list)}</div>`;
}
async function viewSearch() {
  tabbar('home');
  const list = await fetchListings({ q: route.kw, game: listState.game, sort: listState.sort });
  $('#app').innerHTML = topbar('home', route.kw) + `
    <div class="page" style="padding-bottom:0"><b>「${esc(route.kw)}」</b> 共 ${list.length} 件商品</div>
    ${chipsHtml()}${sortbarHtml(listState)}<div>${listHtml(list)}</div>`;
}

/* ---------- 自由市场 ---------- */
let marketCat = '';
async function viewMarket() {
  tabbar('market');
  const list = await fetchListings({ category: marketCat, game: listState.game, sort: 'hot' });
  const cats = [['', '全部'], ['account', '账号'], ['rent', '租号'], ['boost', '代练'], ['item', '道具']];
  $('#app').innerHTML = `
    <div class="topbar"><div class="tabs"><button class="on">自由市场</button>
    <button class="service-fab" onclick="openService('客服咨询')">🎧</button></div>
    <div class="searchbar"><div class="box">🔍<input id="kw" placeholder="搜索商品" onkeydown="if(event.key==='Enter')doSearch()"></div>
    <button class="go" onclick="doSearch()">搜索</button></div></div>
    <div class="chips">${cats.map(([k, label]) => `<button class="chip ${marketCat === k ? 'on' : ''}" style="padding:7px 16px" onclick="marketCat='${k}';render()">${label}</button>`).join('')}</div>
    ${chipsHtml()}
    <div class="market-grid">${list.length ? list.map(l => `
      <button class="market-card" onclick="go('detail',{id:${l.id}})">
        ${thumbHtml(l)}
        <div class="in"><h3>${esc(l.title)}</h3>
        <div class="price-row"><span class="price" style="font-size:17px">${money(l.price)}${l.category === 'rent' ? '<small>/天</small>' : ''}</span>
        <span class="heat">${l.wants}人想要</span></div></div>
      </button>`).join('') : '<div class="empty">暂无商品</div>'}</div>`;
}

/* ---------- 商品详情 ---------- */
let detail = null;
async function viewDetail() {
  hideTabbar();
  const data = await api('/api/listings/' + route.id);
  detail = data.listing;
  const l = detail;
  $('#app').innerHTML = `
    <div class="detail-hero" style="background:${(GAME_STYLE[l.game] || GAME_STYLE['全部游戏'])[0]}">
      <button class="back-btn" onclick="historyBack()">‹</button>
      <svg viewBox="0 0 34 34">${(GAME_STYLE[l.game] || GAME_STYLE['全部游戏'])[1]}</svg>
    </div>
    <div class="detail-body">
      <div class="price-row"><span class="price" style="font-size:26px">${money(l.price)}${l.category === 'rent' ? '<small>/天</small>' : ''}</span>
      ${l.category === 'rent' ? `<span style="color:var(--muted);font-size:13px">押金 ${money(l.deposit || 0)}</span>` : ''}</div>
      <div class="tags" style="margin-top:10px">${(l.tags || []).map((t, i) => `<span class="tag ${i ? 'blue' : ''}">${esc(t)}</span>`).join('')}</div>
      <h1>${esc(l.title)}</h1>
      <div class="meta" style="color:var(--muted);font-size:13px;display:flex;align-items:center;gap:6px">${gameTile(l.game, 'mini-tile')}${esc(l.game)} · ${esc(l.server)}</div>
      <div class="kv"><span>商品编号</span><span>No.${l.id}</span></div>
      <div class="kv"><span>发布时间</span><span>${fmtDate(l.created)}</span></div>
      <div class="kv"><span>浏览 / 收藏</span><span>${l.views} / ${l.favCount}</span></div>
      <div class="section-title">商品详情</div>
      ${Object.entries(l.params || {}).map(([k, v]) => `<div class="kv"><span>${esc(k)}</span><span>${esc(v)}</span></div>`).join('')}
      <p style="font-size:14px;line-height:1.7;color:#44445a;margin-top:14px">${esc(l.desc)}</p>
      <div class="seller"><div class="avatar">${esc((l.sellerName || '卖')[0])}</div>
        <div><b>${esc(l.sellerName)}</b><div style="font-size:12px;color:var(--muted);margin-top:3px">平台认证卖家 · 支持中介担保</div></div></div>
      <div style="height:30px"></div>
    </div>
    <div class="actionbar">
      <button class="small" onclick="openBargain()"><span class="ti">💰</span>砍价</button>
      <button class="small" onclick="toggleFav()"><span class="ti">${l.favorited ? '❤️' : '🤍'}</span>${l.favorited ? '已收藏' : '收藏'}</button>
      <button class="chat" onclick="go('chat',{listingId:${l.id},peer:'${esc(l.sellerName)}'})">咨询卖家</button>
      <button class="buy" onclick="openBuy()">立即购买</button>
    </div>`;
}
function historyBack() { go('home'); }
async function toggleFav() {
  if (!requireLogin({ name: 'detail', id: detail.id })) return;
  try {
    const r = await post('/api/favorites/' + detail.id);
    detail.favorited = r.favorited; detail.favCount = r.favCount;
    toast(r.favorited ? '已收藏' : '已取消收藏');
    render();
  } catch (e) { toast(e.message); }
}
function openBargain() {
  if (!requireLogin({ name: 'detail', id: detail.id })) return;
  modal(`<h3>砍价出价</h3><p style="color:var(--muted);font-size:13px">当前售价 ${money(detail.price)}，出价后卖家确认即可按出价下单。</p>
    <label>你的出价（元）</label><input id="bargain-price" type="number" placeholder="请输入出价">
    <div class="row"><button class="btn btn-ghost" onclick="closeModal()">取消</button>
    <button class="btn" onclick="submitBargain()">提交出价</button></div>`);
}
async function submitBargain() {
  try {
    await post('/api/bargains', { listingId: detail.id, price: Number($('#bargain-price').value) });
    closeModal(); toast('出价已提交，可在「我的-砍价」查看');
  } catch (e) { toast(e.message); }
}
function openBuy() {
  if (!requireLogin({ name: 'detail', id: detail.id })) return;
  modal(`<h3>确认下单</h3>
    <p style="font-size:14px;line-height:1.7">${esc(detail.title)}</p>
    <div class="kv"><span>商品价格</span><span class="price">${money(detail.price)}${detail.category === 'rent' ? '/天' : ''}</span></div>
    ${detail.deposit ? `<div class="kv"><span>押金</span><span>${money(detail.deposit)}</span></div>` : ''}
    <p style="color:var(--muted);font-size:12px;margin-top:10px">当前为站内下单流程，尚未接入真实支付；下单后请通过中介担保与卖家完成交易，谨防私下转账。</p>
    <div class="row"><button class="btn btn-ghost" onclick="closeModal()">取消</button>
    <button class="btn" onclick="submitOrder()">确认下单</button></div>`);
}
async function submitOrder() {
  try {
    const r = await post('/api/orders', { listingId: detail.id });
    closeModal(); toast('下单成功，订单号 ' + r.order.id);
    go('myList', { kind: 'orders', title: '我的订单' });
  } catch (e) { toast(e.message); }
}

/* ---------- 服务表单（10 个入口） ---------- */
const SERVICE_FIELDS = {
  '中介担保': [['交易金额', 'number', '请输入担保交易金额（元）'], ['对方账号/联系方式', 'text', '对方用户名或手机号'], ['交易内容', 'text', '如：三角洲行动账号一个']],
  '极速回收': [['账号资产描述', 'text', '如：总资产720M，典藏枪皮5'], ['期望回收价', 'number', '请输入期望价格（元）']],
  '租币出币': [['数量', 'text', '如：哈夫币 1000万'], ['期望单价', 'text', '如：面议']],
  '账号估值': [['账号资产描述', 'text', '皮肤/段位/资产越详细估值越准']],
  '分期月付': [['想购买的商品', 'text', '商品标题或编号'], ['分期期数', 'text', '如：3期 / 6期 / 12期']],
  '查询黑号': [['要查询的账号', 'text', '游戏账号ID或手机号']],
  '陪玩护航': [['需求描述', 'text', '如：烽火地带护航2小时'], ['期望时间', 'text', '如：今晚8点']],
  '折扣充值': [['充值内容', 'text', '如：点券/月卡/通行证'], ['充值金额', 'number', '请输入金额（元）']],
  '客服咨询': [['咨询内容', 'text', '请描述你的问题']],
};
let serviceGame = '三角洲行动';
function openService(type) {
  if (!requireLogin({ name: 'home' })) return;
  route = { name: 'service', type };
  render();
}
function viewService() {
  tabbar('home');
  const type = route.type;
  const fields = SERVICE_FIELDS[type] || SERVICE_FIELDS['客服咨询'];
  $('#app').innerHTML = `
    <div class="topbar"><div class="tabs"><button onclick="go('home')">‹ 返回</button><button class="on">${esc(type)}</button></div></div>
    <div class="page">
      ${type === '中介担保' ? '<p style="font-size:14px;line-height:1.8;color:#44445a">中介担保交易：买家付款到平台担保，卖家交付账号并完成换绑后，平台再放款给卖家。填写下方信息发起担保，客服会与双方确认。</p>' : ''}
      <label>选择游戏</label>
      <div class="game-grid">${GAMES.map(g => gameIconBtn(g, serviceGame === g, `serviceGame='${g}';render()`)).join('')}</div>
      ${fields.map(([label, type2, ph], i) => `<label>${esc(label)}</label><input id="sf-${i}" type="${type2}" placeholder="${esc(ph)}">`).join('')}
      <button class="btn" onclick="submitService()">提交${esc(type)}</button>
      <p style="color:var(--muted);font-size:12px;margin-top:14px;text-align:center">提交后可在「我的」里查看处理状态</p>
    </div>`;
}
async function submitService() {
  const fields = {};
  (SERVICE_FIELDS[route.type] || []).forEach(([label], i) => { fields[label] = $('#sf-' + i).value.trim(); });
  if (Object.values(fields).some(v => !v)) return toast('请填写完整信息');
  try {
    await post('/api/services', { type: route.type, game: serviceGame, fields });
    toast(route.type + '提交成功');
    go('myList', route.type === '中介担保' ? { kind: 'guarantees', title: '我的担保' } : { kind: 'services', title: '服务申请' });
  } catch (e) { toast(e.message); }
}

/* ---------- 发布 ---------- */
let publishState = { category: 'account', game: '三角洲行动' };
function viewPublish() {
  if (!requireLogin({ name: 'publish' })) return;
  tabbar('publish');
  const types = [['account', '🎮', '卖账号'], ['rent', '⏰', '出租账号'], ['boost', '🚀', '代练'], ['item', '⚔️', '道具装备']];
  $('#app').innerHTML = `
    <div class="topbar"><div class="tabs"><button class="on">我要卖</button>
    <button style="margin-left:auto;font-size:22px" onclick="go('home')">×</button></div></div>
    <div class="page">
      <label>发布类型</label>
      <div class="type-grid">${types.map(([k, icon, label]) =>
        `<button class="type-card ${publishState.category === k ? 'on' : ''}" onclick="publishState.category='${k}';render()"><span class="ti">${icon}</span>${label}</button>`).join('')}</div>
      <label>选择游戏</label>
      <div class="game-grid">${GAMES.map(g => gameIconBtn(g, publishState.game === g, `publishState.game='${g}';render()`)).join('')}</div>
      <label>区服</label>
      <select id="pub-server">${(SERVERS[publishState.game] || []).map(s => `<option>${esc(s)}</option>`).join('')}</select>
      <label>标题</label>
      <input id="pub-title" placeholder="如：【总资产720M，典藏枪皮:5】行动等级60">
      <label>${publishState.category === 'rent' ? '租金（元/天）' : '价格（元）'}</label>
      <input id="pub-price" type="number" placeholder="请输入价格">
      ${publishState.category === 'rent' ? '<label>押金（元）</label><input id="pub-deposit" type="number" placeholder="请输入押金">' : ''}
      <label>详细描述</label>
      <textarea id="pub-desc" rows="4" placeholder="账号资产、皮肤、段位、交付方式等，写得越详细越好卖"></textarea>
      <button class="btn" onclick="submitPublish()">立即发布</button>
    </div>`;
}
async function submitPublish() {
  try {
    const r = await post('/api/listings', {
      category: publishState.category, game: publishState.game,
      server: $('#pub-server').value, title: $('#pub-title').value,
      price: Number($('#pub-price').value),
      deposit: $('#pub-deposit') ? Number($('#pub-deposit').value) : 0,
      desc: $('#pub-desc').value,
    });
    toast('发布成功');
    go('detail', { id: r.listing.id });
  } catch (e) { toast(e.message); }
}

/* ---------- 消息 / 聊天 ---------- */
async function viewMessages() {
  if (!requireLogin({ name: 'messages' })) return;
  tabbar('messages');
  const { messages } = await api('/api/messages');
  const peers = {};
  for (const m of messages) peers[m.peer] = m;
  const list = Object.values(peers).sort((a, b) => b.created - a.created);
  $('#app').innerHTML = `
    <div class="topbar"><div class="tabs"><button class="on">消息</button></div></div>
    ${list.length ? list.map(m => `
      <button class="card" onclick="go('chat',{peer:'${esc(m.peer)}',listingId:${m.listingId || 0}})">
        <div class="avatar">${esc(m.peer[0] || '消')}</div>
        <div class="body"><h3>${esc(m.peer)}</h3>
        <div class="meta" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(m.text)}</div></div>
        <span class="heat">${fmtDate(m.created).slice(5)}</span>
      </button>`).join('') : '<div class="empty">暂无消息</div>'}`;
}
async function viewChat() {
  if (!requireLogin({ name: 'messages' })) return;
  hideTabbar();
  const { messages } = await api('/api/messages');
  const list = messages.filter(m => m.peer === route.peer);
  $('#app').innerHTML = `
    <div class="topbar"><div class="tabs"><button onclick="go('messages')">‹ 返回</button><button class="on">${esc(route.peer)}</button></div></div>
    <div class="chat-wrap">${list.length ? list.map(m => `
      <div class="bubble-row ${m.from === 'user' ? 'me' : ''}"><div class="bubble">
      <div class="who">${m.from === 'user' ? '我' : esc(m.peer)} · ${fmtDate(m.created).slice(5)}</div>${esc(m.text)}</div></div>`).join('')
      : '<div class="empty">发送第一条消息咨询卖家吧</div>'}</div>
    <div class="chat-input"><input id="chat-text" placeholder="输入消息" onkeydown="if(event.key==='Enter')sendChat()">
    <button onclick="sendChat()">发送</button></div>`;
  window.scrollTo(0, document.body.scrollHeight);
}
async function sendChat() {
  const text = $('#chat-text').value.trim();
  if (!text) return;
  try {
    await post('/api/messages', { listingId: route.listingId || 0, peer: route.peer, text });
    render();
  } catch (e) { toast(e.message); }
}

/* ---------- 我的 ---------- */
async function viewMine() {
  if (!requireLogin({ name: 'mine' })) return;
  tabbar('mine');
  const s = await api('/api/my/summary');
  const menu = [
    ['orders', '🧾', '我的订单', s.orders], ['favorites', '❤️', '我的收藏', s.favorites],
    ['listings', '📦', '我的发布', s.listings], ['guarantees', '🛡️', '我的担保', s.guarantees],
    ['bargains', '💰', '我的砍价', s.bargains], ['services', '🗂️', '服务申请', s.services],
  ];
  $('#app').innerHTML = `
    <div class="mine-head">
      <div class="row"><div class="avatar">${esc(ME.username[0])}</div>
        <div><div style="font-size:19px;font-weight:800">${esc(ME.username)}</div>
        <div style="font-size:13px;opacity:.85;margin-top:3px">${esc(ME.phoneMasked)}</div></div></div>
      <div class="wallet"><span>钱包余额</span><b style="font-size:20px">${money(ME.balance)}</b></div>
    </div>
    <div class="menu">
      ${menu.map(([kind, icon, label, n]) => `<button onclick="go('myList',{kind:'${kind}',title:'${label}'})">${icon} ${label}<span class="badge">${n}</span><span class="arrow">›</span></button>`).join('')}
      ${ME.role === 'admin' ? '<button onclick="go(\'admin\')">🛠️ 管理后台<span class="badge">管理员</span><span class="arrow">›</span></button>' : ''}
      <button onclick="go('settings')">⚙️ 设置<span class="arrow" style="margin-left:auto">›</span></button>
      <button onclick="logout()" style="color:var(--red)">🚪 退出登录</button>
    </div>`;
}
async function logout() {
  await post('/api/logout');
  ME = null; toast('已退出登录'); go('home');
}
async function viewMyList() {
  if (!requireLogin({ name: 'mine' })) return;
  tabbar('mine');
  const { items } = await api('/api/my/' + route.kind);
  let body;
  if (!items.length) body = '<div class="empty">暂无记录</div>';
  else if (route.kind === 'favorites' || route.kind === 'listings') body = items.map(cardHtml).join('');
  else body = items.map(it => `
    <div class="record"><h3>${esc(it.title || (it.type + (it.game ? ' · ' + it.game : '')))}</h3>
    <div class="meta">
      ${it.price != null ? `金额：<span class="price" style="font-size:15px">${money(it.price)}</span>${it.listPrice ? `（原价 ${money(it.listPrice)}）` : ''}<br>` : ''}
      ${it.fields ? Object.entries(it.fields).map(([k, v]) => `${esc(k)}：${esc(v)}`).join('<br>') + '<br>' : ''}
      状态：<span class="status">${esc(it.status || '')}</span><br>
      ${fmtDate(it.created)} · 编号 ${it.id}
    </div></div>`).join('');
  $('#app').innerHTML = `
    <div class="topbar"><div class="tabs"><button onclick="go('mine')">‹ 返回</button><button class="on">${esc(route.title)}</button></div></div>
    ${body}`;
}
function viewSettings() {
  if (!requireLogin({ name: 'mine' })) return;
  tabbar('mine');
  $('#app').innerHTML = `
    <div class="topbar"><div class="tabs"><button onclick="go('mine')">‹ 返回</button><button class="on">设置</button></div></div>
    <div class="page">
      <div class="kv"><span>用户名</span><span>${esc(ME.username)}</span></div>
      <div class="kv"><span>手机号</span><span>${esc(ME.phoneMasked)}</span></div>
      <div class="section-title">修改密码</div>
      <label>原密码</label><input id="old-pwd" type="password" placeholder="请输入原密码">
      <label>新密码</label><input id="new-pwd" type="password" placeholder="6-64位新密码">
      <button class="btn" onclick="changePassword()">确认修改</button>
    </div>`;
}
async function changePassword() {
  try {
    await post('/api/change-password', { oldPassword: $('#old-pwd').value, newPassword: $('#new-pwd').value });
    toast('密码修改成功'); go('mine');
  } catch (e) { toast(e.message); }
}

/* ---------- 登录 / 注册 ---------- */
function pwdField(id, ph) {
  return `<div class="pwd-wrap"><input id="${id}" type="password" placeholder="${ph}">
    <button type="button" onclick="const i=document.getElementById('${id}');i.type=i.type==='password'?'text':'password'">👁</button></div>`;
}
function viewLogin() {
  hideTabbar();
  $('#app').innerHTML = `<div class="auth">
    <div class="logo">🎮</div><h1>欢迎来到平台</h1><p class="sub">游戏账号交易 · 租号 · 代练 · 中介担保</p>
    <label>用户名 / 手机号</label><input id="login-account" placeholder="请输入用户名或手机号">
    <label>密码</label>${pwdField('login-pwd', '请输入密码')}
    <button class="btn" onclick="submitLogin()">登录</button>
    <div class="auth-links"><button onclick="toast('请联系客服找回密码')">忘记密码</button>
    <button onclick="go('register')">新用户注册</button></div>
    <button class="btn btn-ghost" onclick="go('home')">先逛逛</button>
  </div>`;
}
async function submitLogin() {
  try {
    const r = await post('/api/login', { account: $('#login-account').value.trim(), password: $('#login-pwd').value });
    ME = r.user; toast('登录成功，欢迎 ' + ME.username);
    const next = pendingRoute || { name: 'home' }; pendingRoute = null;
    route = next; render();
  } catch (e) { toast(e.message); }
}
function viewRegister() {
  hideTabbar();
  $('#app').innerHTML = `<div class="auth">
    <div class="logo">🎮</div><h1>注册账号</h1><p class="sub">用户名 + 密码 + 手机号即可注册</p>
    <label>用户名</label><input id="reg-username" placeholder="2-20位中文/字母/数字">
    <label>手机号</label><input id="reg-phone" type="tel" maxlength="11" placeholder="请输入11位手机号">
    <label>设置密码</label>${pwdField('reg-pwd', '6-64位密码')}
    <label>确认密码</label>${pwdField('reg-pwd2', '请再次输入密码')}
    <div class="agree"><input type="checkbox" id="reg-agree"><span>我已阅读并同意《用户协议》与《隐私政策》</span></div>
    <button class="btn" onclick="submitRegister()">注册</button>
    <div class="auth-links"><span></span><button onclick="go('login')">已有账号？去登录</button></div>
  </div>`;
}
async function submitRegister() {
  try {
    const r = await post('/api/register', {
      username: $('#reg-username').value.trim(), phone: $('#reg-phone').value.trim(),
      password: $('#reg-pwd').value, confirm: $('#reg-pwd2').value, agree: $('#reg-agree').checked,
    });
    ME = r.user; toast('注册成功，欢迎 ' + ME.username);
    const next = pendingRoute || { name: 'home' }; pendingRoute = null;
    route = next; render();
  } catch (e) { toast(e.message); }
}

/* ---------- 管理后台（仅管理员） ---------- */
let adminTab = 'overview';
let adminConvs = [];   // 咨询会话分组缓存，回复时按下标取参数
let adminConsults = []; // 客服咨询（服务申请）缓存
const ADMIN_TABS = [['overview', '概览'], ['messages', '咨询消息'], ['users', '用户金额'], ['orders', '订单'], ['listings', '商品价格'], ['services', '服务申请']];
function setAdminTab(t) { adminTab = t; render(); }

async function viewAdmin() {
  if (!requireLogin({ name: 'admin' })) return;
  if (ME.role !== 'admin') { toast('无管理员权限'); return go('mine'); }
  tabbar('mine');
  let body = '';
  if (adminTab === 'overview') {
    const o = await api('/api/admin/overview');
    const cards = [['用户总数', o.userCount], ['商品数', o.listingCount], ['订单数', o.orderCount],
      ['订单总金额', money(o.orderTotal)], ['用户余额总额', money(o.balanceTotal)],
      ['咨询消息数', o.messageCount], ['服务申请数', o.serviceCount]];
    body = `<div class="stat-grid">${cards.map(([label, v]) =>
      `<div class="stat-card"><div class="v">${esc(v)}</div><div class="k">${esc(label)}</div></div>`).join('')}</div>
      <p style="color:var(--muted);font-size:12px;padding:6px 16px;line-height:1.7">咨询消息在「咨询消息」页签查看和回复；改用户钱包余额在「用户金额」；改订单金额/状态在「订单」；改商品售价在「商品价格」。</p>`;
  } else if (adminTab === 'messages') {
    const [{ messages }, { services }] = await Promise.all([api('/api/admin/messages'), api('/api/admin/services')]);
    adminConsults = services.filter(s => s.type === '客服咨询');
    const groups = {};
    for (const m of messages) {
      const key = m.userId + '|' + m.peer;
      if (!groups[key]) groups[key] = { userId: m.userId, username: m.username, peer: m.peer, listingId: 0, listingTitle: '', msgs: [] };
      groups[key].msgs.push(m);
      if (m.listingId) { groups[key].listingId = m.listingId; groups[key].listingTitle = m.listingTitle || groups[key].listingTitle; }
    }
    adminConvs = Object.values(groups).sort((a, b) =>
      b.msgs[b.msgs.length - 1].created - a.msgs[a.msgs.length - 1].created);
    body = `
      ${adminConsults.length ? `<div class="section-title" style="padding:0 16px">客服咨询（${adminConsults.length}）</div>` +
        adminConsults.map((s, i) => `
        <div class="record"><h3>${esc(s.username)} · ${esc(s.game || '未选游戏')}</h3>
          <div class="meta">${Object.entries(s.fields || {}).map(([k, v]) => `${esc(k)}：${esc(v)}`).join('<br>')}
          <br>状态：<span class="status">${esc(s.status)}</span> · ${fmtDate(s.created)}</div>
          <div class="inline-edit"><input id="consult-reply-${i}" placeholder="回复这位用户（发到他的消息页）">
          <button onclick="adminReplyConsult(${i})">回复</button></div>
        </div>`).join('') : ''}
      <div class="section-title" style="padding:0 16px">站内咨询会话（${adminConvs.length}）</div>
      ${adminConvs.length ? adminConvs.map((c, i) => `
        <div class="record"><h3>${esc(c.username)} ↔ ${esc(c.peer)}</h3>
          ${c.listingTitle ? `<div class="meta">商品：${esc(c.listingTitle)}</div>` : ''}
          <div class="conv">${c.msgs.map(m => `
            <div class="bubble-row ${m.from === 'user' ? '' : 'me'}"><div class="bubble">
            <div class="who">${m.from === 'user' ? esc(c.username) : (m.from === 'system' ? '系统' : '卖家/客服')} · ${fmtDate(m.created).slice(5)}</div>${esc(m.text)}</div></div>`).join('')}
          </div>
          ${c.peer === '系统消息' ? '' : `<div class="inline-edit"><input id="conv-reply-${i}" placeholder="以卖家/客服身份回复">
          <button onclick="adminReplyConv(${i})">回复</button></div>`}
        </div>`).join('') : '<div class="empty">暂无咨询消息</div>'}`;
  } else if (adminTab === 'users') {
    const { users } = await api('/api/admin/users');
    body = users.map(u => `
      <div class="record"><h3>${esc(u.username)}${u.role === 'admin' ? ' <span class="tag blue">管理员</span>' : ''}</h3>
        <div class="meta">手机号 ${esc(u.phone)} · 注册于 ${fmtDate(u.created)}<br>订单 ${u.orderCount} · 发布 ${u.listingCount} · 当前余额 <span class="price" style="font-size:15px">${money(u.balance)}</span></div>
        <div class="inline-edit"><input id="bal-${u.id}" type="number" step="0.01" min="0" value="${esc(u.balance)}" placeholder="新余额（元）">
        <button onclick="adminSaveBalance(${u.id})">保存余额</button></div>
      </div>`).join('') || '<div class="empty">暂无用户</div>';
  } else if (adminTab === 'orders') {
    const { orders } = await api('/api/admin/orders');
    body = orders.length ? orders.map(o => `
      <div class="record"><h3>${esc(o.title)}</h3>
        <div class="meta">买家 ${esc(o.username)} · ${esc(o.game)} · 订单号 ${o.id} · ${fmtDate(o.created)}${o.deposit ? `<br>押金 ${money(o.deposit)}` : ''}</div>
        <label>订单金额（元）</label>
        <div class="inline-edit"><input id="ord-price-${o.id}" type="number" step="0.01" min="0" value="${esc(o.price)}"></div>
        <label>订单状态</label>
        <div class="inline-edit"><input id="ord-status-${o.id}" value="${esc(o.status)}">
        <button onclick="adminSaveOrder(${o.id})">保存</button></div>
      </div>`).join('') : '<div class="empty">暂无订单</div>';
  } else if (adminTab === 'listings') {
    const { listings } = await api('/api/admin/listings');
    body = listings.map(l => `
      <div class="record"><h3>${esc(l.title)}</h3>
        <div class="meta">${esc(l.game)} · ${esc(l.server)} · 卖家 ${esc(l.sellerName)} · 编号 ${l.id}${l.category === 'rent' ? ' · 租金/天' : ''}</div>
        <div class="inline-edit"><input id="lst-price-${l.id}" type="number" step="0.01" min="0" value="${esc(l.price)}" placeholder="新价格（元）">
        <button onclick="adminSaveListing(${l.id})">保存价格</button></div>
      </div>`).join('') || '<div class="empty">暂无商品</div>';
  } else if (adminTab === 'services') {
    const { services } = await api('/api/admin/services');
    body = services.length ? services.map(s => `
      <div class="record"><h3>${esc(s.type)}${s.game ? ' · ' + esc(s.game) : ''}</h3>
        <div class="meta">用户 ${esc(s.username)} · ${fmtDate(s.created)} · 编号 ${s.id}
        ${s.fields ? '<br>' + Object.entries(s.fields).map(([k, v]) => `${esc(k)}：${esc(v)}`).join('<br>') : ''}</div>
        <label>处理状态</label>
        <div class="inline-edit"><input id="svc-status-${s.id}" value="${esc(s.status)}">
        <button onclick="adminSaveService(${s.id})">保存</button></div>
      </div>`).join('') : '<div class="empty">暂无服务申请</div>';
  }
  $('#app').innerHTML = `
    <div class="topbar"><div class="tabs"><button onclick="go('mine')">‹ 返回</button><button class="on">管理后台</button></div></div>
    <div class="chips admin-tabs">${ADMIN_TABS.map(([k, label]) =>
      `<button class="chip ${adminTab === k ? 'on' : ''}" style="padding:7px 16px" onclick="setAdminTab('${k}')">${label}</button>`).join('')}</div>
    ${body}<div style="height:24px"></div>`;
}
async function adminSaveBalance(id) {
  try {
    const r = await post('/api/admin/users/' + id + '/balance', { balance: Number($('#bal-' + id).value) });
    if (ME && r.user.id === ME.id) ME.balance = r.user.balance;
    toast(r.user.username + ' 余额已改为 ' + money(r.user.balance));
    render();
  } catch (e) { toast(e.message); }
}
async function adminSaveOrder(id) {
  try {
    await post('/api/admin/orders/' + id, { price: Number($('#ord-price-' + id).value), status: $('#ord-status-' + id).value.trim() });
    toast('订单已保存'); render();
  } catch (e) { toast(e.message); }
}
async function adminSaveListing(id) {
  try {
    const r = await post('/api/admin/listings/' + id, { price: Number($('#lst-price-' + id).value) });
    toast('商品价格已改为 ' + money(r.listing.price)); render();
  } catch (e) { toast(e.message); }
}
async function adminSaveService(id) {
  try {
    await post('/api/admin/services/' + id, { status: $('#svc-status-' + id).value.trim() });
    toast('状态已保存'); render();
  } catch (e) { toast(e.message); }
}
async function adminReplyConv(i) {
  const c = adminConvs[i];
  const text = $('#conv-reply-' + i).value.trim();
  if (!text) return toast('回复内容不能为空');
  try {
    await post('/api/admin/reply', { userId: c.userId, peer: c.peer, listingId: c.listingId, text });
    toast('已回复 ' + c.username); render();
  } catch (e) { toast(e.message); }
}
async function adminReplyConsult(i) {
  const s = adminConsults[i];
  const text = $('#consult-reply-' + i).value.trim();
  if (!text) return toast('回复内容不能为空');
  try {
    await post('/api/admin/reply', { userId: s.userId, peer: '客服', listingId: 0, text });
    await post('/api/admin/services/' + s.id, { status: '已回复' });
    toast('已回复 ' + s.username); render();
  } catch (e) { toast(e.message); }
}

/* ---------- 路由 ---------- */
async function render() {
  try {
    switch (route.name) {
      case 'home': return await viewHome();
      case 'account': case 'rent': case 'boost': case 'item': return await viewCategory(route.name);
      case 'search': return await viewSearch();
      case 'market': return await viewMarket();
      case 'detail': return await viewDetail();
      case 'service': return viewService();
      case 'publish': return viewPublish();
      case 'messages': return await viewMessages();
      case 'chat': return await viewChat();
      case 'mine': return await viewMine();
      case 'myList': return await viewMyList();
      case 'settings': return viewSettings();
      case 'admin': return await viewAdmin();
      case 'login': return viewLogin();
      case 'register': return viewRegister();
      default: return await viewHome();
    }
  } catch (e) {
    $('#app').innerHTML = `<div class="empty">加载失败：${esc(e.message)}<br><br><button class="chip" onclick="render()">重试</button></div>`;
  }
}
(async function init() {
  try {
    const data = await api('/api/me');
    ME = data.user; GAMES = data.games; SERVERS = data.servers;
  } catch (_) { /* 保持未登录 */ }
  render();
})();
