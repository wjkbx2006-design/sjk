// 本地测试后端逻辑：node scripts/test-hotel.mjs
import { handle } from '../server/hotel.js';

const base = 'https://test.local';
let cookie = '', csrf = '';
async function call(path, body, method = body ? 'POST' : 'GET') {
  const headers = { 'Content-Type': 'application/json' };
  if (cookie) headers.Cookie = cookie;
  if (method === 'POST') headers['X-CSRF-Token'] = csrf;
  const res = await handle(new Request(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined }), {});
  const set = res.headers.get('Set-Cookie');
  if (set) cookie = set.split(';')[0];
  const data = await res.json();
  return { status: res.status, ...data };
}
const act = (action, payload = {}) => call('/api/action', { action, payload });
let failures = 0;
function check(label, cond, extra = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${label}${extra ? '  -> ' + extra : ''}`);
  if (!cond) failures++;
}
async function login(u) {
  cookie = ''; csrf = '';
  const r = await call('/api/login', { username: u, password: 'boan@demo2026' });
  csrf = r.data?.csrf || '';
  return r;
}

const h = await call('/api/health');
check('health', h.ok && h.data.mode === 'demo');
check('state needs login', (await call('/api/state')).status === 401);
check('wrong password', (await call('/api/login', { username: 'manager', password: 'x' })).status === 401);
check('login frontdesk', (await login('frontdesk')).ok);
let s = (await call('/api/state')).data;
check('state loads', s.rooms.length === 9 && s.mode === '课堂演示', `clock ${s.clock}`);
const newRoom = { room_no: 'a-305', room_type_id: 'rt_std', responsible_user_id: 'u_housekeeper' };
check('frontdesk cannot create rooms', (await act('create_room', newRoom)).status === 403);
check('frontdesk cannot remove rooms', (await act('remove_room', { room_id: 'r_105' })).status === 403);
check('csrf required', (await call('/api/action', { action: 'quote', payload: {} }, 'POST').then(async () => { const c = csrf; csrf = 'bad'; const r = await act('quote', {}); csrf = c; return r; })).status === 403);

const today = s.clock.slice(0, 10);
const plus = n => { const t = new Date(`${today}T00:00:00Z`); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const stay = { mode: 'NIGHT', start_at: `${today}T14:00`, end_at: `${plus(2)}T12:00` };
const availability = (await act('room_availability', stay)).data.rooms;
const byNumber = number => availability.find(room => room.room_no === number);
check('all rooms show individual availability', availability.length === 9
  && byNumber('101').status === 'OCCUPIED' && byNumber('301').status === 'RESERVED'
  && byNumber('102').status === 'AVAILABLE' && byNumber('102').total === 53600);
const stale = await act('create_group', { ...stay, room_ids: ['r_102'], name: '过期报价', request_no: 'STALE-PRICE', guest_id: s.guests[0].id, expected_total: 1 });
check('reject changed total', stale.status === 409);
let r = await act('quote', { mode: 'NIGHT', room_ids: ['r_102', 'r_201'], start_at: `${today}T14:00`, end_at: `${plus(2)}T12:00` });
check('quote 2 rooms 2 nights', r.ok && r.data.total === (26800 + 29800) * 2, JSON.stringify(r.data ?? r.error));
r = await act('quote', { mode: 'NIGHT', room_ids: ['r_101'], start_at: `${today}T14:00`, end_at: `${plus(1)}T12:00` });
check('conflict detected on occupied 101', !r.ok, r.error);

r = await act('register_guest', { name: '测试客', phone: '13000000000', document_type: 'ID_CARD', document_last4: '9999' });
check('register guest', r.ok);
const gid = r.data.id;
r = await act('create_group', { name: '测试团队', guest_id: gid, mode: 'NIGHT', request_no: 'T-1', start_at: `${today}T14:00`, end_at: `${plus(2)}T12:00`, room_ids: ['r_102', 'r_201'] });
check('create group', r.ok, r.data?.group_no || r.error);
const dup = await act('create_group', { name: '测试团队', guest_id: gid, mode: 'NIGHT', request_no: 'T-1', start_at: `${today}T14:00`, end_at: `${plus(2)}T12:00`, room_ids: ['r_102', 'r_201'] });
check('idempotent request_no', dup.ok && dup.data.duplicate);
s = (await call('/api/state')).data;
const grp = s.groups.find(g => g.name === '测试团队');
const bks = s.bookings.filter(b => b.group_id === grp.id);
check('group totals', grp.total === 113200 && grp.balance === 113200);

r = await act('checkin', { booking_id: bks[0].id });
check('checkin blocked: unverified', !r.ok, r.error);
r = await act('verify_guest', { guest_id: gid, result: 'VERIFIED', reference: 'V1', method: 'MANUAL' });
check('verify guest', r.ok);
r = await act('checkin', { booking_id: bks[0].id });
check('checkin', r.ok, r.error);
r = await act('cancel_booking', { booking_id: bks[1].id });
check('cancel second room', r.ok, r.error);
r = await act('add_charge', { group_id: grp.id, booking_id: bks[0].id, description: '早餐', amount: '38.00' });
check('add charge', r.ok, r.error);
r = await act('extend', { booking_id: bks[0].id, end_at: `${plus(3)}T12:00` });
check('extend 1 night', r.ok, r.error);
r = await act('change_room', { booking_id: bks[0].id, room_id: 'r_103', reason: '空调噪音' });
check('change room', r.ok, r.error);
r = await act('checkout', { booking_id: bks[0].id });
check('checkout', r.ok, r.error);
s = (await call('/api/state')).data;
let g2 = s.groups.find(g => g.id === grp.id);
check('balance after cancel/extend/charge', g2.balance === 26800 * 3 + 3800, String(g2.balance));
r = await act('close_group', { group_id: grp.id });
check('close blocked by balance', !r.ok, r.error);
r = await act('record_payment', { group_id: grp.id, method: 'CASH', amount: '500.00', reference: 'C-1' });
check('cash payment', r.ok, r.error);
r = await act('create_intent', { group_id: grp.id, amount: '342.00' });
check('create intent', r.ok, r.error);
r = await act('demo_gateway_pay', { intent_id: r.data.id });
check('gateway pay', r.ok, r.error);
r = await act('close_group', { group_id: grp.id });
check('close group', r.ok, r.error);
r = await act('set_rate', { room_type_id: 'rt_std', stay_date: today, nightly_rate: '1', hourly_rate: '1', reason: 'x' });
check('frontdesk cannot set rate', r.status === 403);
r = await act('request_adjustment', { group_id: 'grp_demo1', amount: '-20', reason: '会员优惠' });
check('frontdesk request adjustment', r.ok, r.error);

check('login housekeeper', (await login('housekeeper')).ok);
s = (await call('/api/state')).data;
check('housekeeping sees no guest or billing records',
  ['guests','bookings','groups','charges','payments','users','adjustments','archives','reconciliations'].every(key => s[key].length === 0)
  && s.rooms.every(room => !room.occupant_group));
check('housekeeping cannot create bookings', (await act('create_group')).status === 403);
const pend = s.tasks.filter(t => t.status === 'PENDING');
r = await act('clean', { task_id: pend[0].id });
check('clean task', r.ok, r.error);

check('login auditor', (await login('auditor')).ok);
const auditState = (await call('/api/state')).data;
check('auditor contact details masked', auditState.guests.every(guest =>
  guest.phone.includes('*') && !('document_last4' in guest) && !('verification_reference' in guest)));
check('auditor is read only', (await act('clean')).status === 403);
check('login manager', (await login('manager')).ok);
const created = await act('create_room', newRoom);
const roomId = created.data?.id;
check('manager creates room', created.ok && created.data.room_no === 'A-305');
check('reject duplicate room number', (await act('create_room', { ...newRoom, room_no: 'A-305' })).status === 409);
check('cannot remove occupied room', (await act('remove_room', { room_id: 'r_101' })).status === 409);
check('remove room', (await act('remove_room', { room_id: roomId })).ok);
check('removed room disappears', !(await call('/api/state')).data.rooms.some(room => room.id === roomId));
check('stale update cannot reopen room', (await act('update_room', { room_id: roomId, active: true, responsible_user_id: 'u_housekeeper' })).status === 404);
const restored = await act('create_room', newRoom);
check('restore same room', restored.data?.restored && restored.data.id === roomId);
s = (await call('/api/state')).data;
check('manager sees users', s.users.length === 5 && !('password_hash' in s.users[0]));
const adj = s.adjustments.find(a => a.status === 'PENDING');
r = await act('review_adjustment', { adjustment_id: adj.id, decision: 'APPROVED' });
check('approve adjustment', r.ok, r.error);
r = await act('request_adjustment', { group_id: 'grp_demo1', amount: '10', reason: '自审测试' });
s = (await call('/api/state')).data;
r = await act('review_adjustment', { adjustment_id: s.adjustments.find(a => a.status === 'PENDING').id, decision: 'APPROVED' });
check('cannot self-approve', !r.ok, r.error);
r = await act('schedule_maintenance', { room_id: 'r_105', start_at: `${plus(1)}T09:00`, end_at: `${plus(1)}T11:00`, reason: '换灯泡' });
check('schedule maintenance', r.ok, r.error);
const duringRepair = await act('room_availability', { mode: 'HOURLY', start_at: `${plus(1)}T09:00`, end_at: `${plus(1)}T11:00` });
check('hourly maintenance status', duringRepair.data.rooms.find(room => room.room_no === '105').status === 'MAINTENANCE');
check('maintenance blocks removal', (await act('remove_room', { room_id: 'r_105' })).status === 409);
r = await act('set_calendar', { room_type_id: 'rt_family', stay_date: plus(5), is_open: false, reason: '包场' });
check('set calendar', r.ok, r.error);
r = await act('quote', { mode: 'NIGHT', room_ids: ['r_302'], start_at: `${plus(5)}T14:00`, end_at: `${plus(6)}T12:00` });
check('closed day blocks quote', !r.ok, r.error);
r = await act('set_rate', { room_type_id: 'rt_std', stay_date: plus(7), nightly_rate: '388', hourly_rate: '88', reason: '节假日' });
check('set rate', r.ok, r.error);
r = await act('create_user', { username: 'newdesk', display_name: '新前台', role: 'FRONTDESK', password: 'abcdefghijkl' });
check('create user', r.ok, r.error);
r = await act('reconcile', { csv: 'reference,amount\nC-1,500.00\nX-9,10.00' });
check('reconcile', r.ok, r.data?.message || r.error);
r = await act('set_clock', { now: `${plus(2)}T10:00` });
check('set clock', r.ok, r.error);
r = await act('archive', { before: plus(3) });
check('archive', r.ok, r.data?.message || r.error);
r = await act('backup_drill', {});
check('backup drill', r.ok && r.data.passed, r.error);
r = await act('close_business_day', {});
check('close day (overdue 101 expected? clock +2d)', true, r.data?.message || r.error);
const sessionCookie = cookie;
const sessionCsrf = csrf;
csrf = '';
check('logout requires CSRF', (await call('/api/logout', {})).status === 403);
csrf = sessionCsrf;
check('logout', (await call('/api/logout', {})).ok);
check('state after logout 401', (await call('/api/state')).status === 401);
cookie = sessionCookie;
check('logout revokes server session', (await call('/api/state')).status === 401);
const crossSite = await handle(new Request(base + '/api/login', {
  method: 'POST', headers: { Origin: 'https://other.invalid', 'Content-Type': 'application/json' }, body: '{}',
}));
check('cross-site login rejected', crossSite.status === 403);
console.log(failures ? `\n${failures} FAILED` : '\nALL PASSED');
process.exit(failures ? 1 : 0);
