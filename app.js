(() => {
  'use strict';

  const tg = window.Telegram && window.Telegram.WebApp;
  if (tg) { tg.ready(); tg.expand(); }

  /* ---------- Картинки: кладите файлы в папку images/ (подробности — images/README.txt) ---------- */
  const RENT_SLOTS = Array.from({ length: 11 }, (_, i) => String(12 + i) + ':00');   // 12:00 … 22:00 каждый час   // слоты времени для аренды
  const RENT_MAX_DAYS = 365;                                                   // дальше этого срока записаться нельзя
  const RENT_DAYS = 7;                                                         // дат вперёд (включая сегодня)
  const REPLY_TIME = 'Примерное время ожидания 15 минут';   // подпись на экране подтверждения; пустая строка '' — скрыть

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
  // Студии. video — ссылка на видео «Как пройти» (если пусто, кнопка откроет маршрут в 2GIS).
  // Карта в окне — OpenStreetMap с маркером по lat/lon: двигается, масштабируется щипком и кнопками +/−.
  const STUDIOS = {
    msk: { video: '', gis: 'https://2gis.ru/moscow/geo/4504235282746787/37.583742,55.788028', lat: 55.788028, lon: 37.583742, hint: '' },
    spb: { video: '', gis: 'https://2gis.ru/spb/geo/5348660212708019/30.373474,59.936065', lat: 59.936065, lon: 30.373474,
           hint: 'Бизнес-центр. Арка слева от посольства Турции. Третий этаж, левая дверь' }
  };
  const GIS_SLUG = { msk: 'moscow', spb: 'spb' };
  const CITIES = { msk: 'Москве', spb: 'Санкт-Петербурге' };
  const CITY_SHORT = { msk: 'МСК', spb: 'СПБ' };
  const CITY_NAMES = { msk: 'Москва', spb: 'Санкт-Петербург' };

  // group: 'service' → раздел «Услуги», 'merch' → раздел «Мерч»
  const SERVICES = {
    msk: [
      { id: 'msk-rec',    group: 'service', emoji: '🎙️', name: 'Запись со звукорежиссером',  desc: 'Запись с работой звукорежиссёра', price: 2500, unit: '/ ч', opt: { type: 'hours', max: 12 }, rent: 'engineer', book: true },
      { id: 'msk-pro',    group: 'service', emoji: '🎛️', name: 'Аренда PRO ROOM',            desc: 'Почасовая аренда комнаты',       price: 1200, unit: '/ ч', opt: { type: 'hours', max: 12 }, rent: 'solo', book: true },
      { id: 'msk-light',  group: 'service', emoji: '💡', name: 'Аренда LIGHT ROOM',          desc: 'Почасовая аренда комнаты',       price: 850,  unit: '/ ч', opt: { type: 'hours', max: 12 }, rent: 'solo', book: true },
      { id: 'msk-mix',    group: 'service', emoji: '🎚️', name: 'Сведение',                   desc: 'Сведение вашего трека',          price: 8000, from: true, opt: { type: 'tracks', max: 20 }, photos: ['mix'] },
      { id: 'msk-beat',   group: 'service', emoji: '🎹', name: 'Бит на заказ',               desc: 'Бит под ваш проект',             price: 8000, from: true, opt: { type: 'tracks', max: 20 }, photos: ['beat'] },
      { id: 'msk-master', group: 'service', emoji: '💿', name: 'Мастеринг',                  desc: 'Финальная обработка трека',      price: 2000, from: true, opt: { type: 'tracks', max: 20 }, photos: ['master'] },
      { id: 'msk-dist',   group: 'service', emoji: '🚀', name: 'Дистрибуция',                desc: 'Выпуск трека на площадки',       price: 2000, photos: ['dist'] },
    ],
    spb: [
      { id: 'spb-rec',    group: 'service', emoji: '🎙️', name: 'Запись со звукорежиссером',  desc: 'Запись с работой звукорежиссёра', price: 2000, unit: '/ ч', opt: { type: 'hours', max: 12 }, rent: 'engineer', book: true },
      { id: 'spb-rent',   group: 'service', emoji: '🎛️', name: 'Аренда студии',                     desc: 'Почасовая аренда студии',        price: 1000, unit: '/ ч', opt: { type: 'hours', max: 12 }, rent: 'solo', book: true },
      { id: 'spb-mix',    group: 'service', emoji: '🎚️', name: 'Сведение',                   desc: 'Сведение вашего трека',          price: 6000, from: true, opt: { type: 'tracks', max: 20 }, photos: ['mix'] },
      { id: 'spb-beat',   group: 'service', emoji: '🎹', name: 'Бит на заказ',               desc: 'Бит под ваш проект',             price: 6000, from: true, opt: { type: 'tracks', max: 20 }, photos: ['beat'] },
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
    'Аренда студии': { send: 'Желаемые дату и время.', get: 'Подтверждённую бронь и доступ в студию в назначенное время. Оплата — за каждый час.' },
    'Запись со звукорежиссером': { send: 'Желаемые дату и время, а также пару слов о вашем проекте.', get: 'Запись с участием звукорежиссёра и записанный материал по итогам сессии. Оплата — за каждый час.' },
    'Сведение': { send: 'Дорожки вашего трека и пожелания по звучанию.', get: 'Сведённый трек. Детали и сроки уточним после заявки.' },
    'Бит на заказ': { send: 'Описание идеи, примеры звучания, которые вам близки, и пожелания.', get: 'Бит, подготовленный под ваш проект. Детали и сроки уточним после заявки.' },
    'Мастеринг': { send: 'Готовый к финальной обработке трек.', get: 'Мастер-версию трека, подготовленную к выпуску. Детали и сроки уточним после заявки.' },
    'БЛИЗКИЕ Long sleeve polo': { send: 'Выбранный размер.', get: 'Long sleeve polo «БЛИЗКИЕ». Детали и сроки уточним после заявки.' },
    'БЛИЗКИЕ ZIP HOODIE': { note: 'Нет в наличии. Эту позицию сейчас нельзя заказать.' },
    'Футболка «OPSM»': { note: 'Нет в наличии. Эту позицию сейчас нельзя заказать.' },
    'Футболка «БЛИЗКИЕ»': { note: 'Нет в наличии. Эту позицию сейчас нельзя заказать.' },
    'Дистрибуция': { send: 'Трек, обложку и основные данные о релизе.', get: 'Выпуск релиза на цифровых площадках. Детали и сроки уточним после заявки.' }
  };

  /* ---------- Состояние ---------- */
  let city = 'msk';
  let cart = [];            // то, что видно сейчас: услуги текущего города + мерч (собирается из store)
  // выбор запоминается: услуги отдельно по городам, мерч общий; в нижней панели виден общий итог
  const store = { msk: [], spb: [], merch: [] };
  const cityOf = (s) => (SERVICES.msk.includes(s) ? 'msk' : SERVICES.spb.includes(s) ? 'spb' : null);
  const bucketOf = (s) => (s.group === 'merch' ? store.merch : store[cityOf(s)]);
  const otherCity = () => (city === 'msk' ? 'spb' : 'msk');
  // корзина общая: выбор из обоих городов + мерч; услуги текущего города идут первыми
  const deriveCart = () => { cart = [...store[city], ...store[otherCity()], ...store.merch]; };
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
  const findService = (id) => SERVICES.msk.concat(SERVICES.spb, MERCH).find((s) => s.id === id);
  function optOf(s) {
    if (!opts[s.id]) {
      const it = [...store.msk, ...store.spb, ...store.merch].find((c) => c.id === s.id);   // восстанавливаем из корзины
      opts[s.id] = it ? { qty: it.qty, size: it.size }
        : { qty: 1, size: s.opt && s.opt.sizes && s.opt.sizes.length === 1 ? s.opt.sizes[0] : null };
    }
    return opts[s.id];
  }
  const maxQty = (s) => (s.opt && s.opt.max) || 10;
  const qtyLabel = (s, q) =>
    s.opt.type === 'hours' ? q + ' ч' :
    s.opt.type === 'tracks' ? q + ' ' + plural(q, 'трек', 'трека', 'треков') : q + ' шт';
  // позиция корзины: услуга — по id; мерч с размерами — по id + размер (разные размеры = разные строки)
  // «аренда соло» и «со звукарем» взаимоисключают друг друга; возвращает, что именно выбрано
  const rentBlock = (s) => {
    if (!s.rent) return '';
    const other = s.rent === 'solo' ? 'engineer' : 'solo';
    return cart.some((c) => c.rent === other) ? other : '';
  };
  const itemKey = (c) => (c.type === 'size' ? c.id + '|' + c.size : c.id);
  const itemFor = (s) => {
    const o = optOf(s);
    return cart.find((c) => c.id === s.id && (s.opt && s.opt.type === 'size' ? c.size === o.size : true));
  };
  const qtyDetail = (c) =>
    c.type === 'hours' ? c.qty + ' ч' :
    c.type === 'tracks' ? c.qty + ' ' + plural(c.qty, 'трек', 'трека', 'треков') :
    c.type === 'size' ? c.size + (c.qty > 1 ? ' × ' + c.qty : '') : '';
  const detail = (c) => (c.date ? c.date + ', ' + c.time + (qtyDetail(c) ? ', ' + qtyDetail(c) : '') : qtyDetail(c));
  const lineSum = (c) => c.price * c.qty;
  const lineText = (c) => (c.from ? 'от ' : '') + fmt(lineSum(c));
  const multiCity = () => new Set(cart.map((c) => c.city).filter(Boolean)).size > 1;
  const itemTitle = (c) => c.name + (detail(c) ? ' (' + detail(c) + ')' : '') + (c.city && multiCity() ? ' [' + CITY_SHORT[c.city] + ']' : '');
  function makeItem(s) {
    const o = optOf(s);
    return { id: s.id, name: s.name, city: s.group === 'merch' ? '' : cityOf(s), price: s.price, unit: s.unit || '', from: !!s.from,
             type: s.opt ? s.opt.type : '', qty: s.opt && s.opt.type === 'size' ? 1 : o.qty, size: o.size,
             rent: s.rent || '', date: '', dateKey: '', time: '' };
  }

  const totalSum = () => cart.reduce((s, c) => s + lineSum(c), 0);
  const hasFrom = () => cart.some((c) => c.from);
  const fmtTotal = () => (hasFrom() ? 'от ' : '') + fmt(totalSum());   // есть позиции «от» — итог тоже «от»
  const priceHtml = (s) => s.soldOut ? '<span class="sold">SOLD OUT</span>' :
    (s.from ? '<small class="pre">от</small> ' : '') + fmt(s.price) + (s.unit ? ' <small>' + s.unit + '</small>' : '');

  // Размеры мерча — чипы поверх фото; на чипе — сколько штук этого размера уже в корзине
  function sizeChips(s) {
    const o = optOf(s);
    return s.opt.sizes.map((z) => {
      const n = (cart.find((c) => c.id === s.id && c.size === z) || {}).qty || 0;
      return `<button type="button" class="size-chip ${!s.soldOut && o.size === z ? 'on' : ''}" data-size="${z}" ${s.soldOut ? 'disabled' : ''}>${z}${n ? `<span class="cnt">${n}</span>` : ''}</button>`;
    }).join('');
  }
  // на фото: размеры мерча или (для аренды) выбранные дата и время — по нажатию можно изменить
  function photoChips(s) {
    if (s.book) {
      const it = itemFor(s);
      return it && it.date ? `<button type="button" class="size-chip on book-chip" data-rebook>📅 ${it.date}, ${it.time} <span class="pen">✎</span></button>` : '';
    }
    return sizeChips(s);
  }
  function sizesHtml(s) {
    if (!s.book && !(s.opt && s.opt.type === 'size')) return '';
    return `<div class="photo-sizes">${photoChips(s)}</div>`;
  }

  // Нижняя зона карточки одной высоты: «Добавить» → счётчик − N + (для мерча — для выбранного размера)
  function actionHtml(s) {
    if (s.soldOut) return '<button class="btn btn-ghost" disabled>Нет в наличии</button>';
    const item = itemFor(s);
    const blocked = !item && rentBlock(s);
    if (blocked) return `<button class="btn btn-ghost btn-note" disabled>${blocked === 'solo' ? 'Выбрана аренда соло' : 'Выбрана запись со звукарем'}</button>`;
    if (item && s.opt) {
      return `<div class="stepper-btn">` +
        `<button type="button" data-step="-1" aria-label="Меньше">−</button>` +
        `<span class="step-val">${qtyLabel(s, item.qty)}</span>` +
        `<button type="button" data-step="1" aria-label="Больше" ${item.qty >= maxQty(s) ? 'disabled' : ''}>+</button></div>`;
    }
    return `<button class="btn ${item ? 'btn-ghost' : 'btn-primary'}" data-add="${s.id}">${item ? '− Убрать' : '+ Добавить'}</button>`;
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
        <article class="card ${on ? 'selected' : ''} ${s.soldOut ? 'soldout' : ''} ${s.group === 'merch' ? 'merch' : ''}" data-id="${s.id}">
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

  /* ---------- Просмотр фото мерча (модальное окно) ---------- */
  async function openViewer(s) {
    const urls = (await Promise.all((s.photos || [s.id]).map((b) => probe(IMG.card(b), EXT_PHOTO)))).filter(Boolean);
    $('#viewerName').textContent = s.name;
    $('#viewerPrice').innerHTML = priceHtml(s);
    $('#viewerDesc').textContent = s.soldOut ? 'Нет в наличии' : s.desc;
    $('#viewerSizes').textContent = s.opt && s.opt.sizes ? 'Размеры: ' + s.opt.sizes.join(', ') : '';
    $('#viewerTrack').innerHTML = urls.length
      ? urls.map((u) => `<div class="viewer-slide"><img src="${u}" alt="" draggable="false"></div>`).join('')
      : `<div class="viewer-slide"><span class="viewer-emoji">${s.emoji}</span></div>`;
    const n = urls.length;
    $('#viewerDots').innerHTML = n > 1 ? urls.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('') : '';
    $('#viewerCount').textContent = n > 1 ? '1 / ' + n : '';
    $('#viewer').classList.toggle('single', n < 2);
    $('#viewerTrack').scrollLeft = 0;
    $('#viewer').classList.add('open');
    $('#viewer').setAttribute('aria-hidden', 'false');
    haptic('light');
  }
  function closeViewer() {
    $('#viewer').classList.remove('open');
    $('#viewer').setAttribute('aria-hidden', 'true');
  }
  function viewerIndex() {
    const t = $('#viewerTrack');
    return Math.round(t.scrollLeft / Math.max(1, t.clientWidth));
  }
  function viewerStep(d) {
    const t = $('#viewerTrack');
    t.scrollBy({ left: d * t.clientWidth, behavior: 'smooth' });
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
    document.querySelectorAll('.card').forEach((card) => {          // обновляем блокировку «соло / со звукарем»
      const s = findService(card.dataset.id);
      if (s && s.rent && !cart.some((c) => c.id === s.id)) card.querySelector('.action').innerHTML = actionHtml(s);
    });
    const n = cart.length;
    const empty = n === 0;
    const units = cart.reduce((a, c) => a + (c.type === 'size' ? c.qty : 1), 0);   // штуки мерча считаются отдельно
    $('#cartCount').textContent = empty ? 'Добавьте услуги из списка' : units + ' ' + plural(units, 'позиция', 'позиции', 'позиций');
    $('#cartTotal').textContent = empty ? 'Ничего не выбрано' : fmtTotal();
    $('#cartBar').classList.toggle('empty', empty);
    $('#checkoutBtn').disabled = empty;
    if (n === 0) closeSheet();
    renderSheet();
  }

  // точечно обновляем карточку, чтобы не сбрасывать скролл карусели
  function syncCard(id) {
    deriveCart();
    const card = document.querySelector(`.card[data-id="${id}"]`);
    if (!card) return;                                   // карточки другого города на экране нет — это нормально
    const s = findService(id);
    card.classList.toggle('selected', cart.some((c) => c.id === id));
    card.querySelector('.action').innerHTML = actionHtml(s);
    const sz = card.querySelector('.photo-sizes');
    if (sz) sz.innerHTML = photoChips(s);
  }

  function dropItem(item) {
    [store.msk, store.spb, store.merch].forEach((b) => { const i = b.indexOf(item); if (i >= 0) b.splice(i, 1); });
    const s = findService(item.id);
    if (s && item.type !== 'size' && opts[s.id]) opts[s.id].qty = 1;
    syncCard(item.id);
    updateCartBar();
    haptic('light');
  }

  /* ---------- Мини-шит «Адрес студии» ---------- */
  function openExternal(url) {                              // штатное открытие ссылок в Telegram; вне Telegram — обычная вкладка
    if (!url) return;
    try { if (tg && tg.openLink) { tg.openLink(url); return; } } catch (_) {}
    window.open(url, '_blank', 'noopener');
  }
  const gisLink = (c) => STUDIOS[c].gis || `https://2gis.ru/${GIS_SLUG[c]}/search/${encodeURIComponent(ADDRESSES[c])}`;
  function mapSrc(c) {
    const st = STUDIOS[c];
    if (st.lat && st.lon) {
      const d = 0.003;
      return `https://www.openstreetmap.org/export/embed.html?bbox=${st.lon - d * 1.6}%2C${st.lat - d}%2C${st.lon + d * 1.6}%2C${st.lat + d}&layer=mapnik&marker=${st.lat}%2C${st.lon}`;
    }
    return `https://maps.google.com/maps?q=${encodeURIComponent(CITY_NAMES[c] + ', ' + ADDRESSES[c])}&z=16&hl=ru&output=embed`;
  }
  function renderStudio() {
    const st = STUDIOS[city];
    $('#studioTitle').textContent = 'БЛИЗКИЕ · ' + CITY_NAMES[city];
    $('#studioAddr').textContent = ADDRESSES[city];
    $('#studioHint').hidden = !st.hint;
    $('#studioHint').textContent = st.hint || '';
    const f = $('#studioMap'), src = mapSrc(city);                      // карта грузится только при открытии окна
    if (f.getAttribute('src') !== src) f.setAttribute('src', src);
  }
  function openStudio() {
    renderStudio();
    $('#studioBackdrop').classList.add('open');
    $('#studioSheet').classList.add('open');
    document.body.classList.add('studio-open');             // корзина прячется, пока шит открыт
    haptic('light');
  }
  function closeStudio() {
    $('#studioBackdrop').classList.remove('open');
    $('#studioSheet').classList.remove('open');
    document.body.classList.remove('studio-open');          // корзина возвращается, если была видна
  }

  /* ---------- Дата и время аренды (шторка) ---------- */
  const WD = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
  const MON = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
  let booking = null;                                   // { id, key, time }

  function mskNow() {                                   // студия работает по московскому времени
    const o = {};
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Moscow', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).forEach((p) => { o[p.type] = p.value; });
    return { y: +o.year, m: +o.month, d: +o.day, h: +o.hour, min: +o.minute };
  }
  const pad2 = (n) => String(n).padStart(2, '0');
  const keyOf = (dt) => `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
  const todayKey = () => { const n = mskNow(); return keyOf(new Date(Date.UTC(n.y, n.m - 1, n.d))); };
  const maxKey = () => { const n = mskNow(); return keyOf(new Date(Date.UTC(n.y, n.m - 1, n.d + RENT_MAX_DAYS))); };
  const validKey = (k) => /^\d{4}-\d{2}-\d{2}$/.test(k || '') && k >= todayKey() && k <= maxKey();
  // подпись даты: 15.05; если год не текущий — 15.05.2027
  function dayInfo(key) {
    const [y, m, d] = key.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return { key, label: `${pad2(d)}.${pad2(m)}` + (y === mskNow().y ? '' : '.' + y), wd: WD[dt.getUTCDay()], day: d, mon: MON[m - 1] };
  }
  function bookingDays() {
    const n = mskNow();
    return Array.from({ length: RENT_DAYS }, (_, i) => {
      const info = dayInfo(keyOf(new Date(Date.UTC(n.y, n.m - 1, n.d + i))));
      return i === 0 ? { ...info, wd: 'Сегодня' } : info;
    });
  }
  const slotPast = (t, key) => {                        // для сегодняшнего дня прошедшие слоты недоступны
    if (key !== todayKey()) return false;
    const n = mskNow(), [h, m] = String(t || '').split(':').map(Number);
    return h * 60 + m <= n.h * 60 + n.min;
  };

  function renderHours() {                                  // значение, заливка ползунка и время окончания
    const r = $('#hoursRange'), hrs = booking ? booking.hours : 1;
    r.value = hrs;
    r.style.setProperty('--p', ((hrs - r.min) / (r.max - r.min) * 100) + '%');
    let end = '';
    if (booking && booking.time) end = ' · до ' + String((+booking.time.slice(0, 2) + hrs) % 24).padStart(2, '0') + ':' + booking.time.slice(3, 5);
    $('#hoursVal').textContent = hrs + ' ч' + end;
  }

  function renderTimes() {
    $('#timeGrid').innerHTML = RENT_SLOTS.map((t) =>
      `<button type="button" class="time-btn ${t === booking.time ? 'on' : ''}" data-time="${t}" ${slotPast(t, booking.key) ? 'disabled' : ''}>${t}</button>`).join('');
    $('#bookConfirm').disabled = !(booking.key && booking.time);
    renderHours();
  }
  // подсветка выбранной даты: либо чип из ленты, либо «Другая дата» (показывает выбранный день)
  function selectKey(key) {
    booking.key = key;
    const strip = $('#dateStrip');
    let inStrip = false;
    strip.querySelectorAll('[data-day]').forEach((x) => { const on = x.dataset.day === key; inStrip = inStrip || on; x.classList.toggle('on', on); });
    const cu = $('#dateCustom'), inp = $('#dateInput');
    if (key && !inStrip) {
      const i = dayInfo(key);
      cu.querySelector('.c1').textContent = i.wd; cu.querySelector('.c2').textContent = i.day; cu.querySelector('.c3').textContent = i.mon;
      cu.classList.add('on', 'picked'); inp.value = key;
    } else {
      cu.querySelector('.c1').textContent = 'Другая'; cu.querySelector('.c2').textContent = '📅'; cu.querySelector('.c3').textContent = 'дата';
      cu.classList.remove('on', 'picked'); inp.value = '';
    }
    if (slotPast(booking.time, key)) booking.time = '';
    renderTimes();
  }

  function openBooking(s) {
    const days = bookingDays(), cur = itemFor(s);
    const key = cur && validKey(cur.dateKey) ? cur.dateKey : days[0].key;
    booking = { id: s.id, key, time: cur && cur.time && !slotPast(cur.time, key) ? cur.time : '', hours: cur ? cur.qty : 1 };
    $('#hoursRange').max = maxQty(s);
    $('#bookTitle').textContent = s.name;
    $('#dateStrip').innerHTML = days.map((d) =>
      `<button type="button" class="date-chip" data-day="${d.key}"><small>${d.wd}</small><b>${d.day}</b><small>${d.mon}</small></button>`).join('') +
      `<label class="date-chip custom" id="dateCustom"><small class="c1"></small><b class="c2"></b><small class="c3"></small>` +
      `<input type="date" id="dateInput" min="${todayKey()}" max="${maxKey()}" aria-label="Другая дата"></label>`;
    $('#dateStrip').scrollLeft = 0;
    selectKey(key);
    $('#bookBackdrop').classList.add('open');
    $('#bookSheet').classList.add('open');
    haptic('light');
  }
  function closeBooking() {
    $('#bookBackdrop').classList.remove('open');
    $('#bookSheet').classList.remove('open');
    booking = null;
  }
  function confirmBooking() {
    if (!booking || !booking.time || !validKey(booking.key)) return;
    const s = findService(booking.id), day = dayInfo(booking.key), hrs = booking.hours;
    if (!s || slotPast(booking.time, booking.key)) return renderTimes();
    const cur = itemFor(s);
    if (cur) { cur.date = day.label; cur.dateKey = day.key; cur.time = booking.time; cur.qty = hrs; }   // правка даты/времени уже добавленной аренды
    else {
      if (rentBlock(s)) return closeBooking();
      const item = makeItem(s);
      item.date = day.label; item.dateKey = day.key; item.time = booking.time;           // в cart попадают поля date и time
      item.qty = hrs;                                                                    // и выбранное число часов
      bucketOf(s).push(item);
    }
    optOf(s).qty = hrs;
    const id = s.id;
    closeBooking();
    syncCard(id);
    updateCartBar();
    haptic('medium');
  }

  function toggleService(id) {
    const s = findService(id), bucket = bucketOf(s);
    const cur = itemFor(s);
    if (cur) return dropItem(cur);
    if (s.soldOut || rentBlock(s)) return;
    if (s.book) return openBooking(s);                              // аренда: сначала дата и время
    if (s.opt && s.opt.type === 'size' && !optOf(s).size) {       // размер обязателен
      const row = document.querySelector(`.card[data-id="${id}"] .photo-sizes`);
      row.classList.remove('need'); void row.offsetWidth; row.classList.add('need');
      try { tg && tg.HapticFeedback.notificationOccurred('warning'); } catch (_) {}
      return;
    }
    bucket.push(makeItem(s));
    syncCard(id);
    updateCartBar();
    haptic('light');
  }

  function changeQty(id, d) {
    const s = findService(id), item = itemFor(s);
    if (!item) return;
    if (item.qty + d < 1) return dropItem(item);           // − на единице = убрать
    item.qty = Math.min(maxQty(s), item.qty + d);
    if (s.opt.type !== 'size') optOf(s).qty = item.qty;
    const card = document.querySelector(`.card[data-id="${id}"]`);
    card.querySelector('.step-val').textContent = qtyLabel(s, item.qty);
    card.querySelector('[data-step="1"]').disabled = item.qty >= maxQty(s);
    const sz = card.querySelector('.photo-sizes');
    if (sz) sz.innerHTML = photoChips(s);
    updateCartBar();
    haptic('light');
  }

  function chooseSize(id, z) {
    const s = findService(id);
    optOf(s).size = z;
    document.querySelector(`.card[data-id="${id}"] .photo-sizes`).classList.remove('need');
    syncCard(id);                                           // кнопка/счётчик показывают количество именно этого размера
    haptic('light');
  }

  function removeFromCart(key) {
    const item = [...store.msk, ...store.spb, ...store.merch].find((c) => itemKey(c) === key);
    if (item) dropItem(item);
  }

  /* ---------- Шторка «Выбрано» ---------- */
  function renderSheet() {
    $('#sheetList').innerHTML = cart.map((c) => `
      <li>
        <div class="sl-name">${c.name}<small>${c.city ? CITY_SHORT[c.city] + ' · ' : ''}${detail(c) ? detail(c) + ' · ' : ''}${lineText(c)}</small></div>
        <button class="sl-remove" data-remove="${itemKey(c)}" aria-label="Убрать ${c.name}">✕</button>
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
    if ($('#studioSheet').classList.contains('open')) renderStudio();   // шит открыт — обновляем под новый город
    const car = $('#carouselServices');
    car.classList.remove('locked');
    renderCity();                    // меняются только услуги, адрес и герб; мерч остаётся как есть
    car.scrollLeft = 0;
    car.classList.remove('swap'); void car.offsetWidth; car.classList.add('swap');
    updateCartBar();
    haptic('medium');
  }

  /* ---------- Форма: очистка текста, телефон, username ---------- */
  // убираем управляющие и «невидимые» символы (в т. ч. подмену направления текста), чтобы в заявку не попал мусор
  const BAD_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B\u200C\u200E\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g;
  const oneLine = (s) => String(s || '').replace(BAD_CHARS, '').replace(/\s+/g, ' ').trim();
  const multiLine = (s) => String(s || '').replace(/\r\n?/g, '\n').replace(BAD_CHARS, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  const sanitizeUser = (s) => String(s || '').replace(/^[@\s]+/, '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 32);

  // цифры телефона: 8… и 9… без «+» трактуем как российский номер
  function phoneDigits(raw) {
    const t = String(raw || '').trim();
    let d = t.replace(/\D/g, '');
    if (!d) return '';
    if (!t.startsWith('+')) { if (d[0] === '8') d = '7' + d.slice(1); else if (d[0] === '9') d = '7' + d; }
    return d.slice(0, d[0] === '7' ? 11 : 15);
  }
  function fmtPhone(d) {
    if (!d) return '';
    if (d[0] === '7') {                                   // +7 (900) 123-45-67
      let o = '+7';
      if (d.length > 1) o += ' (' + d.slice(1, 4);
      if (d.length >= 4) o += ')';
      if (d.length > 4) o += ' ' + d.slice(4, 7);
      if (d.length > 7) o += '-' + d.slice(7, 9);
      if (d.length > 9) o += '-' + d.slice(9, 11);
      return o;
    }
    return '+' + d.replace(/(\d{3})(?=\d)/g, '$1 ');       // другие страны: +380 441 234 567
  }
  const phoneOk = (d) => (d[0] === '7' ? d.length === 11 : d.length >= 10 && d.length <= 15);

  function initFormFields() {
    const ph = $('#fPhone'), us = $('#fUser');
    ph.addEventListener('focus', () => { if (!ph.value) { ph.value = '+7'; ph.dataset.d = '7'; } });
    ph.addEventListener('blur', () => { if (ph.value === '+7' || ph.value === '+') { ph.value = ''; ph.dataset.d = ''; } });
    ph.addEventListener('input', (e) => {
      const prev = ph.dataset.d || '';
      let d = phoneDigits(ph.value);
      if (e.inputType && e.inputType.startsWith('delete') && d === prev && d) d = d.slice(0, -1);   // стёрли «(» или «-» — убираем цифру
      ph.dataset.d = d;
      ph.value = d ? fmtPhone(d) : (ph.value.trim() === '+' ? '+' : '');
      try { ph.setSelectionRange(ph.value.length, ph.value.length); } catch (_) {}
    });
    us.addEventListener('input', () => { us.value = sanitizeUser(us.value); us.dataset.touched = '1'; $('#userHint').textContent = ''; });
    $('#fName').addEventListener('input', () => { const n = $('#fName'); n.value = n.value.replace(BAD_CHARS, ''); n.dataset.touched = '1'; });
  }

  // данные пользователя из Telegram (если initDataUnsafe пуст — разбираем подписанную строку initData)
  function tgUser() {
    if (!tg) return {};
    const u = tg.initDataUnsafe && tg.initDataUnsafe.user;
    if (u) return u;
    try { return JSON.parse(new URLSearchParams(tg.initData || '').get('user') || '{}') || {}; } catch (_) { return {}; }
  }

  // имя и @username подтягиваем из Telegram (можно поправить руками; если уже правили — не трогаем)
  function prefillForm() {
    const u = tgUser();
    const nm = $('#fName'), us = $('#fUser');
    if (!nm.value && !nm.dataset.touched) nm.value = oneLine([u.first_name, u.last_name].filter(Boolean).join(' ')).slice(0, 60);
    if (!us.value && !us.dataset.touched) {
      if (u.username) { us.value = sanitizeUser(u.username); $('#userHint').textContent = 'Подставлено из вашего Telegram'; }
      else if (tg && tg.initData) $('#userHint').textContent = 'В вашем Telegram не указан username — введите его или оставьте телефон';
    }
  }

  /* ---------- Навигация ---------- */
  function show(name) {
    document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
    $('#screen-' + name).classList.add('active');
    document.body.classList.toggle('on-form', name === 'form');
    const sc = document.querySelector('#screen-' + name + ' .scroll'); if (sc) sc.scrollTop = 0;
    if (tg) {
      if (name === 'form' || name === 'done') { tg.BackButton.show(); } else { tg.BackButton.hide(); }
    }
  }

  function showDone(orderId) {
    $('#doneEta').textContent = REPLY_TIME;
    $('#doneEta').hidden = !REPLY_TIME;
    $('#doneId').textContent = orderId ? 'Заявка ' + orderId : '';
    $('#doneId').hidden = !orderId;
    const icon = document.querySelector('.done-icon');           // перезапуск анимации галочки
    icon.classList.remove('play'); void icon.offsetWidth; icon.classList.add('play');
    show('done');
  }

  function openForm() {
    if (!cart.length) return;
    closeSheet();
    prefillForm();                  // на случай, если данные Telegram появились позже запуска
    $('#selectedList').textContent = cart.map((c) => itemTitle(c) + ' — ' + lineText(c)).join(' · ') + '  |  Итого: ' + fmtTotal();
    const cs = [...new Set(cart.map((c) => c.city).filter(Boolean))];
    $('#fCity').value = cs.length ? cs.map((k) => CITY_NAMES[k]).join(' + ') : CITY_NAMES[city];
    $('#fServices').value = cart.map(itemTitle).join(', ');
    $('#formError').textContent = '';
    show('form');
  }

  /* ---------- Отправка ---------- */
  async function submitOrder(e) {
    e.preventDefault();
    if (sending) return;

    const name = oneLine($('#fName').value).slice(0, 60);
    const username = sanitizeUser($('#fUser').value);
    const d = phoneDigits($('#fPhone').value);
    const comment = multiLine($('#fComment').value).slice(0, 1000);

    const badUser = !!username && !/^[A-Za-z0-9_]{5,32}$/.test(username);
    const badPhone = !!d && !phoneOk(d);
    const mark = (sel, bad) => $(sel).closest('.field').classList.toggle('invalid', bad);
    mark('#fName', !name); mark('#fUser', badUser); mark('#fPhone', badPhone);
    const err = !name ? 'Укажите имя.'
      : badUser ? 'Username: от 5 до 32 символов — латиница, цифры и «_».'
      : badPhone ? 'Проверьте номер телефона.' : '';
    if (err) {
      $('#formError').textContent = err;
      haptic('medium');
      return;
    }
    $('#formError').textContent = '';

    // 1) то, что клиент ввёл сам (необязательно); 2) данные Telegram берём ВСЕГДА
    const user = tgUser();
    const typed = [];
    if (d) typed.push(fmtPhone(d));
    if (username && username.toLowerCase() !== String(user.username || '').toLowerCase()) typed.push('@' + username);
    const payload = {
      name, input_contact: typed.join(' / '), comment,
      city: $('#fCity').value,
      services: cart.map((c) => ({ name: c.name, city: c.city ? CITY_SHORT[c.city] : '', qty: c.qty, detail: qtyDetail(c), date: c.date || '', time: c.time || '', unit_price: c.price, unit: c.unit, line_total: lineSum(c), from: c.from })),
      total: totalSum(),
      total_from: hasFrom(),
      init_data: (tg && tg.initData) || '',       // подпись Telegram — сервер проверяет, что заявка пришла из приложения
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
      if (!res.ok) {
        const e = new Error('HTTP ' + res.status);
        e.status = res.status;
        e.serverMessage = (await res.json().catch(() => ({}))).error;
        throw e;
      }
      const data = await res.json().catch(() => ({}));

      try { tg && tg.HapticFeedback.notificationOccurred('success'); } catch (_) {}
      // всё отправлено — очищаем корзину и показываем экран подтверждения
      cart.forEach((c) => delete opts[c.id]);
      store.msk = []; store.spb = []; store.merch = [];
      deriveCart();
      $('#orderForm').reset();
      $('#fPhone').dataset.d = '';
      delete $('#fName').dataset.touched; delete $('#fUser').dataset.touched;
      prefillForm();
      renderHome(); updateCartBar();
      showDone(data.id);
    } catch (err) {
      $('#formError').textContent = err.status === 429
        ? (err.serverMessage || 'Слишком много запросов. Подождите минуту')
        : 'Не удалось отправить заявку. Проверьте соединение и попробуйте ещё раз.';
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
      const ph = e.target.closest('.photo');                           // тап по фото мерча — большое окно с галереей
      if (ph) {
        const s = findService(ph.closest('.card').dataset.id);
        if (s && s.group === 'merch') return openViewer(s);
      }
      const i = e.target.closest('[data-info]');
      if (i) return toggleInfo(i.closest('.card'));
      const rb = e.target.closest('[data-rebook]');
      if (rb) return openBooking(findService(rb.closest('.card').dataset.id));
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
    $('#addrBtn').addEventListener('click', openStudio);
    $('#studioBackdrop').addEventListener('click', closeStudio);
    $('#studioClose').addEventListener('click', closeStudio);
    $('#studioRoute').addEventListener('click', () => openExternal(STUDIOS[city].video || gisLink(city)));   // видео, а если его нет — маршрут в 2GIS
    $('#viewerBackdrop').addEventListener('click', closeViewer);
    $('#viewerClose').addEventListener('click', closeViewer);
    $('#viewerPrev').addEventListener('click', () => viewerStep(-1));
    $('#viewerNext').addEventListener('click', () => viewerStep(1));
    let vRaf = 0;
    $('#viewerTrack').addEventListener('scroll', () => {              // точки и счётчик следуют за прокруткой
      cancelAnimationFrame(vRaf);
      vRaf = requestAnimationFrame(() => {
        const i = viewerIndex(), dots = $('#viewerDots').children;
        for (let k = 0; k < dots.length; k++) dots[k].classList.toggle('on', k === i);
        if (dots.length) $('#viewerCount').textContent = (i + 1) + ' / ' + dots.length;
      });
    });
    document.addEventListener('keydown', (e) => {
      if (!$('#viewer').classList.contains('open')) return;
      if (e.key === 'Escape') closeViewer();
      else if (e.key === 'ArrowLeft') viewerStep(-1);
      else if (e.key === 'ArrowRight') viewerStep(1);
    });
    $('#bookBackdrop').addEventListener('click', closeBooking);
    $('#bookClose').addEventListener('click', closeBooking);
    $('#bookConfirm').addEventListener('click', confirmBooking);
    $('#hoursRange').addEventListener('input', (e) => {                    // ползунок часов 1–12
      if (!booking) return;
      booking.hours = +e.target.value;
      renderHours(); haptic('light');
    });
    $('#dateStrip').addEventListener('click', (e) => {
      const b = e.target.closest('[data-day]'); if (!b || !booking) return;
      selectKey(b.dataset.day); haptic('light');
    });
    $('#dateStrip').addEventListener('change', (e) => {                    // произвольная дата из системного календаря
      if (e.target.id !== 'dateInput' || !booking) return;
      if (validKey(e.target.value)) { selectKey(e.target.value); haptic('light'); }
      else selectKey(booking.key);                                          // дата вне диапазона — возвращаем прежнюю
    });
    $('#timeGrid').addEventListener('click', (e) => {
      const b = e.target.closest('[data-time]'); if (!b || !booking || b.disabled) return;
      booking.time = b.dataset.time; renderTimes(); haptic('light');
    });
    $('#sheetList').addEventListener('click', (e) => {
      const b = e.target.closest('[data-remove]'); if (b) removeFromCart(b.dataset.remove);
    });
    document.querySelectorAll('.city-btn').forEach((b) =>
      probe(IMG.city(b.dataset.city), EXT_ART).then((u) => {
        if (u) { b.style.setProperty('--ic', `url("${u}")`); b.classList.add('has-ic'); }
      }));
    $('#backBtn').addEventListener('click', () => show('home'));
    $('#doneBtn').addEventListener('click', () => show('home'));
    $('#orderForm').addEventListener('submit', submitOrder);
    initFormFields();
    prefillForm();
    ['#fName', '#fUser', '#fPhone'].forEach((s) =>
      $(s).addEventListener('input', () => $(s).closest('.field').classList.remove('invalid')));

    if (tg) tg.BackButton.onClick(() => show('home'));
  }
  init();
})();
