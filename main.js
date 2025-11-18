document.addEventListener('DOMContentLoaded', () => {
  // плавний скрол до секції
  document.querySelectorAll('[data-scroll]').forEach(btn => {
    btn.addEventListener('click', e => {
      e.preventDefault();
      const target = document.querySelector(btn.dataset.scroll);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  });

  const form = document.getElementById('lead-form');
  const statusEl = document.getElementById('form-status');
  const overlay = document.getElementById('thanks-overlay');

  function openOverlay() {
    overlay.setAttribute('aria-hidden', 'false');
    document.body.classList.add('tn-body--no-scroll');
  }

  function closeOverlay() {
    overlay.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('tn-body--no-scroll');
  }

  overlay.querySelectorAll('[data-overlay-close]').forEach(el => {
    el.addEventListener('click', () => closeOverlay());
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeOverlay();
  });

  if (form) {
    form.addEventListener('submit', async e => {
      e.preventDefault();
      statusEl.textContent = '';
      const formData = new FormData(form);

      const payload = {
        name: formData.get('name')?.toString().trim(),
        phone: formData.get('phone')?.toString().trim(),
        region: formData.get('region')?.toString().trim()
      };

      if (!payload.name || !payload.phone || !payload.region) {
        statusEl.textContent = 'Будь ласка, заповніть усі поля.';
        return;
      }

      try {
        const res = await fetch('/api/leads', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });

        if (!res.ok) {
          statusEl.textContent = 'Сталася помилка. Спробуйте ще раз.';
          return;
        }

        const data = await res.json();
        if (data.ok) {
          form.reset();
          statusEl.textContent = '';
          openOverlay();
        } else {
          statusEl.textContent = data.message || 'Сталася помилка. Спробуйте ще раз.';
        }
      } catch (err) {
        console.error(err);
        statusEl.textContent = 'Немає зв’язку з сервером. Перевірте інтернет.';
      }
    });
  }
});
// ====== Анімація полів TerraNavix (canvas) ======
(function () {
  const canvases = document.querySelectorAll(".tn-field-canvas");
  if (!canvases.length) return;

  canvases.forEach(initFieldCanvas);

  function initFieldCanvas(canvas) {
    const mode = canvas.dataset.mode === "manual" ? "manual" : "auto";
    const ctx = canvas.getContext("2d");
    let width, height, padding, lastTime;

    // стан траєкторії
    let x, y, dirY, baseX, dirX;

    // більші проміжки між проходами
    let passGapAuto = 10;        // відстань між лініями з автопілотом
    let passGapMinManual = 16;   // мінімальна відстань між лініями без
    let passGapMaxManual = 30;   // максимальна

    function resize() {
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      width = rect.width;
      height = rect.height;
      padding = 10;

      resetField();
    }

    function resetField() {
      ctx.clearRect(0, 0, width, height);
      dirY = 1;         // 1 - вниз, -1 - вверх
      dirX = 1;         // 1 - вправо, -1 - вліво
      baseX = padding;  // стартуємо зліва
      x = baseX;
      y = padding;      // зверху
      lastTime = undefined;
    }

    function nextPass() {
      // новий прохід: зсуваємось по X і розвертаємось по Y
      if (mode === "auto") {
        baseX += passGapAuto * dirX;
      } else {
        const gap =
          passGapMinManual +
          Math.random() * (passGapMaxManual - passGapMinManual);
        baseX += gap * dirX;
      }

      // якщо дійшли до краю – розвертаємось і йдемо назад
      if (baseX > width - padding) {
        baseX = width - padding;
        dirX = -1; // тепер рухаємося вліво
      } else if (baseX < padding) {
        baseX = padding;
        dirX = 1; // тепер вправо
      }

      x = baseX;
      dirY *= -1; // розворот по вертикалі
      y = dirY === 1 ? padding : height - padding;
    }

    function step(timestamp) {
      if (lastTime === undefined) {
        lastTime = timestamp;
        requestAnimationFrame(step);
        return;
      }

      const dt = (timestamp - lastTime) / 1000; // секунди
      lastTime = timestamp;

      const speed = mode === "auto" ? 140 : 120; // швидше, щоб не нудно
      let dy = speed * dt * dirY;

      const minY = padding;
      const maxY = height - padding;

      let newY = y + dy;
      if (dirY === 1 && newY > maxY) newY = maxY;
      if (dirY === -1 && newY < minY) newY = minY;

      // трішки «гуляємо» по X лише в manual
      let jitterPrev = 0;
      let jitterNow = 0;
      if (mode === "manual") {
        const t = y / height;
        const t2 = newY / height;
        jitterPrev = Math.sin(t * Math.PI * 3) * 5 + (Math.random() - 0.5) * 2;
        jitterNow = Math.sin(t2 * Math.PI * 3) * 5 + (Math.random() - 0.5) * 2;
      }

      const lineColor =
        mode === "auto"
          ? "rgba(74, 222, 128, 0.9)"
          : "rgba(248, 113, 113, 0.9)";

      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      ctx.strokeStyle = lineColor;

      // малюємо тільки лінію за трактором
      ctx.beginPath();
      ctx.moveTo(x + jitterPrev, y);
      ctx.lineTo(x + jitterNow, newY);
      ctx.stroke();

      // сам трактор – ОДИН заповнений кружок, без білої обводки
      const dotX = x + jitterNow;
      const dotY = newY;

      ctx.beginPath();
      ctx.fillStyle = mode === "auto" ? "#22c55e" : "#ef4444";
      ctx.arc(dotX, dotY, 4, 0, Math.PI * 2);
      ctx.fill();

      y = newY;

      // доїхали до низу/верху – робимо розворот і новий прохід
      if ((dirY === 1 && y >= maxY) || (dirY === -1 && y <= minY)) {
        nextPass();
      }

      requestAnimationFrame(step);
    }

    resize();
    window.addEventListener("resize", resize);
    requestAnimationFrame(step);
  }
})();
