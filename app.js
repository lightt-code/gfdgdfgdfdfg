/* ============ KZ panel — real client-side auth (localStorage) ============ */
/* Данные хранятся в localStorage этого браузера. Сервера нет — это не
   "единая база для всех", а полноценно рабочий вход/регистрация на устройстве:
   пароли хешируются (SHA-256+соль), ники уникальны, сессия сохраняется. */

const USERS_KEY = 'kz_users_v1';
const SESSION_KEY = 'kz_session_v1';

function loadUsers(){
  try{ return JSON.parse(localStorage.getItem(USERS_KEY)) || {}; }catch(e){ return {}; }
}
function saveUsers(u){ localStorage.setItem(USERS_KEY, JSON.stringify(u)); }

async function sha256(text){
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map(b=>b.toString(16).padStart(2,'0')).join('');
}
function randSalt(){
  return Array.from(crypto.getRandomValues(new Uint8Array(16))).map(b=>b.toString(16).padStart(2,'0')).join('');
}

function setError(elId, msg){
  const el = document.getElementById(elId);
  if(el){ el.textContent = msg || ''; el.style.display = msg ? 'block' : 'none'; }
}

function showLogin(){
  document.getElementById('login-form').style.display='block';
  document.getElementById('register-form').style.display='none';
  setError('login-error',''); setError('reg-error','');
}
function showRegister(){
  document.getElementById('login-form').style.display='none';
  document.getElementById('register-form').style.display='block';
  setError('login-error',''); setError('reg-error','');
}

const NICK_RE = /^[a-zA-Z0-9._-]{3,32}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
function passOk(p){ return p.length>=7 && p.length<=128 && /[a-zA-Z]/.test(p); }

async function doRegister(){
  const nick = document.getElementById('reg-nick').value.trim();
  const email = document.getElementById('reg-email').value.trim();
  const pass = document.getElementById('reg-pass').value;

  if(!NICK_RE.test(nick)){
    return setError('reg-error','Ник: 3–32 символа, латинские буквы, цифры, . _ -');
  }
  if(!EMAIL_RE.test(email)){
    return setError('reg-error','Введите корректный email');
  }
  if(!passOk(pass)){
    return setError('reg-error','Пароль: от 7 до 128 символов и хотя бы одна латинская буква');
  }

  const users = loadUsers();
  const key = nick.toLowerCase();
  if(users[key]){
    return setError('reg-error','Этот ник уже занят. Выберите другой или войдите.');
  }

  const salt = randSalt();
  const hash = await sha256(salt + pass);
  users[key] = { nick, email, salt, hash, createdAt: Date.now() };
  saveUsers(users);
  setError('reg-error','');

  localStorage.setItem(SESSION_KEY, JSON.stringify({ nick }));
  enterApp();
}

async function doLogin(){
  const nick = document.getElementById('login-nick').value.trim();
  const pass = document.getElementById('login-pass').value;

  if(!nick || !pass){
    return setError('login-error','Введите ник и пароль');
  }

  const users = loadUsers();
  const user = users[nick.toLowerCase()];
  if(!user){
    return setError('login-error','Такого аккаунта не найдено. Зарегистрируйтесь.');
  }
  const hash = await sha256(user.salt + pass);
  if(hash !== user.hash){
    return setError('login-error','Неверный пароль');
  }

  setError('login-error','');
  localStorage.setItem(SESSION_KEY, JSON.stringify({ nick: user.nick }));
  enterApp();
}

function enterBeta(){
  // гостевой режим: временная сессия без создания аккаунта
  sessionStorage.setItem('kz_guest','1');
  localStorage.removeItem(SESSION_KEY);
  enterApp();
}

function currentUser(){
  if(sessionStorage.getItem('kz_guest')) return { nick:'Гость', guest:true };
  try{
    const s = JSON.parse(localStorage.getItem(SESSION_KEY));
    if(s && s.nick) return { nick:s.nick, guest:false };
  }catch(e){}
  return null;
}

function logout(){
  localStorage.removeItem(SESSION_KEY);
  sessionStorage.removeItem('kz_guest');
  document.getElementById('side-menu').classList.remove('open');
  document.getElementById('menu-overlay').classList.remove('show');
  document.getElementById('app-screen').style.display='none';
  document.getElementById('auth-screen').style.display='flex';
  showLogin();
}

function enterApp(){
  const user = currentUser();
  document.getElementById('auth-screen').style.display='none';
  document.getElementById('app-screen').style.display='flex';
  const nameEl = document.getElementById('user-name-display');
  const subEl = document.getElementById('user-sub-display');
  const avEl = document.getElementById('user-avatar-display');
  if(user){
    nameEl.textContent = user.guest ? 'Гость · бета' : user.nick;
    subEl.textContent = user.guest ? 'Временная сессия' : 'Пользователь';
    avEl.textContent = (user.guest ? 'K' : user.nick[0]).toUpperCase();
  }
  go('messages');
}

/* seed a pre-made account so it can be logged into right away */
async function seedDefaultAccount(){
  const users = loadUsers();
  const key = 'goth2002';
  if(users[key]) return;
  const salt = randSalt();
  const hash = await sha256(salt + 'Asd11335577');
  users[key] = { nick:'goth2002', email:'', salt, hash, createdAt: Date.now() };
  saveUsers(users);
}

/* restore session on page load */
(async function restoreSession(){
  await seedDefaultAccount();
  if(currentUser()){
    enterApp();
  }
})();

function toggleMenu(){
  document.getElementById('side-menu').classList.toggle('open');
  document.getElementById('menu-overlay').classList.toggle('show');
}

const titles = {
  messages:'Сообщения', accounts:'Аккаунты', listings:'Объявления', market:'Маркет',
  tools:'Инструменты', profile:'Профиль', top:'Топ воркеров', support:'Support', settings:'Настройки'
};

function go(page){
  document.getElementById('side-menu').classList.remove('open');
  document.getElementById('menu-overlay').classList.remove('show');
  document.getElementById('page-title').textContent = titles[page] || '';
  document.getElementById('content').innerHTML = renderers[page] ? renderers[page]() : '';
}

/* ---------- small helpers ---------- */
function emptyBox(icon, title, desc, btnHtml){
  return `<div class="empty-box">
    <div class="icon">${icon}</div>
    <h4>${title}</h4>
    <p>${desc}</p>
    ${btnHtml||''}
  </div>`;
}
function banner(text){
  return `<div class="banner-info">${text}</div>`;
}
const DEMO = `Это демонстрация интерфейса. Для подключения OLX и работы с данными войдите в аккаунт.`;

/* ---------- PAGES ---------- */
const renderers = {

  messages: () => `
    <div class="page-h">Сообщения</div>
    <div class="stats-row">
      <div class="stat-pill active"><div class="num">0</div><div class="lbl">Все</div></div>
      <div class="stat-pill"><div class="num">0</div><div class="lbl">Непроч.</div></div>
      <div class="stat-pill"><div class="num">0</div><div class="lbl">Без ответа</div></div>
      <div class="stat-pill"><div class="num">0</div><div class="lbl">Архив</div></div>
    </div>
    <div class="search-row">
      <input type="text" placeholder="Имя, товар или сообщение" />
      <button class="icon-btn">⟳</button>
      <button class="icon-btn">▦</button>
    </div>
    ${emptyBox('💬','Переписок пока нет','Подключите аккаунт OLX, чтобы получать сообщения покупателей.',
      `<button class="btn-white" onclick="go('accounts')">Мои аккаунты OLX</button>`)}
    ${banner('0 аккаунта · '+DEMO)}
  `,

  accounts: () => `
    <div class="page-h">Аккаунты</div>
    <div class="toolbar">
      <div class="stat-pill">⏱ 00:00:00</div>
      <button class="icon-btn">⟳</button>
      <button class="icon-btn">⏸</button>
      <button class="btn-white" onclick="openModal('add-account')">+ Добавить</button>
    </div>
    <div class="stats-row">
      <div class="stat-pill"><div class="num">0</div><div class="lbl">Всего аккаунтов</div></div>
      <div class="stat-pill"><div class="num">0</div><div class="lbl">Работают</div></div>
      <div class="stat-pill"><div class="num">0</div><div class="lbl">Пул прокси</div></div>
    </div>
    ${emptyBox('👥','Аккаунтов пока нет','Подключите один или несколько аккаунтов OLX к своему профилю.',
      `<button class="btn-white" onclick="openModal('add-account')">+ Добавить аккаунт</button>`)}
    ${banner(DEMO)}
    ${addAccountModal()}
  `,

  listings: () => `
    <div class="page-h">Объявления</div>
    <div class="page-sub">0 объявлений · 0 аккаунтов</div>
    <div class="toolbar">
      <button class="icon-btn">%</button>
      <button class="btn-white" onclick="openModal('add-listing')">+</button>
      <button class="icon-btn">⟳</button>
      <button class="icon-btn">👥</button>
    </div>
    <div class="tabs">
      <div class="tab active">Все 0</div>
      <div class="tab">Активные 0</div>
      <div class="tab">На модерации 0</div>
      <div class="tab">Другие статусы 0</div>
      <div class="tab">Черновики</div>
      <div class="tab">Отложенные публикации</div>
      <div class="tab">Из парсера</div>
    </div>
    <div class="search-row">
      <input type="text" placeholder="Название объявления" />
    </div>
    <input type="text" value="Все аккаунты" disabled style="margin-bottom:16px;" />
    <div class="page-sub">Показано: 0</div>
    ${emptyBox('📦','Объявлений в этом разделе пока нет','Добавьте объявление, импортируйте товар из парсера или подключите аккаунт OLX.')}
    ${addListingModal()}
    ${priceDumpModal()}
  `,

  market: () => `
    <div class="page-h">Маркет</div>
    <div class="tabs">
      <div class="tab active">Аккаунты</div>
      <div class="tab">Товарка</div>
      <div class="tab">Мои покупки</div>
    </div>
    ${banner(DEMO)}
    <div class="card">
      <h3>Загружаем маркет…</h3>
      <p>Готовые объявления для одного покупателя. До оплаты видна только цена: название, описание и фотографии откроются в ваших черновиках после подтверждения платежа.</p>
    </div>
  `,

  tools: () => `
    <div class="page-h">Инструменты</div>
    <div class="tabs">
      <div class="tab active" onclick="toolsTab('pastes')">Пасты</div>
      <div class="tab" onclick="toolsTab('docs')">Документы</div>
      <div class="tab" onclick="toolsTab('parser')">Парсер</div>
      <div class="tab" onclick="toolsTab('parser2')">Парсер 2.0</div>
    </div>
    <div id="tools-body">${pastesTab()}</div>
  `,

  profile: () => `
    <div class="page-h">Профиль</div>
    <div class="tabs">
      <div class="tab active">Доступ</div>
      <div class="tab">Аккаунт и Telegram</div>
    </div>
    <div class="card">
      <h3>Ваш доступ</h3>
      <p>Всё для работы с OLX — в одной панели. Бесплатный доступ, без платной подписки.</p>
      <div class="stat-pill" style="display:inline-block;">
        <div class="num" style="font-size:16px;">⬤ Активен</div>
        <div class="lbl">Без ограничения срока</div>
      </div>
    </div>
    ${banner(DEMO)}
  `,

  top: () => `
    <div class="page-h">Топ воркеров</div>
    ${emptyBox('📈','В разработке','Раздел «Топ воркеров» скоро появится.')}
  `,

  support: () => `
    <div class="page-h">Support</div>
    <div class="card">
      <h3>Помощь по сайту</h3>
      <button class="btn-outline" style="margin-bottom:14px;">⟳ Обновить список</button>
      <p>Свяжитесь с саппортом в Telegram, если нужна помощь с сайтом.</p>
    </div>
    ${banner(DEMO)}
  `,

  settings: () => `
    <div class="page-h">Настройки</div>
    <p class="page-sub">Настройте уведомления, оформление и работу чатов под себя.</p>
    <div class="tabs">
      <div class="tab active" onclick="settingsTab('notif')">Уведомления и звук</div>
      <div class="tab" onclick="settingsTab('appearance')">Внешний вид</div>
      <div class="tab" onclick="settingsTab('chats')">Поведение чатов</div>
      <div class="tab" onclick="settingsTab('telegram')">Telegram</div>
    </div>
    <div id="settings-body">${notifSettings()}</div>
  `,
};

/* ---------- Tools sub-tabs ---------- */
function toolsTab(name){
  document.querySelectorAll('#content .tabs .tab').forEach((el,i)=>{
    el.classList.toggle('active', ['pastes','docs','parser','parser2'][i]===name);
  });
  const map = {pastes:pastesTab, docs:docsTab, parser:parserTab, parser2:parser2Tab};
  document.getElementById('tools-body').innerHTML = map[name]();
}
function pastesTab(){
  return `
  <div class="page-sub">БЫСТРЫЕ ОТВЕТЫ</div>
  <div class="card">
    <h3>Пасты</h3>
    <p>Одна кнопка вставляет сохранённый ответ в поле сообщения. Отправляете его вы.</p>
    <button class="btn-white">+ Добавить пасту</button>
  </div>
  ${emptyBox('📄','Паст пока нет','Добавьте название, текст и цвет вашего первого быстрого ответа.')}
  `;
}
function docsTab(){
  return `
  <div class="page-sub">ИНСТРУМЕНТЫ</div>
  <div class="card">
    <h3>Документы</h3>
    <div class="seg">
      <div class="active">РЕК</div>
      <div>Договор ДКП</div>
    </div>
    <p><b>Реквизиты в заметке</b><br>Имя и номер · время</p>
    <label>ФИО получателя</label>
    <input type="text" />
    <label>Телефон или реквизиты</label>
    <input type="text" />
    <button class="btn-white" style="margin-top:14px;">⬇ Скачать</button>
    <p style="margin-top:14px;">✓ Данные остаются в этой вкладке браузера</p>
  </div>
  `;
}
function parserTab(){
  return `
  <div class="page-sub">ПОИСК ПО ПЛОЩАДКАМ</div>
  <div class="card">
    <h3>Парсер</h3>
    <p>Поиск по площадкам разных стран. Доступность каждого источника показана в результатах.</p>
    <button class="btn-outline">Параметры поиска ▾</button>
    <div class="search-row" style="margin-top:14px;">
      <input type="text" placeholder="Название, модель или оставьте пустым" />
      <button class="btn-white">Найти</button>
    </div>
    <div class="stats-row">
      <div class="stat-pill">📦 Результаты 0</div>
      <div class="stat-pill">♡ Избранное 0</div>
    </div>
  </div>
  `;
}
function parser2Tab(){
  return emptyBox('🧩','В разработке','Парсер 2.0 скоро появится.');
}

/* ---------- Settings sub-tabs ---------- */
function settingsTab(name){
  document.querySelectorAll('#content .tabs .tab').forEach((el,i)=>{
    el.classList.toggle('active', ['notif','appearance','chats','telegram'][i]===name);
  });
  const map = {notif:notifSettings, appearance:appearanceSettings, chats:chatsSettings, telegram:telegramSettings};
  document.getElementById('settings-body').innerHTML = map[name]();
}
function notifSettings(){
  return `
  <div class="card">
    ${toggleRow('Уведомления в панели','Изменения подключений и новые сообщения из обычных обновлений. Дополнительных запросов OLX нет.', false)}
    <div style="border-top:1px solid var(--border-soft); padding-top:16px;">
      <div class="t-label">Звуковые уведомления</div>
      <div class="t-desc" style="margin-bottom:10px;">Новые сообщения · настройки на этом устройстве</div>
      <button class="btn-outline" style="width:100%;">Выключены</button>
    </div>
    <div style="border-top:1px solid var(--border-soft); padding-top:16px; margin-top:16px;">
      <div class="t-label">Звук уведомления</div>
      <div class="t-desc" style="margin-bottom:10px;">Нажмите на название, чтобы выбрать другую мелодию.</div>
      <button class="btn-outline" style="width:100%; text-align:left;">Три ноты · iPhone стиль ⌄</button>
      <div class="range-row">
        <div class="t-desc">Громкость · 60%</div>
        <input type="range" min="0" max="100" value="60" />
      </div>
      <button class="btn-outline">Прослушать</button>
    </div>
    ${toggleRow('Новые сообщения в панели','Показывать уведомление с именем покупателя.', true)}
  </div>`;
}
function appearanceSettings(){
  return `
  <div class="card">
    <div class="t-label">Тема</div>
    <div class="t-desc" style="margin-bottom:10px;">Чёрно-белая тема включена по умолчанию.</div>
    <div class="seg">
      <div class="active">Тёмная</div>
      <div>Светлая</div>
      <div>Системная</div>
    </div>
  </div>`;
}
function chatsSettings(){
  return `
  <div class="card">
    ${toggleRow('Архивировать прочитанные','Переписки без активности перемещаются в архив автоматически.', false)}
    ${toggleRow('Автоответ покупателям','Один раз на первое сообщение нового покупателя. Отправляется ваш текст.', false)}
    <label>Текст автоответа</label>
    <textarea rows="3">Добрый день! Спасибо за сообщение. Отвечу в ближайшее время.</textarea>
    <button class="btn-outline" style="margin-top:12px;">Сохранить автоответ</button>
  </div>`;
}
function telegramSettings(){
  return `
  <div class="card">
    <div class="t-label">Язык интерфейса</div>
    <div class="t-desc" style="margin-bottom:10px;">Выберите язык панели. Настройка сохраняется в этом браузере.</div>
    <select><option>Русский</option><option>Polski</option><option>English</option></select>
  </div>
  <div class="card">
    <div class="t-label">Перевод от моего имени</div>
    <div class="t-desc" style="margin-bottom:10px;">Ответ переводится на язык покупателя перед отправкой.</div>
    <button class="btn-outline" style="width:100%;">Выключен</button>
  </div>
  ${banner(DEMO)}
  `;
}
function toggleRow(label, desc, checked){
  return `
  <div class="toggle-row">
    <div>
      <div class="t-label">${label}</div>
      <div class="t-desc">${desc}</div>
    </div>
    <label class="switch">
      <input type="checkbox" ${checked?'checked':''} />
      <span class="track"><span class="thumb"></span></span>
    </label>
  </div>`;
}

/* ---------- Modals ---------- */
function openModal(id){ document.getElementById('modal-'+id).classList.remove('hidden'); }
function closeModal(id){ document.getElementById('modal-'+id).classList.add('hidden'); }

function addAccountModal(){
  return `
  <div class="modal-overlay hidden" id="modal-add-account">
    <div class="modal-sheet">
      <div class="modal-head">
        <div>
          <h3>Добавить аккаунт</h3>
          <div class="t-desc">OLX Polska</div>
        </div>
        <button class="x" onclick="closeModal('add-account')">✕</button>
      </div>

      <label>Прокси</label>
      <input type="text" id="proxy-input" placeholder="host:port:login:pass" oninput="setError('proxy-result','')" />
      <div class="hint">Формат: host:port:login:pass (например 45.12.34.56:8000:myuser:mypass)</div>
      <div style="display:flex; gap:10px; margin-top:10px;">
        <button class="btn-outline" style="flex:1;" onclick="checkProxy()">Проверить формат</button>
      </div>
      <div class="form-error" id="proxy-result" style="display:none;"></div>

      <label style="margin-top:18px;">Почта OLX</label>
      <input type="text" placeholder="name@example.com" />
      <label>Пароль OLX</label>
      <input type="password" />
      <button class="btn-white" style="margin-top:18px; opacity:0.6;">Войти в OLX</button>
      ${banner('Реальное подключение через прокси и вход в OLX требуют серверной части — здесь проверяется только формат введённой строки.')}
    </div>
  </div>`;
}

function parseProxyString(raw){
  const parts = raw.trim().split(':');
  if(parts.length !== 4) return { ok:false, error:'Нужно ровно 4 части через ":" — host:port:login:pass' };
  const [host, portStr, login, pass] = parts;
  if(!host){
    return { ok:false, error:'Host не указан' };
  }
  const hostRe = /^(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}|[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})$/;
  if(!hostRe.test(host)){
    return { ok:false, error:'Host выглядит некорректно (ожидался IP или домен)' };
  }
  const port = Number(portStr);
  if(!Number.isInteger(port) || port < 1 || port > 65535){
    return { ok:false, error:'Port должен быть числом от 1 до 65535' };
  }
  if(!login){
    return { ok:false, error:'Login не указан' };
  }
  if(!pass){
    return { ok:false, error:'Password не указан' };
  }
  return { ok:true, host, port, login, pass };
}

function checkProxy(){
  const raw = document.getElementById('proxy-input').value;
  const res = parseProxyString(raw);
  const el = document.getElementById('proxy-result');
  el.style.display = 'block';
  if(!res.ok){
    el.style.borderColor = '#4a1f1f';
    el.style.color = '#ff6b6b';
    el.textContent = '✕ ' + res.error;
    return;
  }
  el.style.borderColor = '#2a2a2a';
  el.style.color = '#ffffff';
  el.textContent = `✓ Формат корректный: host=${res.host}, port=${res.port}, login=${res.login}. (Проверка фактического подключения требует сервера — здесь не выполняется.)`;
}
function addListingModal(){
  return `
  <div class="modal-overlay hidden" id="modal-add-listing">
    <div class="modal-sheet">
      <div class="modal-head">
        <h3>Добавить объявление</h3>
        <button class="x" onclick="closeModal('add-listing')">✕</button>
      </div>
      <p class="t-desc">Выберите, с чего начать. Сначала подключите аккаунт OLX в разделе «Аккаунты».</p>
      <div class="choice-card">
        <h4>+ Создать новое</h4>
        <p>Добавьте фото, описание и цену. Аккаунт уже выбран.</p>
      </div>
      <div class="choice-card">
        <h4>📄 Из черновика</h4>
        <p>Выберите сохранённый товар и подготовьте копию для этого аккаунта.</p>
      </div>
      <p class="t-desc">Объявление не отправится в OLX без вашего подтверждения.</p>
    </div>
  </div>`;
}
function priceDumpModal(){
  return `
  <div class="modal-overlay hidden" id="modal-price-dump">
    <div class="modal-sheet">
      <div class="modal-head">
        <h3>% Общий дамп цен</h3>
        <button class="x" onclick="closeModal('price-dump')">✕</button>
      </div>
      <div class="t-label" style="margin-bottom:10px;">Объявления</div>
      <div class="seg">
        <div class="active">Все активные</div>
        <div>С ошибкой</div>
        <div>Изменённые</div>
      </div>
      <div class="t-label" style="margin-bottom:10px;">Цена</div>
      <div class="seg">
        <div class="active">↓ Снизить</div>
        <div>↑ Повысить</div>
      </div>
      <div class="range-row">
        <div class="t-desc">Процент от текущей цены · −10%</div>
        <input type="range" min="5" max="50" value="10" />
      </div>
      <div style="display:flex; gap:10px; margin-top:10px;">
        <button class="btn-outline" style="flex:1;" onclick="closeModal('price-dump')">Закрыть</button>
        <button class="btn-white" style="flex:2;">Подтвердить изменение цен</button>
      </div>
    </div>
  </div>`;
}

/* ---------- boot ---------- */
showLogin();
