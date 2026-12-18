// 泊岸客房管理工作台 · 课堂演示后端（运行在 Cloudflare Pages Functions）
// 数据保存方式：绑定了 D1 数据库（变量名 DB）就持久保存；没绑定时临时保存在内存里，可能会被重置。

const SESSION_COOKIE = 'boan_sid';
const SESSION_HOURS = 12;
const PBKDF2_ITERATIONS = 10000;
const MODE_LABEL = '课堂演示';
const ROLE_LABELS = { MANAGER: '值班经理', FRONTDESK: '前台接待', HOUSEKEEPER: '客房保洁', AUDITOR: '财务审计' };
const FRONT_ACTIONS = new Set(['quote', 'room_availability', 'create_group', 'register_guest', 'verify_guest', 'add_guest', 'checkin', 'extend', 'change_room', 'checkout', 'cancel_booking', 'add_charge', 'record_payment', 'close_group', 'create_intent', 'demo_gateway_pay', 'request_adjustment']);

// ---------- 通用工具 ----------
class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const fail = (message, status = 400) => { throw new HttpError(status, message); };
const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), {
  status,
  headers: {
    'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin', ...headers,
  },
});
const uid = prefix => `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
const fromHex = s => new Uint8Array(s.match(/../g).map(b => parseInt(b, 16)));
const str = (v, max, label, required = true) => {
  const s = String(v ?? '').trim();
  if (required && !s) fail(`请填写${label}。`);
  if (s.length > max) fail(`${label}不能超过 ${max} 个字符。`);
  return s;
};
const money = (v, label = '金额', { allowNegative = false, allowZero = false } = {}) => {
  const s = String(v ?? '').trim().replace(/[,，¥\s]/g, '');
  if (!/^-?\d{1,9}(\.\d{1,2})?$/.test(s)) fail(`${label}格式不正确，请输入以元为单位、最多两位小数的数字。`);
  const cents = Math.round(Number(s) * 100);
  if (!allowNegative && cents < 0) fail(`${label}不能为负数。`);
  if (!allowZero && cents === 0) fail(`${label}不能为零。`);
  return cents;
};
const yuan = cents => `¥${(cents / 100).toFixed(2)}`;
async function sha256(text) { return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))); }

// ---------- 时间（业务时钟使用北京时间，格式 YYYY-MM-DDTHH:MM） ----------
const DT_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/;
const toMs = (s, label = '时间') => {
  if (!DT_RE.test(String(s || ''))) fail(`${label}格式不正确。`);
  const ms = Date.parse(`${String(s).slice(0, 16)}:00Z`);
  if (Number.isNaN(ms)) fail(`${label}无效。`);
  return ms;
};
const fmt = ms => new Date(ms).toISOString().slice(0, 16);
const dateOf = s => String(s).slice(0, 10);
const addDays = (d, n) => { const t = new Date(`${d}T00:00:00Z`); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const clockMs = db => Math.floor((Date.now() + 8 * 3600e3 + (db.clock_offset_ms || 0)) / 60000) * 60000;
const clockStr = db => new Date(clockMs(db)).toISOString().slice(0, 19);

// ---------- 存储 ----------
let tableReady = false;
async function loadDb(env) {
  if (env.DB) {
    if (!tableReady) {
      await env.DB.prepare('CREATE TABLE IF NOT EXISTS boan_store (k TEXT PRIMARY KEY, v TEXT NOT NULL, updated_at TEXT)').run();
      tableReady = true;
    }
    const read = () => env.DB.prepare('SELECT v FROM boan_store WHERE k = ?').bind('db').first();
    let row = await read();
    if (!row) {
      await env.DB.prepare('INSERT OR IGNORE INTO boan_store (k, v, updated_at) VALUES (?, ?, ?)')
        .bind('db', JSON.stringify(seed()), new Date().toISOString()).run();
      row = await read();
    }
    return { db: JSON.parse(row.v), original: row.v };
  }
  globalThis.__boanDb ||= seed();
  return { db: structuredClone(globalThis.__boanDb), original: globalThis.__boanDb };
}
async function saveDb(env, db, original) {
  const now = Date.now();
  for (const [token, s] of Object.entries(db.sessions)) if (s.expires < now) delete db.sessions[token];
  if (db.audit.length > 400) db.audit = db.audit.slice(-400);
  if (env.DB) {
    // 所有业务共用一行。只有读取的快照仍然有效时才能写回，避免覆盖并发预订。
    const result = await env.DB.prepare('UPDATE boan_store SET v = ?, updated_at = ? WHERE k = ? AND v = ?')
      .bind(JSON.stringify(db), new Date().toISOString(), 'db', original).run();
    if (result.meta.changes !== 1) fail('数据已被其他操作更新，请刷新后重试。', 409);
  } else {
    if (globalThis.__boanDb !== original) fail('数据已更新，请刷新后重试。', 409);
    globalThis.__boanDb = db;
  }
}

// ---------- 演示数据 ----------
function seed() {
  const db = {
    version: 1, clock_offset_ms: 0, seq: { group: 0 },
    users: [], room_types: [], rooms: [], guests: [], groups: [], bookings: [], charges: [], payments: [],
    tasks: [], maintenance: [], rates: [], calendar: [], adjustments: [], reconciliations: [], archives: [],
    intents: [], day_closes: [], room_changes: [], audit: [], sessions: {},
  };
  const created = clockStr(db);
  const today = dateOf(created);
  const users = [
    ['manager', '王经理', 'MANAGER', 'pbkdf2$10000$a1b2c3d4e5f60718293a4b5c6d7e8f90$36b41d9cf953c4ba0feb3e34cceaa713b09054321e58f18dec486856d594dd6c'],
    ['manager2', '赵经理', 'MANAGER', 'pbkdf2$10000$0f1e2d3c4b5a69788796a5b4c3d2e1f0$9dee098cf7587403fd8b5845a1097dea8d93d83a0d1c88f5c3c1e1ea9427d6c4'],
    ['frontdesk', '前台小林', 'FRONTDESK', 'pbkdf2$10000$1122334455667788990011223344556a$a13e055fd895a8d74fccea6115c65ad6fe486ab6fccfc51b43c95229d51aa330'],
    ['housekeeper', '保洁阿姨', 'HOUSEKEEPER', 'pbkdf2$10000$99aa88bb77cc66dd55ee44ff33001122$0d12afd29790252cc05d6c1e1731bf74bf465da419410fb828bcf6d9881d6f3c'],
    ['auditor', '审计小周', 'AUDITOR', 'pbkdf2$10000$abcdef0123456789abcdef0123456789$9f5a8be6858419bf380bf20b2a27a209e28811bca8d0f0c063c5818abb3196fd'],
  ];
  users.forEach(([username, display_name, role, password_hash], i) => db.users.push({ id: `u_${username}`, employee_id: `E${String(i + 1).padStart(3, '0')}`, username, display_name, role, password_hash, active: 1, created_at: created }));

  db.room_types.push(
    { id: 'rt_std', name: '标准大床房', capacity: 2, nightly_rate: 26800, hourly_rate: 5800 },
    { id: 'rt_twin', name: '舒适双床房', capacity: 2, nightly_rate: 29800, hourly_rate: 6800 },
    { id: 'rt_family', name: '家庭套房', capacity: 4, nightly_rate: 52800, hourly_rate: 9800 },
  );
  const roomDefs = [['101', 'rt_std'], ['102', 'rt_std'], ['103', 'rt_std'], ['105', 'rt_std'], ['201', 'rt_twin'], ['202', 'rt_twin'], ['203', 'rt_twin'], ['301', 'rt_family'], ['302', 'rt_family']];
  roomDefs.forEach(([room_no, room_type_id]) => db.rooms.push({ id: `r_${room_no}`, room_no, room_type_id, clean_state: 'CLEAN', active: 1, employee_id: 'E004' }));

  db.guests.push(
    { id: 'g_zhang', name: '张伟', phone: '138****1024', document_type: 'ID_CARD', document_last4: '1234', verification_result: 'VERIFIED', verification_valid_until: '', created_at: created },
    { id: 'g_li', name: '李娜', phone: '139****2048', document_type: 'ID_CARD', document_last4: '5678', verification_result: 'VERIFIED', verification_valid_until: '', created_at: created },
    { id: 'g_wang', name: '王芳', phone: '137****4096', document_type: 'PASSPORT', document_last4: 'A901', verification_result: '', verification_valid_until: '', created_at: created },
  );

  // 一笔在住订单：101 房，昨天入住，明天离店
  const g1 = { id: 'grp_demo1', group_no: nextGroupNo(db, today), name: '张先生商务出差', status: 'OPEN', contact_guest_id: 'g_zhang', archived: false, request_no: 'SEED-1', created_at: created };
  db.groups.push(g1);
  const b1 = { id: 'bk_demo1', group_id: g1.id, room_id: 'r_101', guest_id: 'g_zhang', guest_ids: ['g_zhang'], mode: 'NIGHT', start_at: `${addDays(today, -1)}T14:00`, end_at: `${addDays(today, 1)}T12:00`, status: 'IN_HOUSE', checked_in_at: `${addDays(today, -1)}T15:20`, checked_out_at: '', created_at: created };
  db.bookings.push(b1);
  [addDays(today, -1), today].forEach(d => db.charges.push({ id: uid('ch'), group_id: g1.id, booking_id: b1.id, kind: 'ROOM', description: `101 · ${d} 间夜房费`, amount: 26800, service_at: `${d}T14:00`, created_at: created, created_by: 'u_frontdesk' }));
  db.payments.push({ id: uid('pay'), group_id: g1.id, amount: 26800, method: 'CASH', provider_ref: 'CASH-SEED-0001', created_at: created, created_by: 'u_frontdesk' });

  // 一笔今天待入住的家庭订单：301 房
  const g2 = { id: 'grp_demo2', group_no: nextGroupNo(db, today), name: '李女士家庭出游', status: 'OPEN', contact_guest_id: 'g_li', archived: false, request_no: 'SEED-2', created_at: created };
  db.groups.push(g2);
  const b2 = { id: 'bk_demo2', group_id: g2.id, room_id: 'r_301', guest_id: 'g_li', guest_ids: ['g_li'], mode: 'NIGHT', start_at: `${today}T14:00`, end_at: `${addDays(today, 2)}T12:00`, status: 'RESERVED', checked_in_at: '', checked_out_at: '', created_at: created };
  db.bookings.push(b2);
  [today, addDays(today, 1)].forEach(d => db.charges.push({ id: uid('ch'), group_id: g2.id, booking_id: b2.id, kind: 'ROOM', description: `301 · ${d} 间夜房费`, amount: 52800, service_at: `${d}T14:00`, created_at: created, created_by: 'u_frontdesk' }));

  // 一间待保洁的房间
  db.rooms.find(r => r.id === 'r_202').clean_state = 'DIRTY';
  db.tasks.push({ id: uid('task'), room_id: 'r_202', booking_id: '', status: 'PENDING', created_at: created, completed_at: '', completed_by: '' });
  return db;
}
function nextGroupNo(db, day) {
  db.seq.group = (db.seq.group || 0) + 1;
  return `BA${day.replace(/-/g, '')}-${String(db.seq.group).padStart(4, '0')}`;
}

// ---------- 账号与会话 ----------
async function hashPassword(password, saltHex) {
  const salt = saltHex ? fromHex(saltHex) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PBKDF2_ITERATIONS }, key, 256);
  return `pbkdf2$${PBKDF2_ITERATIONS}$${hex(salt)}$${hex(bits)}`;
}
async function checkPassword(password, stored) {
  const [, , salt, expected] = String(stored).split('$');
  if (!salt || !expected) return false;
  const actual = (await hashPassword(password, salt)).split('$')[3];
  let diff = actual.length ^ expected.length;
  for (let i = 0; i < Math.min(actual.length, expected.length); i++) diff |= actual.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}
function readCookie(request, name) {
  const cookie = request.headers.get('Cookie') || '';
  for (const part of cookie.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return '';
}
function sessionCookie(request, token, maxAge) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
}
function currentSession(db, request) {
  const token = readCookie(request, SESSION_COOKIE);
  if (!/^[a-f0-9]{48}$/.test(token)) return null;
  const session = db.sessions[token];
  if (!session || !(session.expires > Date.now())) return null;
  const user = db.users.find(u => u.id === session.user_id && Number(u.active));
  if (!user || !Object.hasOwn(ROLE_LABELS, user.role)) return null;
  return { token, session, user };
}
function can(user, action) {
  const r = user.role;
  if (action === 'review_adjustment') return r === 'MANAGER';
  return r === 'MANAGER' || (r === 'FRONTDESK' && FRONT_ACTIONS.has(action)) || (r === 'HOUSEKEEPER' && action === 'clean');
}
function audit(db, user, action, detail) {
  db.audit.push({ at: new Date().toISOString(), clock: clockStr(db), user: user?.username || '', action, detail });
}

// ---------- 业务计算 ----------
const roomType = (db, room) => db.room_types.find(t => t.id === room.room_type_id);
function priceFor(db, typeId, day) {
  const rate = db.rates.find(r => r.room_type_id === typeId && r.stay_date === day);
  const t = db.room_types.find(x => x.id === typeId);
  return { nightly: rate ? rate.nightly_rate : t.nightly_rate, hourly: rate ? rate.hourly_rate : t.hourly_rate };
}
function isOpen(db, typeId, day) {
  const c = db.calendar.find(r => r.room_type_id === typeId && r.stay_date === day);
  return !c || Number(c.is_open) === 1;
}
function bookingWindow(db, b) {
  const start = toMs(b.start_at);
  let end = toMs(b.end_at);
  if (b.status === 'IN_HOUSE') end = Math.max(end, clockMs(db) + 15 * 60000);
  return [start, end];
}
function findConflict(db, roomId, start, end, excludeBookingId = '') {
  for (const b of db.bookings) {
    if (b.room_id !== roomId || b.id === excludeBookingId || !['RESERVED', 'IN_HOUSE'].includes(b.status)) continue;
    const [s, e] = bookingWindow(db, b);
    if (s < end && start < e) {
      const g = db.groups.find(x => x.id === b.group_id);
      return {
        status: b.status === 'IN_HOUSE' ? 'OCCUPIED' : 'RESERVED',
        message: `与订单 ${g?.group_no || ''}（${fmt(s)} 至 ${fmt(e)}）时段冲突`,
      };
    }
  }
  for (const m of db.maintenance) {
    if (m.room_id !== roomId || m.status !== 'PLANNED') continue;
    if (toMs(m.start_at) < end && start < toMs(m.end_at)) {
      return { status: 'MAINTENANCE', message: `与维修计划（${fmt(toMs(m.start_at))} 至 ${fmt(toMs(m.end_at))}）时段冲突` };
    }
  }
  return '';
}
function activeMaintenance(db, roomId) {
  const now = clockMs(db);
  return db.maintenance.find(m => m.room_id === roomId && m.status === 'PLANNED' && toMs(m.start_at) <= now && now < toMs(m.end_at));
}
function normalizeStay(db, mode, startAt, endAt) {
  const now = clockMs(db);
  if (mode === 'NIGHT') {
    const sd = dateOf(fmt(toMs(startAt, '入住时间')));
    const ed = dateOf(fmt(toMs(endAt, '离店时间')));
    if (ed <= sd) fail('离店日期必须晚于入住日期。');
    if (sd < dateOf(fmt(now))) fail('入住日期不能早于当前营业日。');
    const nights = Math.round((Date.parse(`${ed}T00:00:00Z`) - Date.parse(`${sd}T00:00:00Z`)) / 86400000);
    if (nights > 30) fail('单次间夜房最多预订 30 晚。');
    return { start: `${sd}T14:00`, end: `${ed}T12:00`, nights, sd };
  }
  if (mode === 'HOURLY') {
    const s = toMs(startAt, '入住时间'), e = toMs(endAt, '离店时间');
    if (new Date(s).getUTCMinutes() % 15 || new Date(e).getUTCMinutes() % 15) fail('小时房的时间须为 15 分钟刻度。');
    const minutes = (e - s) / 60000;
    if (minutes < 60 || minutes > 1440) fail('小时房时长须在 1 至 24 小时之间。');
    if (s < Math.floor(now / 900000) * 900000) fail('小时房开始时间不能早于当前营业时刻。');
    return { start: fmt(s), end: fmt(e), minutes };
  }
  fail('住宿类型不正确。');
}
function quoteRoom(db, room, stay) {
  if (!Number(room.active)) return { status: 'PAUSED', message: '已停用' };
  const start = toMs(stay.start);
  const conflict = findConflict(db, room.id, start, toMs(stay.end));
  if (conflict) return conflict;
  if (start <= clockMs(db) && room.clean_state === 'DIRTY') {
    return { status: 'DIRTY', message: '待保洁，暂时无法入住' };
  }
  const lines = [];
  const base = { room_id: room.id, room_no: room.room_no };
  for (let i = 0; i < (stay.nights || 1); i++) {
    const day = stay.nights ? addDays(stay.sd, i) : dateOf(stay.start);
    if (!isOpen(db, room.room_type_id, day)) return { status: 'CLOSED', message: `在 ${day} 暂停预订` };
    const rate = priceFor(db, room.room_type_id, day);
    if (stay.nights) {
      lines.push({ ...base, day, description: `${day} 间夜房费`, amount: rate.nightly, service_at: `${day}T14:00` });
    } else {
      lines.push({ ...base, day, description: `小时房 ${stay.minutes / 60} 小时`, amount: Math.round(rate.hourly * stay.minutes / 60), service_at: stay.start });
    }
  }
  return { status: 'AVAILABLE', lines, total: lines.reduce((sum, line) => sum + line.amount, 0) };
}

function quoteRooms(db, mode, roomIds, startAt, endAt) {
  if (!Array.isArray(roomIds) || !roomIds.length) fail('请至少选择一间客房。');
  if (new Set(roomIds).size !== roomIds.length) fail('客房选择重复。');
  const stay = normalizeStay(db, mode, startAt, endAt);
  const lines = [];
  for (const id of roomIds) {
    const room = needRoom(db, id);
    const quote = quoteRoom(db, room, stay);
    if (quote.status !== 'AVAILABLE') fail(`${room.room_no} ${quote.message}，请换房或调整时段。`, 409);
    lines.push(...quote.lines);
  }
  return { stay, lines, total: lines.reduce((n, l) => n + l.amount, 0) };
}
function groupTotals(db, g) {
  const total = db.charges.filter(c => c.group_id === g.id).reduce((n, c) => n + c.amount, 0);
  const net_paid = db.payments.filter(p => p.group_id === g.id).reduce((n, p) => n + p.amount, 0);
  return { total, net_paid, balance: total - net_paid };
}
function needGroup(db, id) { const g = db.groups.find(x => x.id === id); if (!g) fail('团队订单不存在。'); return g; }
function needBooking(db, id) { const b = db.bookings.find(x => x.id === id); if (!b) fail('住宿明细不存在。'); return b; }
function needRoom(db, id) {
  const room = db.rooms.find(r => r.id === id && !r.retired);
  if (!room) fail('客房不存在或已移除。', 404);
  return room;
}
function guestVerified(db, g) {
  if (!g || g.verification_result !== 'VERIFIED') return false;
  return !g.verification_valid_until || g.verification_valid_until > clockStr(db);
}

// ---------- 返回给前端的数据 ----------
function buildState(db, user, csrf) {
  const clock = clockStr(db);
  const today = dateOf(clock);
  const inHouse = new Map(db.bookings.filter(b => b.status === 'IN_HOUSE').map(b => [b.room_id, b]));
  const groupName = id => db.groups.find(g => g.id === id);
  const rooms = db.rooms.filter(r => !r.retired).map(r => {
    const t = roomType(db, r);
    const p = priceFor(db, t.id, today);
    const b = inHouse.get(r.id);
    let current_state = 'AVAILABLE';
    if (!Number(r.active)) current_state = 'PAUSED';
    else if (b) current_state = 'OCCUPIED';
    else if (r.clean_state === 'DIRTY') current_state = 'DIRTY';
    else if (activeMaintenance(db, r.id)) current_state = 'MAINTENANCE';
    const occupant_group = b && user.role !== 'HOUSEKEEPER' ? groupName(b.group_id)?.name || '' : '';
    return { ...r, room_type_name: t.name, capacity: t.capacity, nightly_rate: p.nightly, hourly_rate: p.hourly, current_state, occupant_group };
  }).sort((a, b) => a.room_no.localeCompare(b.room_no));
  const byNewest = (a, b) => String(b.created_at).localeCompare(String(a.created_at));
  const common = {
    mode: MODE_LABEL, database: db.__storage, clock, csrf,
    user: { id: user.id, username: user.username, display_name: user.display_name, role: user.role, employee_id: user.employee_id },
    rooms, room_types: db.room_types,
    tasks: db.tasks.map(t => ({ ...t, room_no: db.rooms.find(r => r.id === t.room_id)?.room_no || '—' })).sort(byNewest),
    maintenance: db.maintenance.map(m => ({ ...m, room_no: db.rooms.find(r => r.id === m.room_id)?.room_no }))
      .sort((a, b) => b.start_at.localeCompare(a.start_at)),
    calendar: [...db.calendar].sort((a, b) => b.stay_date.localeCompare(a.stay_date)),
  };
  if (user.role === 'HOUSEKEEPER') {
    return { ...common, guests: [], bookings: [], groups: [], charges: [], payments: [], users: [],
      archives: [], adjustments: [], reconciliations: [], rates: [] };
  }
  const guests = [...db.guests].sort(byNewest);
  const protectedGuests = user.role === 'AUDITOR' ? guests.map(guest => ({
    id: guest.id, name: guest.name, document_type: guest.document_type,
    verification_result: guest.verification_result, verification_valid_until: guest.verification_valid_until,
    phone: guest.phone.length > 5 ? guest.phone.slice(0, 3) + '****' + guest.phone.slice(-2) : '****',
  })) : guests;
  const bookings = db.bookings.map(b => {
    const room = db.rooms.find(r => r.id === b.room_id);
    const guest = db.guests.find(g => g.id === b.guest_id);
    return { ...b, room_no: room?.room_no || '—', guest_name: guest?.name || '—', group_no: groupName(b.group_id)?.group_no || '—' };
  }).sort((a, b) => b.start_at.localeCompare(a.start_at));
  const groups = db.groups.map(g => ({ ...g, ...groupTotals(db, g), booking_count: db.bookings.filter(b => b.group_id === g.id).length }))
    .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.group_no.localeCompare(a.group_no));
  return {
    ...common,
    guests: protectedGuests,
    groups,
    bookings,
    charges: [...db.charges].sort((a, b) => a.service_at.localeCompare(b.service_at)),
    payments: [...db.payments].sort(byNewest),
    rates: [...db.rates].sort((a, b) => b.stay_date.localeCompare(a.stay_date)),
    adjustments: db.adjustments.map(a => ({ ...a, group_no: groupName(a.group_id)?.group_no || '—', requester_name: db.users.find(u => u.id === a.requested_by)?.display_name || a.requested_by })).sort(byNewest),
    reconciliations: [...db.reconciliations].sort(byNewest),
    users: user.role === 'MANAGER' ? db.users.map(({ id, employee_id, username, display_name, role, active, created_at }) =>
      ({ id, employee_id, username, display_name, role, active, created_at })) : [],
    archives: user.role === 'MANAGER' ? [...db.archives].sort(byNewest) : [],
  };
}

// ---------- 业务操作 ----------
const actions = {
  room_availability(db, user, p) {
    const stay = normalizeStay(db, p.mode, p.start_at, p.end_at);
    const rooms = db.rooms.filter(room => !room.retired).map(room => {
      const { status, lines, total } = quoteRoom(db, room, stay);
      return { id: room.id, room_no: room.room_no, room_type_name: roomType(db, room).name, status, total, lines };
    });
    return { rooms };
  },

  quote(db, user, p) {
    const q = quoteRooms(db, p.mode, p.room_ids, p.start_at, p.end_at);
    return { total: q.total, lines: q.lines.map(({ room_id, room_no, description, amount }) => ({ room_id, room_no, description, amount })) };
  },

  create_group(db, user, p) {
    const name = str(p.name, 80, '团队或订单名称');
    const requestNo = str(p.request_no, 40, '预订业务号');
    const existing = db.groups.find(g => g.request_no === requestNo);
    if (existing) return { id: existing.id, group_no: existing.group_no, duplicate: true };
    const guest = db.guests.find(g => g.id === p.guest_id);
    if (!guest) fail('请选择已登记的联系人。');
    const q = quoteRooms(db, p.mode, p.room_ids, p.start_at, p.end_at);
    if (p.expected_total !== undefined && p.expected_total !== q.total) fail('房价已更新，请确认新的合计金额。', 409);
    const now = clockStr(db);
    const group = { id: uid('grp'), group_no: nextGroupNo(db, dateOf(now)), name, status: 'OPEN', contact_guest_id: guest.id, archived: false, request_no: requestNo, created_at: now };
    db.groups.push(group);
    for (const roomId of p.room_ids) {
      const booking = { id: uid('bk'), group_id: group.id, room_id: roomId, guest_id: guest.id, guest_ids: [guest.id], mode: p.mode, start_at: q.stay.start, end_at: q.stay.end, status: 'RESERVED', checked_in_at: '', checked_out_at: '', created_at: now };
      db.bookings.push(booking);
      for (const l of q.lines.filter(x => x.room_id === roomId)) {
        db.charges.push({ id: uid('ch'), group_id: group.id, booking_id: booking.id, kind: 'ROOM', description: `${l.room_no} · ${l.description}`, amount: l.amount, service_at: l.service_at, created_at: now, created_by: user.id });
      }
    }
    audit(db, user, 'create_group', `${group.group_no} ${name}，${p.room_ids.length} 间，${yuan(q.total)}`);
    return { id: group.id, group_no: group.group_no, total: q.total };
  },

  register_guest(db, user, p) {
    const name = str(p.name, 80, '客户姓名');
    const phone = str(p.phone, 24, '联系电话');
    if (!['ID_CARD', 'PASSPORT', 'OTHER'].includes(p.document_type)) fail('请选择证件类型。');
    const last4 = str(p.document_last4, 4, '证件后四位');
    if (!/^[0-9A-Za-z]{4}$/.test(last4)) fail('证件后四位须为 4 个数字或字母。');
    const guest = { id: uid('g'), name, phone, document_type: p.document_type, document_last4: last4.toUpperCase(), verification_result: '', verification_valid_until: '', created_at: clockStr(db) };
    db.guests.push(guest);
    audit(db, user, 'register_guest', name);
    return { id: guest.id };
  },

  verify_guest(db, user, p) {
    const guest = db.guests.find(g => g.id === p.guest_id);
    if (!guest) fail('客户不存在。');
    if (!['VERIFIED', 'REJECTED'].includes(p.result)) fail('请选择核验结果。');
    const reference = str(p.reference, 100, '核验记录编号');
    guest.verification_result = p.result;
    guest.verification_reference = reference;
    guest.verified_by = user.id;
    guest.verified_at = clockStr(db);
    guest.verification_valid_until = '';
    audit(db, user, 'verify_guest', `${guest.name} ${p.result}`);
    return { id: guest.id };
  },

  add_guest(db, user, p) {
    const b = needBooking(db, p.booking_id);
    if (!['RESERVED', 'IN_HOUSE'].includes(b.status)) fail('只能为待入住或在住的客房添加同住人。');
    const guest = db.guests.find(g => g.id === p.guest_id);
    if (!guest) fail('请选择已登记的客户。');
    b.guest_ids ||= [b.guest_id];
    if (b.guest_ids.includes(guest.id)) fail('该客户已在此客房的入住名单中。');
    const capacity = roomType(db, needRoom(db, b.room_id)).capacity;
    if (b.guest_ids.length >= capacity) fail(`该客房最多入住 ${capacity} 人。`);
    if (b.status === 'IN_HOUSE' && !guestVerified(db, guest)) fail(`${guest.name} 尚未通过核验，请先在「客户与核验」中完成人工核验。`);
    b.guest_ids.push(guest.id);
    audit(db, user, 'add_guest', `${b.id} + ${guest.name}`);
    return { id: b.id };
  },

  checkin(db, user, p) {
    const b = needBooking(db, p.booking_id);
    if (b.status !== 'RESERVED') fail('只有待入住的明细可以办理入住。');
    const room = needRoom(db, b.room_id);
    const now = clockMs(db);
    if (dateOf(fmt(now)) < dateOf(b.start_at)) fail(`未到入住日期（${b.start_at.replace('T', ' ')}），请调整演示时钟或修改预订。`);
    if (now >= toMs(b.end_at)) fail('已超过计划离店时间，不能再办理入住。');
    if (!Number(room.active)) fail(`${room.room_no} 已停用。`);
    if (room.clean_state === 'DIRTY') fail(`${room.room_no} 待保洁，清洁完成后才能入住。`);
    if (activeMaintenance(db, room.id)) fail(`${room.room_no} 正在维修。`);
    const other = db.bookings.find(x => x.room_id === room.id && x.status === 'IN_HOUSE' && x.id !== b.id);
    if (other) fail(`${room.room_no} 仍有在住客人，请先办理退房。`);
    const unverified = (b.guest_ids || [b.guest_id]).map(id => db.guests.find(g => g.id === id)).filter(g => !guestVerified(db, g));
    if (unverified.length) fail(`${unverified.map(g => g?.name || '未知客户').join('、')} 尚未通过核验，请先在「客户与核验」中完成人工核验。`);
    b.status = 'IN_HOUSE';
    b.checked_in_at = fmt(now);
    audit(db, user, 'checkin', `${room.room_no} ${b.id}`);
    return { id: b.id };
  },

  extend(db, user, p) {
    const b = needBooking(db, p.booking_id);
    if (b.status !== 'IN_HOUSE') fail('只有在住客房可以续住。');
    const room = needRoom(db, b.room_id);
    const oldEnd = toMs(b.end_at);
    let newEnd = toMs(p.end_at, '新的离店时间');
    const lines = [];
    if (b.mode === 'NIGHT') {
      const ed = dateOf(fmt(newEnd));
      newEnd = toMs(`${ed}T12:00`);
      if (newEnd <= oldEnd) fail('新的离店日期必须晚于原离店日期。');
      for (let day = dateOf(b.end_at); day < ed; day = addDays(day, 1)) {
        if (!isOpen(db, room.room_type_id, day)) fail(`${room.room_no} 在 ${day} 暂停预订，不能续住。`);
        lines.push({ description: `${room.room_no} · ${day} 续住房费`, amount: priceFor(db, room.room_type_id, day).nightly, service_at: `${day}T14:00` });
      }
    } else {
      if (new Date(newEnd).getUTCMinutes() % 15) fail('小时房的时间须为 15 分钟刻度。');
      if (newEnd <= oldEnd) fail('新的离店时间必须晚于原离店时间。');
      const minutes = (newEnd - oldEnd) / 60000;
      const hourly = priceFor(db, room.room_type_id, dateOf(b.end_at)).hourly;
      lines.push({ description: `${room.room_no} · 小时房续住 ${minutes / 60} 小时`, amount: Math.round(hourly * minutes / 60), service_at: b.end_at });
    }
    const conflict = findConflict(db, room.id, oldEnd, newEnd, b.id);
    if (conflict) fail(`${room.room_no} ${conflict.message}，不能续住，可考虑换房。`);
    const now = clockStr(db);
    for (const l of lines) db.charges.push({ id: uid('ch'), group_id: b.group_id, booking_id: b.id, kind: 'ROOM', ...l, created_at: now, created_by: user.id });
    b.end_at = fmt(newEnd);
    audit(db, user, 'extend', `${room.room_no} → ${b.end_at}`);
    return { id: b.id };
  },

  change_room(db, user, p) {
    const b = needBooking(db, p.booking_id);
    if (b.status !== 'IN_HOUSE') fail('只有在住客房可以换房。');
    const reason = str(p.reason, 200, '换房原因');
    const from = needRoom(db, b.room_id);
    const to = needRoom(db, p.room_id);
    if (to.id === from.id) fail('请选择不同的目标客房。');
    if (!Number(to.active)) fail(`${to.room_no} 已停用。`);
    if (to.clean_state === 'DIRTY') fail(`${to.room_no} 待保洁，不能换入。`);
    const capacity = roomType(db, to).capacity;
    if ((b.guest_ids || [b.guest_id]).length > capacity) fail(`${to.room_no} 最多入住 ${capacity} 人。`);
    const conflict = findConflict(db, to.id, clockMs(db), Math.max(toMs(b.end_at), clockMs(db) + 15 * 60000), b.id);
    if (conflict) fail(`${to.room_no} ${conflict.message}，换房已撤回。`);
    b.room_id = to.id;
    from.clean_state = 'DIRTY';
    const now = clockStr(db);
    db.tasks.push({ id: uid('task'), room_id: from.id, booking_id: b.id, status: 'PENDING', created_at: now, completed_at: '', completed_by: '' });
    db.room_changes.push({ id: uid('rc'), booking_id: b.id, from_room_id: from.id, to_room_id: to.id, reason, created_at: now, created_by: user.id });
    audit(db, user, 'change_room', `${from.room_no} → ${to.room_no}：${reason}`);
    return { id: b.id };
  },

  checkout(db, user, p) {
    const b = needBooking(db, p.booking_id);
    if (b.status !== 'IN_HOUSE') fail('只有在住客房可以办理退房。');
    const room = needRoom(db, b.room_id);
    const now = clockMs(db);
    const lateMinutes = (now - toMs(b.end_at)) / 60000;
    let lateFee = 0;
    if (lateMinutes > 30) {
      const p2 = priceFor(db, room.room_type_id, dateOf(b.end_at));
      lateFee = b.mode === 'NIGHT' ? Math.min(p2.nightly, Math.ceil(lateMinutes / 60) * p2.hourly) : Math.round(Math.ceil(lateMinutes / 15) * p2.hourly / 4);
      db.charges.push({ id: uid('ch'), group_id: b.group_id, booking_id: b.id, kind: 'LATE', description: `${room.room_no} · 超时 ${Math.ceil(lateMinutes)} 分钟`, amount: lateFee, service_at: fmt(now), created_at: clockStr(db), created_by: user.id });
    }
    b.status = 'CHECKED_OUT';
    b.checked_out_at = fmt(now);
    room.clean_state = 'DIRTY';
    db.tasks.push({ id: uid('task'), room_id: room.id, booking_id: b.id, status: 'PENDING', created_at: clockStr(db), completed_at: '', completed_by: '' });
    audit(db, user, 'checkout', `${room.room_no}${lateFee ? `，超时费 ${yuan(lateFee)}` : ''}`);
    return { id: b.id, late_fee: lateFee };
  },

  cancel_booking(db, user, p) {
    const b = needBooking(db, p.booking_id);
    if (b.status !== 'RESERVED') fail('只能取消尚未入住的明细。');
    const room = needRoom(db, b.room_id);
    const now = clockStr(db);
    for (const c of db.charges.filter(x => x.booking_id === b.id && x.kind === 'ROOM' && x.amount > 0 && !x.reversed)) {
      c.reversed = true;
      db.charges.push({ id: uid('ch'), group_id: b.group_id, booking_id: b.id, kind: 'ROOM', description: `冲销：${c.description}`, amount: -c.amount, service_at: c.service_at, created_at: now, created_by: user.id, reversal_of: c.id });
    }
    b.status = 'CANCELLED';
    const group = needGroup(db, b.group_id);
    if (db.bookings.filter(x => x.group_id === group.id).every(x => x.status === 'CANCELLED') && groupTotals(db, group).balance === 0) group.status = 'CANCELLED';
    audit(db, user, 'cancel_booking', `${room.room_no} ${b.id}`);
    return { id: b.id };
  },

  add_charge(db, user, p) {
    const g = needGroup(db, p.group_id);
    if (g.status !== 'OPEN') fail('只有未结账的团队可以新增消费。');
    const description = str(p.description, 200, '消费说明');
    const amount = money(p.amount, '消费金额');
    let bookingId = '';
    if (p.booking_id) {
      const b = needBooking(db, p.booking_id);
      if (b.group_id !== g.id) fail('关联客房不属于该团队。');
      bookingId = b.id;
    }
    db.charges.push({ id: uid('ch'), group_id: g.id, booking_id: bookingId, kind: 'SERVICE', description, amount, service_at: fmt(clockMs(db)), created_at: clockStr(db), created_by: user.id });
    audit(db, user, 'add_charge', `${g.group_no} ${description} ${yuan(amount)}`);
    return { id: g.id };
  },

  record_payment(db, user, p) {
    const g = needGroup(db, p.group_id);
    if (g.status !== 'OPEN') fail('团队已结账或已取消，不能再登记收退款。');
    const amount = money(p.amount, '收退款金额', { allowNegative: true });
    const reference = str(p.reference, 100, '收退款流水号');
    if (db.payments.some(x => x.provider_ref === reference)) fail('该流水号已登记，请勿重复记账。');
    const { net_paid } = groupTotals(db, g);
    if (amount < 0 && -amount > net_paid) fail(`退款不能超过本团队净已收 ${yuan(net_paid)}。`);
    db.payments.push({ id: uid('pay'), group_id: g.id, amount, method: 'CASH', provider_ref: reference, created_at: clockStr(db), created_by: user.id });
    audit(db, user, 'record_payment', `${g.group_no} ${yuan(amount)}`);
    return { id: g.id };
  },

  create_intent(db, user, p) {
    const g = needGroup(db, p.group_id);
    if (g.status !== 'OPEN') fail('团队已结账或已取消。');
    const amount = money(p.amount, '支付金额');
    const intent = { id: uid('pi'), group_id: g.id, amount, status: 'PENDING', provider_ref: `DEMO-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`, created_at: clockStr(db), created_by: user.id };
    db.intents.push(intent);
    audit(db, user, 'create_intent', `${g.group_no} ${yuan(amount)}`);
    return { id: intent.id, provider_ref: intent.provider_ref, checkout_url: null };
  },

  demo_gateway_pay(db, user, p) {
    const intent = db.intents.find(x => x.id === p.intent_id);
    if (!intent) fail('支付请求不存在。');
    if (intent.status === 'PAID') fail('该支付请求已入账，已阻止重复入账。');
    const g = needGroup(db, intent.group_id);
    if (g.status !== 'OPEN') fail('团队已结账或已取消。');
    intent.status = 'PAID';
    intent.paid_at = clockStr(db);
    db.payments.push({ id: uid('pay'), group_id: g.id, amount: intent.amount, method: 'GATEWAY', provider_ref: intent.provider_ref, created_at: clockStr(db), created_by: user.id });
    audit(db, user, 'demo_gateway_pay', `${g.group_no} ${yuan(intent.amount)}`);
    return { id: intent.id };
  },

  close_group(db, user, p) {
    const g = needGroup(db, p.group_id);
    if (g.status !== 'OPEN') fail('该团队不是未结账状态。');
    const pending = db.bookings.filter(b => b.group_id === g.id && !['CHECKED_OUT', 'CANCELLED'].includes(b.status));
    if (pending.length) fail(`还有 ${pending.length} 间客房未退房或未取消，不能结账。`);
    const totals = groupTotals(db, g);
    if (totals.balance !== 0) fail(`账单余额为 ${yuan(totals.balance)}，须先${totals.balance > 0 ? '收齐款项' : '办理退款'}再结账。`);
    if (db.adjustments.some(a => a.group_id === g.id && a.status === 'PENDING')) fail('该团队还有待审批的调账申请。');
    g.status = 'CLOSED';
    g.closed_at = clockStr(db);
    g.close_snapshot = { ...totals, closed_by: user.id, at: g.closed_at };
    audit(db, user, 'close_group', g.group_no);
    return { id: g.id };
  },

  request_adjustment(db, user, p) {
    const g = needGroup(db, p.group_id);
    if (user.role !== 'MANAGER' && g.status !== 'OPEN') fail('已结账订单的调账须由经理申请，并由另一位经理审批。');
    if (g.status === 'CANCELLED') fail('已取消的团队不能调账。');
    const amount = money(p.amount, '调账金额', { allowNegative: true });
    const reason = str(p.reason, 200, '调账原因');
    db.adjustments.push({ id: uid('adj'), group_id: g.id, amount, reason, status: 'PENDING', requested_by: user.id, created_at: clockStr(db), reviewed_by: '', reviewed_at: '' });
    audit(db, user, 'request_adjustment', `${g.group_no} ${yuan(amount)} ${reason}`);
    return { id: g.id };
  },

  review_adjustment(db, user, p) {
    const a = db.adjustments.find(x => x.id === p.adjustment_id);
    if (!a) fail('调账申请不存在。');
    if (a.status !== 'PENDING') fail('该申请已处理。');
    if (a.requested_by === user.id) fail('不能审批自己提交的调账申请，请由另一位经理审批（演示账号 manager2）。');
    if (!['APPROVED', 'REJECTED'].includes(p.decision)) fail('审批结果不正确。');
    a.status = p.decision;
    a.reviewed_by = user.id;
    a.reviewed_at = clockStr(db);
    if (a.status === 'APPROVED') {
      const g = needGroup(db, a.group_id);
      db.charges.push({ id: uid('ch'), group_id: g.id, booking_id: '', kind: 'ADJUSTMENT', description: `审批调账：${a.reason}`, amount: a.amount, service_at: fmt(clockMs(db)), created_at: clockStr(db), created_by: user.id, adjustment_id: a.id });
      if (g.status === 'CLOSED') { g.status = 'OPEN'; g.reopened_at = clockStr(db); }
    }
    audit(db, user, 'review_adjustment', `${a.id} ${a.status}`);
    return { id: a.id };
  },

  clean(db, user, p) {
    const t = db.tasks.find(x => x.id === p.task_id);
    if (!t) fail('保洁任务不存在。');
    if (t.status !== 'PENDING') fail('该任务已完成。');
    const room = needRoom(db, t.room_id);
    if (db.bookings.some(b => b.room_id === room.id && b.status === 'IN_HOUSE')) fail(`${room.room_no} 有在住客人，不能完成退房保洁。`);
    t.status = 'DONE';
    t.completed_at = clockStr(db);
    t.completed_by = user.id;
    if (!db.tasks.some(x => x.room_id === room.id && x.status === 'PENDING')) room.clean_state = 'CLEAN';
    audit(db, user, 'clean', room.room_no);
    return { id: t.id };
  },

  set_rate(db, user, p) {
    const type = db.room_types.find(t => t.id === p.room_type_id);
    if (!type) fail('请选择房型。');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(p.stay_date || '')) fail('请选择日期。');
    const nightly_rate = money(p.nightly_rate, '每晚价格');
    const hourly_rate = money(p.hourly_rate, '每小时价格');
    const reason = str(p.reason, 200, '调整说明');
    const existing = db.rates.find(r => r.room_type_id === type.id && r.stay_date === p.stay_date);
    if (existing) Object.assign(existing, { nightly_rate, hourly_rate, reason, updated_at: clockStr(db) });
    else db.rates.push({ id: uid('rate'), room_type_id: type.id, stay_date: p.stay_date, nightly_rate, hourly_rate, reason, created_at: clockStr(db) });
    audit(db, user, 'set_rate', `${type.name} ${p.stay_date}`);
    return {};
  },

  set_calendar(db, user, p) {
    const type = db.room_types.find(t => t.id === p.room_type_id);
    if (!type) fail('请选择房型。');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(p.stay_date || '')) fail('请选择日期。');
    const reason = str(p.reason, 200, '设置原因');
    const is_open = p.is_open === true || p.is_open === 'true' || p.is_open === 1 ? 1 : 0;
    const existing = db.calendar.find(r => r.room_type_id === type.id && r.stay_date === p.stay_date);
    if (existing) Object.assign(existing, { is_open, reason, updated_at: clockStr(db) });
    else db.calendar.push({ id: uid('cal'), room_type_id: type.id, stay_date: p.stay_date, is_open, reason, created_at: clockStr(db) });
    audit(db, user, 'set_calendar', `${type.name} ${p.stay_date} ${is_open ? '开放' : '暂停'}`);
    return {};
  },

  create_room(db, user, p) {
    const number = typeof p.room_no === 'string' ? p.room_no.trim() : '';
    if (!/^[a-zA-Z0-9][a-zA-Z0-9-]{0,11}$/.test(number)) fail('房号应为 1 至 12 位字母、数字或短横线，首位须为字母或数字。');
    const roomNo = number.toUpperCase();
    const existing = db.rooms.find(r => r.room_no.toUpperCase() === roomNo);
    if (existing && !existing.retired) fail('该房号已存在，请更换房号。', 409);
    const type = db.room_types.find(t => t.id === p.room_type_id);
    if (!type) fail('请选择有效房型。');
    const owner = db.users.find(u => u.id === p.responsible_user_id && Number(u.active));
    if (!owner) fail('请选择在职负责人。');
    const room = existing || { id: uid('r'), room_no: roomNo };
    Object.assign(room, {
      room_type_id: type.id, employee_id: owner.employee_id,
      active: 1, clean_state: 'CLEAN', retired: false,
    });
    if (!existing) db.rooms.push(room);
    audit(db, user, existing ? 'restore_room' : 'create_room', `${roomNo} · ${type.name} · ${owner.display_name}`);
    return { id: room.id, room_no: roomNo, restored: Boolean(existing) };
  },

  remove_room(db, user, p) {
    const room = needRoom(db, p.room_id);
    if (db.bookings.some(b => b.room_id === room.id && ['RESERVED', 'IN_HOUSE'].includes(b.status))) {
      fail('客房仍有预订或在住客人，请先处理住宿明细。', 409);
    }
    if (db.tasks.some(t => t.room_id === room.id && t.status === 'PENDING')) {
      fail('请先完成该客房的保洁任务。', 409);
    }
    const now = clockMs(db);
    if (db.maintenance.some(m => m.room_id === room.id && m.status === 'PLANNED' && toMs(m.end_at) > now)) {
      fail('客房仍有未结束的维修计划，请先处理维修。', 409);
    }
    room.active = 0;
    room.retired = true;
    audit(db, user, 'remove_room', room.room_no);
    return { id: room.id };
  },

  update_room(db, user, p) {
    const room = needRoom(db, p.room_id);
    const target = db.users.find(u => u.id === p.responsible_user_id && Number(u.active));
    if (!target) fail('请选择在职的客房负责人。');
    const active = p.active === true || p.active === 'true' ? 1 : 0;
    if (!active && Number(room.active)) {
      const busy = db.bookings.find(b => b.room_id === room.id && ['RESERVED', 'IN_HOUSE'].includes(b.status));
      if (busy) fail(`${room.room_no} 还有${busy.status === 'IN_HOUSE' ? '在住' : '未入住的预订'}，不能停用。`);
    }
    room.employee_id = target.employee_id;
    room.active = active;
    audit(db, user, 'update_room', `${room.room_no} 负责人 ${target.display_name}，${active ? '运营' : '停用'}`);
    return { id: room.id };
  },

  schedule_maintenance(db, user, p) {
    const room = needRoom(db, p.room_id);
    const start = toMs(p.start_at, '开始时间'), end = toMs(p.end_at, '结束时间');
    if (end <= start) fail('结束时间必须晚于开始时间。');
    const reason = str(p.reason, 200, '维修原因');
    const conflict = findConflict(db, room.id, start, end);
    if (conflict) fail(`${room.room_no} ${conflict.message}。`);
    db.maintenance.push({ id: uid('mt'), room_id: room.id, start_at: fmt(start), end_at: fmt(end), reason, status: 'PLANNED', created_at: clockStr(db), created_by: user.id });
    audit(db, user, 'schedule_maintenance', `${room.room_no} ${fmt(start)}~${fmt(end)}`);
    return {};
  },

  cancel_maintenance(db, user, p) {
    const m = db.maintenance.find(x => x.id === p.maintenance_id);
    if (!m) fail('维修计划不存在。');
    if (m.status !== 'PLANNED') fail('该计划已取消。');
    m.status = 'CANCELLED';
    m.cancelled_at = clockStr(db);
    audit(db, user, 'cancel_maintenance', m.id);
    return {};
  },

  set_clock(db, user, p) {
    const target = toMs(p.now, '新的营业时刻');
    const real = Math.floor((Date.now() + 8 * 3600e3) / 60000) * 60000;
    if (Math.abs(target - real) > 366 * 86400000) fail('演示时钟只能调整到真实时间前后一年以内。');
    if (target < clockMs(db) - 60000) fail('营业时钟不能往回调，请选择当前营业时刻之后的时间。');
    db.clock_offset_ms = target - real;
    audit(db, user, 'set_clock', fmt(target));
    return { clock: clockStr(db) };
  },

  close_business_day(db, user) {
    const now = clockMs(db);
    const overdue = db.bookings.filter(b => b.status === 'IN_HOUSE' && toMs(b.end_at) < now);
    if (overdue.length) fail(`还有 ${overdue.length} 间逾期未退：${overdue.map(b => db.rooms.find(r => r.id === b.room_id)?.room_no).join('、')}，请先办理退房或续住。`);
    const day = dateOf(fmt(now));
    if (db.day_closes.some(d => d.business_date === day)) fail(`${day} 已完成日结。`);
    db.day_closes.push({ business_date: day, closed_at: clockStr(db), closed_by: user.id });
    audit(db, user, 'close_business_day', day);
    return { message: `${day} 营业日结完成。` };
  },

  async create_user(db, user, p) {
    const username = str(p.username, 60, '登录账号');
    if (!/^[A-Za-z0-9_.-]{3,60}$/.test(username)) fail('登录账号只能包含字母、数字、下划线、点和短横线，至少 3 位。');
    if (db.users.some(u => u.username.toLowerCase() === username.toLowerCase())) fail('该登录账号已存在。');
    const display_name = str(p.display_name, 80, '显示姓名');
    if (typeof p.role !== 'string' || !Object.hasOwn(ROLE_LABELS, p.role)) fail('请选择岗位。');
    const password = String(p.password || '');
    if (password.length < 12) fail('初始密码至少 12 个字符。');
    if (password.length > 128) fail('密码过长。');
    const employee_id = `E${String(db.users.length + 1).padStart(3, '0')}`;
    db.users.push({ id: uid('u'), employee_id, username, display_name, role: p.role, password_hash: await hashPassword(password), active: 1, created_at: clockStr(db) });
    audit(db, user, 'create_user', `${username} ${p.role}`);
    return {};
  },

  set_user_active(db, user, p) {
    const target = db.users.find(u => u.id === p.user_id);
    if (!target) fail('账号不存在。');
    if (target.id === user.id) fail('不能停用当前登录的账号。');
    const active = p.active === true || p.active === 'true' ? 1 : 0;
    if (!active && target.role === 'MANAGER' && db.users.filter(u => u.role === 'MANAGER' && Number(u.active)).length <= 1) fail('不能停用最后一位经理。');
    target.active = active;
    if (!active) for (const [token, s] of Object.entries(db.sessions)) if (s.user_id === target.id) delete db.sessions[token];
    audit(db, user, 'set_user_active', `${target.username} ${active ? '启用' : '停用'}`);
    return {};
  },

  reconcile(db, user, p) {
    const text = String(p.csv || '').replace(/^\uFEFF/, '').trim();
    if (!text) fail('请粘贴 CSV 内容或选择 CSV 文件。');
    if (text.length > 1024 * 1024) fail('CSV 内容不能超过 1 MB。');
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const header = lines.shift().toLowerCase().replace(/\s/g, '');
    if (header !== 'reference,amount') fail('第一行列名必须是 reference,amount。');
    if (lines.length > 2000) fail('一次最多导入 2000 行。');
    const now = clockStr(db);
    const seen = new Set();
    const counts = { MATCH: 0, MISMATCH: 0, MISSING_LOCAL: 0, MISSING_PROVIDER: 0 };
    lines.forEach((line, i) => {
      const [refRaw, amtRaw] = line.split(',');
      const reference = String(refRaw || '').trim().replace(/^"|"$/g, '');
      if (!reference) fail(`第 ${i + 2} 行缺少流水号。`);
      let provider_amount;
      try { provider_amount = money(String(amtRaw || '').trim().replace(/^"|"$/g, ''), `第 ${i + 2} 行金额`, { allowNegative: true, allowZero: true }); } catch (e) { fail(e.message); }
      seen.add(reference);
      const local = db.payments.filter(x => x.provider_ref === reference);
      const local_amount = local.reduce((n, x) => n + x.amount, 0);
      const result = !local.length ? 'MISSING_LOCAL' : local_amount === provider_amount ? 'MATCH' : 'MISMATCH';
      counts[result]++;
      db.reconciliations.push({ id: uid('rec'), reference, provider_amount, local_amount, result, created_at: now, created_by: user.id });
    });
    for (const pay of db.payments.filter(x => x.method === 'GATEWAY' && !seen.has(x.provider_ref))) {
      counts.MISSING_PROVIDER++;
      db.reconciliations.push({ id: uid('rec'), reference: pay.provider_ref, provider_amount: 0, local_amount: pay.amount, result: 'MISSING_PROVIDER', created_at: now, created_by: user.id });
    }
    if (db.reconciliations.length > 1000) db.reconciliations = db.reconciliations.slice(-1000);
    audit(db, user, 'reconcile', JSON.stringify(counts));
    return { message: `对账完成：一致 ${counts.MATCH} 条，金额不符 ${counts.MISMATCH} 条，本地缺失 ${counts.MISSING_LOCAL} 条，外部缺失 ${counts.MISSING_PROVIDER} 条。` };
  },

  async archive(db, user, p) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(p.before || '')) fail('请选择归档日期。');
    const targets = db.groups.filter(g => g.status === 'CLOSED' && !g.archived && dateOf(g.closed_at || g.created_at) < p.before && !db.adjustments.some(a => a.group_id === g.id && a.status === 'PENDING'));
    for (const g of targets) {
      const snapshot = JSON.stringify({ group: g, bookings: db.bookings.filter(b => b.group_id === g.id), charges: db.charges.filter(c => c.group_id === g.id), payments: db.payments.filter(x => x.group_id === g.id) });
      g.archived = true;
      db.archives.push({ id: uid('arc'), group_id: g.id, sha256: await sha256(snapshot), created_at: clockStr(db), created_by: user.id });
    }
    audit(db, user, 'archive', `${targets.length} 笔，早于 ${p.before}`);
    return { message: targets.length ? `已归档 ${targets.length} 笔已结账订单。` : `没有 ${p.before} 之前结账且可归档的订单。` };
  },

  unarchive(db, user, p) {
    const g = needGroup(db, p.group_id);
    if (!g.archived) fail('该订单没有归档。');
    const reason = str(p.reason, 200, '恢复原因');
    g.archived = false;
    db.archives = db.archives.filter(a => a.group_id !== g.id);
    audit(db, user, 'unarchive', `${g.group_no}：${reason}`);
    return {};
  },

  async backup_drill(db, user) {
    const { sessions, ...data } = db;
    const backup = JSON.stringify(data);
    const digest = await sha256(backup);
    const restored = JSON.parse(backup);
    const keys = ['groups', 'bookings', 'charges', 'payments', 'adjustments', 'guests', 'rooms'];
    const rows = keys.map(k => `${k}: 当前 ${db[k].length} 行 / 恢复 ${restored[k].length} 行`);
    const sumNow = db.charges.reduce((n, c) => n + c.amount, 0) - db.payments.reduce((n, x) => n + x.amount, 0);
    const sumRestored = restored.charges.reduce((n, c) => n + c.amount, 0) - restored.payments.reduce((n, x) => n + x.amount, 0);
    const passed = keys.every(k => db[k].length === restored[k].length) && sumNow === sumRestored && (await sha256(JSON.stringify(restored))) === digest;
    audit(db, user, 'backup_drill', passed ? '通过' : '未通过');
    return { passed, details: [...rows, `应收减净收：当前 ${yuan(sumNow)} / 恢复 ${yuan(sumRestored)}`, `快照 SHA256：${digest}`, `快照大小：${(backup.length / 1024).toFixed(1)} KB`].join('\n'), backup_file: `内存快照（${db.__storage}）` };
  },
};

// ---------- 请求入口 ----------
export async function handle(request, env = {}) {
  try {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '');
    const method = request.method.toUpperCase();
    if (method === 'POST') {
      const origin = request.headers.get('Origin');
      if ((origin && origin !== url.origin) || request.headers.get('Sec-Fetch-Site') === 'cross-site') {
        fail('拒绝跨站请求。', 403);
      }
      const mime = request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase();
      if (mime !== 'application/json') fail('请求须使用 application/json。', 415);
      if (Number(request.headers.get('Content-Length')) > 1048576) fail('请求内容过大。', 413);
    }
    const { db, original } = await loadDb(env);
    db.__storage = env.DB ? 'Cloudflare D1 数据库' : '临时内存（未绑定数据库，数据可能被重置）';
    const persist = async () => {
      const { __storage, ...rest } = db;
      await saveDb(env, rest, original);
    };

    if (path === '/api/health' && method === 'GET') {
      return json({ ok: true, data: { mode: 'demo', database: db.__storage, clock: clockStr(db) } });
    }

    let body = {};
    if (method === 'POST') {
      const text = await request.text();
      if (new TextEncoder().encode(text).length > 1048576) fail('请求内容过大。', 413);
      try { body = text ? JSON.parse(text) : {}; } catch { fail('请求格式不正确。'); }
      if (!body || typeof body !== 'object' || Array.isArray(body)) fail('请输入有效的 JSON 对象。');
    }

    if (path === '/api/login' && method === 'POST') {
      if (typeof body.username !== 'string' || typeof body.password !== 'string'
          || body.username.length > 60 || body.password.length > 128) fail('用户名或密码格式无效。');
      const username = body.username.trim();
      const password = body.password;
      const user = db.users.find(u => u.username.toLowerCase() === username.toLowerCase());
      const now = Date.now();
      if (user?.locked_until > now) fail('登录暂时锁定，请稍后再试。', 429);
      const valid = await checkPassword(password, user?.password_hash || db.users[0].password_hash);
      if (!user || !Number(user.active) || !valid) {
        if (user && Number(user.active)) {
          user.failed_count = (user.failed_count || 0) + 1;
          if (user.failed_count >= 5) {
            user.locked_until = now + 15 * 60000;
            user.failed_count = 0;
          }
          await persist();
        }
        fail('用户名或密码不正确。', 401);
      }
      user.failed_count = 0;
      user.locked_until = 0;
      const csrf = hex(crypto.getRandomValues(new Uint8Array(16)));
      const session = { user_id: user.id, csrf, expires: Date.now() + SESSION_HOURS * 3600e3 };
      const token = hex(crypto.getRandomValues(new Uint8Array(24)));
      const previous = currentSession(db, request);
      if (previous) delete db.sessions[previous.token];
      db.sessions[token] = session;
      audit(db, user, 'login', '');
      await persist();
      return json({ ok: true, data: { csrf, user: { id: user.id, username: user.username, display_name: user.display_name, role: user.role } } }, 200, { 'Set-Cookie': sessionCookie(request, token, SESSION_HOURS * 3600) });
    }

    const auth = currentSession(db, request);
    if (!auth) fail('登录已失效，请重新登录。', 401);
    if (method === 'POST' && request.headers.get('X-CSRF-Token') !== auth.session.csrf) {
      fail('页面已过期，请刷新后重试。', 403);
    }
    if (path === '/api/logout' && method === 'POST') {
      delete db.sessions[auth.token];
      await persist();
      return json({ ok: true, data: {} }, 200, { 'Set-Cookie': sessionCookie(request, '', 0) });
    }

    if (path === '/api/state' && method === 'GET') {
      return json({ ok: true, data: buildState(db, auth.user, auth.session.csrf) });
    }

    if (path === '/api/action' && method === 'POST') {
      const action = String(body.action || '');
      const handler = Object.prototype.hasOwnProperty.call(actions, action) ? actions[action] : null;
      if (!handler) fail('此操作尚未开放。', 404);
      if (!can(auth.user, action)) fail('当前账号没有此操作权限。', 403);
      const result = await handler(db, auth.user, body.payload && typeof body.payload === 'object' ? body.payload : {});
      if (action !== 'room_availability' && action !== 'quote') await persist();
      return json({ ok: true, data: result ?? {} });
    }

    fail('接口不存在。', 404);
  } catch (err) {
    if (err instanceof HttpError) return json({ ok: false, error: err.message }, err.status);
    console.error(err);
    return json({ ok: false, error: '服务器处理失败，请稍后重试。' }, 500);
  }
}
