'use strict';

/* 本地业务工作台。所有状态和金额来自服务端，表单提交后重新读取数据库。 */
const defaultTitle = document.title;
const themePreferenceKey = 'hotel.loginTheme';
let pageTheme = 'dark';
try {
 if (localStorage.getItem(themePreferenceKey) === 'light') pageTheme = 'light';
} catch {
 // The current page can still carry the theme through login.
}
document.documentElement.dataset.theme = pageTheme;

function selectTheme(mode) {
 pageTheme = mode;
 document.documentElement.dataset.theme = mode;
 try {
  localStorage.setItem(themePreferenceKey, mode);
 } catch {
  // The theme remains available in memory for this session.
 }
}
let themeChanging = false;
let pendingTheme;

async function changeThemeFrom(event, mode) {
 const button = event.currentTarget;
 const bounds = button.getBoundingClientRect();
 pendingTheme = {
  mode,
  x: event.detail ? event.clientX : bounds.left + bounds.width / 2,
  y: event.detail ? event.clientY : bounds.top + bounds.height / 2,
 };
 if (themeChanging) return;
 themeChanging = true;
 const root = document.documentElement;
 try {
  while (pendingTheme) {
   const {mode, x, y} = pendingTheme;
   pendingTheme = null;
   if (mode === pageTheme) continue;
   const apply = () => {
    selectTheme(mode);
    const entry = document.querySelector('.login-entry');
    if (entry) {
     entry.dataset.theme = mode;
     loginSmoke?.setTheme(mode === 'dark');
    }
    document.querySelectorAll('[data-mode], [data-workspace-theme]').forEach(option => {
     option.setAttribute('aria-pressed', String((option.dataset.mode || option.dataset.workspaceTheme) === mode));
    });
   };
   if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    apply();
    continue;
   }
   const radius = Math.ceil(Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))) + 2;
   root.style.setProperty('--reveal-origin', `${x}px ${y}px`);
   root.style.setProperty('--reveal-radius', radius + 'px');
   root.classList.add('theme-revealing');
   try {
    await document.startViewTransition(apply).finished;
   } finally {
    root.classList.remove('theme-revealing');
   }
  }
 } finally {
  themeChanging = false;
 }
}
const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => Array.from(root.querySelectorAll(s));
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const h = escapeHTML;
const amount = value => (Number(value || 0) / 100).toLocaleString('zh-CN', {minimumFractionDigits:2, maximumFractionDigits:2});
const yuan = value => `¥${amount(value)}`;
const dt = value => String(value || '').replace('T', ' ').slice(0, 16) || '—';
const date = value => String(value || '').slice(0, 10) || '—';
const sum = (rows, key) => rows.reduce((n, r) => n + Number(r[key] || 0), 0);
const byId = (collection, id) => (state?.[collection] || []).find(r => r.id === id);
const isoDateOffset = (iso, days) => { const t = new Date(`${String(iso).slice(0,10)}T00:00:00Z`); t.setUTCDate(t.getUTCDate()+days); return t.toISOString().slice(0,10); };
const isoMinutesOffset = (iso, minutes) => { const t = new Date(`${String(iso).slice(0,19)}Z`); t.setUTCMinutes(t.getUTCMinutes()+minutes); return t.toISOString().slice(0,16); };
const quarterClock = iso => {const t=new Date(`${String(iso).slice(0,19)}Z`);return new Date(Math.ceil(t.getTime()/900000)*900000).toISOString().slice(0,16);};
const requestNo = prefix => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2,8)}`;
const roleLabels = {MANAGER:'值班经理',FRONTDESK:'前台接待',HOUSEKEEPER:'客房保洁',AUDITOR:'财务审计'};
const bookingLabels = {RESERVED:'待入住',IN_HOUSE:'在住',CHECKED_OUT:'已退房',CANCELLED:'已取消'};
const groupLabels = {OPEN:'未结账',CLOSED:'已结账',CANCELLED:'已取消'};
const roomLabels = {AVAILABLE:'空净房',OCCUPIED:'在住',DIRTY:'待保洁',MAINTENANCE:'维修中',PAUSED:'已停用'};
const roomClasses = {AVAILABLE:'available',OCCUPIED:'occupied',DIRTY:'dirty',MAINTENANCE:'maintenance',PAUSED:'paused'};
const tones = {AVAILABLE:'green',OCCUPIED:'blue',DIRTY:'amber',MAINTENANCE:'red',PAUSED:'red',RESERVED:'purple',IN_HOUSE:'blue',CHECKED_OUT:'green',CANCELLED:'',OPEN:'amber',CLOSED:'green',PENDING:'amber',DONE:'green',APPROVED:'green',REJECTED:'red',VERIFIED:'green',MATCH:'green',MISMATCH:'red',MISSING_LOCAL:'amber',MISSING_PROVIDER:'amber'};
const icons = {
 room:'<path d="M3 20V4h18v16M8 20v-5h8v5M7 8h2m6 0h2M7 11h2m6 0h2M2 20h20"/>',
 booking:'<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M8 3v4m8-4v4M4 11h16m-12 4h3m2 0h3m-8 3h3"/>',
 bill:'<path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z"/><path d="M9 8h6m-6 4h6m-6 4h3"/>',
 guest:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
 clean:'<path d="m15 3-5 10m-5 1 8 4-3 4-8-4 3-4Zm12-5 2 2m-2 6 3 1m-1-14 2 1"/>',
 rate:'<path d="M3 12V4h8l10 10-8 8L3 12Z"/><circle cx="7.5" cy="8" r="1"/><path d="m11 14 4-4"/>',
 report:'<path d="M5 3h10l4 4v14H5V3Zm10 0v5h4M8 17v-4m4 4v-7m4 7v-2"/>',
 settings:'<path d="m9 3-1 3-3 1-2 3 2 2-1 3 3 2 3-1 2 3h3l1-3 3-1 1-3-2-2 1-3-3-2-3 1-2-3H9Z"/><circle cx="11.5" cy="11" r="3"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',
 search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
 refresh:'<path d="M20 7v5h-5M4 17v-5h5"/><path d="M6 7a7 7 0 0 1 12-1l2 6M4 12l2 6a7 7 0 0 0 12-1"/>',
 close:'<path d="m6 6 12 12M6 18 18 6"/>',
 logout:'<path d="M9 4H4v16h5m6-15 6 7-6 7m-7-7h13"/>',
 download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
 print:'<path d="M7 8V3h10v5M7 17H3V9h18v8h-4M7 14h10v7H7V14Zm10-3h1"/>',
 lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/>',
 arrow:'<path d="M5 12h14m-5-5 5 5-5 5"/>',
 empty:'<path d="M4 8h16v13H4V8Zm2-5h12l2 5H4l2-5Zm3 9h6"/>',
 money:'<path d="m7 3 5 6 5-6m-5 6v12M6 11h12M6 15h12"/>',
 check:'<path d="m4 12 5 5L20 6"/>',
 shield:'<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Z"/><path d="m8 12 3 3 5-6"/>'
};
const icon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || icons.room}</svg>`;
const badge = (text, tone = '') => `<span class="badge ${h(tone)}">${h(text)}</span>`;
const empty = (title = '暂无记录', detail = '新业务办理后会显示在这里。') => `<div class="empty">${icon('empty')}<strong>${h(title)}</strong>${h(detail)}</div>`;
const actionButton = (action, label, id = '', classes = 'small', attrs = '') => `<button type="button" class="btn ${classes}" data-action="${h(action)}" data-id="${h(id)}" ${attrs}>${h(label)}</button>`;
let state = null;
let health = {};
let page = history.state?.workspace?.page || 'rooms';
let roomFilter = 'ALL';
let bookingFilter = 'ALL';
let searchText = '';
let csrf = '';
let refreshId = 0;
const dialog = $('#action-dialog');

const frontActions = new Set(['quote','create_group','register_guest','verify_guest','add_guest','checkin','extend','change_room','checkout','cancel_booking','add_charge','record_payment','close_group','create_intent','demo_gateway_pay','request_adjustment']);
function can(action) { const r=state?.user?.role; return r==='MANAGER' || (r==='FRONTDESK' && frontActions.has(action)) || (r==='HOUSEKEEPER' && action==='clean'); }
function roleIs(...roles) { return roles.includes(state?.user?.role); }
function canAdjustGroup(group) {return can('request_adjustment') && (state.user.role==='MANAGER' || group?.status==='OPEN');}
function allowedNav() {
 const items=[['rooms','room','房态工作台'],['bookings','booking','预订与入住'],['bills','bill','团队账务'],['guests','guest','客户与核验'],['cleaning','clean','客房与保洁'],['pricing','rate','房价与维修'],['finance','report','财务与对账'],['admin','settings','系统管理']];
 return items.filter(([id]) => id==='rooms' || (id==='cleaning' && roleIs('HOUSEKEEPER','MANAGER','FRONTDESK')) || (['bookings','guests'].includes(id) && roleIs('FRONTDESK','MANAGER','AUDITOR')) || (id==='bills' && roleIs('FRONTDESK','MANAGER','AUDITOR')) || (id==='pricing' && roleIs('MANAGER','FRONTDESK')) || (id==='finance' && roleIs('MANAGER','FRONTDESK','AUDITOR')) || (id==='admin' && roleIs('MANAGER')));
}
function notify(message, type='success') {
 const el=document.createElement('div');el.className=`toast ${type==='error'?'error':type==='info'?'info':''}`;el.textContent=message;$('#toast-region').append(el);setTimeout(()=>el.remove(),6500);
}
async function api(url, options={}) {
 const headers={'Content-Type':'application/json',...(options.method && options.method!=='GET' ? {'X-CSRF-Token':csrf} : {}),...(options.headers||{})};
 let response;try{response=await fetch(url,{credentials:'same-origin',...options,headers});}catch(_){throw new Error('无法连接本地服务，请确认启动窗口仍在运行。');}
 if (response.status === 401 && url === '/api/action' && csrf === headers['X-CSRF-Token']) {
  showLogin();
  notify('登录已过期，请重新登录。', 'info');
 }
 let result;try{result=await response.json();}catch(_){throw new Error('服务器返回了无法读取的响应，请检查服务窗口。');}
 if(!response.ok || result.ok===false){const err=new Error(typeof result.error==='string'?result.error:result.error?.message||`请求失败（${response.status}）`);err.status=response.status;throw err;}
 return result.data ?? result;
}
async function runAction(action,payload={}) { return api('/api/action',{method:'POST',body:JSON.stringify({action,payload})}); }
async function refresh() {
 const requestId = ++refreshId;
 try {
  const next = await api('/api/state');
  if (requestId !== refreshId) return;
  state = next;
  csrf = state.csrf;
  for (const key of ['rooms','room_types','guests','groups','bookings','charges','payments','tasks','maintenance','rates','calendar','adjustments','reconciliations','users','archives']) {
   state[key] ||= [];
  }
  render();
 } catch (err) {
  if (requestId !== refreshId) return;
  if (err.status === 401) showLogin();
  else throw err;
 }
}
function addLoginButtonReveal(button) {
 const face = $('.login-button-face', button);
 const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
 let animation;
 let origin;

 function reveal(event, entering) {
  if (event.pointerType === 'touch') return;
  const {left, top, width, height} = button.getBoundingClientRect();
  const running = animation?.playState === 'running';
  if (!running) {
   origin = {
    x: Math.max(0, Math.min(width, event.clientX - left)),
    y: Math.max(0, Math.min(height, event.clientY - top)),
   };
  }
  const {x, y} = origin;
  const radius = Math.hypot(Math.max(x, width - x), Math.max(y, height - y)) + 16;
  const start = running ? parseFloat(getComputedStyle(face).getPropertyValue('--login-ink-radius'))
   : entering ? 0 : radius;
  const end = entering ? radius : 0;
  animation?.cancel();
  face.style.setProperty('--ink-x', x + 'px');
  face.style.setProperty('--ink-y', y + 'px');
  face.style.setProperty('--login-ink-radius', end + 'px');
  if (reducedMotion.matches) return;
  animation = face.animate([
   {'--login-ink-radius': start + 'px'},
   {'--login-ink-radius': end + 'px'},
  ], {
   duration: Math.max(140, (entering ? 520 : 440) * Math.abs(end - start) / radius),
   easing: 'cubic-bezier(.22,.7,.28,1)',
  });
 }

 button.addEventListener('pointerenter', event => reveal(event, true));
 button.addEventListener('pointerleave', event => reveal(event, false));
}

// Smoke shader adapted from Aakash Mehra's Smoke Login (MIT).
// https://21st.dev/@aakashmehra/components/smoke-login
const loginSmokeFragment = `
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uPointer;
uniform float uDark;

float hash(vec2 p){ p = fract(p * vec2(234.34, 435.345)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p){
  float v = 0., a = .5;
  mat2 r = mat2(.8, .6, -.6, .8);
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = r * p * 2.02 + vec2(1.7, 9.2); a *= .5; }
  return v;
}

void main(){
  vec2 uv = gl_FragCoord.xy / uRes;
  float ar = uRes.x / uRes.y;
  vec2 p = vec2(uv.x * ar, uv.y) * 1.25;
  float t = uTime * .07;

  // The pointer stirs a slow eddy into the smoke.
  vec2 d = p - vec2(uPointer.x * ar, uPointer.y) * 1.25;
  float k = exp(-dot(d, d) * 1.6);
  p += vec2(-d.y, d.x) * k * .55;

  // Two rounds of domain warping: the classic recipe for curling, billowing plumes.
  vec2 q = vec2(fbm(p + vec2(0., t)), fbm(p + vec2(5.2, 1.3) - t * .8));
  vec2 r = vec2(fbm(p + 3. * q + vec2(1.7, 9.2) + t * 1.2), fbm(p + 3. * q + vec2(8.3, 2.8) - t));
  float f = fbm(p + 2.6 * r + vec2(t * .4, -t * .3));

  float smoke = smoothstep(.3, .85, f);
  smoke *= smoke;
  float wisp = smoothstep(.55, .75, f) * (1. - smoothstep(.75, .95, f)); // bright rims on the plumes
  float vein = (1. - smoothstep(.0, .04, abs(f - .58))) * smoothstep(.42, .62, r.y); // acid green thread along a plume edge

  vec3 green = vec3(.62, 1., .23);

  // light: ink smoke on paper
  vec3 paper = vec3(.968, .964, .949);
  vec3 lit = mix(paper, vec3(.07, .08, .07), smoke * .92);
  lit = mix(lit, vec3(.36, .72, .02), vein * .7);
  lit += (1. - smoke) * wisp * .03;

  // dark: pale smoke in the dark, green glowing through it
  vec3 night = mix(vec3(.04, .045, .04), vec3(.03, .035, .03), uv.y);
  vec3 drk = night + vec3(.78, .8, .76) * smoke * .62 + vec3(.9) * wisp * .08;
  drk += green * vein * .8;

  vec3 col = mix(lit, drk, uDark);
  col += (hash(gl_FragCoord.xy + fract(t)) - .5) / 255.; // dither against banding
  gl_FragColor = vec4(col, 1.);
}`;

function animateLoginSmoke(canvas, dark) {
 const gl = canvas.getContext('webgl', {antialias: false, alpha: false, depth: false});
 if (!gl) return;
 const program = gl.createProgram();
 const sources = [
  [gl.VERTEX_SHADER, 'attribute vec2 point; void main(){gl_Position=vec4(point,0.,1.);}'],
  [gl.FRAGMENT_SHADER, loginSmokeFragment],
 ];
 for (const [type, source] of sources) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  gl.attachShader(program, shader);
  gl.deleteShader(shader);
 }
 gl.linkProgram(program);
 if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
  gl.deleteProgram(program);
  return;
 }
 gl.useProgram(program);
 const buffer = gl.createBuffer();
 gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
 gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
 const point = gl.getAttribLocation(program, 'point');
 gl.enableVertexAttribArray(point);
 gl.vertexAttribPointer(point, 2, gl.FLOAT, false, 0, 0);
 const resolution = gl.getUniformLocation(program, 'uRes');
 const time = gl.getUniformLocation(program, 'uTime');
 const pointer = gl.getUniformLocation(program, 'uPointer');
 const theme = gl.getUniformLocation(program, 'uDark');
 const motion = matchMedia('(prefers-reduced-motion: reduce)');
 const start = performance.now();
 let frame = 0;
 let last = 0;
 let x = .64, y = .4, targetX = x, targetY = y;
 let shade = Number(dark), targetShade = shade;

 function draw(now) {
  if (!motion.matches && now - last < 32) return;
  last = now;
  x += (targetX - x) * .075;
  y += (targetY - y) * .075;
  shade += (targetShade - shade) * (motion.matches ? 1 : .12);
  gl.uniform2f(resolution, canvas.width, canvas.height);
  gl.uniform2f(pointer, x, y);
  gl.uniform1f(theme, shade);
  gl.uniform1f(time, 40 + (motion.matches ? 0 : (now - start) / 1000));
  gl.drawArrays(gl.TRIANGLES, 0, 3);
 }
 function tick(now) {
  draw(now);
  frame = requestAnimationFrame(tick);
 }
 function updateMotion() {
  cancelAnimationFrame(frame);
  if (motion.matches) draw(performance.now());
  else frame = requestAnimationFrame(tick);
 }
 function move(event) {
  if (motion.matches) return;
  const rect = canvas.getBoundingClientRect();
  targetX = (event.clientX - rect.left) / rect.width;
  targetY = 1 - (event.clientY - rect.top) / rect.height;
 }
 const observer = new ResizeObserver(() => {
  const scale = Math.min(devicePixelRatio, 1.6) * .5;
  canvas.width = Math.max(1, Math.round(canvas.clientWidth * scale));
  canvas.height = Math.max(1, Math.round(canvas.clientHeight * scale));
  gl.viewport(0, 0, canvas.width, canvas.height);
  last = -Infinity;
  draw(performance.now());
 });
 observer.observe(canvas);
 canvas.addEventListener('pointermove', move);
 motion.addEventListener('change', updateMotion);
 updateMotion();
 return {setTheme(dark) {
  targetShade = Number(dark);
  if (motion.matches) draw(performance.now());
 }, dispose() {
  cancelAnimationFrame(frame);
  observer.disconnect();
  canvas.removeEventListener('pointermove', move);
  motion.removeEventListener('change', updateMotion);
  gl.deleteBuffer(buffer);
  gl.deleteProgram(program);
 }};
}

function animatePasswordDots(form, input, success) {
 if (matchMedia('(prefers-reduced-motion: reduce)').matches) return Promise.resolve();
 const layer = $('.login-dots', form);
 const field = input.getBoundingClientRect();
 const area = layer.getBoundingClientRect();
 const style = getComputedStyle(input);
 const padding = parseFloat(style.paddingLeft);
 const advance = parseFloat(style.fontSize) * .60 + parseFloat(style.letterSpacing);
 const visible = Math.floor((field.width - padding - parseFloat(style.paddingRight)) / advance);
 const count = Math.min(input.value.length, visible, 28);
 const first = Math.max(0, Math.floor(input.scrollLeft / advance));
 const x = field.left - area.left + padding;
 const y = field.top - area.top + field.height / 2;
 const distance = area.height - 14 - y;
 const animations = [];

 for (let index = 0; index < count; index++) {
  const offset = (first + index + .5) * advance - input.scrollLeft;
  if (offset < 0 || first + index >= input.value.length) continue;
  const origin = x + offset;
  const dot = document.createElement('i');
  dot.style.left = origin + 'px';
  dot.style.top = y + 'px';
  layer.append(dot);
  const drift = Math.min(area.width - origin - 10, 20 + (index * 17) % 100);
  const move = (x, y) => 'translate(' + x + 'px,' + y + 'px)';
  const frames = success ? [
   {transform: move(0, 0)},
   {transform: move(field.left - area.left + field.width / 2 - origin, 0) + ' scale(.4)', opacity: 0},
  ] : [
   {transform: move(0, 0)},
   {transform: move(drift * .5, distance), offset: .53},
   {transform: move(drift * .72, distance - 16 + index % 7), offset: .69},
   {transform: move(drift, distance), offset: .88},
   {transform: move(drift, distance), opacity: 0},
  ];
  const animation = dot.animate(frames, {
   duration: success ? 260 : 800,
   delay: success ? index * 5 : (count - index) * 18,
   easing: success ? 'cubic-bezier(.3,.8,.35,1)' : 'ease-in',
   fill: 'both',
  });
  animations.push(animation.finished.finally(() => dot.remove()));
 }
 return Promise.allSettled(animations);
}

function boanBrand(nameTag = 'span') {
 return `<div class="boan-brand">
  <span class="boan-mark" aria-hidden="true">
    <span class="boan-water"><i></i><i></i><i></i></span>
    <span class="boan-gate"></span>
  </span>
  <${nameTag} class="boan-name" aria-label="泊岸"><span>泊</span><span>岸</span></${nameTag}>
 </div>`;
}

let loginSmoke;

function showLogin() {
 if(dialog.open)dialog.close();
 dialog.replaceChildren();
 $('#toast-region').replaceChildren();
 refreshId++;
 csrf = '';
 sessionStorage.removeItem('hotel.csrf');
 loginSmoke?.dispose();
 state = null;
 page = 'rooms';
 roomFilter = bookingFilter = 'ALL';
 searchText = '';
 if (history.state?.workspace) history.replaceState({...history.state, workspace: null}, '');
 document.title = '登录-' + defaultTitle;
 $('#app').innerHTML = `<main class="login-entry" data-theme="${pageTheme}" aria-label="泊岸客房管理">
  <section class="login-scene" aria-label="泊岸">
    <div class="login-scene-surface">
      <canvas class="login-smoke" aria-hidden="true"></canvas>
    </div>
    ${boanBrand('h1')}
    <span class="login-scene-caption">客房管理工作台</span>
  </section>
  <section class="login-form-side-flat" aria-labelledby="login-title">
    <div class="login-theme" role="group" aria-label="登录页主题">
      <button type="button" data-mode="light" aria-pressed="true">Light</button>
      <button type="button" data-mode="dark" aria-pressed="false">Dark</button>
    </div>
    <form id="login-form" class="login-credentials">
      <h2 id="login-title">员工登录</h2>
      <label class="login-field" for="login-username">用户名</label>
      <input id="login-username" name="username" placeholder="输入用户名" autocomplete="username" autocapitalize="none" required maxlength="60">
      <label class="login-field" for="login-password">密码</label>
      <div class="login-password-field">
        <input id="login-password" name="password" type="password" placeholder="输入密码" autocomplete="current-password" required maxlength="128" aria-describedby="login-feedback">
        <button class="login-password-toggle" type="button" aria-label="显示密码" aria-controls="login-password" aria-pressed="false">显示</button>
        <span class="login-password-success" aria-hidden="true">✓</span>
      </div>
      <div id="login-feedback" class="login-feedback" role="alert"></div>
      <button class="login-button login-submit" type="submit">
        <span class="login-button-face">
          <span class="login-button-label">登录</span>
          <span class="login-button-ink" aria-hidden="true">登录</span>
        </span>
      </button>
      <span class="login-status" role="status"></span>
      <span class="login-dots" aria-hidden="true"></span>
    </form>
  </section>
</main>`;
 const form = $('#login-form');
 const feedback = $('#login-feedback');
 const submit = $('.login-submit', form);
 const password = form.elements.password;
 const visibility = $('.login-password-toggle', form);
 const reduced = matchMedia('(prefers-reduced-motion: reduce)');
 const entry = $('.login-entry');
 const themeButtons = $$('.login-theme button', entry);
 function updateLoginTheme() {
  entry.dataset.theme = pageTheme;
  themeButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.mode === pageTheme)));
  loginSmoke?.setTheme(pageTheme === 'dark');
 }
 loginSmoke = animateLoginSmoke($('.login-smoke'), pageTheme === 'dark');
 updateLoginTheme();
 themeButtons.forEach(button => button.addEventListener('click', event => changeThemeFrom(event, button.dataset.mode)));
 addLoginButtonReveal(submit);

 function showPassword(show) {
  password.type = show ? 'text' : 'password';
  visibility.textContent = show ? '隐藏' : '显示';
  visibility.setAttribute('aria-label', show ? '隐藏密码' : '显示密码');
  visibility.setAttribute('aria-pressed', String(show));
 }
 visibility.addEventListener('click', () => showPassword(password.type === 'password'));
 form.addEventListener('input', () => {
  feedback.textContent = '';
  password.removeAttribute('aria-invalid');
  form.classList.remove('login-rejected');
 });

 form.addEventListener('submit', async event => {
  event.preventDefault();
  if (submit.disabled) return;
  const username = form.elements.username.value.trim();
  if (!username) {
   feedback.textContent = '请输入用户名。';
   form.elements.username.focus();
   return;
  }
  const status = $('.login-status', form);
  const setLabel = label => $$('.login-button-label, .login-button-ink', submit)
   .forEach(span => { span.textContent = label; });
  submit.disabled = true;
  visibility.disabled = true;
  password.readOnly = true;
  form.elements.username.readOnly = true;
  feedback.textContent = '';
  password.removeAttribute('aria-invalid');
  form.classList.remove('login-rejected');
  status.textContent = '正在登录';
  setLabel('正在登录');
  showPassword(false);

  try {
   const data = await api('/api/login', {
    method: 'POST',
    body: JSON.stringify({username, password: password.value}),
   });
   csrf = data.csrf || '';
   page = 'rooms';
   status.textContent = '登录成功';
   setLabel('已登录');
   const joining = animatePasswordDots(form, password, true);
   form.classList.add('login-joining');
   password.value = '';
   await joining;
   form.classList.replace('login-joining', 'login-accepted');
   if (!reduced.matches) await new Promise(resolve => setTimeout(resolve, 340));
   await refresh();
   if (state?.user) notify('登录成功，欢迎回来。');
  } catch (error) {
   feedback.textContent = error.message;
   status.textContent = '';
   form.classList.remove('login-joining', 'login-accepted');
   if (error.status === 401) {
    $('.login-dots', form).replaceChildren();
    animatePasswordDots(form, password, false);
    password.value = '';
    password.setAttribute('aria-invalid', 'true');
    form.classList.add('login-rejected');
    password.focus({preventScroll: true});
   }
   setLabel('登录');
  } finally {
   if (form.isConnected) {
    submit.disabled = false;
    visibility.disabled = false;
    password.readOnly = false;
    form.elements.username.readOnly = false;
   }
  }
 });
}
const workspaceSections = [
 ['接待', ['rooms', 'bookings', 'guests']],
 ['客房运营', ['cleaning', 'pricing']],
 ['账务', ['bills', 'finance']],
 ['管理', ['admin']],
];

const sidebarMin = 196;
const sidebarMax = 352;
const compactScreen = matchMedia('(max-width: 920px)');
let sidebarWidth = 232;
let sidebarPreference;
try {
 const saved = Number(localStorage.getItem('hotel.sidebarWidth'));
 if (saved >= sidebarMin && saved <= sidebarMax) sidebarWidth = saved;
 const collapsed = localStorage.getItem('hotel.sidebarCollapsed');
 if (collapsed !== null) sidebarPreference = collapsed === 'true';
} catch { /* Use session defaults when storage is unavailable. */ }

function rememberSidebar(key, value) {
 try { localStorage.setItem(key, String(value)); } catch { /* Session state is sufficient. */ }
}

function updateSidebarLayout() {
 const shell = $('.shell');
 if (!shell) return;
 const collapsed = sidebarPreference ?? compactScreen.matches;
 shell.classList.toggle('rail-only', collapsed);
 shell.style.setProperty('--sidebar-width', sidebarWidth + 'px');
 const toggle = $('.rail-toggle', shell);
 toggle.setAttribute('aria-expanded', String(!collapsed));
 toggle.title = toggle.ariaLabel = collapsed ? '展开侧栏' : '收起侧栏';
 $('.rail-grip', shell).setAttribute('aria-valuenow', String(sidebarWidth));
}
compactScreen.addEventListener('change', updateSidebarLayout);

function bindSidebarLayout() {
 const shell = $('.shell');
 const grip = $('.rail-grip', shell);
 updateSidebarLayout();
 $('.rail-toggle', shell).onclick = () => {
  sidebarPreference = !shell.classList.contains('rail-only');
  rememberSidebar('hotel.sidebarCollapsed', sidebarPreference);
  updateSidebarLayout();
 };
 function resize(width) {
  sidebarWidth = Math.round(Math.min(sidebarMax, Math.max(sidebarMin, width)));
  shell.style.setProperty('--sidebar-width', sidebarWidth + 'px');
  grip.setAttribute('aria-valuenow', String(sidebarWidth));
 }
 let offset = 0;
 grip.onpointerdown = event => {
  if (event.button !== 0 || !event.isPrimary) return;
  offset = sidebarWidth - event.clientX;
  grip.setPointerCapture(event.pointerId);
  shell.classList.add('rail-dragging');
 };
 grip.onpointermove = event => {
  if (grip.hasPointerCapture(event.pointerId)) resize(event.clientX + offset);
 };
 grip.onlostpointercapture = () => {
  shell.classList.remove('rail-dragging');
  rememberSidebar('hotel.sidebarWidth', sidebarWidth);
 };
 grip.onkeydown = event => {
  const widths = {ArrowLeft: sidebarWidth - 12, ArrowRight: sidebarWidth + 12, Home: sidebarMin, End: sidebarMax};
  if (!(event.key in widths)) return;
  event.preventDefault();
  resize(widths[event.key]);
  rememberSidebar('hotel.sidebarWidth', sidebarWidth);
 };
}

function switchWorkspace(button) {
 if (button.dataset.page === page) return;
 const nav = $('.workspace-nav');
 const before = $('.nav-highlight', nav).getBoundingClientRect();
 const scroll = [nav.scrollLeft, nav.scrollTop];
 const items = $$('[data-page]', nav);
 const direction = Math.sign(items.indexOf(button) - items.indexOf($('.nav-item.active', nav)));
 page = button.dataset.page;
 history.replaceState({...history.state, workspace: {username: state.user.username, page}}, '');
 searchText = '';
 render();
 const nextNav = $('.workspace-nav');
 nextNav.scrollTo(...scroll);
 window.scrollTo(0, 0);
 const active = $('.nav-item.active', nextNav);
 active.focus({preventScroll: true});
 active.scrollIntoView({block: 'nearest', inline: 'nearest'});
 if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
 const marker = $('.nav-highlight', active);
 const after = marker.getBoundingClientRect();
 const dx = before.left - after.left, dy = before.top - after.top;
 // Keep the spring inside the scrollport so the last row cannot create a scrollbar.
 const bounds = nextNav.getBoundingClientRect();
 const rebound = (delta, leadingSpace, trailingSpace, amount) => delta > 0
  ? -Math.min(amount, Math.max(0, leadingSpace))
  : delta < 0 ? Math.min(amount, Math.max(0, trailingSpace)) : 0;
 const bounceX = rebound(dx, after.left - bounds.left, bounds.left + nextNav.clientWidth - after.right, 2);
 const bounceY = rebound(dy, after.top - bounds.top, bounds.top + nextNav.clientHeight - after.bottom, 3);
 marker.animate([
  {transform: `translate(${dx}px,${dy}px) scaleX(${before.width / after.width})`},
  {transform: `translate(${bounceX}px,${bounceY}px)`, offset: .78},
  {transform: 'none'}
 ], {duration: 330, easing: 'cubic-bezier(.22,.78,.25,1)'});
 $('#workspace').animate([
  {opacity: .48, transform: `translateY(${direction*12}px)`},
  {opacity: 1, transform: 'none'}
 ], {duration: 265, easing: 'cubic-bezier(.2,.76,.24,1)'});
}

function shellContent(content) {
 const nav = allowedNav();
 if (!nav.some(([id]) => id === page)) page = 'rooms';
 const current = nav.find(([id]) => id === page);
 const demo = state.mode === '课堂演示';
 const displayName = h(state.user.display_name || state.user.username || '用户');
 const role = h(roleLabels[state.user.role] || state.user.role);
 const sections = workspaceSections.map(([label, ids]) => {
  const items = nav.filter(([id]) => ids.includes(id));
  if (!items.length) return '';
  return `<div class="nav-section">
   <p class="nav-group">${label}</p>
   <div class="nav-list">${items.map(([id, glyph, title]) => `<button type="button" class="nav-item${id === page ? ' active' : ''}" data-page="${id}" aria-label="${h(title)}" title="${h(title)}"${id === page ? ' aria-current="page"' : ''}> ${id === page ? '<i class="nav-highlight" aria-hidden="true"></i>' : ''}${icon(glyph)}<span class="nav-label">${h(title)}</span></button>`).join('')}</div>
  </div>`;
 }).join('');
 return `<div class="shell">
  <aside class="sidebar">
   <div class="brand" role="img" aria-label="泊岸客房管理工作台">${boanBrand()}<span class="brand-caption">客房管理工作台</span></div>
   <button class="rail-toggle" type="button" aria-controls="workspace-navigation" aria-label="收起侧栏"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16m7-11-3 3 3 3"/></svg></button>
   <div class="rail-grip" role="separator" tabindex="0" aria-label="侧栏宽度" aria-controls="workspace-navigation" aria-orientation="vertical" aria-valuemin="${sidebarMin}" aria-valuemax="${sidebarMax}" title="拖动调整侧栏宽度"></div>
   <nav id="workspace-navigation" class="workspace-nav" aria-label="主要导航">${sections}</nav>
   <details class="sidebar-bottom account-panel">
    <summary aria-label="当前账号，${displayName}，${role}" title="当前账号">
     <span class="avatar" aria-hidden="true">${h(state.user.username.slice(0, 1).toUpperCase())}</span>
     <span class="user-copy"><strong>${displayName}</strong><small>${displayName === role ? h(state.user.username) : role}</small></span>
     <span class="account-more" aria-hidden="true">⋮</span>
    </summary>
    <div class="account-menu">
     <span class="account-identity">${h(state.user.username)} · ${role}</span>
     <button type="button" class="account-logout" data-action="logout">${icon('logout')}退出登录</button>
    </div>
   </details>
  </aside>
  <div class="main-area">
   <header class="topbar">
    <div class="breadcrumb">工作台 <span aria-hidden="true">/</span> <strong>${h(current?.[2] || '房态工作台')}</strong></div>
    <div class="topbar-right">
     <span class="clock-text"><i class="clock-dot" aria-hidden="true"></i>营业时刻 <time class="number">${h(dt(state.clock))}</time></span>
     ${badge(demo ? '课堂演示 · 非真实支付' : 'SQL Server', demo ? 'amber' : 'blue')}
     <div class="workspace-theme" role="group" aria-label="工作台主题">
      <button type="button" data-workspace-theme="light" aria-pressed="${pageTheme === 'light'}">浅色</button>
      <button type="button" data-workspace-theme="dark" aria-pressed="${pageTheme === 'dark'}">深色</button>
     </div>
     <button type="button" class="icon-btn" data-action="refresh" aria-label="刷新数据" title="刷新数据">${icon('refresh')}</button>
     <button type="button" class="icon-btn mobile-logout" data-action="logout" aria-label="退出登录" title="退出登录">${icon('logout')}</button>
    </div>
   </header>
   <main class="workspace" id="workspace">
    ${content}
    <footer class="page-foot"><span>泊岸客房管理工作台 · ${role}</span><span>${demo ? '课堂演示数据 · 请勿录入真实旅客证件' : '本地运行 · 所有业务由服务器校验'} · ${h(state.database || '')}</span></footer>
   </main>
  </div>
 </div>`;
}
function render() {
 if(!state?.user)return showLogin();
 loginSmoke?.dispose();
 loginSmoke = undefined;
 document.title = `${state.user.username}-${defaultTitle}`;
 const saved = history.state?.workspace;
 if ((saved && saved.username !== state.user.username) || !allowedNav().some(([id]) => id === page)) {
  page = 'rooms';
  history.replaceState({...history.state, workspace: null}, '');
 }
 const views={rooms:renderRooms,bookings:renderBookings,bills:renderBills,guests:renderGuests,cleaning:renderCleaning,pricing:renderPricing,finance:renderFinance,admin:renderAdmin};
 $('#app').innerHTML=shellContent((views[page]||renderRooms)());
 bindShell();
}
function heading(title,subtitle,buttons='') {
 return `<div class="page-heading">
  <div><h1>${h(title)}</h1>${subtitle ? `<p>${h(subtitle)}</p>` : ''}</div>
  ${buttons ? `<div class="page-actions">${buttons}</div>` : ''}
 </div>`;
}
function stats(items) {
 return `<dl class="stats-grid">${items.map(item => `<div class="stat-card">
  <dt class="stat-label"><span class="stat-icon" aria-hidden="true">${icon(item.icon || 'room')}</span>${h(item.label)}</dt>
  <dd class="stat-number number">${h(item.value)}${item.unit ? `<span>${h(item.unit)}</span>` : ''}</dd>
  ${item.note ? `<dd class="stat-note">${h(item.note)}</dd>` : ''}
 </div>`).join('')}</dl>`;
}
function panel(title,subtitle,body,actions='',bodyClass='panel-body') {return `<section class="panel"><div class="panel-head"><div><h2>${h(title)}</h2>${subtitle?`<p>${h(subtitle)}</p>`:''}</div><div class="panel-header-actions">${actions}</div></div><div class="${bodyClass}">${body}</div></section>`;}
function table(headers,rows) {return rows.length?`<div class="table-wrap"><table><thead><tr>${headers.map(x=>`<th>${h(x)}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`:empty();}
function searchBox(placeholder='搜索名称或编号') {return `<div class="search-box">${icon('search')}<input id="view-search" type="search" placeholder="${h(placeholder)}" value="${h(searchText)}" aria-label="${h(placeholder)}"></div>`;}
function printableButtons(exportName='groups') {return `<button class="btn small" data-action="print">${icon('print')}打印</button><button class="btn small" data-action="export" data-id="${h(exportName)}">${icon('download')}导出 CSV</button>`;}
const roomNumberOrder = new Intl.Collator('zh-CN', {numeric:true, sensitivity:'base'});
function roomFloor(room) {
 const number = String(room.room_no);
 return /^\d{3,4}$/.test(number) ? Number(number.slice(0, -2)) : Infinity;
}

function roomsInOrder(rooms) {
 return [...rooms].sort((a,b) => roomFloor(a) - roomFloor(b) || roomNumberOrder.compare(a.room_no, b.room_no));
}

function floorSections(rooms, gridClass, renderCard) {
 const floors = new Map();
 for (const room of roomsInOrder(rooms)) {
  const floor = roomFloor(room);
  if (!floors.has(floor)) floors.set(floor, []);
  floors.get(floor).push(room);
 }
 return Array.from(floors, ([floor, group]) => {
  const label = Number.isFinite(floor) ? `${floor} 楼` : '其他房号';
  return `<section class="room-floor" aria-label="${label}">
   <div class="floor-heading"><strong>${label}</strong><span>${group.length} 间</span></div>
   <div class="${gridClass}">${group.map(renderCard).join('')}</div>
  </section>`;
 }).join('');
}

function inventoryFilters() {
 const counts = {ALL: state.rooms.length};
 for (const room of state.rooms) {
  const status = room.current_state;
  counts[status] = (counts[status] || 0) + 1;
 }
 const filters = {ALL: '全部客房', ...roomLabels};
 return `<div class="inventory-filters" role="group" aria-label="按当前房态筛选">
  ${Object.entries(filters).map(([key, label]) => `
   <button type="button" class="inventory-filter ${roomClasses[key] || 'all'}" data-room-filter="${key}" aria-pressed="${roomFilter === key}">
    <span class="inventory-label">${label}</span>
    <span class="inventory-count number">${counts[key] || 0}</span>
   </button>`).join('')}
 </div>`;
}

function roomCard(room) {
 const status = room.current_state;
 const stay = state.bookings.find(b => b.room_id === room.id && b.status === 'IN_HOUSE');
 const guest = stay?.guest_name || room.occupant_group;
 const departure = stay ? `${date(stay.end_at).slice(5).replace('-', '/')} 离店` : '';
 return `<button type="button" class="room-card ${roomClasses[status] || ''}" data-action="room_detail" data-id="${h(room.id)}">
  <span class="room-top">
   <strong class="room-number">${h(room.room_no)}</strong>
   <span class="room-status">${h(roomLabels[status] || status)}</span>
  </span>
  <span class="room-type">${h(room.room_type_name)} · ${h(room.capacity)} 人</span>
  <span class="room-bottom">
   <span class="room-price">${yuan(room.nightly_rate)} <small>/ 晚</small></span>
   ${guest ? `<span class="room-stay"><span>${h(guest)}</span>${h(departure)}</span>` : ''}
  </span>
 </button>`;
}

function roomList() {
 const term = searchText.trim().toLowerCase();
 const filtered = state.rooms.filter(room => {
  if (roomFilter !== 'ALL' && roomFilter !== room.current_state) return false;
  return `${room.room_no} ${room.room_type_name} ${room.occupant_group || ''}`.toLowerCase().includes(term);
 });
 return floorSections(filtered, 'room-grid', roomCard) || empty('没有符合条件的客房', '调整房态筛选或搜索关键词。');
}

function renderRooms() {
 let buttons = '';
 if (can('create_room')) buttons += `<button class="btn" data-action="create_room">${icon('room')}新增客房</button>`;
 if (can('create_group')) buttons += `<button class="btn primary" data-action="create_group">${icon('plus')}新建预订</button>`;
 return heading('房态工作台', '', buttons) + inventoryFilters() + `
  <section class="inventory">
   <div class="inventory-head">
    <h2>${roomFilter === 'ALL' ? '客房总览' : roomLabels[roomFilter]}</h2>
    ${searchBox('搜索房号、房型或团队')}
   </div>
   <div id="room-list">${roomList()}</div>
  </section>` + renderToday();
}
function renderToday() {
 if(roleIs('HOUSEKEEPER'))return '';
 const today=date(state.clock);const arriving=state.bookings.filter(b=>b.status==='RESERVED'&&date(b.start_at)===today);const leaving=state.bookings.filter(b=>b.status==='IN_HOUSE'&&date(b.end_at)<=today);
 return `<div class="two-grid">${panel('待办入住',`${today} · ${arriving.length} 项`,arriving.length?`<div class="mini-list">${arriving.slice(0,5).map(b=>`<div class="mini-item"><div><strong>${h(b.room_no)} · ${h(b.guest_name)}</strong><small>${h(b.group_no)} · ${h(dt(b.start_at))}</small></div>${can('checkin')?actionButton('checkin','办理入住',b.id):badge('待入住','purple')}</div>`).join('')}</div>`:empty('今日暂无待办入住','新增的今日预订会显示在这里。'))}${panel('离店提醒','包含今日及逾期未退的在住明细',leaving.length?`<div class="mini-list">${leaving.slice(0,5).map(b=>`<div class="mini-item"><div><strong>${h(b.room_no)} · ${h(b.guest_name)}</strong><small>${h(b.group_no)} · 预计 ${h(dt(b.end_at))}</small></div>${can('checkout')?actionButton('checkout','办理退房',b.id):badge('待退房','amber')}</div>`).join('')}</div>`:empty('暂无待办退房','在住明细临近离店时会显示在这里。'))}</div>`;
}
function renderBookings() {
 const rows=state.bookings.filter(b=>(bookingFilter==='ALL'||b.status===bookingFilter)&&`${b.room_no} ${b.guest_name} ${b.group_no}`.toLowerCase().includes(searchText.toLowerCase())).map(b=>`<tr><td><div class="cell-main mono">${h(b.group_no)}</div><div class="cell-secondary">${b.mode==='HOURLY'?'小时房':'间夜房'}</div></td><td><strong>${h(b.room_no)}</strong><div class="cell-secondary">${h(b.guest_name)}</div></td><td>${h(dt(b.start_at))}<div class="cell-secondary">至 ${h(dt(b.end_at))}</div></td><td>${badge(bookingLabels[b.status]||b.status,tones[b.status])}</td><td><div class="row-actions">${actionButton('booking_detail','详情',b.id,'small ghost')}${b.status==='RESERVED'&&can('checkin')?actionButton('checkin','入住',b.id):''}${b.status==='IN_HOUSE'&&can('checkout')?actionButton('checkout','退房',b.id):''}</div></td></tr>`);
 return heading('预订与入住','一笔团队订单可以包含多间客房，每间客房独立办理住宿。',can('create_group')?`<button class="btn primary" data-action="create_group">${icon('plus')}新建预订</button>`:'')+panel('住宿明细',`${state.bookings.length} 项住宿记录`,`<div class="toolbar"><div class="tabs">${[['ALL','全部'],...Object.entries(bookingLabels)].map(([id,label])=>`<button class="tab ${bookingFilter===id?'active':''}" data-booking-filter="${id}">${h(label)}</button>`).join('')}</div>${searchBox('搜索房号、客户或团队编号')}</div>${table(['团队编号 / 类型','客房 / 客户','入住与离店时间','状态','操作'],rows)}`,printableButtons('bookings'));
}
function renderBills() {
 const groups=state.groups.filter(g=>!g.archived&&`${g.group_no} ${g.name}`.toLowerCase().includes(searchText.toLowerCase()));
 const open=state.groups.filter(g=>!g.archived&&g.status==='OPEN');
 const rows=groups.map(g=>`<tr><td><div class="cell-main">${h(g.name)}</div><div class="cell-secondary mono">${h(g.group_no)}</div></td><td>${h(g.booking_count||state.bookings.filter(b=>b.group_id===g.id).length)} 间</td><td class="number">${yuan(g.total)}</td><td class="number">${yuan(g.net_paid)}</td><td class="number ${Number(g.balance)>0?'amber':Number(g.balance)<0?'red':'green'}">${yuan(g.balance)}</td><td>${badge(groupLabels[g.status]||g.status,tones[g.status])}</td><td><div class="row-actions">${actionButton('group_detail','账单',g.id,'small ghost')}${can('record_payment')?actionButton('record_payment','收退款',g.id):''}${can('close_group')&&g.status==='OPEN'?actionButton('close_group','结账',g.id):''}</div></td></tr>`);
 return heading('团队账务','费用、收退款与结账快照分开记录，支持团队合并结算。')+stats([{label:'未结账订单',value:open.length,unit:'笔',note:'等待业务完成与账务结清',icon:'bill'},{label:'累计应收费用',value:amount(sum(state.groups,'total')),note:'包含房费、服务与已审批调账',icon:'money'},{label:'累计净收款',value:amount(sum(state.payments,'amount')),note:'收款减退款，不等同住宿营收',icon:'bill'},{label:'待结余额',value:amount(sum(open,'balance')),note:'正值待收，负值待退',icon:'report'}])+panel('团队账单','取消住宿也会保留原始费用及冲销记录。',`<div class="toolbar"><span class="muted small">${groups.length} 笔可见订单</span>${searchBox('搜索团队名称或订单编号')}</div>${table(['团队 / 订单','房间数','应收合计','净收款','余额','状态','操作'],rows)}`,printableButtons('groups'));
}
function verification(g) {
 const result=g.verification_result||g.verification_status||g.latest_verification_result||'';
 const until=g.verification_valid_until||g.valid_until||'';
 if(result==='VERIFIED' && (!until||until>state.clock))return badge('已核验','green');
 if(result==='REJECTED')return badge('核验未通过','red');
 if(result==='VERIFIED'&&until&&until<=state.clock)return badge('核验已到期','amber');
 return badge('待核验','amber');
}
function renderGuests() {
 const rows=state.guests.filter(g=>`${g.name} ${g.phone}`.toLowerCase().includes(searchText.toLowerCase())).map(g=>`<tr><td class="cell-main">${h(g.name)}</td><td>${h(g.phone)}</td><td>${h(({ID_CARD:'居民身份证',PASSPORT:'护照',OTHER:'其他'})[g.document_type]||g.document_type)}<div class="cell-secondary">${g.document_last4 ? '后四位 ' + h(g.document_last4) : '已隐藏'}</div></td><td>${verification(g)}</td><td>${h(dt(g.created_at))}</td><td>${can('verify_guest')?actionButton('verify_guest','人工核验',g.id):'<span class="muted small">只读</span>'}</td></tr>`);
 return heading('客户与核验','仅保存演示所需的证件后四位，入住前须核验所有同住人。',can('register_guest')?`<button class="btn primary" data-action="register_guest">${icon('plus')}登记客户</button>`:'')+`<div class="notice">人工核验用于记录工作人员查验结果。课堂演示不替代旅馆实名登记，也不表示已连接外部身份核验平台。</div>`+panel('客户档案',`${state.guests.length} 位客户`,`<div class="toolbar"><span class="muted small">工作人员根据证件实物完成核验</span>${searchBox('搜索姓名或联系电话')}</div>${table(['姓名','联系电话','证件信息','核验状态','登记时间','操作'],rows)}`);
}
function renderCleaning() {
 const pending=state.tasks.filter(t=>t.status==='PENDING');const done=state.tasks.filter(t=>t.status==='DONE');
 const rows=[...pending,...done].map(t=>`<tr><td><strong>${h(t.room_no||byId('rooms',t.room_id)?.room_no||'—')}</strong></td><td>${badge(t.status==='PENDING'?'待保洁':'已完成',tones[t.status])}</td><td>${h(dt(t.created_at))}</td><td>${h(dt(t.completed_at))}</td><td>${t.status==='PENDING'&&can('clean')?actionButton('clean','完成保洁',t.id):'<span class="muted small">—</span>'}</td></tr>`);
 return heading('客房与保洁','退房后生成待办，确认客房无人入住且清洁完成后恢复可接待。')+stats([{label:'待办保洁',value:pending.length,unit:'项',note:'需要人工完成后确认',icon:'clean'},{label:'已完成保洁',value:done.length,unit:'项',note:'保留原始任务和完成时间',icon:'check'},{label:'当前脏房',value:state.rooms.filter(r=>r.clean_state==='DIRTY').length,unit:'间',note:'入住前需恢复为空净房',icon:'room'},{label:'当前在住',value:state.rooms.filter(r=>r.current_state==='OCCUPIED').length,unit:'间',note:'在住房间不能完成退房保洁',icon:'guest'}])+panel('保洁任务',can('clean')?'请在实际清洁完成后确认。':'当前账号可查看任务，保洁或经理账号可以确认完成。',table(['房号','任务状态','创建时间','完成时间','操作'],rows));
}
function renderPricing() {
 const controls=can('set_rate')?`${actionButton('set_rate','设置日历价格','','small')}${actionButton('set_calendar','设置房型开放','','small')}`:'';
 const types=`<div class="room-grid">${state.room_types.map(t=>`<div class="room-card available"><div class="room-top"><strong style="font-size:18px">${h(t.name)}</strong>${badge(`${t.capacity}人`,'blue')}</div><div class="room-type">默认挂牌价格</div><div class="room-detail">${yuan(t.nightly_rate)} / 晚</div><div class="room-bottom"><span>小时房价格</span><span class="room-price">${yuan(t.hourly_rate)} / 小时</span></div></div>`).join('')}</div>`;
 const rates=state.rates.map(r=>`<tr><td>${h(r.stay_date)}</td><td>${h(byId('room_types',r.room_type_id)?.name||'—')}</td><td>${yuan(r.nightly_rate)}</td><td>${yuan(r.hourly_rate)}</td><td>${h(r.reason)}</td></tr>`);
 const calendar=state.calendar.map(r=>`<tr><td>${h(r.stay_date)}</td><td>${h(byId('room_types',r.room_type_id)?.name||'—')}</td><td>${badge(Number(r.is_open)?'开放':'暂停预订',Number(r.is_open)?'green':'red')}</td><td>${h(r.reason)}</td></tr>`);
 const maintenance=state.maintenance.map(m=>`<tr><td><strong>${h(m.room_no||byId('rooms',m.room_id)?.room_no||'—')}</strong></td><td>${h(dt(m.start_at))}<div class="cell-secondary">至 ${h(dt(m.end_at))}</div></td><td>${h(m.reason)}</td><td>${badge(m.status==='CANCELLED'?'已取消':'计划有效',m.status==='CANCELLED'?'':'amber')}</td><td>${m.status==='PLANNED'&&can('cancel_maintenance')?actionButton('cancel_maintenance','取消计划',m.id):'—'}</td></tr>`);
 return heading('房价与维修','按日期调整新预订报价，已生成的房费快照保持原值。')+panel('房型基础价格','日历价格优先于挂牌价格，报价由服务端按时段核算。',types,controls)+`<div class="two-grid">${panel('日历价格','仅列出已设置的日期，未设置时使用默认价格。',table(['日期','房型','每晚价格','每小时价格','说明'],rates))}${panel('房型开放日历','暂停预订不会覆盖已存在的资源占用。',table(['日期','房型','开放状态','说明'],calendar))}</div>`+panel('客房维修计划','维修按计划时段生效，与住宿共用客房时段资源。',table(['房号','维修时段','原因','状态','操作'],maintenance),can('schedule_maintenance')?actionButton('schedule_maintenance','新增维修计划','','small'):'');
}
function renderFinance() {
 const adjustmentLabels={PENDING:'待审批',APPROVED:'已批准',REJECTED:'已驳回'};
 const adjustments=state.adjustments.map(a=>`<tr><td class="mono">${h(a.group_no||byId('groups',a.group_id)?.group_no||'—')}</td><td class="number ${a.amount<0?'red':''}">${yuan(a.amount)}</td><td>${h(a.reason)}</td><td>${h(a.requester_name||a.requested_by)}</td><td>${badge(adjustmentLabels[a.status]||a.status,tones[a.status])}</td><td><div class="row-actions">${a.status==='PENDING'&&can('review_adjustment')&&a.requested_by!==state.user.id?`${actionButton('approve_adjustment','批准',a.id)}${actionButton('reject_adjustment','驳回',a.id,'small danger')}`:a.status==='PENDING'&&a.requested_by===state.user.id?'<span class="muted small">等待另一位经理审批</span>':'—'}</div></td></tr>`);
 const reconcileLabels={MATCH:'一致',MISMATCH:'金额不符',MISSING_LOCAL:'本地缺失',MISSING_PROVIDER:'外部缺失'};
 const recon=state.reconciliations.map(r=>`<tr><td class="mono">${h(r.reference)}</td><td>${yuan(r.provider_amount)}</td><td>${yuan(r.local_amount)}</td><td>${badge(reconcileLabels[r.result]||r.result,tones[r.result])}</td><td>${h(dt(r.created_at))}</td></tr>`);
 const payments=state.payments.map(p=>`<tr><td class="mono">${h(p.provider_ref)}</td><td>${h(byId('groups',p.group_id)?.group_no||'—')}</td><td class="number ${p.amount<0?'red':'green'}">${yuan(p.amount)}</td><td>${p.method==='GATEWAY'?'支付网关':'现金'}</td><td>${h(dt(p.created_at))}</td></tr>`);
 return heading('财务与对账','原始账务不可覆盖；调账需另一人审批后追加费用记录。',can('request_adjustment')?actionButton('request_adjustment','申请调账','','primary'):'')+panel('调账申请','审批人必须是经理，且不能审批自己的申请。',table(['团队编号','调账金额','原因','申请人','状态','操作'],adjustments))+panel('收退款流水','正数为收款、负数为退款，网关回调由服务端验签和去重。',table(['收退款流水号','团队编号','金额','方式','入账时间'],payments),printableButtons('payments'))+panel('外部流水对账','导入只比较流水，不会创建新的收款。',table(['外部流水号','外部金额','本地金额','核对结果','导入时间'],recon),`${can('reconcile')?actionButton('reconcile','导入对账 CSV','','small'):''}<button class="btn small" data-action="export" data-id="reconciliations">${icon('download')}导出差异</button>`);
}
function renderAdmin() {
 const users=state.users.map(u=>`<tr><td class="cell-main">${h(u.display_name)}<div class="cell-secondary mono">${h(u.username)}</div></td><td>${h(roleLabels[u.role]||u.role)}</td><td>${badge(Number(u.active)?'启用':'停用',Number(u.active)?'green':'red')}</td><td>${h(dt(u.created_at))}</td><td>${u.id===state.user.id?'<span class="muted small">当前账号</span>':actionButton('set_user_active',Number(u.active)?'停用账号':'启用账号',u.id,Number(u.active)?'small danger':'small')}</td></tr>`);
 const archives=state.archives.map(a=>`<tr><td class="mono">${h(byId('groups',a.group_id)?.group_no||a.group_id)}</td><td>${h(dt(a.created_at))}</td><td><span class="mono" title="${h(a.sha256)}">${h((a.sha256||'').slice(0,16))}…</span></td><td>${actionButton('unarchive','恢复可见',a.group_id)}</td></tr>`);
 return heading('系统管理','管理账号与营业日，保留操作轨迹和历史业务。')+panel('账号与岗位','停用账号后，已有会话会失效。不能停用自己或最后一位经理。',table(['账号','岗位','状态','创建时间','操作'],users),actionButton('create_user','创建账号','','small'))+panel('营业与数据管理','服务器负责业务时钟，浏览器不能自行指定经办人或营业日期。',`<div class="admin-grid"><div class="admin-card"><h3>营业时刻与日结</h3><p>当前营业时刻：${h(dt(state.clock))}。日结前须处理逾期未退明细。</p><div class="inline-actions">${state.mode==='课堂演示'?actionButton('set_clock','调整演示时钟'):''}${actionButton('close_business_day','执行营业日结')}</div></div><div class="admin-card"><h3>备份恢复演练</h3><p>${state.mode==='课堂演示'?'创建真实 SQLite 备份并恢复到独立文件，核对账务行数和金额。':'SQL Server 的备份恢复由数据库管理员运行配套工具，前台不会替代执行。'}</p>${actionButton('backup_drill','开始备份验证')}</div><div class="admin-card"><h3>历史业务归档</h3><p>归档已结账且无未决调账的团队，保存快照与摘要。原始财务流水继续保留。</p>${actionButton('archive','归档历史订单')}</div><div class="admin-card"><h3>权限与数据边界</h3><p>前台负责接待，保洁负责清洁，审计账号只读。调账由另一人复核，所有请求由服务端重新鉴权。</p>${badge(state.mode==='课堂演示'?'课堂演示模式':'SQL Server 模式',state.mode==='课堂演示'?'amber':'blue')}</div></div>`)+panel('归档记录','恢复可见不会重新占用历史客房时段。',table(['团队编号','归档时间','快照 SHA256 摘要','操作'],archives));
}
function bindShell() {
 bindSidebarLayout();
 const account = $('.account-panel');
 $('#app').onclick = event => {
  if (account.open && !account.contains(event.target)) account.open = false;
 };
 account.addEventListener('keydown', event => {
  if (event.key === 'Escape' && account.open) {
   account.open = false;
   account.querySelector('summary').focus();
  }
 });

 const themeButtons = $$('[data-workspace-theme]');
 themeButtons.forEach(button => button.addEventListener('click', event => changeThemeFrom(event, button.dataset.workspaceTheme)));
 $$('[data-page]').forEach(el=>el.addEventListener('click',()=>switchWorkspace(el)));
 $('.shell').addEventListener('click', event => {
  const button = event.target.closest('[data-action]');
  if (button) handleAction(button.dataset.action, button.dataset.id).catch(err => notify(err.message,'error'));
 });
 const filters = $$('[data-room-filter]');
 for (const filter of filters) {
  filter.addEventListener('click', () => {
   if (filter.dataset.roomFilter === roomFilter) return;
   roomFilter = filter.dataset.roomFilter;
   filters.forEach(button => button.setAttribute('aria-pressed', String(button === filter)));
   $('.inventory-head h2').textContent = roomLabels[roomFilter] || '客房总览';
   const list = $('#room-list');
   list.innerHTML = roomList();
   if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    list.animate([{opacity: .5, transform: 'translateY(5px)'}, {opacity: 1, transform: 'none'}],
     {duration: 205, easing: 'ease-out'});
   }
  });
 }
 $$('[data-booking-filter]').forEach(el=>el.addEventListener('click',()=>{bookingFilter=el.dataset.bookingFilter;render();}));
 const input = $('#view-search');
 if (input) {
  function applySearch() {
   if (input.value === searchText) return;
   searchText = input.value;
   if (page === 'rooms') {
    $('#room-list').innerHTML = roomList();
    return;
   }
   const {selectionStart, selectionEnd} = input;
   render();
   const replacement = $('#view-search');
   replacement.focus({preventScroll: true});
   replacement.setSelectionRange(selectionStart, selectionEnd);
  }
  input.addEventListener('input', event => {
   if (!event.isComposing) applySearch();
  });
  input.addEventListener('compositionend', applySearch);
 }
}

/* 表单只收集业务字段，账号、经办人与营业时间均由服务端决定。 */
function options(collection,label) {return (state[collection]||[]).map(row=>({value:row.id,label:typeof label==='function'?label(row):row[label]}));}
function fieldMarkup(f) {
 const value=f.value??'';const id=`form-${f.name}`;const required=f.required===false?'':'required';
 const attrs=`id="${h(id)}" name="${h(f.name)}" ${required} ${f.readonly?'readonly':''} ${f.min!==undefined?`min="${h(f.min)}"`:''} ${f.max!==undefined?`max="${h(f.max)}"`:''} ${f.step!==undefined?`step="${h(f.step)}"`:''} ${f.maxlength?`maxlength="${h(f.maxlength)}"`:''}`;
 let input;
 if(f.type==='select')input=`<select ${attrs}>${f.placeholder?`<option value="">${h(f.placeholder)}</option>`:''}${(f.options||[]).map(o=>`<option value="${h(o.value)}" ${String(o.value)===String(value)?'selected':''}>${h(o.label)}</option>`).join('')}</select>`;
 else if(f.type==='textarea')input=`<textarea ${attrs} ${f.placeholder?`placeholder="${h(f.placeholder)}"`:''}>${h(value)}</textarea>`;
 else if(f.type==='checkbox')return `<div class="field check-field ${f.span===2?'span-2':''}"><input type="checkbox" id="${h(id)}" name="${h(f.name)}" ${value?'checked':''}><label for="${h(id)}">${h(f.label)}</label>${f.help?`<small>${h(f.help)}</small>`:''}</div>`;
 else input=`<input ${attrs} type="${h(f.type||'text')}" value="${h(value)}" ${f.placeholder?`placeholder="${h(f.placeholder)}"`:''} ${f.type==='password'?'autocomplete="new-password"':''}>`;
 return `<div class="field ${f.span===2?'span-2':''}"><label for="${h(id)}">${h(f.label)}${required?'<span class="required">*</span>':''}</label>${input}${f.help?`<small>${h(f.help)}</small>`:''}</div>`;
}
function openDialog(title,subtitle,body,footer='',wide=false) {
 if(dialog.open)dialog.close();dialog.className=wide?'wide':'';
 dialog.innerHTML=`<div class="dialog-head"><div><h2 id="dialog-title">${h(title)}</h2>${subtitle?`<p>${h(subtitle)}</p>`:''}</div><button type="button" class="icon-btn" data-close-dialog aria-label="关闭">${icon('close')}</button></div>${body}${footer?`<div class="dialog-foot">${footer}</div>`:''}`;
 $$('[data-close-dialog]',dialog).forEach(el=>el.addEventListener('click',()=>dialog.close()));
 $$('[data-action]',dialog).forEach(el=>el.addEventListener('click',()=>handleAction(el.dataset.action,el.dataset.id).catch(err=>notify(err.message,'error'))));
 dialog.showModal();
}
function openForm(title,subtitle,fields,action,{base={},submit='确认提交',notice='',onSuccess=null,wide=false,transform=null}={}) {
 const form=`<form id="business-form"><div class="dialog-body">${notice?`<div class="notice">${h(notice)}</div>`:''}<div class="form-grid">${fields.map(fieldMarkup).join('')}</div><div class="form-error" role="alert" id="form-error"></div></div><div class="dialog-foot"><button type="button" class="btn" data-close-dialog>取消</button><button type="submit" class="btn primary">${h(submit)}</button></div></form>`;
 openDialog(title,subtitle,form,'',wide);
 const formElement = $('#business-form',dialog);
 formElement.addEventListener('submit', async event => {
  event.preventDefault();
  const button = $('button[type=submit]', formElement);
  const error = $('#form-error', formElement);
  if (button.disabled) return;
  let payload = {...base};
  for (const field of fields) {
   const input = formElement.elements[field.name];
   payload[field.name] = field.type === 'checkbox' ? input.checked : input.value.trim();
  }
  button.disabled = true;
  error.textContent = '';
  try {
   if (transform) payload = transform(payload);
   const result = await runAction(action, payload);
   if (!state) return;
   if (formElement.isConnected) dialog.close();
   await refresh();
   if (!state) return;
   if (onSuccess) await onSuccess(result, payload);
   else notify('操作成功，数据已更新。');
  } catch (err) {
   if (formElement.isConnected && dialog.open) error.textContent = err.message;
   else if (state) notify(err.message, 'error');
   button.disabled = false;
  }
 });
}
function confirmAction(title,detail,action,payload,success='操作成功，数据已更新。') {
 openForm(title,detail,[],action,{base:payload,submit:'确认操作',onSuccess:()=>notify(success)});
}
const groupOptions=()=>options('groups',g=>`${g.group_no} · ${g.name}${g.archived?'（已归档）':''}`);
const guestOptions=()=>options('guests',g=>`${g.name} · ${g.phone}`);
const roomOptions = () => roomsInOrder(state.rooms).map(r => ({
 value:r.id, label:`${r.room_no} · ${r.room_type_name} · ${roomLabels[r.current_state] || r.current_state}`,
}));
const typeOptions=()=>options('room_types',t=>t.name);
const datetimeField=(name,label,value)=>({name,label,type:'datetime-local',value,step:900});
const moneyField=(name,label,value='',help='以元为单位，最多两位小数。')=>({name,label,value,placeholder:'例如 268.00',help,maxlength:20});

const availabilityLabels = {
 AVAILABLE: '可订', RESERVED: '已预订', OCCUPIED: '在住', MAINTENANCE: '维修占用',
 DIRTY: '待保洁', PAUSED: '已停用', CLOSED: '房型停售',
};

function bookingRoomCard(room, selected) {
 const available = room.status === 'AVAILABLE';
 return `<label class="pick-option">
  <input type="checkbox" name="room_ids" value="${h(room.id)}" ${available ? '' : 'disabled'} ${selected ? 'checked' : ''}>
  <span class="pick-info">
   <span><strong>${h(room.room_no)}</strong><span class="pick-type">${h(room.room_type_name)}</span></span>
   <small><span class="pick-status">${availabilityLabels[room.status] || '不可订'}</span>${available ? `<span class="number">${yuan(room.total)}</span>` : ''}</small>
  </span>
 </label>`;
}

function openBookingForm(preselectedRoom='') {
 const fields = [
  {name:'name', label:'团队或订单名称', maxlength:80, placeholder:'例如 张先生家庭入住'},
  {name:'guest_id', label:'联系人', type:'select', options:guestOptions(), placeholder:'选择已登记的客户'},
  {name:'mode', label:'住宿类型', type:'select', options:[{value:'NIGHT',label:'间夜房'},{value:'HOURLY',label:'小时房'}]},
  {name:'request_no', label:'预订业务号', value:requestNo('BK'), maxlength:40},
 ];
 openDialog('新建预订', '可多选客房，房价为所选时段的总价。', `
  <form id="booking-form">
   <div class="dialog-body">
    <div class="form-grid">${fields.map(fieldMarkup).join('')}</div>
    <div class="form-grid" id="stay-fields"></div>
    <section class="room-selection">
     <div class="selection-heading"><h3>选择客房</h3><span id="availability-count" role="status"></span></div>
     <div class="form-error" id="form-error" role="alert"></div>
     <div id="room-results"></div>
    </section>
    <div id="quote-result"></div>
   </div>
   <div class="dialog-foot">
    <div id="booking-total" aria-live="polite"></div>
    <button type="button" class="btn" data-close-dialog>取消</button>
    <button type="submit" class="btn primary" id="create-booking-button" disabled>确认预订</button>
   </div>
  </form>`, '', true);
 const form = $('#booking-form', dialog);
 const results = $('#room-results', form);
 const count = $('#availability-count', form);
 const error = $('#form-error', form);
 const submit = $('#create-booking-button', form);
 const selected = new Set(preselectedRoom ? [preselectedRoom] : []);
 let rooms = [];
 let revision = 0;
 let timer;
 let submitting = false;

 function syncDeparture() {
  const {mode, start_at, end_at} = form.elements;
  const arrival = start_at.value;
  if (!arrival) {
   end_at.value = '';
   return;
  }
  end_at.value = mode.value === 'HOURLY' ? isoMinutesOffset(arrival, 120) : isoDateOffset(arrival, 1);
 }

 function setStayFields() {
  // 日期控件使用设备本地时间，转成 ISO 格式前抵消浏览器的时区偏移。
  const deviceTime = new Date();
  const now = new Date(deviceTime.getTime() - deviceTime.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
  const arrivalDate = date(form.elements.start_at?.value || now);
  const rounded = quarterClock(now);
  const arrivalTime = arrivalDate === date(now) ? rounded : arrivalDate + rounded.slice(10);
  const dates = form.elements.mode.value === 'HOURLY' ? [
   datetimeField('start_at', '入住时间', arrivalTime),
   datetimeField('end_at', '离店时间', ''),
  ] : [
   {name:'start_at', type:'date', label:'入住日期 · 14:00', value:arrivalDate},
   {name:'end_at', type:'date', label:'离店日期 · 12:00'},
  ];
  $('#stay-fields', form).innerHTML = dates.map(fieldMarkup).join('');
  syncDeparture();
 }

 function period() {
  const {mode, start_at, end_at} = form.elements;
  const nightly = mode.value === 'NIGHT';
  return {
   mode:mode.value,
   start_at:start_at.value + (nightly ? 'T14:00' : ''),
   end_at:end_at.value + (nightly ? 'T12:00' : ''),
  };
 }

 function updateTotal() {
  const picks = rooms.filter(room => selected.has(room.id));
  const total = picks.reduce((sum, room) => sum + room.total, 0);
  submit.disabled = submitting || !picks.length || picks.length > 20;
  $('#booking-total', form).innerHTML = picks.length
   ? `已选 ${picks.length} 间 <strong>${yuan(total)}</strong>` : '';
  $('#quote-result', form).innerHTML = picks.length ? `
   <details class="quote-breakdown">
    <summary>房费明细</summary>
    ${picks.flatMap(room => room.lines.map(line => {
     const description = line.description.startsWith(room.room_no + ' ') ? line.description : `${room.room_no} · ${line.description}`;
     return `<div><span>${h(description)}</span><strong>${yuan(line.amount)}</strong></div>`;
    })).join('')}
   </details>` : '';
  return total;
 }

 function queryRooms(delay = 0, message = '') {
  const current = ++revision;
  clearTimeout(timer);
  error.textContent = message;
  rooms = [];
  updateTotal();
  results.inert = true;
  results.setAttribute('aria-busy','true');
  const complete = form.elements.start_at.value && form.elements.end_at.value;
  count.textContent = complete ? '查询中…' : '请选择入住和离店时间';
  if (!complete) {
   results.replaceChildren();
   results.removeAttribute('aria-busy');
   return;
  }
  const stay = period();
  timer = setTimeout(async () => {
   if (!form.isConnected || !dialog.open) return;
   try {
    const data = await runAction('room_availability', stay);
    if (current !== revision || !form.isConnected) return;
    rooms = data.rooms;
    const available = new Set(rooms.filter(room => room.status === 'AVAILABLE').map(room => room.id));
    const excluded = [];
    for (const id of selected) {
     if (available.has(id)) continue;
     const room = rooms.find(r => r.id === id);
     const number = room?.room_no || byId('rooms', id)?.room_no || '客房';
     excluded.push(`${number} ${room ? availabilityLabels[room.status] : '已移除'}`);
     selected.delete(id);
    }
    count.textContent = `${available.size} / ${rooms.length} 间可订`;
    results.innerHTML = floorSections(rooms, 'picker-grid', room => bookingRoomCard(room, selected.has(room.id)))
     || empty('暂无客房', '请联系经理添加客房。');
    if (excluded.length) {
     error.textContent = '已取消勾选：' + excluded.join('、');
    }
    updateTotal();
    if (message) error.scrollIntoView({block:'nearest'});
   } catch (err) {
    if (current !== revision) return;
    count.textContent = '';
    results.replaceChildren();
    error.textContent = err.message;
    error.scrollIntoView({block:'nearest'});
   } finally {
    if (current === revision) {
     results.inert = false;
     results.removeAttribute('aria-busy');
    }
   }
  }, delay);
 }

 form.elements.mode.addEventListener('change', () => {
  setStayFields();
  queryRooms();
 });
 $('#stay-fields', form).addEventListener('input', event => {
  if (event.target.name === 'start_at') syncDeparture();
  queryRooms(200);
 });
 results.addEventListener('change', event => {
  const input = event.target;
  if (input.name !== 'room_ids' || input.disabled) return;
  error.textContent = '';
  if (input.checked && selected.size >= 20) {
   input.checked = false;
   error.textContent = '单次最多预订 20 间客房。';
   return;
  }
  if (input.checked) selected.add(input.value);
  else selected.delete(input.value);
  updateTotal();
 });
 form.addEventListener('submit', async event => {
  event.preventDefault();
  if (submit.disabled || submitting) return;
  const payload = {...period(), room_ids:[...selected], expected_total:updateTotal()};
  for (const field of fields) payload[field.name] = form.elements[field.name].value.trim();
  submitting = true;
  submit.disabled = true;
  $('.dialog-body', form).inert = true;
  try {
   const result = await runAction('create_group', payload);
   if (form.isConnected) dialog.close();
   page = 'bookings';
   await refresh();
   notify(`预订成功${result.group_no ? `，团队编号 ${result.group_no}` : ''}。`);
  } catch (err) {
   submitting = false;
   $('.dialog-body', form).inert = false;
   queryRooms(0, err.message);
  }
 });
 setStayFields();
 queryRooms();
}

function roomOwnerField(room) {
 const users = state.users.filter(user => Number(user.active));
 const owner = users.find(user => user.employee_id === room?.employee_id);
 return {
  name: 'responsible_user_id', label: '客房负责人', type: 'select', span: 2,
  options: users.map(user => {
   const role = roleLabels[user.role] || user.role;
   const label = user.display_name === role ? role : `${user.display_name} · ${role}`;
   return {value: user.id, label};
  }),
  value: owner?.id || '', placeholder: '选择在职工作人员',
 };
}

function openCreateRoom() {
 openForm('新增客房', '房价和入住人数沿用所选房型。', [
  {name: 'room_no', label: '房号', placeholder: '例如 305 或 A-305', maxlength: 12},
  {name: 'room_type_id', label: '房型', type: 'select', options: typeOptions(), placeholder: '选择房型'},
  roomOwnerField(),
 ], 'create_room', {
  submit: '新增客房',
  onSuccess(result) {
   if (roomFilter !== 'ALL' || searchText) {
    roomFilter = 'ALL';
    searchText = '';
    render();
   }
   notify(`已${result.restored ? '恢复' : '新增'}客房 ${result.room_no}。`);
  },
 });
}

function roomDetail(id) {
 const r=byId('rooms',id);if(!r)return;
 const bookings=state.bookings.filter(b=>b.room_id===id&&!['CANCELLED','CHECKED_OUT'].includes(b.status));
 const actions = [
  can('remove_room') ? actionButton('remove_room', '移除客房', id, 'danger') : '',
  can('update_room') ? actionButton('update_room', '维护客房', id, '') : '',
  can('create_group') && Number(r.active) ? actionButton('book_this_room', '预订此房', id, 'primary') : '',
  '<button class="btn" data-close-dialog>关闭</button>',
 ].join('');
 openDialog(`${r.room_no} · ${r.room_type_name}`,'物理房态与预订时段分别核验。',`<div class="dialog-body"><div class="detail-grid"><div><div class="detail-label">当前状态</div>${badge(roomLabels[r.current_state]||r.current_state,tones[r.current_state])}</div><div><div class="detail-label">入住容量</div><div class="detail-value">${h(r.capacity)} 人</div></div><div><div class="detail-label">挂牌间夜价格</div><div class="detail-value">${yuan(r.nightly_rate)} / 晚</div></div><div><div class="detail-label">挂牌小时价格</div><div class="detail-value">${yuan(r.hourly_rate)} / 小时</div></div></div><h3 style="margin-top:25px">未完成的住宿明细</h3>${bookings.length?bookings.map(b=>`<div class="mini-item"><div><strong>${h(b.guest_name)} · ${h(b.group_no)}</strong><small>${h(dt(b.start_at))} 至 ${h(dt(b.end_at))}</small></div>${actionButton('booking_detail','查看',b.id)}</div>`).join(''):empty('暂无未完成住宿','可查询所需日期后预订。')}</div>`,actions);
}
function bookingDetail(id) {
 const b=byId('bookings',id);if(!b)return;const g=byId('groups',b.group_id);
 let actions='';if(b.status==='RESERVED'){if(can('checkin'))actions+=actionButton('checkin','办理入住',id,'primary');if(can('add_guest'))actions+=actionButton('add_guest','添加同住人',id);if(can('cancel_booking'))actions+=actionButton('cancel_booking','取消此间预订',id,'danger');}
 if(b.status==='IN_HOUSE'){if(can('change_room'))actions+=actionButton('change_room','换房',id);if(can('extend'))actions+=actionButton('extend','续住',id);if(can('checkout'))actions+=actionButton('checkout','办理退房',id,'primary');if(can('add_guest'))actions+=actionButton('add_guest','添加同住人',id);}
 openDialog(`住宿明细 · ${b.room_no}`,`${b.group_no} · ${b.guest_name}`,`<div class="dialog-body"><div class="detail-grid">${[['住宿类型',b.mode==='HOURLY'?'小时房':'间夜房'],['住宿状态',bookingLabels[b.status]],['计划入住',dt(b.start_at)],['计划离店',dt(b.end_at)],['实际入住',dt(b.checked_in_at)],['实际退房',dt(b.checked_out_at)]].map(([k,v])=>`<div><div class="detail-label">${h(k)}</div><div class="detail-value">${h(v)}</div></div>`).join('')}</div><div class="notice" style="margin-top:24px;margin-bottom:0">${g?h(g.name):'团队订单'}：退房按当前营业时刻办理；提前离店不自动退还原报价，超时费用按规则补计。团队结账在全部住宿完成后单独办理。</div></div>`,`${actions}${actionButton('group_detail','查看团队账单',b.group_id)}<button class="btn" data-close-dialog>关闭</button>`);
}
function groupDetail(id) {
 const g=byId('groups',id);if(!g)return;const charges=state.charges.filter(c=>c.group_id===id),payments=state.payments.filter(p=>p.group_id===id),bookings=state.bookings.filter(b=>b.group_id===id);
 const kinds={ROOM:'房费',SERVICE:'服务消费',LATE:'超时费用',ADJUSTMENT:'审批调账'};
 openDialog(`团队账单 · ${g.name}`,`${g.group_no} · ${groupLabels[g.status]||g.status}`,`<div class="dialog-body"><div class="detail-grid"><div><div class="detail-label">应收合计</div><div class="detail-value number">${yuan(g.total)}</div></div><div><div class="detail-label">净收款</div><div class="detail-value number">${yuan(g.net_paid)}</div></div></div><div class="metric-pair total"><span>${g.balance<0?'待退款':'待收余额'}</span><strong>${yuan(Math.abs(g.balance))}</strong></div><div class="detail-section"><h3>客房明细</h3>${table(['房号','时间','状态',''],bookings.map(b=>`<tr><td>${h(b.room_no)}</td><td>${h(dt(b.start_at))}<br><span class="muted">${h(dt(b.end_at))}</span></td><td>${badge(bookingLabels[b.status],tones[b.status])}</td><td>${actionButton('booking_detail','查看',b.id,'small ghost')}</td></tr>`))}</div><div class="detail-section"><h3>费用明细</h3>${table(['项目','说明','金额'],charges.map(c=>`<tr><td>${h(kinds[c.kind]||c.kind)}</td><td>${h(c.description)}<div class="cell-secondary">${h(dt(c.service_at))}</div></td><td class="number">${yuan(c.amount)}</td></tr>`))}</div><div class="detail-section"><h3>收退款流水</h3>${table(['方式 / 流水号','时间','金额'],payments.map(p=>`<tr><td>${p.method==='GATEWAY'?'支付网关':'现金'}<div class="cell-secondary mono">${h(p.provider_ref)}</div></td><td>${h(dt(p.created_at))}</td><td class="number">${yuan(p.amount)}</td></tr>`))}</div></div>`,`${can('add_charge')?actionButton('add_charge','新增消费',id):''}${canAdjustGroup(g)?actionButton('request_adjustment','申请调账',id):''}${can('record_payment')?actionButton('record_payment','收退款',id,'primary'):''}${g.status==='OPEN'&&can('close_group')?actionButton('close_group','团队结账',id):''}<button class="btn" data-action="print">打印账单</button><button class="btn" data-close-dialog>关闭</button>`,true);
}

async function handleAction(action,id='') {
 if (action === 'logout') {
  try {
   await api('/api/logout', {method:'POST', body:'{}'});
  } catch (err) {
   if (err.status !== 401) throw new Error('退出未完成，请刷新后重试。');
  }
  showLogin();
  return;
 }
 if (action === 'refresh') {
  await refresh();
  if (state) notify('已读取最新业务数据。','info');
  return;
 }
 if(action==='print'){window.print();return;}
 if(action==='export'){exportCSV(id);return;}
 if(action==='room_detail'){roomDetail(id);return;}
 if(action==='booking_detail'){bookingDetail(id);return;}
 if(action==='group_detail'){groupDetail(id);return;}
 if(action==='create_group'||action==='book_this_room'){if(!can('create_group'))throw new Error('当前岗位不能创建预订。');if(!state.guests.length){notify('请先登记一位联系人。','info');handleAction('register_guest');return;}openBookingForm(action==='book_this_room'?id:'');return;}
 if(action==='approve_adjustment'||action==='reject_adjustment'){if(!can('review_adjustment'))throw new Error('当前岗位不能审批调账。');const a=byId('adjustments',id);confirmAction(action==='approve_adjustment'?'批准调账申请':'驳回调账申请',`金额 ${yuan(a?.amount)}。${a?.reason||''}。批准后追加账务记录，原始费用保持不变。`,'review_adjustment',{adjustment_id:id,decision:action==='approve_adjustment'?'APPROVED':'REJECTED'});return;}
 if(!can(action))throw new Error('当前账号没有此操作权限。');
 const b=byId('bookings',id),g=byId('groups',id),r=byId('rooms',id);const now=state.clock?quarterClock(state.clock):'';
 switch(action){
 case 'register_guest':openForm('登记客户','仅保存必要资料，登记后需由工作人员核验。',[{name:'name',label:'客户姓名',maxlength:80},{name:'phone',label:'联系电话',type:'tel',maxlength:24},{name:'document_type',label:'证件类型',type:'select',options:[{value:'ID_CARD',label:'居民身份证'},{value:'PASSPORT',label:'护照'},{value:'OTHER',label:'其他证件'}]},{name:'document_last4',label:'证件后四位',maxlength:4,help:'仅输入最后四个字符，不录入完整证件号码。'}],action,{submit:'保存客户',onSuccess:()=>notify('客户已登记，请完成入住前核验。')});break;
 case 'verify_guest':openForm('人工核验',`${byId('guests',id)?.name||''} · 请先核对客户提供的证件实物。`,[{name:'result',label:'核验结果',type:'select',options:[{value:'VERIFIED',label:'已核对，确认通过'},{value:'REJECTED',label:'核对未通过'}]},{name:'reference',label:'核验记录编号',value:requestNo('VERIFY'),maxlength:100,help:'填写现场核验凭据或工作人员的记录编号。',span:2}],action,{base:{guest_id:id,method:'MANUAL'},submit:'记录核验结果',notice:'该操作记录人工核验结果，不调用外部实名核验平台。'});break;
 case 'add_guest':openForm('添加同住人',`${b?.room_no} · 后端会检查客房容量。`,[{name:'guest_id',label:'选择客户',type:'select',options:guestOptions(),placeholder:'选择已登记的客户',span:2}],action,{base:{booking_id:id},submit:'添加同住人'});break;
 case 'checkin':confirmAction('办理入住',`${b?.room_no} · ${b?.guest_name}。请确认全部实际入住人已登记、已核验，客房清洁且可运营。`,action,{booking_id:id},'入住办理成功。');break;
 case 'extend':openForm('办理续住',`${b?.room_no} · 原计划离店 ${dt(b?.end_at)}。续住报价按新增时段生成。`,[datetimeField('end_at','新的离店时间',b?.end_at?.slice(0,16)||now)],action,{base:{booking_id:id},submit:'确认续住'});break;
 case 'change_room':openForm('办理换房',`${b?.room_no} · 从当前营业时刻生效，原已报价房费保持不变。`,[{name:'room_id',label:'目标客房',type:'select',options:roomOptions().filter(x=>x.value!==b?.room_id),placeholder:'选择可运营的目标客房',span:2},{name:'reason',label:'换房原因',type:'textarea',maxlength:200,span:2}],action,{base:{booking_id:id},submit:'确认换房',notice:'目标客房发生时段冲突时整笔换房撤回。原客房会进入待清洁流程。'});break;
 case 'checkout':confirmAction('办理退房',`${b?.room_no} · 当前营业时刻 ${dt(state.clock)}。系统核算超时费并释放未来时段，客房转为待清洁；团队收退款和结账单独办理。`,action,{booking_id:id},'退房完成，已生成保洁任务。');break;
 case 'cancel_booking':confirmAction('取消此间预订',`${b?.room_no} · 仅取消该间未入住明细，并冲销其房费。已有预付款须在团队账单中办理退款。`,action,{booking_id:id},'此间预订已取消，时段已释放。');break;
 case 'add_charge':openForm('新增服务消费',`${g?.name||''} · 费用入账后不能直接覆盖或删除。`,[{name:'booking_id',label:'关联客房',type:'select',required:false,options:[{value:'',label:'团队公共消费'},...state.bookings.filter(x=>x.group_id===id).map(x=>({value:x.id,label:`${x.room_no} · ${bookingLabels[x.status]}`}))],span:2},{name:'description',label:'消费说明',span:2,maxlength:200},moneyField('amount','消费金额')],action,{base:{group_id:id},submit:'确认入账',transform:p=>{if(!p.booking_id)delete p.booking_id;return p;}});break;
 case 'record_payment':openPayment(id);break;
 case 'create_intent':openGateway(id);break;
 case 'close_group':confirmAction('团队结账',`${g?.name||''} · 须全部客房已退房或取消，且账单余额为零。系统生成独立结账快照。`,action,{group_id:id},'团队结账成功，已保存结账快照。');break;
 case 'request_adjustment':{const eligible=state.groups.filter(x=>canAdjustGroup(x));if(id&&!eligible.some(x=>x.id===id))throw new Error('已结账订单的调账须由经理申请，并由另一位经理审批。');if(!eligible.length)throw new Error('当前没有可申请调账的团队订单。');openForm('申请账务调整',state.user.role==='MANAGER'?'由另一位经理审批，批准后追加费用，不覆盖历史记录。':'前台仅可申请未结账订单的调整，由经理审批。',[{name:'group_id',label:'团队订单',type:'select',options:eligible.map(x=>({value:x.id,label:`${x.group_no} · ${x.name}`})),value:id,span:2,placeholder:'请选择团队订单'},moneyField('amount','调账金额','','正数补收费用，负数减免费用；金额以元为单位。'),{name:'reason',label:'调账原因',type:'textarea',maxlength:200,span:2}],action,{submit:'提交审批申请'});break;}
 case 'clean':confirmAction('确认保洁完成',`${byId('tasks',id)?.room_no||''} 客房。请确认现场清洁已完成；有实际在住客人的房间不能完成该任务。`,action,{task_id:id},'保洁完成，房态已更新。');break;
 case 'set_rate':openForm('设置日历价格','只影响指定日期的新报价，不改变历史房费快照。',[{name:'room_type_id',label:'房型',type:'select',options:typeOptions()},{name:'stay_date',label:'日期',type:'date',value:date(state.clock)},moneyField('nightly_rate','每晚价格'),moneyField('hourly_rate','每小时价格'),{name:'reason',label:'调整说明',span:2,maxlength:200}],action,{submit:'保存日历价格'});break;
 case 'set_calendar':openForm('设置房型开放','暂停某日新预订前，系统会检查已有资源占用。',[{name:'room_type_id',label:'房型',type:'select',options:typeOptions()},{name:'stay_date',label:'日期',type:'date',value:date(state.clock)},{name:'is_open',label:'当日允许新预订',type:'checkbox',value:true,span:2},{name:'reason',label:'设置原因',span:2,maxlength:200}],action,{submit:'保存开放设置'});break;
 case 'create_room':
  openCreateRoom();
  break;
 case 'remove_room':
  if (!r) throw new Error('请刷新房态后重试。');
  openForm(`移除 ${r.room_no} 房？`, r.room_type_name, [], action, {
   base: {room_id: id}, submit: '确认移除',
   notice: '移除后，所有岗位的客房总数将减少一间。历史订单和账单保留，可通过新增相同房号恢复。',
   onSuccess: () => notify(`已移除客房 ${r.room_no}。`),
  });
  break;
 case 'update_room':
  if (!r) throw new Error('请从客房详情打开维护表单。');
  openForm('维护客房', `${r.room_no} · 设置客房负责人及运营状态。`, [
   roomOwnerField(r),
   {name:'active', label:'允许客房运营', type:'checkbox', value:Number(r.active)!==0, span:2},
  ], action, {base:{room_id:id}, submit:'保存客房设置', notice:'临时停用的房间仍计入客房总数，重新启用后可继续接待。'});
  break;
 case 'schedule_maintenance':openForm('新增维修计划','计划时段不能与已分配住宿重叠，当前在住客房不能安排维修。',[{name:'room_id',label:'客房',type:'select',options:roomOptions(),span:2},datetimeField('start_at','开始时间',now),datetimeField('end_at','结束时间',isoMinutesOffset(now,120)),{name:'reason',label:'维修原因',type:'textarea',maxlength:200,span:2}],action,{submit:'保存维修计划'});break;
 case 'cancel_maintenance':confirmAction('取消维修计划','取消后释放该计划的资源时段，并保留原计划记录。',action,{maintenance_id:id});break;
 case 'set_clock':openForm('调整课堂演示时钟','仅课堂演示允许。推进时间会影响入住、退房和超时费判断。',[datetimeField('now','新的营业时刻',now)],action,{submit:'更新演示时钟',notice:'该功能只改变演示业务时钟，认证会话和审计时间仍使用服务器真实时刻。'});break;
 case 'close_business_day':confirmAction('执行营业日结','请先完成当前营业日所有逾期未退明细。日结由服务端校验并记录。',action,{},'营业日结完成。');break;
 case 'create_user':openForm('创建工作账号','账号自动绑定员工，密码至少12个字符。',[{name:'username',label:'登录账号',maxlength:60},{name:'display_name',label:'显示姓名',maxlength:80},{name:'role',label:'岗位',type:'select',options:Object.entries(roleLabels).map(([value,label])=>({value,label}))},{name:'password',label:'初始密码',type:'password',help:'至少12个字符，交付后请由使用者保管。',maxlength:128}],action,{submit:'创建账号'});break;
 case 'set_user_active':{const u=byId('users',id);confirmAction(Number(u?.active)?'停用工作账号':'启用工作账号',`${u?.display_name||u?.username}。更改状态后该用户的已有会话失效。`,action,{user_id:id,active:!Number(u?.active)});break;}
 case 'reconcile':openReconcile();break;
 case 'archive':openForm('归档历史订单','保存业务快照及 SHA256 摘要，原始财务流水继续保留。',[{name:'before',label:'归档此日期之前的已结账订单',type:'date',value:date(state.clock),span:2}],action,{submit:'开始归档',onSuccess:result=>notify(result.message||'归档完成，已更新归档记录。')});break;
 case 'unarchive':openForm('恢复订单可见','历史资源时段不重新占用，恢复动作会记入审计。',[{name:'reason',label:'恢复原因',type:'textarea',span:2,maxlength:200}],action,{base:{group_id:id},submit:'恢复可见'});break;
 case 'backup_drill':openForm('备份恢复验证',state.mode==='课堂演示'?'创建独立的备份与恢复文件，不覆盖当前运行数据库。':'SQL Server 备份恢复请由数据库管理员使用配套脚本操作。',[],action,{submit:'执行验证',onSuccess:result=>showResult('备份恢复验证',result)});break;
 default:throw new Error('此操作尚未开放。');
 }
}
function openPayment(groupId) {
 const g=byId('groups',groupId);if(!g)return;
 openForm('团队收退款',`${g.group_no} · ${g.name} · 当前余额 ${yuan(g.balance)}`,[moneyField('amount','现金收退款金额',g.balance?amount(g.balance).replace(/,/g,''):'','正数收款，负数退款；退款不能超过本团队净已收。'),{name:'reference',label:'收退款流水号',value:requestNo('CASH'),maxlength:100,span:2}], 'record_payment',{base:{group_id:groupId,method:'CASH'},submit:'现金记账',notice:state.mode==='课堂演示'?'课堂模拟记账不会发生真实资金划转。需要测试网关流程可使用下方支付入口。':'请先完成实际收退款，再登记现金流水。'});
 const footer=$('.dialog-foot',dialog);const gateway=document.createElement('button');gateway.type='button';gateway.className='btn';gateway.textContent=state.mode==='课堂演示'?'课堂模拟网关支付':'发起网关支付';gateway.addEventListener('click',()=>openGateway(groupId));footer.insertBefore(gateway,footer.firstChild);
}
function openGateway(groupId) {
 const g=byId('groups',groupId);
 openForm('发起支付',`${g?.group_no||''} · ${state.mode==='课堂演示'?'服务端签名回调仿真，不是真实第三方收款。':'由服务端连接已配置的支付网关。'}`,[moneyField('amount','支付金额',g?.balance>0?amount(g.balance).replace(/,/g,''):'')],'create_intent',{base:{group_id:groupId},submit:'创建支付请求',onSuccess:result=>{
 let link='';if(result.checkout_url){try{const url=new URL(result.checkout_url);if(['http:','https:'].includes(url.protocol))link=`<a class="btn primary" href="${h(url.href)}" target="_blank" rel="noopener noreferrer">前往支付页面</a>`;}catch(_){}}
 openDialog('支付请求已创建',state.mode==='课堂演示'?'仅课堂演示，服务端签名回调将验证金额并防止重复入账。':'支付结果以已验签的服务端回调为准。',`<div class="dialog-body"><div class="detail-label">支付请求编号</div><div class="detail-value mono">${h(result.id)}</div><div class="detail-label" style="margin-top:18px">网关参考号</div><div class="detail-value mono">${h(result.provider_ref||'等待网关返回')}</div><div class="notice" style="margin-top:22px;margin-bottom:0">${state.mode==='课堂演示'?'点击课堂模拟支付后，服务端生成并校验模拟回调，不发生真实扣款。':'完成外部支付后点击刷新，账单将显示实际入账结果。没有支付页面时请检查服务端网关配置。'}</div><div class="form-error" id="gateway-error"></div></div>`,`${link}${state.mode==='课堂演示'?'<button class="btn primary" id="gateway-demo-confirm">课堂模拟支付成功</button>':''}<button class="btn" data-close-dialog>关闭</button>`);
 const demoButton=$('#gateway-demo-confirm',dialog);if(demoButton)demoButton.addEventListener('click',async()=>{demoButton.disabled=true;try{await runAction('demo_gateway_pay',{intent_id:result.id});dialog.close();await refresh();notify('模拟网关回调已验证，款项已入账。');}catch(err){$('#gateway-error',dialog).textContent=err.message;demoButton.disabled=false;}});
 }});
}
function openReconcile() {
 openForm('导入外部流水对账','列名必须为 reference,amount；amount 以元为单位，收款为正、退款为负。',[{name:'csv',label:'CSV 内容',type:'textarea',span:2,placeholder:'reference,amount\n外部流水号,268.00',help:'此操作仅对比，不创建收款记录。'}],'reconcile',{submit:'开始对账',onSuccess:result=>{notify(result.message||'对账完成，结果已保存。');}});
 const container=$('.dialog-body',dialog);const wrap=document.createElement('div');wrap.className='field';const label=document.createElement('label');label.textContent='或读取本地 CSV 文件';label.htmlFor='csv-file';const input=document.createElement('input');input.type='file';input.id='csv-file';input.accept='.csv,text/csv';input.addEventListener('change',async()=>{const f=input.files[0];if(!f)return;if(f.size>1024*1024){notify('CSV 文件不能超过 1 MB。','error');input.value='';return;}const text=await f.text();$('#form-csv',dialog).value=text.replace(/^\uFEFF/,'');});wrap.append(label,input);container.prepend(wrap);
}
function showResult(title,result) {
 const details=typeof result.details==='string'?result.details:JSON.stringify(result.details||result,null,2);
 openDialog(title,result.passed===false?'验证未通过，请查看服务窗口和下方信息。':'服务端已返回验证结果。',`<div class="dialog-body">${result.passed!==undefined?`<div class="notice ${result.passed?'success':'error'}">${result.passed?'验证通过':'验证未通过'}</div>`:''}<pre style="white-space:pre-wrap;word-break:break-word;font-size:13px;line-height:1.8">${h(details)}</pre>${result.backup_file?`<div class="detail-label">备份文件</div><div class="detail-value mono">${h(result.backup_file)}</div>`:''}</div>`,`<button class="btn" data-close-dialog>关闭</button>`);
}
function exportCSV(kind) {
 const definitions={
 groups:{label:'团队账单',headers:['团队编号','名称','状态','房间数','应收元','净收元','余额元'],rows:state.groups.map(g=>[g.group_no,g.name,groupLabels[g.status]||g.status,g.booking_count,Number(g.total||0)/100,Number(g.net_paid||0)/100,Number(g.balance||0)/100])},
 bookings:{label:'住宿明细',headers:['团队编号','房号','客户','类型','入住时间','离店时间','状态'],rows:state.bookings.map(b=>[b.group_no,b.room_no,b.guest_name,b.mode==='HOURLY'?'小时房':'间夜房',dt(b.start_at),dt(b.end_at),bookingLabels[b.status]])},
 payments:{label:'收退款流水',headers:['流水号','团队编号','金额元','方式','入账时间'],rows:state.payments.map(p=>[p.provider_ref,byId('groups',p.group_id)?.group_no||'',Number(p.amount||0)/100,p.method,dt(p.created_at)])},
 reconciliations:{label:'对账差异',headers:['外部流水号','外部金额元','本地金额元','结果','时间'],rows:state.reconciliations.map(r=>[r.reference,Number(r.provider_amount||0)/100,Number(r.local_amount||0)/100,r.result,dt(r.created_at)])}
 };
 const data=definitions[kind];if(!data)return;
 const cell = value => {
  let text = String(value ?? '');
  if (typeof value !== 'number' && /^(?:[\t\r\n]|[\s\u0000-\u001f]*[=+\-@＝＋－＠])/.test(text)) text = "'" + text;
  return `"${text.replace(/"/g,'""')}"`;
 };
 const csv='\uFEFF'+[data.headers,...data.rows].map(row=>row.map(cell).join(',')).join('\r\n');
 const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'}));const link=document.createElement('a');link.href=url;link.download=`泊岸_${data.label}_${date(state.clock)}.csv`;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);notify(`已导出${data.label}。`);
}
dialog.addEventListener('click',event=>{if(event.target===dialog){const rect=dialog.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)dialog.close();}});
async function boot(){try{health=await api('/api/health');if(health.mode==='demo')health.mode='课堂演示';if(health.mode==='sqlserver')health.mode='SQL Server';await refresh();}catch(err){if(err.status===401){showLogin();return;}$('#app').innerHTML=`<main class="connection-error"><h1>暂时无法连接工作台</h1><p>${h(err.message)}</p><button class="btn primary" id="retry-connection">重新连接</button></main>`;$('#retry-connection').addEventListener('click',boot);}}
boot();
