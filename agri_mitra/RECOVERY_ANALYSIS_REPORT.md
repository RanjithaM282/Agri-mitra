# Agri Mitra Recovery Analysis Report

**Snapshot:** 2026-10-08. Read-only source audit; no application code, `.env`, database data, or dependencies were changed. The workspace changed during the audit, so this report reflects the final on-disk inventory and the current source read at the end. **Observed inventory:** 87 non-generated files (excluding `node_modules`, Python caches, and build output). Empty directories are not counted as files. Secrets are intentionally not reproduced.

**Evidence labels:** `[COMPLETE]` means the file performs its narrow responsibility and has a matching caller/contract where applicable; it does not certify the whole feature. `[PARTIAL]` means the code exists but important integration/data is absent. `[POSSIBLY BROKEN]` means a mismatch or failing test was observed. `[MISSING DEPENDENCY]` means the clean install does not declare a required package or required runtime package. `[UNKNOWN]` means behavior was not proven from current source/runtime evidence.

## 1. Project Overview

Agri Mitra is a React 18 / Flask / SQLAlchemy agriculture workspace. The existing implementation supports account registration/login, basic profile and farm CRUD, current weather by coordinates, a single crop-prediction POST route, a text AI endpoint, an authenticated sensor-reading POST route, and a dashboard summary. The repository contains UI and ORM/schema concepts for additional features, but most corresponding backend APIs are absent.

The source is a **partial recovery, not a complete working product**. The README advertises crop management, sensors, weather forecasts, market prices, yield prediction, expenses, harvest, sales, and calendar. In the live Flask URL map there are only 21 application endpoints plus Flask static routing; many pages call paths that do not exist. A full backend test run confirms significant contract drift.

Registration issue confirmed during this audit: a synthetic account registers on the in-memory test database; registering a second synthetic email with the same phone returns exactly the displayed 409 message. The live `users` schema has a unique phone constraint. The phone field is optional in the form, and the handler has no duplicate-phone check before commit. A blank or unused phone is the immediate workaround; no code was changed.

## 2. Current File Structure

`agri_mitra/` contains:

- Root: `.env.example`, `.gitignore`, `README.md`, `package.json`, `package-lock.json`, `AGRI_MITRA_CLEAN_STRUCTURE.txt`, `AGRI_MITRA_FILE_STRUCTURE.txt`, `AGRI_MITRA_REAL_FILE_LIST.txt`.
- `arduino/`: `README.md`, `sensor_node/sensor_node.ino`, `esp32_http_sensor/esp32_http_sensor.ino`.
- `backend/`: `.env`, `run.py`, `requirements.txt`, `diagnose_farms.py`, three weather diagnostic scripts, `_gemini_mandi_check.py`; `app/` with app factory, config, extensions, errors, models, dashboard, and routes for AI, auth, farms, recommendations, sensors, users, weather; `services/` with Arduino, farm intelligence, Gemini, market intelligence, weather; `tests/` with geocoding, sensor/Arduino, and weather-farm tests.
- `database/schema.sql`.
- `frontend/`: `package.json`, `package-lock.json`, `public/index.html`, `src/App.js`, `src/index.js`, `src/App.css`; 17 reusable components; 2 contexts; `layouts/AppLayout.js`; pages for AI analysis, calendar, crop progress/recommendation, dashboard, expenses, farm, farm intelligence, harvest, login, mandi, profile, profit, register, sales, and weather; `services/api.js`; crop/farm image utilities.
- `data/` and `docs/` have no files in the observed inventory. Backend `migrations/`, `ml/`, `models/`, `sensor/`, and numerous feature subdirectories are empty in the observed inventory.

The three `AGRI_MITRA_*STRUCTURE/FILE*` text files are generated directory listings, not authoritative source. The clean-structure listing includes a large `node_modules` tree and does not describe the current installed/dependency layout reliably.

## 3. Frontend Architecture

`frontend/src/index.js` mounts `BrowserRouter`, `AuthProvider`, and `App`; `FarmProvider` is not mounted. `App.js` protects application routes through `ProtectedRoute` and `AppLayout`. Current routes include dashboard, farm, recommendation, crop monitor, farm intelligence, weather, mandi, AI assistant (with `/ai-analysis` redirect), calendar, expenses, harvest, sales, profit, profile, and a feedback placeholder. Unknown paths redirect to dashboard. `AppLayout` navigation does not expose `/farm-intelligence`; feedback has no real page/API.

`services/api.js` creates Axios with `REACT_APP_API_URL` or `http://localhost:5000/api`, a 10-second timeout, JSON header, bearer token from `localStorage`, and token removal on any 401. It does not itself redirect after 401.

### Frontend file-level inventory

| File | Purpose, state/functions, dependencies/callers | Status |
|---|---|---|
| `frontend/src/index.js` | React root + BrowserRouter + AuthProvider; imports App.css. | `[COMPLETE]` |
| `frontend/src/App.js` | Declares public/protected routes and placeholders; imports all routed pages. | `[PARTIAL]` Feedback remains placeholder; intelligence route missing from sidebar. |
| `frontend/src/services/api.js` | Axios base URL, bearer auth, 401 storage cleanup; imported by API-using pages/context. | `[COMPLETE]` |
| `frontend/src/context/AuthContext.js` | Restores `/auth/me`; login/register/logout; token/user localStorage. Uses `api.js`; backend auth routes. | `[COMPLETE]` for current auth endpoints. |
| `frontend/src/context/FarmContext.js` | Selected farm sessionStorage state (`selectFarm`, `clearSelectedFarm`, `useFarm`). | `[UNKNOWN]` Not mounted or consumed in current source. |
| `frontend/src/components/ProtectedRoute.js` | Waits for AuthContext, redirects unauthenticated users to `/login`. | `[COMPLETE]` |
| `frontend/src/layouts/AppLayout.js` | Sidebar/top bar/outlet; current route labels; sign-out via AuthContext. | `[PARTIAL]` Farm-intelligence route has no nav entry; search/notification affordances are not wired. |
| `frontend/src/pages/Login/Login.js` | Email/password form, password visibility, `useAuth().login`, redirect to requested page/dashboard. | `[COMPLETE]` |
| `frontend/src/pages/Register/Register.js` | Full name/email/optional phone/password form; `useAuth().register`; 8-character UI minimum. | `[POSSIBLY BROKEN]` Duplicate phone DB constraint is rendered as generic 409; confirmed. |
| `frontend/src/pages/Dashboard/NewDashboard.js` | Fetches `/dashboard/summary` and `/crops/cycles`; transforms farms/cycles into parcel data; renders summary/map/weather/soil/tasks/sensors/AI components. | `[POSSIBLY BROKEN]` `Promise.all` fails because `/crops/cycles` is absent, so the otherwise-existing summary cannot render. |
| `frontend/src/pages/Farm/Farm.js` | Farm CRUD, coordinate search/reverse-geocode, Leaflet click selection; local form/farm state. Calls `/farms*`. | `[PARTIAL]` Basic response matches its direct coordinate fields; location-text/test contract and map result-list contract differ. |
| `frontend/src/pages/CropRecommendation/CropRecommendation.js` | Farm selector, sensor/weather auto-fill, NPK/pH/rain form, prediction/history. Calls `/farms`, sensor GET, farm-scoped weather GET, predict, history. | `[POSSIBLY BROKEN]` Only predict exists; sensor/weather/history calls do not; model artifacts absent. |
| `frontend/src/pages/CropProgress/CropProgress.js` | Create/delete crop cycles and field progress; state for farms/cycles/records/forms. | `[POSSIBLY BROKEN]` `/crops/cycles` and `/progress` APIs absent. |
| `frontend/src/pages/FarmIntelligence/FarmIntelligence.js` | Farm selector, intelligence report, contextual chat; calls `/ai/farm-intelligence` and `/ai/ask`. | `[POSSIBLY BROKEN]` First path absent; AI endpoint ignores farm context; service imports missing module. |
| `frontend/src/pages/Weather/Weather.js` | Farm picker, current weather hero and rule-based interpretation. Calls `/farms`, `/weather/farms/{id}`. | `[POSSIBLY BROKEN]` Backend only exposes `/weather?lat=&lon=`. No forecast endpoint. |
| `frontend/src/pages/Mandi/Mandi.js` | Mandi/commodity search, filters, trending/intel, comparison and crop recommendation; uses crop photo utility. | `[POSSIBLY BROKEN]` Prices/soil routes absent; market fetch helper returns empty data. |
| `frontend/src/pages/AIAnalysis/AiAnalysis.js` | Gemini text chat plus crop photo upload/analysis; calls `/ai/ask` and `/ai/analyze-image`. | `[PARTIAL]` Text endpoint exists; image endpoint absent; local chat history only. |
| `frontend/src/pages/Calendar/Calendar.js` | Farm-scoped calendar CRUD/status; calls `/calendar` and `/calendar/{id}`. | `[POSSIBLY BROKEN]` No calendar route registered. |
| `frontend/src/pages/Expenses/Expenses.js` | Farm expense CRUD form/list; calls `/expenses`. | `[POSSIBLY BROKEN]` No expense route registered. |
| `frontend/src/pages/Harvest/Harvest.js` | Harvest list/create/delete with farm and cycle selection; calls `/harvests`, `/crops/cycles`. | `[POSSIBLY BROKEN]` Both APIs absent. |
| `frontend/src/pages/Sales/Sales.js` | Sale list/create/delete; calls `/sales`. | `[POSSIBLY BROKEN]` No sales route registered. |
| `frontend/src/pages/Profit/Profit.js` | Profit analytics/report and crop-cycle selection; calls `/analytics/profit`, `/analytics/report`, `/crops/cycles`. | `[POSSIBLY BROKEN]` All called routes absent. |
| `frontend/src/pages/Profile/Profile.js` | Profile GET/PUT and feedback submission. | `[PARTIAL]` Profile endpoints exist; `/feedback` absent. |
| `frontend/src/components/BackendStatus.js` | Polls `/health` every 15 seconds. | `[PARTIAL]` Backend exposes `/api/health`; component is not imported by current app tree. |
| `frontend/src/components/EmptyState.js` | Reusable icon/title/detail empty-state. | `[COMPLETE]` Presentational. |
| `frontend/src/components/Loading.js` | Reusable accessible loading status. | `[COMPLETE]` Presentational. |
| `frontend/src/components/FarmMap.js` | React-Leaflet map, OSM tiles, marker, click location selection. Used by Farm and dashboard shell. | `[MISSING DEPENDENCY]` React-Leaflet/Leaflet absent from frontend manifest/lock; installed parent React-Leaflet v5 requires React 19 while frontend is React 18. |
| `frontend/src/components/EnhancedFarmMap.js` | Leaflet layers/search/parcel overlay; calls `/farms/geocode`; used by NewDashboard. | `[POSSIBLY BROKEN]` Same dependency issue; expects `results[]`/`display_name`, backend returns one OpenWeather object. |
| `frontend/src/components/FarmParcelTree.js` | Expand/select farms/parcels; `FarmItem`, `ParcelItem`; used by NewDashboard. | `[PARTIAL]` Selection works locally; Move/Group/Delete/context actions are inert; requires synthetic `parcels[]`. |
| `frontend/src/components/FieldMonitoringTable.js` | Displays field status, crop, moisture, temperature, stage; used by NewDashboard. | `[PARTIAL]` Presentational; no route directly provides field rows. |
| `frontend/src/components/WeatherWidget.js` | Current conditions and optional forecast rendering; used by NewDashboard. | `[PARTIAL]` Forecast fields are not returned by weather service. |
| `frontend/src/components/SoilHealthCard.js` | N/P/K/pH/moisture display; used by NewDashboard. | `[PARTIAL]` N/P/K unavailable in dashboard response. |
| `frontend/src/components/SoilTestForm.js` | Farmer-entered N/P/K/pH; POST `/soil`; used by NewDashboard. | `[POSSIBLY BROKEN]` No soil route/model/table. |
| `frontend/src/components/SensorMonitor.js` | Polls GET `/sensors/readings` every 5 seconds and expects `connected`, `fresh`, reading fields. | `[POSSIBLY BROKEN]` Only POST `/sensors/readings` exists; API never returns these flags. |
| `frontend/src/components/PerformanceChart.js` | Recharts performance-score donut; used by NewDashboard. | `[MISSING DEPENDENCY]` Recharts absent from frontend manifest/lock. |
| `frontend/src/components/ResourceMonitoring.js` | Recharts resource-allocation pie chart. | `[MISSING DEPENDENCY]` Recharts absent from frontend manifest/lock; component currently unused. |
| `frontend/src/components/TaskManagement.js` | Presentational task status/list; used by NewDashboard. | `[PARTIAL]` Dashboard supplies limited activity rows; no calendar CRUD API. |
| `frontend/src/components/AIRecommendations.js` | Presentational recommendation cards; used by NewDashboard. | `[PARTIAL]` Dashboard returns empty `ai_suggestions`. |
| `frontend/src/components/AlertsPanel.js` | Presentational alerts from supplied props; used by NewDashboard. | `[PARTIAL]` No backend alert list in dashboard response. |
| `frontend/src/utils/cropPhotos.js` | Commodity aliases and external image URL mapping; imported by Mandi. | `[COMPLETE]` External images are runtime-dependent. |
| `frontend/src/utils/farmImages.js` | Exports curated remote farm image URLs and deterministic selector. | `[UNKNOWN]` No current caller found. |
| `frontend/src/App.css` | Global layout, auth, dashboard and shared feature styling. | `[UNKNOWN]` Stylesheet exists; full browser/build verification not run. |
| `frontend/src/pages/Mandi/Mandi.css` | Mandi page-specific styling. | `[UNKNOWN]` Page’s APIs are currently absent. |
| `frontend/public/index.html` | CRA HTML shell, `#root`, title/meta. | `[COMPLETE]` |

**Frontend package/runtime:** `frontend/package.json`/lock declare React 18, CRA 5, Router 6, Axios, lucide-react. Source imports `leaflet`, `react-leaflet`, `recharts`; these are not declared in the frontend package files. They exist under the project-root `node_modules`, but React-Leaflet 5 declares React 19 peers. Root `package.json` contains only these map/chart dependencies and no start/build scripts. A clean `cd frontend; npm install` is therefore not reproducible for all imports.

## 4. Backend Architecture

`backend/run.py` calls `create_app(FLASK_ENV or development)` and starts Flask on `0.0.0.0:5000` with debug enabled. `app/__init__.py` initializes SQLAlchemy/JWT/CORS, registers error handlers and eight blueprints, exposes health, calls `db.create_all()`, and performs ad hoc compatibility `ALTER TABLE`s at startup. CORS currently hard-codes localhost:3000 and 127.0.0.1:3000.

### Backend source-file inventory

| File | Purpose/functions, main dependencies/data | Status |
|---|---|---|
| `backend/run.py` | Entry point; `create_app`; port 5000; reads `FLASK_ENV`. | `[COMPLETE]` |
| `backend/app/__init__.py` | App factory, JWT revocation callback, CORS, blueprint registration, health, schema creation/ALTER. | `[PARTIAL]` Startup mutates configured DB schema; CORS ignores configured origins. |
| `backend/app/config.py` | Config classes, `.env` load, database URL/SSL normalization, external/model settings. | `[PARTIAL]` Insecure development secret fallbacks; MODEL_PATH relative-path ambiguity. |
| `backend/app/extensions.py` | SQLAlchemy/JWT/CORS extension objects. | `[COMPLETE]` `cors` object is declared but not used. |
| `backend/app/errors.py` | Generic 400/404/500 JSON handlers. | `[COMPLETE]` Does not handle all provider/DB exceptions locally. |
| `backend/app/models.py` | 14 ORM models and relationships, password helpers, serializers. | `[PARTIAL]` Reset-token fields absent; schema drift detailed below. |
| `backend/app/auth/routes.py` | `register`, `login`, `forgot_password`, `reset_password`, `logout`, `me`; User/RevokedToken; JWT. | `[POSSIBLY BROKEN]` Duplicate phone gives generic error; reset fields not persisted. |
| `backend/app/users/routes.py` | Authenticated profile GET/PUT; User. | `[COMPLETE]` Update fields have limited validation. |
| `backend/app/farms/routes.py` | Farm CRUD/ownership/validation; OpenWeather geocode and reverse-geocode. | `[PARTIAL]` Single-result contract; `location_text`/pincode not model fields; tests expect Nominatim multi-results. |
| `backend/app/recommendations/routes.py` | `POST /predict`, reads optional farm sensor then loads joblib model/encoder/features and stores CropRecommendation. | `[PARTIAL]` Required artifacts absent; sensor auto-source path is unreachable because sensor GET route missing. |
| `backend/app/weather/routes.py` | Authenticated `GET /api/weather?lat=&lon=`; calls service. | `[PARTIAL]` No farm-scoped route/page contract. |
| `backend/app/ai/routes.py` | Authenticated `/ask`; calls Gemini and stores AIConversation. | `[PARTIAL]` Optional `farm_id` is not ownership-validated/contextualized; exceptions return details. |
| `backend/app/sensors/routes.py` | Authenticated `POST /readings`; ownership-checks farm, stores temp/humidity/moisture. | `[PARTIAL]` No GET/status/Arduino ingestion routes; no range validation. |
| `backend/app/dashboard_routes.py` | Authenticated summary over farms, cycles, readings, recommendations, activities, progress, expenses, sales; calls current weather service. | `[PARTIAL]` Explicitly returns N/P/K null, market null, AI suggestions empty; no DB tables missing for the queried ORM models. |
| `backend/services/weather_service.py` | OpenWeather current weather by coordinates; maps temp/humidity/rain/description/wind/feels-like. | `[COMPLETE]` No forecast support. |
| `backend/services/gemini_service.py` | Gemini text request with agricultural safety prompt. | `[PARTIAL]` Requires working key/model/network; no context service. |
| `backend/services/arduino_service.py` | Serial discovery/connect/reconnect, line-buffer JSON parsing, validates DHT/moisture, in-memory latest status. | `[MISSING DEPENDENCY]` Optional `pyserial` is not in requirements; `init_arduino` is never called and no persistence/route uses readings. |
| `backend/services/farm_intelligence_service.py` | Farm-context analysis, Gemini reasoning, market comparison, alerts. | `[POSSIBLY BROKEN]` Imports absent `.farm_context_service`; no blueprint imports/exposes it. |
| `backend/services/market_intel_service.py` | Commodity catalog, aliases, artwork, Gemini guide/trending helpers. | `[PARTIAL]` `fetch_real_prices()` explicitly returns `([], None)`; no prices route; generated-image route absent. |
| `backend/diagnose_farms.py` | Development-app query of farms/coordinates; prints names/location and user emails. | `[UNKNOWN]` Diagnostic only; exposes PII if run. |
| `backend/_gemini_mandi_check.py` | Standalone Gemini model retry/test helper; `generate`. | `[UNKNOWN]` Diagnostic, not imported by app. |
| `backend/test_weather_api.py` | Manual external OpenWeather call. | `[POSSIBLY BROKEN]` Can print key prefix and calls real service. |
| `backend/test_weather_endpoint.py` | Manual app/test-data weather smoke script. | `[POSSIBLY BROKEN]` Assumes missing farm-scoped route. |
| `backend/test_weather_real.py` | Manual live weather route probe. | `[POSSIBLY BROKEN]` Contains a hard-coded real API credential; do not run; rotate it. |
| `backend/tests/test_geocoding.py` | Geocode/farm behavior suite; mocked providers. | `[POSSIBLY BROKEN]` Expects older Nominatim response/model contract. |
| `backend/tests/test_sensor_arduino.py` | Sensor access/status/ownership/range tests. | `[POSSIBLY BROKEN]` Several tested GET/status routes are absent. |
| `backend/tests/test_weather_farm_route.py` | Farm-scoped weather/ownership tests. | `[POSSIBLY BROKEN]` Farm-scoped weather endpoint absent. |
| `backend/requirements.txt` | Flask 2.3, SQLAlchemy, JWT, CORS, dotenv, requests, PyMySQL, joblib, Gemini, numpy/pandas/sklearn/Pillow. | `[MISSING DEPENDENCY]` No pyserial; ML runtime artifacts absent. |
| `backend/.env` | Local runtime credentials/settings. | `[POSSIBLY BROKEN]` Contains live secrets; values omitted. Rotate exposed credentials and keep this file private. |

## 5. Database Architecture

SQL is MySQL/TiDB-oriented; SQLite is the testing/default fallback. The schema and ORM describe these 14 tables (PK shown as `id` except where noted):

| Table | Important columns and relationships/constraints |
|---|---|
| `users` | `full_name`, unique `email`, unique nullable `phone`, `password_hash`, language/profile image, timestamps; indexes email. |
| `farms` | `user_id` FK users CASCADE; farm name/area/location coordinates/soil/irrigation/pH; user index. |
| `crops` | unique name, scientific name/category/description/active; active index. |
| `crop_cycles` | farm FK CASCADE, crop FK RESTRICT, crop name in ORM only, variety/dates/status/notes; farm/crop/status indexes. |
| `sensor_readings` | farm FK CASCADE, temperature/humidity/moisture/time; composite farm/time index. |
| `crop_recommendations` | nullable farm FK SET NULL, N/P/K/pH/weather/moisture, crop/confidence/time; farm/time index. |
| `calendar_activities` | farm FK CASCADE, optional cycle FK SET NULL, title/description/date/priority/status/completed time; farm/date and status indexes. |
| `expenses` | farm FK CASCADE, optional cycle FK SET NULL, category/description/amount/date; farm/date and category indexes. |
| `harvest_records` | farm FK CASCADE, optional cycle FK SET NULL, harvest date/quantity/unit/grade/notes; farm/date index. |
| `sales` | farm FK CASCADE, optional harvest FK SET NULL, crop/mandi/quantity/unit/prices/revenue/date/notes; farm/date and harvest indexes. |
| `feedback` | user FK CASCADE, rating/category/message/time; user index. |
| `field_crop_progress` | farm and crop-cycle FKs CASCADE, date/stage/health/moisture/notes/image; farm/date and cycle/date indexes. |
| `ai_conversations` | user FK CASCADE, optional farm FK SET NULL, message/response/language/timestamps; user/time and farm indexes. |
| `notifications` | user FK CASCADE, title/message/type/read/time; user/read/time index. |
| `revoked_tokens` | user FK CASCADE, unique JWT `jti`, revoked/expiry times; user index. |

**Confirmed gaps/drift:**

- ORM `CropCycle.crop_id` is nullable and ORM includes `crop_name`; SQL declares `crop_id NOT NULL` and has no `crop_name`. Startup only adds `crop_id` if absent, nullable, without reconciling existing definitions.
- Geocoding tests assert `Farm.location_text` and API serialization of it, but neither `Farm` model nor SQL schema has it. Farm form also has no pincode field; current model/schema do not have pincode.
- Password reset assigns `User.reset_token` and `reset_token_expires_at`, but neither is mapped in the model nor schema. Assignment is transient, so the reset token is not persisted for subsequent requests.
- No soil-test table/model despite `POST /soil` callers. N/P/K values exist only on saved crop recommendations; dashboard deliberately returns N/P/K null.
- The SQL and ORM include calendar/expense/harvest/sales/progress/notifications tables, but the corresponding CRUD routes are absent. Having tables alone does not make pages connected.
- No `PushSubscription` model/table in current ORM/schema. No migration files were observed; startup performs limited ad hoc schema alteration instead.

## 6. Arduino / ESP32 Architecture

`arduino/sensor_node/sensor_node.ino`: DHT11 on pin 3, analog soil sensor A0, calibration dry 660/wet 330, serial 9600 baud, emits JSON every 2 seconds (`temperature`, `humidity`, `soil_moisture`, `dht_valid`, `timestamp`). It matches the JSON-line parser shape in `ArduinoSensor._process_line` broadly.

`arduino/esp32_http_sensor/esp32_http_sensor.ino`: ESP32 Wi-Fi/DHT11 on pin 4/soil ADC 34; sends JSON every 5 seconds to `/api/sensors/arduino/sensor-data`, header `X-Sensor-Key`, expects HTTP 200. Current backend has no such endpoint, no sensor-key config/check, and only JWT-authenticated `POST /api/sensors/readings` requiring `farm_id`; protocol is incompatible. Arduino credentials/host are placeholders in source.

`services/arduino_service.py` keeps only an in-memory latest reading and status; it does not save records. It is not initialized from the Flask factory. `pyserial` is not pinned in `requirements.txt`. The dashboard's `SensorMonitor` expects a GET response with `connected`/`fresh`, but no such handler exists.

**Flow status:** sensor firmware → serial JSON parser is structurally compatible but not wired/persisted; ESP32 → Flask is broken; Flask readings → database works only through authenticated farm-scoped POST; DB → dashboard summary works if readings have already been inserted; sensor UI polling endpoint is missing.

## 7. API Map

`FRONTEND CALLER` refers to current source call sites. All endpoints except registration/login/forgot/reset and health require JWT, as indicated.

| Method | URL | Caller | Handler | Input → output/database | Status |
|---|---|---|---|---|---|
| GET | `/api/health` | BackendStatus | app factory `health` | no input → status/service/environment | Connected; component currently unused. |
| POST | `/api/auth/register` | Register → AuthContext | `auth.register` | full_name/email/password/optional phone → token/user; `users` | Connected; duplicate unique phone is generic 409. |
| POST | `/api/auth/login` | Login → AuthContext | `auth.login` | email/password → token/user; `users` | Connected. |
| POST | `/api/auth/logout` | AppLayout → AuthContext | `auth.logout` | JWT → revoked-token record | Connected. |
| GET | `/api/auth/me` | AuthContext | `auth.me` | JWT → user | Connected. |
| POST | `/api/auth/forgot-password` | No current caller | `auth.forgot_password` | email → reset token/message; attempts transient User attrs | Broken persistence. |
| POST | `/api/auth/reset-password` | No current caller | `auth.reset_password` | token/password → message; User | Broken: token attrs are not mapped/persisted. |
| GET/PUT | `/api/users/profile` | Profile | `users.profile`, `update_profile` | JWT/user fields → profile; `users` | Connected. |
| GET/POST/GET-id/PUT-id/DELETE-id | `/api/farms[/<id>]` | Farm; many pages use GET | farms CRUD | Farm fields → serialized farm; `farms` | Connected basic CRUD/ownership. |
| GET | `/api/farms/geocode?q=` | Farm, EnhancedFarmMap | `geocode_farm_location` | query → one OpenWeather result (`name/state/country/latitude/longitude`) | Partial; not expected `results[]`/`display_name`; requires weather key. |
| GET | `/api/farms/reverse-geocode?lat=&lon=` | Farm | `reverse_geocode_farm_location` | coords → one normalized subset | Partial; no display/location text; tests supply incompatible payload. |
| POST | `/api/recommendations/predict` | CropRecommendation, Mandi | `recommendations.predict` | N/P/K/pH/rain/temp/humidity/moisture, optional farm id → crop/confidence/inputs; `crop_recommendations` | Route exists; model files absent, so normal call returns 503. |
| GET | `/api/weather?lat=&lon=` | No current page caller | `weather.weather` + `weather_service.get_weather` | coords → OpenWeather current data | Connected API; page calls a different URL. |
| POST | `/api/ai/ask` | AiAnalysis, FarmIntelligence | `ai.ask` + Gemini service | message/language/optional farm id → answer/conversation id; `ai_conversations` | Text chat connected; farm context/ownership not enforced. |
| POST | `/api/sensors/readings` | No current source caller; tests create readings | `sensors.save_reading` | farm id/temp/humidity/moisture → id/readings; `sensor_readings` | Connected write only. |
| GET | `/api/dashboard/summary?farm_id=` | NewDashboard | `dashboard.summary` | optional farm → farms, summary, weather, soil, sensor, recommendation, performance, tasks, progress; related tables | Connected, but NewDashboard additionally blocks on missing `/crops/cycles`. |

**Concrete missing callers' endpoints:** `/api/crops/cycles`; `/api/progress`; `/api/soil`; `/api/sensors/readings` GET; `/api/sensors/status`; `/api/sensors/farms/<id>/{latest,status}`; `/api/sensors/arduino/sensor-data`; `/api/weather/farms/<id>`; `/api/recommendations/history`; `/api/ai/analyze-image`; `/api/ai/farm-intelligence`; `/api/prices/commodities`; `/api/prices/trending`; `/api/prices/intel`; `/api/prices/crop-images/<slug>`; `/api/calendar`; `/api/expenses`; `/api/harvests`; `/api/sales`; `/api/analytics/profit`; `/api/analytics/report`; `/api/feedback`.

## 8. File-to-File Dependency Map

- `Login.js` / `Register.js` → `AuthContext.js` → `services/api.js` → `/api/auth/*` → `app/auth/routes.py` → `User`/`RevokedToken` → `users`/`revoked_tokens`.
- `Farm.js` → `services/api.js` → `/api/farms*` → `app/farms/routes.py` → `Farm` → `farms` (owner FK to `users`). Map UI also imports `FarmMap` → `react-leaflet`/Leaflet + OSM tile service.
- `NewDashboard.js` → `/api/dashboard/summary` **and** `/api/crops/cycles` → `dashboard_routes.py` plus missing crops route → models for farms/cycles/sensors/recommendations/calendar/progress/expenses/sales. Summary returns live weather via `weather_service.py`. All dashboard cards receive this response or derived props.
- `CropRecommendation.js` → farms + missing sensor GET + missing farm-weather route + predict + missing history → recommendation route → sensor/model files/database.
- `Weather.js` → farms + missing `/weather/farms/<id>` → existing weather route only supports coordinate query parameters → OpenWeather.
- `AiAnalysis.js` → `/ai/ask` existing → Gemini + `ai_conversations`; image form → missing `/ai/analyze-image`.
- `FarmIntelligence.js` → missing `/ai/farm-intelligence`; expected implementation service imports missing `farm_context_service.py`; chat uses `/ai/ask` without the farm context the UI expects.
- Mandi → missing `/prices/*` and `/soil`; existing recommendation route can be called but model files are absent; market-intel service live-price function returns no rows.
- Calendar/Expenses/Harvest/Sales/CropProgress/Profit pages → missing routes despite corresponding ORM tables for most of these entities.
- Profile → existing `/api/users/profile`; feedback form → missing `/api/feedback`.

## 9. Feature Completeness Matrix

| Feature | Frontend | Backend | Database | Hardware/external | Status / missing parts |
|---|---|---|---|---|---|
| Authentication | Yes | Yes | users/tokens | None | Partial: unique phone generic error; reset-token persistence/UI incomplete. |
| Farm management | Yes | CRUD/geocode | farms | OpenWeather geocoding, Leaflet tiles | Partial: response contract/test drift; location text absent. |
| Dashboard | Yes | summary | multiple tables | OpenWeather | Partial: missing crop-cycle call blocks page; market/AI/NPK empty. |
| Crop recommendations | Yes | predict only | recommendations | ML files | Partial: artifacts and sensor GET/history absent. |
| Crop progress/cycles | Yes | No | crop_cycles/progress table | None | Broken: routes absent. |
| Farm intelligence | Yes | No route | source models exist | Gemini/market helper | Broken: route and farm-context module absent. |
| Weather | Yes | current coordinates only | None | OpenWeather | Broken page connection; no forecast. |
| Sensor monitoring | Yes | write endpoint only | sensor_readings | Arduino/ESP32 | Broken end-to-end protocol/API. |
| Mandi/market | Yes | No prices blueprint | sales table only | Market feed disabled; Gemini helper | Broken/partial; empty live rows. |
| AI text assistant | Yes | `/ai/ask` | ai_conversations | Gemini | Partial; no farm context. |
| Crop image analysis | Yes | No route | None | Gemini available as dependency | Broken. |
| Calendar | Yes | No route | calendar_activities | None | Broken; advanced reminder/push assumptions absent. |
| Expenses | Yes | No route | expenses | None | Broken. |
| Harvest | Yes | No route | harvest_records | None | Broken. |
| Sales | Yes | No route | sales | None | Broken. |
| Profit analytics | Yes | No route | sales/expenses | None | Broken. |
| Profile | Yes | GET/PUT | users | None | Partial but core endpoints exist. |
| Feedback | Placeholder + profile form | No route | feedback | None | Broken. |

## 10. Missing Files

| Missing file/module/artifact | Why required / dependents | Priority |
|---|---|---|
| Backend route modules for crops/cycles, progress, soil, calendar, expenses, harvests, sales, analytics, feedback, prices, sensor GET/status/ingest, AI image/farm intelligence | Current routed pages/components call these paths; no registered handlers exist. | P1; sensor, cycles, and dashboard blockers are highest. |
| `backend/services/farm_context_service.py` | Imported by `farm_intelligence_service.py`; supplies context builder and source constants. | P1 for Farm Intelligence. |
| Saved crop model, label encoder, feature list | `recommendations.predict` returns 503 on missing configured artifacts. No artifacts found. | P1 for crop recommendation. |
| Frontend manifest declarations for Leaflet, React-Leaflet, Recharts (and compatible React-Leaflet version) | Imported directly by map/chart components, but absent from frontend manifest/lock. | P0 for clean frontend install/build. |
| `pyserial` requirement | Required for serial connection; service marks it optional and cannot connect without it. | P2 hardware. |
| Data/docs contents, migration scripts, tests for currently implemented auth/farms/dashboard/prediction/AI | No files were observed in those directories / no such tests in current suite. | P2/P3. |

## 11. Missing Code Inside Existing Files

- `auth.register` checks duplicate email but not duplicate phone; commit catches every exception and masks it as the same 409. Reproduction confirmed duplicate phone creates the exact UI error.
- `forgot_password`/`reset_password` refer to unmapped `reset_token` and `reset_token_expires_at`; no token persistence or email delivery is implemented.
- Geocode handlers catch `requests.RequestException` but not invalid JSON `ValueError`; current test raises an uncaught error. API returns one OpenWeather place, while older tests/EnhancedFarmMap expect normalized result arrays and richer fields.
- `CropRecommendation` loads model artifacts but none exist; it does not validate numeric ranges/model feature consistency before prediction beyond conversion errors.
- Sensor write route converts values to float but performs no range checks; no read/status/ingestion path or serial startup/persistence exists.
- Farm-intelligence service cannot import its context dependency; no route calls it.
- Market live prices are disabled (`fetch_real_prices` returns empty rows); helper comments describing live prices/routes are not realized.
- Dashboard hardcodes soil N/P/K to null, market null, and AI suggestions empty; current dashboard frontend requests missing crop cycles as part of `Promise.all`.
- `FarmParcelTree` selection controls labeled Move/Group/Ungroup/Delete and context actions are presentation-only; no callbacks implement them.
- `FarmContext` and several component files are currently unused; `BackendStatus` references valid health endpoint but is not mounted.
- Missing endpoint references are listed in Section 7; no fallback routes were inferred.

## 12. Broken Connections

**Backend test verification:** `py -3.13 -m unittest discover -s tests -v` ran 27 tests and ended `FAILED (failures=10, errors=9)`. Failures/errors cluster as follows:

- Geocoding: tests expect Nominatim `results[]`, `location_text`, normalized helper, and clean invalid-JSON handling; current handler uses OpenWeather, returns one object, and Farm/model lack `location_text`. Multiple geocode errors plus farm-location errors.
- Sensor: expected status/latest/read GET paths return 404; GET `/readings` returns 405 because only POST exists.
- Weather: farm-scoped route tests receive 404; backend only has coordinate-based `/api/weather`.
- Eight remaining tests passed, including selected auth/ownership/validation/no-result/provider-timeout cases.

**Connection classification:** auth/profile basic routes CONNECTED; farm CRUD CONNECTED with incomplete geocoding contract; dashboard summary CONNECTED but dashboard page BROKEN by missing cycles call; crop prediction route CONNECTED but artifact-blocked; AI text CONNECTED; all other listed missing URLs are MISSING BACKEND. ESP32 endpoint is WRONG/MISSING; serial parser is not wired to persistence. Current `AppLayout` omits navigation to `/farm-intelligence` even though `App.js` routes it.

## 13. Database Gaps

- No current SQL table is entirely missing for the core ORM classes; all 14 mapped tables above exist in schema.
- Model/SQL mismatches and absent columns are listed in Section 5.
- No soil observation table, reset-token columns, or push-subscription model/table. No data migration scripts observed.
- `CalendarActivity` schema supports basic title/date/priority/status only; UI/test references richer activity type/time/reminder/completion cost/history fields not represented in current model/schema.
- Recommendation records can hold NPK values, but this is not a soil-test history table and dashboard does not derive soil test state from it.
- SQLite tests use `create_all`; they do not prove the configured MySQL/TiDB schema is migration-compatible.

## 14. Environment Variable Gaps

| Variable | Referenced/configured use | Finding |
|---|---|---|
| `FLASK_ENV` | Selects Flask config in run.py | Defaults development. |
| `SECRET_KEY`, `JWT_SECRET_KEY` | Flask/JWT signing | Config has weak development fallback; use secrets outside dev. |
| `DATABASE_URL` | SQLAlchemy URL; SQLite fallback; MySQL SSL options | Current local `.env` selects MySQL/TiDB; never print this value. |
| `FRONTEND_URL` | `.env.example` and Config | CORS bootstrap ignores it and hardcodes port 3000 origins. |
| `OPENWEATHER_API_KEY` / `WEATHER_API_KEY` | Weather and geocoding | Required for those integrations; root example has placeholder. |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | `/api/ai/ask` | Required for live text AI. |
| `GEMINI_IMAGE_MODEL` | market image helper | Code default exists; no image route currently. |
| `MODEL_PATH`, `LABEL_ENCODER_PATH`, `FEATURES_PATH` | crop predict | Referenced artifacts not present; `.env.example` and runtime defaults point at different layouts. |
| `REACT_APP_API_URL` | Axios API base | Optional; defaults to localhost:5000/api. No frontend `.env` observed. |
| `ARDUINO_PORT`, `ARDUINO_BAUD_RATE` | Arduino service | Used by service but service not started by app. |
| `ARDUINO_AUTO_START`, `ARDUINO_SENSOR_KEY` | Example only | No source references found in Flask config/routes. |
| `DB_HOST/PORT/NAME/USER/PASSWORD`, `SOIL_API_KEY` | Example only | Source uses `DATABASE_URL`; these are not used. |

**Security:** `backend/.env` contains live credential material and `backend/test_weather_real.py` includes a hard-coded weather key. Values are excluded from this report. Rotate affected database/API/signing credentials and avoid running diagnostic scripts that print credentials/PII. `.gitignore` excludes `.env`, but no Git repository was detected during the recovery session, so ignore rules do not prove it was never copied elsewhere.

## 15. Startup Requirements

1. **Frontend:** from `frontend/`, install from the frontend manifest/lock and run `npm start`; CRA defaults to port 3000. Ensure map/chart imports are properly declared with versions compatible with React 18 before expecting a clean install. Current terminal metadata showed `npm start` exited 1; its diagnostic text was not available in this audit.
2. **Database:** configure a valid `DATABASE_URL`; SQLite fallback points to `backend/agrimitra.db`. The current local configuration uses a remote MySQL/TiDB URL with TLS. A read-only `SELECT 1` succeeded when the application's SSL options were used.
3. **Backend:** from `backend/`, install `requirements.txt`, activate the environment, run `python run.py` (or `py -3.13 run.py` on this Windows environment). Flask binds port 5000.
4. **CORS/API:** React default base URL is `http://localhost:5000/api`; current server permits localhost:3000 and 127.0.0.1:3000 only. `FRONTEND_URL` is currently ignored.
5. **Health:** GET `http://localhost:5000/api/health` should return `status: ok` once startup succeeds.
6. **Important startup side effect:** `create_app()` runs `db.create_all()` and ad hoc `ALTER TABLE`s against its configured database. Do not point it at production data until schema backups/migration behavior are reviewed.
7. **Feature prerequisites:** OpenWeather key for weather/geocoding, Gemini key/model for AI, model/encoder/features for recommendations, compatible map/chart dependencies for frontend. Arduino additionally needs hardware, correct serial port and `pyserial`; none is auto-started by current app.

## 16. Priority Fix Plan (analysis only; no fixes applied)

- **P0:** Rotate exposed secrets; confirm frontend package declarations/versions; preserve current recovered tree and make a backup before any schema/startup rebuild.
- **P1:** Define one canonical API contract and reconcile geocoding/weather/sensors with their callers/tests; add missing routes in feature order: crop cycles/progress, soil, calendar, expense/harvest/sales, analytics, prices, feedback, AI image/farm intelligence.
- **P1:** Correct database/model mismatches and add migrations for farm location/reset fields and other chosen data; decide which legacy calendar/push fields are actually in scope.
- **P1:** Decide ML artifact strategy and path; either restore required artifacts or keep predictions explicitly unavailable.
- **P2:** Wire Arduino startup/persistence and implement authenticated/key-protected ESP32 ingestion; validate sensor ranges and test ownership.
- **P2:** Add endpoint contract tests matching actual current JSON, registration duplicate-phone cases, MySQL migration tests, and frontend smoke/build tests.
- **P3:** Wire unused `FarmContext`, `BackendStatus`, `ResourceMonitoring`; implement/remove inert parcel actions; update README and generated structure documents after recovery stabilizes.

## 17. Recommended Rebuild Order

1. Preserve current tree, rotate secrets, and establish reproducible frontend/backend installs.
2. Freeze endpoint contracts and reconcile SQL schema ↔ ORM models with safe migrations.
3. Finish auth/profile/farm/geocoding contracts and tests (including duplicate phone feedback).
4. Build crop-cycle/progress and soil APIs; then stabilize dashboard and recommendation prerequisites.
5. Connect sensor serial and ESP32 ingestion end-to-end with authentication/key policy.
6. Add weather farm-scoped/forecast endpoints; connect the weather page.
7. Build calendar, expenses, harvest, sales, and profit APIs against existing tables.
8. Restore real market source/routes and then Farm Intelligence; keep unsupported/live data explicitly unavailable.
9. Add AI image analysis, feedback, and any notification/push scope only after models/routes are defined.
10. Run focused tests, then full backend tests and frontend build/smoke checks; update docs last.

---

**Audit limits:** No code was rewritten; no dependencies installed; no `.env` values or database account rows were reported. The backend unittest suite and a synthetic in-memory registration reproduction were run. Frontend production build/browser testing was not run; backend production startup was not run because app startup performs schema writes. The report distinguishes code-confirmed behavior from unverified external-service behavior.
