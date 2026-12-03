(() => {
  'use strict';

  const tg = window.Telegram && window.Telegram.WebApp;
  if (tg) { tg.ready(); tg.expand(); }

  /* ---------- Картинки: кладите файлы в папку images/ (подробности — images/README.txt) ---------- */
  const IMG = {
    logo: 'images/logo',                     // images/logo.png  (.svg / .webp / .jpg)
    city: (c) => `images/cities/${c}`,       // images/cities/msk.png, images/cities/spb.png
    card: (id) => `images/cards/${id}`       // images/cards/msk-rec.jpg и т.д. (id — см. SERVICES ниже)
  };
  const EXT_ART = ['png', 'svg', 'webp', 'jpg'];
  const EXT_PHOTO = ['jpg', 'jpeg', 'png', 'webp'];
  const probeCache = {};
  // Ищет первый существующий файл base.<ext>; если файла нет — null (остаётся заглушка)
  function probe(base, exts) {
    if (probeCache[base]) return probeCache[base];
    return (probeCache[base] = new Promise((resolve) => {
      let i = 0;
      const next = () => {
        if (i >= exts.length) return resolve(null);
        const url = base + '.' + exts[i++];
        const im = new Image();
        im.onload = () => resolve(url);
        im.onerror = next;
        im.src = url;
      };
      next();
    }));
  }

  /* ---------- Данные ---------- */
  const ADDRESSES = { msk: 'ул. Правды 24с3', spb: 'ул. 7-ая Советская 22' };   // адрес студии в шапке
  const CITIES = { msk: 'Москве', spb: 'Санкт-Петербурге' };
  const CITY_NAMES = { msk: 'Москва', spb: 'Санкт-Петербург' };

  // group: 'service' → раздел «Услуги», 'merch' → раздел «Мерч»
  const SERVICES = {
    msk: [
      { id: 'msk-light',  group: 'service', emoji: '💡', name: 'Аренда LIGHT ROOM',          desc: 'Почасовая аренда комнаты',       price: 850,  unit: '/ ч', opt: { type: 'hours', max: 12 } },
      { id: 'msk-pro',    group: 'service', emoji: '🎛️', name: 'Аренда PRO ROOM',            desc: 'Почасовая аренда комнаты',       price: 1200, unit: '/ ч', opt: { type: 'hours', max: 12 } },
      { id: 'msk-rec',    group: 'service', emoji: '🎙️', name: 'Запись со звукорежиссером',  desc: 'Запись с работой звукорежиссера', price: 2500, unit: '/ ч', opt: { type: 'hours', max: 12 } },
      { id: 'msk-mix',    group: 'service', emoji: '🎚️', name: 'Сведение',                   desc: 'Сведение вашего трека',          price: 8000, from: true, opt: { type: 'tracks', max: 20 }, photos: ['mix'] },
      { id: 'msk-beat',   group: 'service', emoji: '🎹', name: 'Бит на заказ',               desc: 'Бит под ваш проект',             price: 8000, from: true, opt: { type: 'tracks', max: 20 }, photos: ['beat'] },
      { id: 'msk-master', group: 'service', emoji: '💿', name: 'Мастеринг',                  desc: 'Финальная обработка трека',      price: 2000, from: true, opt: { type: 'tracks', max: 20 }, photos: ['master'] },
      { id: 'msk-dist',   group: 'service', emoji: '🚀', name: 'Дистрибуция',                desc: 'Выпуск трека на площадки',       price: 2000, photos: ['dist'] },
    ],
    spb: [
      { id: 'spb-rent',   group: 'service', emoji: '🎛️', name: 'Аренда',                     desc: 'Почасовая аренда студии',        price: 1000, unit: '/ ч', opt: { type: 'hours', max: 12 } },
      { id: 'spb-rec',    group: 'service', emoji: '🎙️', name: 'Запись со звукорежиссером',  desc: 'Запись с работой звукорежиссера', price: 2000, unit: '/ ч', opt: { type: 'hours', max: 12 } },
      { id: 'spb-mix',    group: 'service', emoji: '🎚️', name: 'Сведение',                   desc: 'Сведение вашего трека',          price: 8000, from: true, opt: { type: 'tracks', max: 20 }, photos: ['mix'] },
      { id: 'spb-beat',   group: 'service', emoji: '🎹', name: 'Бит на заказ',               desc: 'Бит под ваш проект',             price: 8000, from: true, opt: { type: 'tracks', max: 20 }, photos: ['beat'] },
      { id: 'spb-master', group: 'service', emoji: '💿', name: 'Мастеринг',                  desc: 'Финальная обработка трека',      price: 2000, from: true, opt: { type: 'tracks', max: 20 }, photos: ['master'] },
      { id: 'spb-dist',   group: 'service', emoji: '🚀', name: 'Дистрибуция',                desc: 'Выпуск трека на площадки',       price: 2000, photos: ['dist'] },
    ]
  };

  // Мерч общий для обоих городов: не перерисовывается при переключении города
  const MERCH = [
    { id: 'lsp',    group: 'merch', emoji: '👕', name: 'БЛИЗКИЕ Long sleeve polo', desc: 'Размеры S–XL',          price: 5490, opt: { type: 'size', sizes: ['S', 'M', 'L', 'XL'] }, photos: ['LSPBLIZKIE_1', 'LSPBLIZKIE_2'] },
    { id: 'zip',    group: 'merch', emoji: '🧥', name: 'БЛИЗКИЕ ZIP HOODIE',       desc: 'Размер One size',       price: 0, soldOut: true, opt: { type: 'size', sizes: ['One size'] }, photos: ['ZHBLIZKIE_1', 'ZHBLIZKIE_2'] },
    { id: 'opsm',   group: 'merch', emoji: '👕', name: 'Футболка «OPSM»',          desc: 'Чёрный, размеры S–XL',  price: 0, soldOut: true, opt: { type: 'size', sizes: ['S', 'M', 'L', 'XL'] }, photos: ['TOPSM_1', 'TOPSM_2', 'TOPSM_3'] },
    { id: 'tee',    group: 'merch', emoji: '👕', name: 'Футболка «БЛИЗКИЕ»',       desc: 'Чёрный, размеры S–XL',  price: 0, soldOut: true, opt: { type: 'size', sizes: ['S', 'M', 'L', 'XL'] }, photos: ['TBLIZKIE_1', 'TBLIZKIE_2'] }
  ];

  // Описание на обороте карточки: что нужно от клиента и что он получит — замените на свои тексты
  const INFO = {
    'Аренда LIGHT ROOM': { send: 'Желаемые дату и время.', get: 'Подтверждённую бронь и доступ в студию в назначенное время. Оплата — за каждый час.' },
    'Аренда PRO ROOM': { send: 'Желаемые дату и время.', get: 'Подтверждённую бронь и доступ в студию в назначенное время. Оплата — за каждый час.' },
    'Аренда': { send: 'Желаемые дату и время.', get: 'Подтверждённую бронь и доступ в студию в назначенное время. Оплата — за каждый час.' },
    'Запись со звукорежиссером': { send: 'Желаемые дату и время, а также пару слов о вашем проекте.', get: 'Запись с участием звукорежиссёра и записанный материал по итогам сессии. Оплата — за каждый час.' },
    'Сведение': { send: 'Дорожки вашего трека и пожелания по звучанию.', get: 'Сведённый трек. Детали и сроки уточним после заявки.' },
    'Бит на заказ': { send: 'Описание идеи, примеры звучания, которые вам близки, и пожелания.', get: 'Бит, подготовленный под ваш проект. Детали и сроки уточним после заявки.' },
    'Мастеринг': { send: 'Готовый к финальной обработке трек.', get: 'Мастер-версию трека, подготовленную к выпуску. Детали и сроки уточним после заявки.' },
    'БЛИЗКИЕ Long sleeve polo': { send: 'Выбранный размер.', get: 'Long sleeve polo «БЛИЗКИЕ». Детали и сроки уточним после заявки.' },
    'БЛИЗКИЕ ZIP HOODIE': { note: 'Эта позиция раскуплена и недоступна для заказа.' },
    'Футболка «OPSM»': { note: 'Эта позиция раскуплена и недоступна для заказа.' },
    'Футболка «БЛИЗКИЕ»': { note: 'Эта позиция раскуплена и недоступна для заказа.' },
    'Дистрибуция': { send: 'Трек, обложку и основные данные о релизе.', get: 'Выпуск релиза на цифровых площадках. Детали и сроки уточним после заявки.' }
  };

  /* ---------- Состояние ---------- */
  let city = 'msk';
  let cart = [];            // то, что видно сейчас: услуги текущего города + мерч (собирается из store)
  // выбор запоминается: услуги отдельно по городам, мерч общий
  const store = { msk: [], spb: [], merch: [] };
  const bucketOf = (s) => (s.group === 'merch' ? store.merch : store[city]);
  const deriveCart = () => { cart = [...store[city], ...store.merch]; };
  let sending = false;

  const $ = (s) => document.querySelector(s);
  const fmt = (n) => n.toLocaleString('ru-RU').replace(/\u00a0/g, ' ') + ' ₽';
  const plural = (n, a, b, c) => {
    const m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return a;
    if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return b;
    return c;
  };
  const haptic = (t) => { try { tg && tg.HapticFeedback.impactOccurred(t || 'light'); } catch (_) {} };

  /* ---------- Опции карточек: часы / треки / размер ---------- */
  const opts = {};                                  // id → { qty, size } — выбор на карточке
  const findService = (id) => SERVICES[city].find((s) => s.id === id) || MERCH.find((s) => s.id === id);
  function optOf(s) {
    if (!opts[s.id]) {
      const it = [...store.msk, ...store.spb, ...store.merch].find((c) => c.id === s.id);   // восстанавливаем из корзины
      opts[s.id] = it ? { qty: it.qty, size: it.size }
        : { qty: 1, size: s.opt && s.opt.sizes && s.opt.sizes.length === 1 ? s.opt.sizes[0] : null };
    }
    return opts[s.id];
  }
  const qtyLabel = (s, q) => (s.opt.type === 'hours' ? q + ' ч' : q + ' ' + plural(q, 'трек', 'трека', 'треков'));
  const detail = (c) =>
    c.type === 'hours' ? c.qty + ' ч' :
    c.type === 'tracks' ? c.qty + ' ' + plural(c.qty, 'трек', 'трека', 'треков') :
    c.type === 'size' ? c.size : '';
  const lineSum = (c) => c.price * (c.type === 'hours' || c.type === 'tracks' ? c.qty : 1);
  const lineText = (c) => (c.from ? 'от ' : '') + fmt(lineSum(c));
  const itemTitle = (c) => c.name + (detail(c) ? ' (' + detail(c) + ')' : '');
  function makeItem(s) {
    const o = optOf(s);
    return { id: s.id, name: s.name, price: s.price, unit: s.unit || '', from: !!s.from,
             type: s.opt ? s.opt.type : '', qty: o.qty, size: o.size };
  }

  const totalSum = () => cart.reduce((s, c) => s + lineSum(c), 0);
  const hasFrom = () => cart.some((c) => c.from);
  const fmtTotal = () => (hasFrom() ? 'от ' : '') + fmt(totalSum());   // есть позиции «от» — итог тоже «от»
  const priceHtml = (s) => s.soldOut ? '<span class="sold">SOLD OUT</span>' :
    (s.from ? '<small class="pre">от</small> ' : '') + fmt(s.price) + (s.unit ? ' <small>' + s.unit + '</small>' : '');

  // Размеры мерча — чипы поверх фото (высота карточек остаётся одинаковой)
  function sizesHtml(s) {
    if (!s.opt || s.opt.type !== 'size') return '';
    const o = optOf(s);
    return '<div class="photo-sizes">' +
      s.opt.sizes.map((z) => `<button type="button" class="size-chip ${!s.soldOut && o.size === z ? 'on' : ''}" data-size="${z}" ${s.soldOut ? 'disabled' : ''}>${z}</button>`).join('') +
      '</div>';
  }

  // Нижняя зона карточки одной высоты: кнопка «Добавить» → после добавления превращается в счётчик − 2 ч +
  function actionHtml(s, on) {
    if (s.soldOut) return '<button class="btn btn-ghost" disabled>Раскуплено</button>';
    if (on && s.opt && (s.opt.type === 'hours' || s.opt.type === 'tracks')) {
      const q = optOf(s).qty;
      return `<div class="stepper-btn">` +
        `<button type="button" data-step="-1" aria-label="Меньше">−</button>` +
        `<span class="step-val">${qtyLabel(s, q)}</span>` +
        `<button type="button" data-step="1" aria-label="Больше" ${q >= s.opt.max ? 'disabled' : ''}>+</button></div>`;
    }
    return `<button class="btn ${on ? 'btn-ghost' : 'btn-primary'}" data-add="${s.id}">${on ? '− Убрать' : '+ Добавить'}</button>`;
  }

  function infoHtml(s) {
    const i = INFO[s.name] || {};
    if (i.note) return `<h4>Наличие</h4><p>${i.note}</p>`;
    return `<h4>Что нужно от вас</h4><p>${i.send || 'Ваши пожелания.'}</p>` +
           `<h4>Что вы получите</h4><p>${i.get || 'Детали уточним после заявки.'}</p>`;
  }

  /* ---------- Рендер ---------- */
  function renderCity() {
    const em = $('#cityEmblem'), forCity = city;
    em.classList.remove('filled'); em.innerHTML = '';
    probe(IMG.city(city), EXT_ART).then((u) => {
      if (u && city === forCity) { em.classList.add('filled'); em.innerHTML = `<img src="${u}" alt="${CITY_NAMES[city]}">`; }
    });
    $('#addrText').textContent = ADDRESSES[city];
    renderCarousel($('#carouselServices'), 'service');
  }
  function renderMerch() { renderCarousel($('#carouselMerch'), 'merch'); }
  function renderHome() { renderCity(); renderMerch(); }

  function renderCarousel(carousel, group) {
    carousel.innerHTML = (group === 'merch' ? MERCH : SERVICES[city].filter((s) => s.group === group)).map((s) => {
      const on = cart.some((c) => c.id === s.id);
      return `
        <article class="card ${on ? 'selected' : ''} ${s.soldOut ? 'soldout' : ''}" data-id="${s.id}">
          <div class="card-inner">
            <div class="face front">
              <div class="photo-wrap"><div class="photo">${s.emoji}</div>${sizesHtml(s)}</div>
              <button class="info-btn" data-info aria-label="О услуге">i</button>
              <div class="card-body">
                <h2 class="card-name">${s.name}</h2>
                <p class="card-desc">${s.desc}</p>
                <div class="card-price">${priceHtml(s)}</div>
                <div class="action">${actionHtml(s, on)}</div>
              </div>
            </div>
            <div class="face back">
              <button class="info-btn" data-info aria-label="Закрыть">✕</button>
              <h2 class="card-name">${s.name}</h2>
              <div class="info-text">
                <p>${s.desc}.</p>
                ${infoHtml(s)}
              </div>
              <div class="card-price">${priceHtml(s)}</div>
            </div>
          </div>
        </article>`;
    }).join('');

    // фото карточек: images/cards/<имя>.jpg; если фото несколько — листаются каждые 10 секунд
    carousel.querySelectorAll('.card').forEach((card) => {
      const s = findService(card.dataset.id), ph = card.querySelector('.photo');
      const bases = (s.photos || [s.id]).map(IMG.card);
      Promise.all(bases.map((b) => probe(b, EXT_PHOTO))).then((list) => {
        const urls = list.filter(Boolean);
        if (!urls.length || !document.contains(ph)) return;
        ph.innerHTML = `<div class="slides" data-i="0">` +
          urls.map((u, i) => `<img src="${u}" alt="" class="${i ? '' : 'on'}" draggable="false">`).join('') + `</div>` +
          (urls.length > 1 ? `<div class="dots">${urls.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>` : '');
      });
    });
  }

  const SLIDE_MS = 10000;
  function advanceSlides() {
    if (document.hidden) return;
    document.querySelectorAll('.slides').forEach((sl) => {
      const imgs = sl.querySelectorAll('img');
      if (imgs.length < 2) return;
      const cur = +sl.dataset.i, nxt = (cur + 1) % imgs.length;
      imgs[cur].classList.remove('on'); imgs[nxt].classList.add('on');
      sl.dataset.i = nxt;
      sl.parentElement.querySelectorAll('.dots i').forEach((d, k) => d.classList.toggle('on', k === nxt));
    });
  }

  function toggleInfo(card) {
    const open = !card.classList.contains('flipped');
    document.querySelectorAll('.card.flipped').forEach((c) => c.classList.remove('flipped'));
    if (open) card.classList.add('flipped');
    // пока карточка перевёрнута — её лента не двигается
    document.querySelectorAll('.carousel').forEach((c) => c.classList.remove('locked'));
    if (open) card.closest('.carousel').classList.add('locked');
    haptic('light');
  }

  function updateCartBar() {
    deriveCart();
    const n = cart.length;
    const empty = n === 0;
    $('#cartCount').textContent = empty ? 'Добавьте услуги из списка' : n + ' ' + plural(n, 'позиция', 'позиции', 'позиций');
    $('#cartTotal').textContent = empty ? 'Ничего не выбрано' : fmtTotal();
    $('#cartBar').classList.toggle('empty', empty);
    $('#checkoutBtn').disabled = empty;
    if (n === 0) closeSheet();
    renderSheet();
  }

  // точечно обновляем карточку, чтобы не сбрасывать скролл карусели
  function syncCard(id, on) {
    const card = document.querySelector(`.card[data-id="${id}"]`);
    if (!card) return;
    card.classList.toggle('selected', on);
    card.querySelector('.action').innerHTML = actionHtml(findService(id), on);
  }

  function toggleService(id) {
    const s = findService(id), bucket = bucketOf(s);
    const idx = bucket.findIndex((c) => c.id === id);
    if (idx >= 0) { bucket.splice(idx, 1); optOf(s).qty = 1; }
    else {
      if (s.soldOut) return;
      if (s.opt && s.opt.type === 'size' && !optOf(s).size) {       // размер обязателен
        const row = document.querySelector(`.card[data-id="${id}"] .photo-sizes`);
        row.classList.remove('need'); void row.offsetWidth; row.classList.add('need');
        try { tg && tg.HapticFeedback.notificationOccurred('warning'); } catch (_) {}
        return;
      }
      bucket.push(makeItem(s));
    }
    deriveCart();
    syncCard(id, idx < 0);
    updateCartBar();
    haptic('light');
  }

  function changeQty(id, d) {
    const s = findService(id), o = optOf(s);
    if (o.qty + d < 1) return removeFromCart(id);          // − на единице = убрать из корзины
    o.qty = Math.min(s.opt.max, o.qty + d);
    const card = document.querySelector(`.card[data-id="${id}"]`);
    card.querySelector('.step-val').textContent = qtyLabel(s, o.qty);
    card.querySelector('[data-step="1"]').disabled = o.qty >= s.opt.max;
    const item = cart.find((c) => c.id === id);
    if (item) { item.qty = o.qty; updateCartBar(); }
    haptic('light');
  }

  function chooseSize(id, z) {
    const s = findService(id);
    optOf(s).size = z;
    const row = document.querySelector(`.card[data-id="${id}"] .photo-sizes`);
    row.classList.remove('need');
    row.querySelectorAll('.size-chip').forEach((b) => b.classList.toggle('on', b.dataset.size === z));
    const item = cart.find((c) => c.id === id);
    if (item) { item.size = z; updateCartBar(); }
    haptic('light');
  }

  function removeFromCart(id) {
    const s = findService(id), bucket = bucketOf(s);
    const idx = bucket.findIndex((c) => c.id === id);
    if (idx < 0) return;
    bucket.splice(idx, 1);
    optOf(s).qty = 1;
    deriveCart();
    syncCard(id, false);
    updateCartBar();
    haptic('light');
  }

  /* ---------- Шторка «Выбрано» ---------- */
  function renderSheet() {
    $('#sheetList').innerHTML = cart.map((c) => `
      <li>
        <div class="sl-name">${c.name}<small>${detail(c) ? detail(c) + ' · ' : ''}${lineText(c)}</small></div>
        <button class="sl-remove" data-remove="${c.id}" aria-label="Убрать ${c.name}">✕</button>
      </li>`).join('');
    $('#sheetTotal').textContent = fmtTotal();
  }
  function openSheet() {
    if (!cart.length) return;
    document.querySelectorAll('.card.flipped').forEach((c) => c.classList.remove('flipped'));
    $('#sheetBackdrop').classList.add('open');
    $('#sheet').classList.add('open');
    haptic('light');
  }
  function closeSheet() {
    $('#sheetBackdrop').classList.remove('open');
    $('#sheet').classList.remove('open');
  }

  /* ---------- Города ---------- */
  function setCity(next) {
    if (next === city) return;
    city = next;
    $('#citySwitch').dataset.active = city;
    document.querySelectorAll('.city-btn').forEach((b) => b.classList.toggle('active', b.dataset.city === city));
    deriveCart();                    // выбор запомнен: вернётесь в город — всё на месте
    const car = $('#carouselServices');
    car.classList.remove('locked');
    renderCity();                    // меняются только услуги, адрес и герб; мерч остаётся как есть
    car.scrollLeft = 0;
    car.classList.remove('swap'); void car.offsetWidth; car.classList.add('swap');
    updateCartBar();
    haptic('medium');
  }

  /* ---------- Навигация ---------- */
  function show(name) {
    document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
    $('#screen-' + name).classList.add('active');
    document.body.classList.toggle('on-form', name === 'form');
    const sc = document.querySelector('#screen-' + name + ' .scroll'); if (sc) sc.scrollTop = 0;
    if (tg) {
      if (name === 'form') { tg.BackButton.show(); } else { tg.BackButton.hide(); }
    }
  }

  function openForm() {
    if (!cart.length) return;
    closeSheet();
    $('#selectedList').textContent = cart.map((c) => itemTitle(c) + ' — ' + lineText(c)).join(' · ') + '  |  Итого: ' + fmtTotal();
    $('#fCity').value = CITY_NAMES[city];
    $('#fServices').value = cart.map(itemTitle).join(', ');
    $('#formError').textContent = '';
    show('form');
  }

  /* ---------- Отправка ---------- */
  async function submitOrder(e) {
    e.preventDefault();
    if (sending) return;

    const name = $('#fName').value.trim();
    const contact = $('#fContact').value.trim();
    const comment = $('#fComment').value.trim();

    $('#fName').closest('.field').classList.toggle('invalid', !name);
    $('#fContact').closest('.field').classList.toggle('invalid', !contact);
    if (!name || !contact) {
      $('#formError').textContent = 'Укажите имя и контакт для связи.';
      haptic('medium');
      return;
    }
    $('#formError').textContent = '';

    const user = (tg && tg.initDataUnsafe && tg.initDataUnsafe.user) || {};
    const payload = {
      name, contact, comment,
      city: $('#fCity').value,
      services: cart.map((c) => ({ name: c.name, detail: detail(c), unit_price: c.price, unit: c.unit, line_total: lineSum(c), from: c.from })),
      total: totalSum(),
      total_from: hasFrom(),
      tg_username: user.username || '',
      tg_id: user.id || '',
      tg_name: [user.first_name, user.last_name].filter(Boolean).join(' ')
    };

    const btn = $('#submitBtn');
    sending = true; btn.disabled = true; btn.textContent = 'Отправляем…';

    try {
      const res = await fetch('/api/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);

      try { tg && tg.HapticFeedback.notificationOccurred('success'); } catch (_) {}
      const done = () => {
        cart.forEach((c) => delete opts[c.id]);
        store[city] = []; store.merch = [];
        deriveCart();
        $('#orderForm').reset();
        renderHome(); updateCartBar(); show('home');
      };
      if (tg) tg.showAlert('Заявка отправлена! Мы скоро свяжемся с вами.', done);
      else { alert('Заявка отправлена! Мы скоро свяжемся с вами.'); done(); }
    } catch (err) {
      $('#formError').textContent = 'Не удалось отправить заявку. Проверьте соединение и попробуйте ещё раз.';
      try { tg && tg.HapticFeedback.notificationOccurred('error'); } catch (_) {}
    } finally {
      sending = false; btn.disabled = false; btn.textContent = 'Отправить заявку';
    }
  }

  function initSwitchPress() {
    const sw = $('#citySwitch');
    const on = () => sw.classList.add('pressed'), off = () => sw.classList.remove('pressed');
    sw.addEventListener('pointerdown', on);
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((e) => sw.addEventListener(e, off));
  }

  /* ---------- Инициализация ---------- */
  // Высота приложения = видимая область; прокручивается только внутренний блок, нижняя панель стоит на месте
  function setAppHeight() {
    const vh = (window.visualViewport && window.visualViewport.height) || window.innerHeight;
    document.documentElement.style.setProperty('--app-h', Math.round(vh) + 'px');
  }

  function init() {
    setAppHeight();
    window.addEventListener('resize', setAppHeight);
    window.addEventListener('orientationchange', setAppHeight);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', setAppHeight);
    if (!(tg && tg.initData)) document.body.classList.add('in-browser');   // вне Telegram: запас под плавающие панели браузера
    try { tg && tg.disableVerticalSwipes && tg.disableVerticalSwipes(); } catch (_) {}   // свайп вниз не закрывает приложение
    try { tg && tg.setHeaderColor('#050505'); tg.setBackgroundColor('#050505'); } catch (_) {}
    initSwitchPress();
    setInterval(advanceSlides, SLIDE_MS);
    renderHome();
    updateCartBar();
    probe(IMG.logo, EXT_ART).then((u) => {
      if (!u) return;
      const img = $('#logoImg');
      img.src = u; img.hidden = false;
      $('#logoSlot').classList.add('filled');
    });

    $('#citySwitch').addEventListener('click', (e) => {
      const b = e.target.closest('.city-btn'); if (b) setCity(b.dataset.city);
    });
    document.querySelectorAll('.carousel').forEach((car) => car.addEventListener('click', (e) => {
      const i = e.target.closest('[data-info]');
      if (i) return toggleInfo(i.closest('.card'));
      const st = e.target.closest('[data-step]');
      if (st) return changeQty(st.closest('.card').dataset.id, +st.dataset.step);
      const sz = e.target.closest('[data-size]');
      if (sz) return chooseSize(sz.closest('.card').dataset.id, sz.dataset.size);
      const b = e.target.closest('[data-add]'); if (b) toggleService(b.dataset.add);
    }));
    $('#checkoutBtn').addEventListener('click', openForm);
    $('#cartOpen').addEventListener('click', openSheet);
    $('#sheetBackdrop').addEventListener('click', closeSheet);
    $('#sheetClose').addEventListener('click', closeSheet);
    $('#sheetCheckout').addEventListener('click', openForm);
    $('#sheetList').addEventListener('click', (e) => {
      const b = e.target.closest('[data-remove]'); if (b) removeFromCart(b.dataset.remove);
    });
    document.querySelectorAll('.city-btn').forEach((b) =>
      probe(IMG.city(b.dataset.city), EXT_ART).then((u) => {
        if (u) { b.style.setProperty('--ic', `url("${u}")`); b.classList.add('has-ic'); }
      }));
    $('#backBtn').addEventListener('click', () => show('home'));
    $('#orderForm').addEventListener('submit', submitOrder);
    ['#fName', '#fContact'].forEach((s) =>
      $(s).addEventListener('input', () => $(s).closest('.field').classList.remove('invalid')));

    if (tg) tg.BackButton.onClick(() => show('home'));
  }
  init();
})();
