# GTM Setup - terranavix.com.ua

## Поточний стан

- `dataLayer` ініціалізується до будь-якого трекінгу.
- Consent Mode v2 працює через cookie-банер (`Accept/Reject`).
- Події `form_submit`, `generate_lead`, `click_phone`, `click_email`, `click_telegram`, `click_whatsapp`, `click_messenger`, `click_cta` вже пушаться в `dataLayer`.
- GTM зараз безпечний для режиму "без контейнера":
  - якщо `window.__TERRANAVIX_GTM_ID__` порожній, скрипт GTM не вантажиться.

## Що зробити, коли буде GTM ID

1. В `index.html` у змінній:
   - `window.__TERRANAVIX_GTM_ID__ = 'GTM-ВАШ_ID'`
2. Опублікувати зміни на хостинг.
3. Відкрити GTM Preview і перевірити, що контейнер з'явився на сторінці.

## Карта подій

| event | Де спрацьовує | Параметри |
|---|---|---|
| `generate_lead` | Успішна відправка `#order-form` (тільки після `data.ok`) | `form_id`, `form_name`, `page_path` |
| `form_submit` | Успішна відправка `#order-form` | `form_id`, `form_name`, `page_path` |
| `form_submit` | Submit `#roi-form` (калькулятор) після валідації | `form_id`, `form_name`, `page_path` |
| `click_phone` | Клік по `tel:` | `phone_number`, `link_url`, `page_path` |
| `click_email` | Клік по `mailto:` | `email`, `link_url`, `page_path` |
| `click_telegram` | Клік по `t.me`/telegram links | `link_url`, `page_path` |
| `click_whatsapp` | Клік по `wa.me`/whatsapp links | `link_url`, `page_path` |
| `click_messenger` | Клік по `m.me`/messenger links | `link_url`, `page_path` |
| `click_cta` | Клік по ключових CTA (`.nav-cta`, `[data-open-order]`, submit кнопка форми) | `cta_text`, `cta_location`, `page_path` |
| `consent_update` | Вибір у cookie-банері або відновлення збереженого вибору | `consent_status`, `page_path` |

## Deploy на реальний сайт

1. Завантажити на сервер:
   - `index.html`
   - `main.js`
   - `style.css`
2. Очистити CDN/hosting cache (якщо є).
3. Перевірити роботу форми, кліків `tel/mailto` і cookie-банера на `https://terranavix.com.ua`.

