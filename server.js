const express = require('express');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;

// парсимо JSON та звичайні форми
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// віддаємо статику з public
app.use(express.static(path.join(__dirname, 'public')));

const dataDir = path.join(__dirname, 'data');
const leadsFile = path.join(dataDir, 'leads.json');

// переконуємось, що є папка data та файл
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}
if (!fs.existsSync(leadsFile)) {
  fs.writeFileSync(leadsFile, '[]', 'utf8');
}

// API для прийому заявок
app.post('/api/leads', (req, res) => {
  const { name, phone, region } = req.body;

  if (!name || !phone || !region) {
    return res.status(400).json({ ok: false, message: 'Заповніть усі поля' });
  }

  const lead = {
    name: name.trim(),
    phone: phone.trim(),
    region: region.trim(),
    createdAt: new Date().toISOString()
  };

  try {
    const raw = fs.readFileSync(leadsFile, 'utf8');
    const list = JSON.parse(raw || '[]');
    list.push(lead);
    fs.writeFileSync(leadsFile, JSON.stringify(list, null, 2), 'utf8');
    res.json({ ok: true });
  } catch (e) {
    console.error('Помилка збереження ліда:', e);
    res.status(500).json({ ok: false, message: 'Помилка сервера' });
  }
});

// щоб SPA коректно відкривався

app.use((req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});


app.listen(PORT, () => {
  console.log(`TerraNavix запущено: http://localhost:${PORT}`);
});
