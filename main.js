// ================== ХЕЛПЕРИ ==================

const CONSENT_STORAGE_KEY = 'terranavix_cookie_consent_v2';

function getPagePath() {
  return window.location ? window.location.pathname : '/';
}

function normalizeText(value, maxLength = 120) {
  return String(value || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

function pushDataLayerEvent(eventName, params = {}) {
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({
    event: eventName,
    ...params,
  });
}

function updateConsentMode(status) {
  const isGranted = status === 'granted';
  const consentPayload = {
    ad_storage: isGranted ? 'granted' : 'denied',
    analytics_storage: isGranted ? 'granted' : 'denied',
    ad_user_data: isGranted ? 'granted' : 'denied',
    ad_personalization: isGranted ? 'granted' : 'denied',
  };

  if (typeof window.gtag === 'function') {
    window.gtag('consent', 'update', consentPayload);
  }

  pushDataLayerEvent('consent_update', {
    consent_status: status,
    page_path: getPagePath(),
  });
}

function initConsentBanner() {
  const banner = document.querySelector('[data-cookie-banner]');
  if (!banner) return;

  let savedChoice = null;
  try {
    savedChoice = window.localStorage.getItem(CONSENT_STORAGE_KEY);
  } catch (err) {
    console.warn('Cannot read consent from localStorage', err);
  }

  if (savedChoice === 'granted' || savedChoice === 'denied') {
    updateConsentMode(savedChoice);
    banner.hidden = true;
  } else {
    banner.hidden = false;
  }

  banner.addEventListener('click', (event) => {
    const button = event.target.closest('[data-consent-action]');
    if (!button) return;

    const action = button.getAttribute('data-consent-action');
    const nextState = action === 'accept' ? 'granted' : 'denied';

    try {
      window.localStorage.setItem(CONSENT_STORAGE_KEY, nextState);
    } catch (err) {
      console.warn('Cannot save consent in localStorage', err);
    }

    updateConsentMode(nextState);
    banner.hidden = true;
  });
}

function getMessengerEventName(href) {
  const normalizedHref = href.toLowerCase();
  if (normalizedHref.includes('wa.me') || normalizedHref.includes('whatsapp')) {
    return 'click_whatsapp';
  }
  if (normalizedHref.includes('t.me') || normalizedHref.includes('telegram')) {
    return 'click_telegram';
  }
  if (normalizedHref.includes('m.me') || normalizedHref.includes('messenger.com')) {
    return 'click_messenger';
  }
  return null;
}

function resolveCtaLocation(element) {
  if (element.closest('header')) return 'header';
  if (element.closest('.hero')) return 'hero';
  const section = element.closest('section');
  if (section && section.id) return section.id;
  if (element.closest('footer')) return 'footer';
  return 'unknown';
}

function initInteractionTracking() {
  document.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;

    const anchor = target.closest('a[href]');
    if (anchor) {
      const href = (anchor.getAttribute('href') || '').trim();
      const normalizedHref = href.toLowerCase();

      if (normalizedHref.startsWith('tel:')) {
        pushDataLayerEvent('click_phone', {
          phone_number: href.replace(/^tel:/i, ''),
          page_path: getPagePath(),
          link_url: href,
        });
      } else if (normalizedHref.startsWith('mailto:')) {
        pushDataLayerEvent('click_email', {
          email: href.replace(/^mailto:/i, ''),
          page_path: getPagePath(),
          link_url: href,
        });
      } else {
        const messengerEventName = getMessengerEventName(normalizedHref);
        if (messengerEventName) {
          pushDataLayerEvent(messengerEventName, {
            page_path: getPagePath(),
            link_url: href,
          });
        }
      }
    }

    const ctaElement = target.closest(
      '.nav-cta, [data-open-order], #order-form button[type="submit"]'
    );

    if (ctaElement) {
      pushDataLayerEvent('click_cta', {
        cta_text: normalizeText(ctaElement.textContent),
        cta_location: resolveCtaLocation(ctaElement),
        page_path: getPagePath(),
      });
    }
  });
}

function setCurrentYear() {
  const yearEl = document.getElementById('year');
  if (yearEl) {
    yearEl.textContent = new Date().getFullYear();
  }
}

// ================== ФОРМА ЗАМОВЛЕННЯ ==================

function initOrderForm() {
  const form = document.getElementById('order-form');
  const statusEl = document.getElementById('form-status');

  if (!form || !statusEl) return;

  // ----- Телефон з автопрефіксом +380 -----
  const phoneInput = form.querySelector('input[name="phone"]');
  if (phoneInput) {
    // стартове значення
    if (!phoneInput.value) {
      phoneInput.value = '+380';
    }

    phoneInput.addEventListener('focus', () => {
      if (!phoneInput.value) {
        phoneInput.value = '+380';
      }
    });

    phoneInput.addEventListener('input', () => {
      let v = phoneInput.value.replace(/\s+/g, '');

      // завжди починаємо з +380
      if (!v.startsWith('+380')) {
        // забираємо все, лишаємо цифри
        const digits = v.replace(/\D/g, '');
        v = '+380' + digits;
      }

      // залишаємо + та цифри
      v = '+' + v.replace(/[^0-9]/g, '').replace(/^380?/, '380');

      // максимум +380 + 9 цифр = 13 символів
      if (v.length > 13) {
        v = v.slice(0, 13);
      }

      phoneInput.value = v;
    });
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    // додаткова перевірка перед відправкою
    if (phoneInput) {
      const phone = phoneInput.value.trim();
      const valid = /^\+380\d{9}$/.test(phone);
      if (!valid) {
        statusEl.style.color = '#ff5d6c';
        statusEl.textContent = 'Введіть номер у форматі +380XXXXXXXXX.';
        return;
      }
    }

    statusEl.style.color = '#9fb6a7';
    statusEl.textContent = 'Відправляємо заявку...';

    const formData = new FormData(form);
    const payload = {
      name: formData.get('name'),
      phone: formData.get('phone'),
      farmArea: formData.get('farmArea'),
      message: formData.get('message'),
    };

    try {
      const res = await fetch('/api/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (data.ok) {
        const formPayload = {
          form_id: 'order-form',
          form_name: 'order_form',
          page_path: getPagePath(),
        };
        pushDataLayerEvent('form_submit', formPayload);
        pushDataLayerEvent('generate_lead', formPayload);

        statusEl.style.color = '#7CFF7F';
        statusEl.textContent = 'Дякуємо! Ми зв’яжемося з вами найближчим часом.';
        form.reset();
        if (phoneInput) phoneInput.value = '+380';
      } else {
        statusEl.style.color = '#ff5d6c';
        statusEl.textContent = data.error || 'Не вдалося надіслати заявку.';
      }
    } catch (err) {
      console.error(err);
      statusEl.style.color = '#ff5d6c';
      statusEl.textContent = 'Сталася помилка при відправці. Спробуйте пізніше.';
    }
  });
}


// ================== GSAP АНІМАЦІЇ ГЕРОЯ ==================

function initGsapHero() {
  if (!window.gsap) return;

  gsap.from('.nav', {
    y: -40,
    opacity: 0,
    duration: 0.8,
    ease: 'power3.out',
  });

  gsap.from('.hero-label', {
    y: 20,
    opacity: 0,
    duration: 0.8,
    delay: 0.2,
    ease: 'power3.out',
  });

  gsap.from('.hero-title', {
    y: 30,
    opacity: 0,
    duration: 1,
    delay: 0.35,
    ease: 'power3.out',
  });

  gsap.from('.hero-text', {
    y: 20,
    opacity: 0,
    duration: 0.9,
    delay: 0.55,
    ease: 'power3.out',
  });

  gsap.from('.hero-actions', {
    y: 20,
    opacity: 0,
    duration: 0.9,
    delay: 0.7,
    ease: 'power3.out',
  });

  gsap.from('.hero-meta', {
    y: 10,
    opacity: 0,
    duration: 0.9,
    delay: 0.9,
    ease: 'power3.out',
  });

  // Трактор в’їжджає справа-наліво
  gsap.from('.hero-tractor', {
    x: '120%',
    duration: 2,
    delay: 0.5,
    ease: 'power3.out',
  });

  gsap.from('.hero-title-path-main', {
    opacity: 0,
    x: 40,
    duration: 1.2,
    delay: 1.1,
    ease: 'power3.out',
  });

  gsap.from('.hero-title-path-sub', {
    opacity: 0,
    x: 40,
    duration: 1,
    delay: 1.3,
    ease: 'power3.out',
  });
}

// ================== CANVAS-ПОЛЯ (з/без автопілота) ==================

function initFieldCanvases() {
  const canvases = document.querySelectorAll('.field-canvas');
  if (!canvases.length) return;

  canvases.forEach((canvas) => {
    const mode = canvas.dataset.mode === 'manual' ? 'manual' : 'auto';
    createFieldAnimation(canvas, mode);
  });

  // Перемальовуємо при зміні розміру
  window.addEventListener('resize', () => {
    canvases.forEach((canvas) => {
      const mode = canvas.dataset.mode === 'manual' ? 'manual' : 'auto';
      createFieldAnimation(canvas, mode);
    });
  });
}

function createFieldAnimation(canvas, mode) {
  function setup() {
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const width = rect.width;
    const height = rect.height;

    if (!width || !height) return;

    canvas.width = width * dpr;
    canvas.height = height * dpr;

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const padding = 12;

    // 🔹 РОЗДІЛИЛИ ВІДСТАНІ
    const spacingGrid    = 24;   // відстань між білими ідеальними лініями
    const spacingAuto    = 11;    // крок між проходами з автопілотом (~1px щілина при lineWidth=3)
    const spacingManual  = 11;   // крок між проходами без автопілота (широкі щілини)

    const baseX = padding + 10;
    const maxPasses = Math.floor((width - padding * 2 - 20) / spacingGrid);

    // Малюємо фон, ґрунт і білі "ідеальні" лінії
    function drawBackground() {
      // фон поля
      ctx.fillStyle = '#f7eaa0';
      ctx.fillRect(0, 0, width, height);

      // 🔹 рамка навколо поля
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#e0c15a'; // або будь-який інший колір
      ctx.strokeRect(0.5, 0.5, width - 1, height - 1);
      
      // далі як було...
      ctx.strokeStyle = 'rgba(180, 150, 80, 0.5)';
      ctx.lineWidth = 1;
      for (let y = padding; y < height - padding; y += 10) {
        ctx.beginPath();
        ctx.moveTo(padding, y);
        ctx.lineTo(width - padding, y);
        ctx.stroke();
      }

      
      ctx.lineWidth = 1.2;
      for (let i = 0; i <= maxPasses; i++) {
        const gx = baseX + i * spacingGrid;
        ctx.beginPath();
        ctx.moveTo(gx, padding);
        ctx.lineTo(gx, height - padding);
        ctx.stroke();
      }
    }


    drawBackground();

    const state = {
      ctx,
      width,
      height,
      padding,
      baseX,
      mode,
      // 🔹 поточний крок для саме КОЛЬОРОВИХ проходів
      passSpacing: mode === 'auto' ? spacingAuto : spacingManual,
      currentPass: 0,
      goingUp: true,
      phase: 'vertical', // vertical | turn
      x: baseX,
      y: height - padding,
      targetX: baseX + (mode === 'auto' ? spacingAuto : spacingManual),
      lastTime: null,
    };

    // X для конкретного проходу
    function getPassX(passIndex) {
      const spacing = state.passSpacing;

      if (state.mode === 'auto') {
        // 🔹 автопілот — рівно, без хаосу
        return state.baseX + passIndex * spacing;
      } else {
        // 🔹 manual — гуляємо навколо ідеальної позиції
        const jitter = (Math.random() - 0.5) * 10;
        return state.baseX + passIndex * spacing + jitter;
      }
    }

    function resetField() {
      drawBackground();
      state.currentPass = 0;
      state.goingUp = true;
      state.phase = 'vertical';
      state.x = getPassX(0);
      state.y = state.height - state.padding;
      state.targetX = getPassX(1);
    }

    resetField();

    function drawStep(dt) {
      const speed = 80; // px/сек
      const step = (speed * dt) / 1000;

      let { x, y, phase, goingUp } = state;
      const topLimit = state.padding;
      const bottomLimit = state.height - state.padding;
      const ctx = state.ctx;

      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // колір сліду: зелений для TerraNavix, червоний для manual
      ctx.strokeStyle = state.mode === 'auto' ? '#00c86b' : '#ff4d4d';

      let newX = x;
      let newY = y;

      if (phase === 'vertical') {
        newY = goingUp ? y - step : y + step;

        if (goingUp && newY <= topLimit) {
          newY = topLimit;
          phase = 'turn';
          state.targetX = getPassX(state.currentPass + 1);
        } else if (!goingUp && newY >= bottomLimit) {
          newY = bottomLimit;
          phase = 'turn';
          state.targetX = getPassX(state.currentPass + 1);
        }
      } else if (phase === 'turn') {
        const dir = state.targetX > x ? 1 : -1;
        newX = x + dir * step;

        if ((dir === 1 && newX >= state.targetX) || (dir === -1 && newX <= state.targetX)) {
          newX = state.targetX;
          state.currentPass += 1;

          // якщо наступний прохід виходить за поле — починаємо знову
          if (newX > state.width - state.padding - 10) {
            resetField();
            return;
          }

          goingUp = !goingUp;
          phase = 'vertical';
        }
      }

      // Manual: додатковий дрейф по ширині
      if (state.mode === 'manual' && phase === 'vertical') {
        const drift = (Math.random() - 0.5) * 0.6;
        newX += drift;
      }

      // малюємо слід
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(newX, newY);
      ctx.stroke();

      // трактор як кружечок
      const radius = 5;
      ctx.fillStyle = state.mode === 'auto' ? '#107912ff' : '#ed293dff';
      ctx.beginPath();
      ctx.arc(newX, newY, radius, 0, Math.PI * 2);
      ctx.fill();





      

      state.x = newX;
      state.y = newY;
      state.phase = phase;
      state.goingUp = goingUp;
    }

    function loop(timestamp) {
      if (state.lastTime == null) state.lastTime = timestamp;
      const dt = timestamp - state.lastTime;
      state.lastTime = timestamp;

      const maxStep = 40;
      let remaining = dt;
      while (remaining > 0) {
        const stepDt = Math.min(remaining, maxStep);
        drawStep(stepDt);
        remaining -= stepDt;
      }

      requestAnimationFrame(loop);
    }

    requestAnimationFrame(loop);
  }

  setup();
}

// ================== КАЛЬКУЛЯТОР ОКУПНОСТІ ==================

function initRoiCalculator() {
  const SYSTEM_COST = 160000;      // орієнтовна вартість TerraNavix
  const OVERLAP_MANUAL = 15;       // перекриття без автопілота, %
  const OVERLAP_AUTO = 3;          // перекриття з TerraNavix, %
  const OVERLAP_DIFF = OVERLAP_MANUAL - OVERLAP_AUTO;

  const roiForm = document.getElementById('roi-form');
  const cropSelect = document.getElementById('crop-select');
  const cropCostNote = document.getElementById('crop-cost-note');
  const customCostInput = roiForm ? roiForm.querySelector('input[name="customCost"]') : null;

  const resultSavings = document.getElementById('result-savings');
  const resultPayback = document.getElementById('result-payback');
  const resultEconomy = document.getElementById('result-economy');
  const resultComment = document.getElementById('result-comment');

  if (!roiForm || !cropSelect) return;

  const cropCosts = {
    wheat_winter: { min: 7000, max: 12000 },
    corn:        { min: 8000, max: 14000 },
    sunflower:   { min: 5000, max: 10000 },
    soy:         { min: 4000, max: 8000 },
    rapeseed:    { min: 9000, max: 16000 },
    barley:      { min: 6000, max: 10000 },
    sugar_beet:  { min: 12000, max: 25000 },
    potato:      { min: 10000, max: 20000 },
    vegetables:  { min: 12000, max: 30000 },
    forage:      { min: 3000, max: 7000 },
  };

  let currentCostPerHa = null; // авто-значення з культури

  function formatMoney(value) {
    return value.toLocaleString('uk-UA', { maximumFractionDigits: 0 }) + ' ₴';
  }

  function formatNumber(value, digits = 1) {
    return value.toLocaleString('uk-UA', {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
  }

  function updateCostFromCrop() {
    const key = cropSelect.value;
    const conf = cropCosts[key];
    if (!conf) return;

    const avg = (conf.min + conf.max) / 2;
    currentCostPerHa = Math.round(avg / 100) * 100;

    if (cropCostNote) {
      const minStr = conf.min.toLocaleString('uk-UA');
      const maxStr = conf.max.toLocaleString('uk-UA');
      const avgStr = currentCostPerHa.toLocaleString('uk-UA');
      
    }
  }

  cropSelect.addEventListener('change', updateCostFromCrop);
  updateCostFromCrop(); // стартове значення

  roiForm.addEventListener('submit', (e) => {
    e.preventDefault();

    const formData = new FormData(roiForm);
    const area = Number(formData.get('area')) || 0;
    const customCost = Number(formData.get('customCost')) || 0;

    if (!area) {
      if (resultComment) {
        resultComment.textContent = 'Будь ласка, вкажіть площу обробітку.';
      }
      return;
    }

    // Якщо користувач ввів свою суму — використовуємо її.
    // Якщо ні — беремо авто-значення з культури.
    let costPerHa = currentCostPerHa;
    if (customCost > 0) {
      costPerHa = customCost;
    }

    if (!costPerHa) {
      if (resultComment) {
        resultComment.textContent =
          'Не вдалося визначити витрати на 1 га. Перевірте культуру або введіть свою суму.';
      }
      return;
    }

    const savings = area * costPerHa * (OVERLAP_DIFF / 100);
    const paybackSeasons = savings > 0 ? SYSTEM_COST / savings : Infinity;
    const economyPercent = (OVERLAP_DIFF / OVERLAP_MANUAL) * 100;
    pushDataLayerEvent('form_submit', {
      form_id: 'roi-form',
      form_name: 'roi_calculator',
      page_path: getPagePath(),
    });

    if (resultSavings) {
      resultSavings.textContent = formatMoney(Math.round(savings));
    }

    if (resultPayback) {
      if (paybackSeasons === Infinity) {
        resultPayback.textContent = 'неможливо порахувати';
      } else {
        const months = paybackSeasons * 12;
        const monthsStr = formatNumber(months, 0);
        resultPayback.textContent = monthsStr + ' місяців';
      }
    }

    if (resultEconomy) {
      resultEconomy.textContent =
        `з ${OVERLAP_MANUAL}% до ${OVERLAP_AUTO}% (−${formatNumber(
          economyPercent,
          1
        )} % перекриттів)`;
    }

    if (resultComment) {
      if (paybackSeasons < 1) {
        resultComment.textContent =
          'Окупність менш ніж за один сезон — дуже сильний економічний ефект.';
      } else if (paybackSeasons < 2) {
        resultComment.textContent =
          'Окупність близько одного сезону. Далі система працює «в плюс».';
      } else if (paybackSeasons < 3) {
        resultComment.textContent =
          'Окупність до трьох сезонів. Далі економія накопичується щороку.';
      } else {
        resultComment.textContent =
          'Окупність більше трьох сезонів. Для точнішого розрахунку краще проговорити деталі з менеджером.';
      }
    }
  });
}


// ================== ВІДГУКИ: ДАНІ ==================

const testimonials = [
  {
    type: 'video',
    title: 'Огляд роботи на полі',
    subtitle: 'День поля FRENDT',
    // https://www.youtube.com/watch?v=bjfGGQfRM5g
    embedUrl: 'https://www.youtube.com/embed/bjfGGQfRM5g?rel=0',
  },
  {
    type: 'video',
    title: 'Автопілот TerraNavix у роботі',
    subtitle: 'Реальний кейс з господарства',
    // https://www.youtube.com/watch?v=MW-1LSr32dg
    embedUrl: 'https://www.youtube.com/embed/MW-1LSr32dg?rel=0',
  },
  {
    type: 'tiktok',
    title: 'Огляд роботи на полі 2',
    subtitle: 'День поля FRENDT (TikTok)',
    tiktokUrl: 'https://www.tiktok.com/@tkachenko_agro/video/7563556737865829688',
  },
  {
    type: 'text',
    title: 'Відгук від господарства 5 000 га',
    subtitle: 'Центральна Україна',
    text: 'Після встановлення TerraNavix перекриття скоротилися, зменшились витрати на добрива й ЗЗР. Навіть нові механізатори тримають рівний ряд.',
    author: 'Аграрій, 5 000 га',
  },
  {
    type: 'text',
    title: 'Нічні зміни без стресу',
    subtitle: 'Робота на довгих полях',
    text: 'Механізатори кажуть, що втомлюються менше. Автопілот веде трактор, людина контролює агрегат і якість внесення.',
    author: 'Керівник господарства',
  },
];
// ================== REVIEWS SLIDER (2 картки, оберт по колу) ==================

function initReviewsSlider() {
  const slider = document.querySelector('.reviews-slider[data-slider="reviews"]');
  if (!slider) return;

  // Беремо всі існуючі картки відгуків
  const items = Array.from(slider.querySelectorAll('.review-item'));
  const prevBtn = slider.querySelector('.reviews-arrow--prev');
  const nextBtn = slider.querySelector('.reviews-arrow--next');

  if (!items.length) return;

  let currentIndex = 0; // індекс першої картки в парі

  function render(direction) {
    const total = items.length;
    const secondIndex = (currentIndex + 1) % total;

    // Скидаємо стани
    items.forEach((item) => {
      item.classList.remove('is-active', 'slide-from-left', 'slide-from-right');
    });

    // Активні дві картки
    const first = items[currentIndex];
    const second = items[secondIndex];

    first.classList.add('is-active');
    second.classList.add('is-active');

    // Клас для анімації (якщо хочеш – використовуй у CSS)
    if (direction === 'next') {
      first.classList.add('slide-from-right');
      second.classList.add('slide-from-right');
    } else if (direction === 'prev') {
      first.classList.add('slide-from-left');
      second.classList.add('slide-from-left');
    }
  }

  function goNext() {
    currentIndex = (currentIndex + 1) % items.length;
    render('next');
  }

  function goPrev() {
    currentIndex = (currentIndex - 1 + items.length) % items.length;
    render('prev');
  }

  if (nextBtn) nextBtn.addEventListener('click', goNext);
  if (prevBtn) prevBtn.addEventListener('click', goPrev);

  // авто-прокрутка
  let autoTimer = setInterval(goNext, 4000);

  slider.addEventListener('mouseenter', () => {
    clearInterval(autoTimer);
  });

  slider.addEventListener('mouseleave', () => {
    autoTimer = setInterval(goNext, 4000);
  });

  // стартовий стан
  render();
}

// ================== КАРУСЕЛЬ КОМПЛЕКТУ TERRA NAVIX (нескінченна, без пустих місць) ==================

function initSpecsCarousel() {
  const gallery = document.querySelector('.specs-gallery');
  if (!gallery) return;

  const slider = gallery.querySelector('.specs-gallery-slider[data-slider="specs"]');
  if (!slider) return;

  const track = slider.querySelector('.specs-gallery-track');
  const originalItems = Array.from(track.querySelectorAll('.specs-item'));

  const prevBtn = gallery.querySelector('.specs-arrow--prev');
  const nextBtn = gallery.querySelector('.specs-arrow--next');

  if (!track || originalItems.length === 0) return;

  // 1) Клони для «нескінченного» ефекту
  const firstClone = originalItems[0].cloneNode(true);
  const lastClone = originalItems[originalItems.length - 1].cloneNode(true);

  firstClone.classList.add('is-clone');
  lastClone.classList.add('is-clone');

  track.insertBefore(lastClone, originalItems[0]); // клон останнього — на початок
  track.appendChild(firstClone);                   // клон першого — в кінець

  const slides = Array.from(track.querySelectorAll('.specs-item'));

  let index = 1;          // старт: перший РЕАЛЬНИЙ слайд
  let isAnimating = false;

  function setTransform(withTransition = true) {
    if (withTransition) {
      track.style.transition = 'transform 0.6s ease';
      isAnimating = true;
    } else {
      track.style.transition = 'none';
    }
    track.style.transform = 'translateX(' + (-index * 100) + '%)';
  }

  function goNext() {
    if (isAnimating) return;
    index += 1;
    setTransform(true);
  }

  function goPrev() {
    if (isAnimating) return;
    index -= 1;
    setTransform(true);
  }

  // 2) Після завершення анімації перевіряємо, чи ми не на клоні
  track.addEventListener('transitionend', (e) => {
    // слухаємо тільки transition самого треку
    if (e.target !== track) return;

    // якщо доїхали до клонованого першого (останній елемент масиву)
    if (slides[index] && slides[index].classList.contains('is-clone') && index === slides.length - 1) {
      index = 1;          // справжній перший
      setTransform(false);
    }

    // якщо доїхали до клонованого останнього (нульовий індекс)
    if (slides[index] && slides[index].classList.contains('is-clone') && index === 0) {
      index = slides.length - 2;  // справжній останній
      setTransform(false);
    }

    // анімація завершена — можна знову клікати
    isAnimating = false;
  });

  if (nextBtn) nextBtn.addEventListener('click', goNext);
  if (prevBtn) prevBtn.addEventListener('click', goPrev);

  // 3) Автопрокрутка
  let autoTimer = setInterval(goNext, 8000);

  gallery.addEventListener('mouseenter', () => {
    clearInterval(autoTimer);
  });

  gallery.addEventListener('mouseleave', () => {
    autoTimer = setInterval(goNext, 8000);
  });

  // 4) Стартовий стан — перший реальний слайд, без анімації
  setTransform(false);
}


// ============ INTRO SPLASH (8 секунд) ============

function initIntroSplash() {
  const splash = document.getElementById('intro-splash');
  const video  = document.getElementById('intro-video');
  if (!splash || !video) return;

  // показати overlay
  requestAnimationFrame(() => {
    splash.classList.add('is-active');
  });

  // авто-закриття через 8 секунд
  const HIDE_DELAY = 1500; // мілісекунди
  const timerId = setTimeout(hideSplash, HIDE_DELAY);

  function hideSplash() {
    clearTimeout(timerId);
    splash.classList.remove('is-active');
    video.pause();
    // трішки часу на анімацію затемнення
    setTimeout(() => {
      if (splash.parentNode) splash.parentNode.removeChild(splash);
    }, 350);
  }

  // клік по фону — теж закриває
  splash.addEventListener('click', (e) => {
    if (e.target === splash) hideSplash();
  });
}

document.addEventListener('DOMContentLoaded', () => {
  initIntroSplash();

  // тут залишаєш усі свої інші init...()
});

// ===== Тогл соц-бару на мобільних =====
const socialToggle = document.querySelector('[data-social-toggle]');
const socialBar = document.querySelector('.fixed-social');

if (socialToggle && socialBar) {
  socialToggle.addEventListener('click', () => {
    socialBar.classList.toggle('fixed-social--visible');
  });
}


// ================== СТАРТ ПІСЛЯ ЗАВАНТАЖЕННЯ ==================

document.addEventListener('DOMContentLoaded', () => {
  initConsentBanner();
  initInteractionTracking();
  setCurrentYear();
  initOrderForm();
  initGsapHero();
  initFieldCanvases();
  initRoiCalculator();
  initReviewsSlider();
  initSpecsCarousel(); // 🔹 нова карусель комплекту
});

