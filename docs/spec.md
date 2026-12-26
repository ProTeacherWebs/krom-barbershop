# Technical Specification — KROM Barbershop

> **Версия:** 1.0  
> **Стек:** Next.js (App Router) · TypeScript · Tailwind CSS v4 · Prisma ORM · Neon PostgreSQL (`btree_gist`) · grammY · Three.js · GSAP · Motion · Lenis

---

## 1. Архитектура приложения

Единое Next.js приложение (`krom-barbershop`) обслуживает все контуры системы:

- **Публичный сайт (SSR/SSG/CSR):** `/`, `/services`, `/barbers`, `/barbers/[slug]`, `/booking`, `/about`, `/contacts`
- **Telegram Mini App:** `/tg`
- **Админ-панель (`ADMIN`):** `/admin` (+ `/admin/login`)
- **Личный кабинет мастера (`BARBER`):** `/barber` (+ `/barber/login`)
- **REST API (Route Handlers):**
  - Публичный слой: `/api/services`, `/api/barbers`, `/api/barbers/[slug]`, `/api/slots`, `/api/bookings`
  - Авторизация: `/api/auth/login`, `/api/auth/logout`, `/api/auth/me`
  - Админка: `/api/admin/**`
  - Мастер: `/api/barber/**`
  - Telegram Mini App: `/api/tg/**`
  - Telegram Bot webhook: `/api/telegram/webhook`
  - Cron-уведомления: `/api/cron/notifications`

---

## 2. Визуальная система и Awwwards-хореография

Референсы композиции и ритма: `supply.madebyoversight.com/sections` и `recent.design/?category=web`.

### 2.1. Цветовые токены (`src/app/globals.css`)
- `--color-obsidian: #09090B` — основной фон
- `--color-surface: #111114` — вторичная поверхность, карточки
- `--color-elevated: #18181C` — приподнятые элементы, инпуты, модалки
- `--color-ivory: #F3EFE6` — основной текст (высокий контраст)
- `--color-muted: #9A968E` — подписи и метаданные
- `--color-brass: #C9A96E` — единственный акцент (полированная латунь)
- `--color-brass-soft: #E0C794` — hover-акцент
- `--color-line: rgba(243, 239, 230, 0.11)` — волосяные архитектурные границы
- `--color-line-strong: rgba(243, 239, 230, 0.22)` — активные границы

### 2.2. Типографика (`next/font/google`, `latin` + `cyrillic`)
- **Display Serif:** `Cormorant Garamond` (400, 500, 600, italic) — заголовки, цитаты, акценты.
- **UI Sans:** `Manrope` (300, 400, 500, 600, 700) — основной текст, навигация, формы.
- **Technical Mono:** `JetBrains Mono` (400, 500) — индексы секций (`01 /`), цены, длительности, тайм-слоты, токены записей.

### 2.3. Стек анимации и 3D
- **Three.js (`HeroShaderCanvas.tsx`):** полноэкранный GLSL-фрагментный шейдер (жидкий обсидиановый шёлк с тонким латунным бликом, затухающая реакция на указатель и scroll-progress). Обязательные проверки WebGL, `dpr` ограничение `<= 2`, fallback на CSS-градиент и полный `dispose()` при unmount.
- **Lenis (`SmoothScrollProvider.tsx`):** плавный инерционный скролл, синхронизированный с `gsap.ticker` и `ScrollTrigger.update`. Автоматически отключается при `prefers-reduced-motion`.
- **GSAP + ScrollTrigger:** хореография появления Hero-типографики, скраб-параллакс архитектурных фото, плавные reveal-переходы секций (с `gsap.context()` и cleanup).
- **Motion (`motion/react`):** `layoutId`-индикатор вкладок услуг, `AnimatePresence` для слайдера отзывов, lightbox портфолио, переходов между шагами формы `/booking`, магнитные кнопки (`MagneticButton`).
- **Кастомный курсор (`CustomCursor.tsx`):** только на `pointer: fine`, с контекстными подписями `data-cursor="VIEW" | "BOOK" | "DRAG"`.

---

## 3. Схема базы данных (Prisma + Neon PostgreSQL)

### 3.1. Основные перечисления (Enums)
- `Role`: `ADMIN`, `BARBER`
- `BookingStatus`: `PENDING`, `CONFIRMED`, `COMPLETED`, `CANCELLED`, `NO_SHOW`
- `BookingSource`: `WEB`, `TELEGRAM`, `ADMIN`
- `ExceptionType`: `DAY_OFF`, `VACATION`, `SICK_LEAVE`, `CUSTOM_HOURS`, `EXTRA_BREAK`
- `ExceptionStatus`: `APPROVED`, `PENDING`, `REJECTED`
- `NotificationType`: `BOOKING_CREATED`, `BOOKING_RESCHEDULED`, `BOOKING_CANCELLED`, `REMINDER_24H`, `REMINDER_1H`, `REVIEW_REQUEST`, `BARBER_NEW_BOOKING`, `BARBER_RESCHEDULED`, `BARBER_CANCELLED`
- `PaymentStatus` (Этап 8): `UNPAID`, `PENDING`, `PAID`, `FAILED`, `REFUNDED`

### 3.2. Сущности
1. **`User`**: `id`, `email` (unique), `passwordHash`, `role`, `name`, `barberId` (unique nullable), `createdAt`.
2. **`Barber`**: `id`, `slug` (unique), `name`, `grade`, `experienceYears`, `bio`, `approachQuote`, `specialties[]`, `photoUrl`, `telegramChatId` (nullable), `sortOrder`, `isActive`, `ratingAvg`, `reviewsCount`.
3. **`BarberPortfolioImage`**: `id`, `barberId`, `imageUrl`, `caption`, `category`, `sortOrder`.
4. **`Service`**: `id`, `slug` (unique), `name`, `category`, `description`, `durationMin`, `priceUzs`, `isPopular`, `isActive`, `sortOrder`.
5. **`BarberService`**: составной PK `(barberId, serviceId)` + опциональные `customPriceUzs`, `customDurationMin`.
6. **`WorkingHours`**: `id`, `barberId`, `dayOfWeek` (`0..6`), `isWorking`, `startTime` (`"10:00"`), `endTime` (`"22:00"`), `breakStart`, `breakEnd`. Уникальность `(barberId, dayOfWeek)`.
7. **`ScheduleException`**: `id`, `barberId`, `date` (`Date`), `type`, `status`, `startTime`, `endTime`, `breakStart`, `breakEnd`, `reason`, `createdByRole`.
8. **`Client`**: `id`, `name`, `phone` (unique, нормализован `+998...`), `telegramUserId` (unique nullable), `telegramChatId` (nullable), `telegramUsername`, `createdAt`.
9. **`BarberClientNote`**: `id`, `barberId`, `clientId`, `note`, `updatedAt`. Уникальность `(barberId, clientId)`.
10. **`Booking`**: `id`, `publicToken` (unique, для deep link `booking_<token>`), `barberId`, `serviceId`, `clientId`, `startsAt` (`Timestamptz`), `endsAt` (`Timestamptz`), `priceUzs`, `durationMin`, `status`, `source`, `clientComment`, `confirmedByClientAt`, `cancelledAt`, `completedAt`, `createdAt`, `updatedAt`. На Этапе 8 добавляются поля оплаты Paycom: `paymentStatus`, `paymentProvider`, `paymentAmountUzs`, `telegramPaymentChargeId`, `providerPaymentChargeId`, `paidAt`, `expiresAt`.
11. **`Review`**: `id`, `bookingId` (unique nullable), `barberId`, `clientId` (nullable), `authorName`, `rating` (`1..5`), `comment`, `adminReply`, `isPublished`, `createdAt`.
12. **`NotificationLog`**: `id`, `bookingId`, `type`, `channel` (`TELEGRAM`), `sentAt`, `payloadJson`. Уникальность `(bookingId, type)`.

### 3.3. PostgreSQL constraint против двойного бронирования (миграция Этапа 2)
```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE "Booking"
ADD CONSTRAINT booking_no_overlap_per_barber
EXCLUDE USING gist (
  "barberId" WITH =,
  tstzrange("startsAt", "endsAt", '[)') WITH &&
)
WHERE (status IN ('PENDING', 'CONFIRMED'));
```
При нарушении constraint PostgreSQL выбрасывает код **`23P01`** (`exclusion_violation`). Единый сервис бронирования перехватывает ошибку и возвращает клиенту HTTP **`409 Conflict`** с текстом «Выбранное время только что заняли. Пожалуйста, выберите другой слот.» и свежим списком слотов.

---

## 4. Алгоритм генерации слотов (`src/lib/slots.ts`, Этап 3)

Вход: `barberId`, `date` (в часовом поясе клуба `Asia/Tashkent`), `durationMin`, `stepMin = 30`.
1. Загрузить регулярный `WorkingHours` для дня недели `date`.
2. Загрузить одобренные `ScheduleException` на дату `date`:
   - Если есть `DAY_OFF`, `VACATION`, `SICK_LEAVE` → вернуть `[]`.
   - Если есть `CUSTOM_HOURS` → заменить рабочее окно `[startTime, endTime]` (и опциональный обед).
   - Собрать все интервалы `EXTRA_BREAK` и регулярный обед `[breakStart, breakEnd]` в список `blockedIntervals`.
3. Загрузить активные `Booking` (`status IN ('PENDING', 'CONFIRMED')`), пересекающие день `date`, и добавить `[startsAt, endsAt]` в `blockedIntervals`.
4. Нарезать рабочее окно шагом `stepMin`; отбросить слоты в прошлом (для текущей даты + буфер 30 мин) и любые слоты `[t, t + durationMin)`, пересекающиеся хотя бы с одним интервалом из `blockedIntervals`.
5. Вернуть отсортированный массив свободных слотов (`ISO`, `HH:mm`, `label`, `period`: `morning | day | evening`).

---

## 5. Авторизация и безопасность

- **Админ и барберы (`/admin`, `/barber`):**
  - Пароли хэшируются `bcryptjs` (salt rounds 10).
  - Сессия: JWT (`HS256` через `jose`), cookie `krom_session` (`httpOnly`, `sameSite: 'lax'`, `path: '/'`, `secure` в production).
  - Middleware/guard проверяет роль: `/admin/**` и `/api/admin/**` → только `ADMIN`; `/barber/**` и `/api/barber/**` → `BARBER` (или `ADMIN` при просмотре), все выборки барбера жёстко фильтруются по `session.barberId`.
- **Telegram Mini App (`/tg`):**
  - Клиент передаёт сырой `window.Telegram.WebApp.initData` в заголовке `X-Telegram-Init-Data`.
  - Сервер проверяет `hash` по алгоритму HMAC-SHA256 с ключом `HMAC_SHA256("WebAppData", TELEGRAM_BOT_TOKEN)` и проверяет актуальность `auth_date` (`<= 24ч`).
- **Cron (`/api/cron/notifications`):**
  - Требует `Authorization: Bearer ${CRON_SECRET}` (либо валидную подпись Upstash QStash).

---

## 6. Спецификация ключевых API-маршрутов

| Метод | Путь | Доступ | Описание |
|---|---|---|---|
| `GET` | `/api/services` | Public | Список активных услуг и категорий |
| `GET` | `/api/barbers` | Public | Список активных барберов с ближайшим слотом |
| `GET` | `/api/barbers/[slug]` | Public | Полный профиль, портфолио, услуги, отзывы, слоты |
| `GET` | `/api/slots?barberId=&serviceId=&date=` | Public | Доступные слоты с учётом расписания и исключений |
| `POST` | `/api/bookings` | Public / TG / Admin | Единое транзакционное создание записи (`201` / `409`) |
| `PATCH` | `/api/bookings/[id]` | Admin / Barber / TG owner | Перенос, отмена, смена статуса (`COMPLETED`/`NO_SHOW`) |
| `POST` | `/api/auth/login` | Public | Вход в ЛК (выдача `httpOnly` JWT) |
| `POST` | `/api/auth/logout` | Auth | Выход |
| `GET` | `/api/admin/analytics?from=&to=&barberId=` | `ADMIN` | Выручка, топ услуг, загрузка, отмены, неявки, retention, heatmap |
| `POST` | `/api/telegram/webhook` | Telegram Secret | Единый webhook `grammY` |
| `POST/GET` | `/api/cron/notifications` | `CRON_SECRET` | Рассылка 24ч / 1ч / после визита через `NotificationLog` |

---

## 7. Переменные окружения (`.env.example`)

- `DATABASE_URL` — pooled connection string Neon PostgreSQL
- `DIRECT_URL` — direct connection string Neon PostgreSQL (для миграций)
- `JWT_SECRET` — случайный ключ >= 32 байт
- `TELEGRAM_BOT_TOKEN` — токен от `@BotFather`
- `TELEGRAM_BOT_USERNAME` — username бота без `@` (для deep link `https://t.me/<bot>?start=booking_<token>`)
- `TELEGRAM_WEBHOOK_SECRET` — секрет для проверки заголовка `X-Telegram-Bot-Api-Secret-Token`
- `TELEGRAM_PAYCOM_PROVIDER_TOKEN` — токен платёжного провайдера Paycom (Payme) из `@BotFather` (Этап 8)
- `AI_API_KEY` — API-ключ LLM для ИИ-агента записи в Telegram-боте (Этап 7)
- `NEXT_PUBLIC_APP_URL` — базовый URL приложения
- `CRON_SECRET` — секретный токен для защиты `/api/cron/notifications`
- `CLUB_TIMEZONE` — `Asia/Tashkent`
