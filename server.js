// server.js
const express = require('express');
const path = require('path');
const fs = require('fs');

let appendLead = async () => {};
try {
  ({ appendLead } = require('./data/googleSheets'));
} catch (err) {
  console.warn('Google Sheets integration is disabled: ./data/googleSheets not found.');
}

const app = express();
const PORT = process.env.PORT || 3000;

// ----------------- допоміжні штуки -----------------
const PHONE_REGEXP = /^\+380\d{9}$/; // +380 і ще 9 цифр

function ensureDataDir() {
  const dataDir = path.join(__dirname, 'data');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  return dataDir;
}

// ----------------- middleware -----------------
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// фронт
const publicDir = path.join(__dirname, 'public');
if (fs.existsSync(publicDir)) {
  app.use(express.static(publicDir));
}
app.use(express.static(__dirname));

function sendFirstExisting(res, candidates) {
  const filePath = candidates.find((candidate) => fs.existsSync(candidate));
  if (!filePath) {
    res.status(404).send('Not found');
    return;
  }
  res.sendFile(filePath);
}

// Backward-compatible aliases from old paths in index.html
app.get('/css/style.css', (req, res) => {
  sendFirstExisting(res, [
    path.join(publicDir, 'style.css'),
    path.join(publicDir, 'css', 'style.css'),
    path.join(__dirname, 'style.css'),
  ]);
});

app.get('/js/main.js', (req, res) => {
  sendFirstExisting(res, [
    path.join(publicDir, 'main.js'),
    path.join(publicDir, 'js', 'main.js'),
    path.join(__dirname, 'main.js'),
  ]);
});

app.get('/', (req, res) => {
  sendFirstExisting(res, [
    path.join(publicDir, 'index.html'),
    path.join(__dirname, 'index.html'),
  ]);
});

// ----------------- ендпоінт форми -----------------
app.post('/api/order', async (req, res) => {   // ⬅ зробили async
  const { name, phone, farmArea, message } = req.body;

  if (!name || !phone) {
    return res.status(400).json({
      ok: false,
      error: "Ім'я та телефон — обов'язкові поля",
    });
  }

  const cleanPhone = phone.trim();
  if (!PHONE_REGEXP.test(cleanPhone)) {
    return res.status(400).json({
      ok: false,
      error: 'Телефон має бути у форматі +380XXXXXXXXX',
    });
  }

  const lead = {
    id: Date.now(),
    name: String(name).trim(),
    phone: cleanPhone,
    farmArea: farmArea ? String(farmArea).trim() : '',
    message: message ? String(message).trim() : '',
    createdAt: new Date().toISOString(),
  };

  try {
    const dataDir = ensureDataDir();

    // ---------- JSON ----------
    const jsonPath = path.join(dataDir, 'leads.json');
    let current = [];

    if (fs.existsSync(jsonPath)) {
      const raw = fs.readFileSync(jsonPath, 'utf-8') || '[]';
      current = JSON.parse(raw);
      if (!Array.isArray(current)) current = [];
    }

    // 🔹 НОВИЙ лід додаємо НА ПОЧАТОК масиву
    current.unshift(lead);

    fs.writeFileSync(jsonPath, JSON.stringify(current, null, 2), 'utf-8');

    // ---------- CSV для Excel ----------
    const csvPath = path.join(dataDir, 'leads.csv');

    const escapeCsv = (value = '') =>
      '"' + String(value).replace(/"/g, '""') + '"';

    const header = 'id;createdAt;name;phone;farmArea;message\n';
    const rows = current.map((l) =>
      [
        l.id,
        l.createdAt,
        escapeCsv(l.name),
        escapeCsv(l.phone),
        escapeCsv(l.farmArea || ''),
        escapeCsv(l.message || ''),
      ].join(';')
    );
    const csv = header + rows.join('\n');

    fs.writeFileSync(csvPath, csv, 'utf-8');

    // ---------- Запис у Google Sheets ----------
    try {
      await appendLead(lead);
    } catch (err) {
      console.error('Помилка запису в Google Sheets:');
      console.error(err.response?.data || err.message || err);
      // форму не ламаємо – просто лог
    }

    return res.json({ ok: true });
  } catch (err) {
    console.error('Помилка збереження ліда:', err);
    return res.status(500).json({
      ok: false,
      error: 'Сталася помилка. Спробуйте пізніше.',
    });
  }
});

// ----------------- старт сервера -----------------
app.listen(PORT, process.env.HOST, () => {
  console.log(`TerraNavix landing запущено на http://localhost:${PORT}`);
});
