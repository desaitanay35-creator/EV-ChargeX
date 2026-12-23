# EV-ChargeX

EV-ChargeX is a web application for finding EV charging stations, managing vehicles and bookings, tracking charging sessions, planning trips with charging stops, and supporting station operators and administrators.

## Features

- Role-based user, operator, and administrator experiences.
- Station and charger discovery, vehicle management, reservations, and QR-based booking verification.
- Charging-session tracking and OTP-confirmed simulated payments.
- Invoice PDF generation, email delivery, resend, and download flows.
- EV trip planning with route geometry, battery estimates, and suggested charging stops.
- Dashboards, reports, notifications, favorites, and reviews.
- ML-based or heuristic predictions and station-data import utilities.

> Payments are implemented as a simulated workflow. A real payment gateway integration is not verified.

## Architecture

| Component | Technology | Directory |
|---|---|---|
| Web client | React, Vite, React Router, Axios, Leaflet | [`frontend/`](frontend/) |
| API and application logic | Django, Django REST Framework, Simple JWT | [`backend/`](backend/) |
| Database | PostgreSQL, accessed through the Django ORM | Configured in `backend/evchargex/settings.py` |
| Internal mail/PDF service | Node.js, Express, Nodemailer, Puppeteer | [`evchargex-mailer/`](evchargex-mailer/) |
| External services | Open Charge Map, OSRM, Nominatim, SMTP provider | Configured locally; see environment templates |

```mermaid
flowchart LR
  Browser[React frontend] -->|HTTP / JWT| API[Django REST API]
  API --> ORM[Django ORM]
  ORM --> DB[(PostgreSQL)]
  API -->|Internal HTTP| Mailer[Express mail and PDF service]
  Mailer --> SMTP[SMTP provider]
  Browser --> Maps[OSRM and Nominatim]
  API --> OCM[Open Charge Map]
```

## Requirements

- Python compatible with the Django version in `backend/requirements.txt`.
- Node.js and npm compatible with the frontend and mailer package manifests.
- PostgreSQL, with a database and user configured for local development.
- A PostgreSQL Python driver in the active Python environment. The checked-in `backend/requirements.txt` does not list a PostgreSQL driver, so install a compatible Psycopg driver separately if it is not already available.
- SMTP credentials are needed to send real email. The mailer can report a simulated send when SMTP is not configured; this does not deliver email.

## Local setup

### 1. Configure the backend

In PowerShell, from the repository root:

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
```

Configure the backend environment file at `backend/.env` with the database and any optional integration settings. The variable names are listed in `backend/.env.example`. The active settings use PostgreSQL and read `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST`, and `DB_PORT`; set these to match your local PostgreSQL installation and database. Do not copy credentials or API keys into source control.

> The example environment file may not reflect the active PostgreSQL configuration. Review its values before using it. The active database defaults are defined in `backend/evchargex/settings.py`.

Apply migrations and start the API:

```powershell
python manage.py migrate
python manage.py runserver 127.0.0.1:8000
```

The API base URL used by the frontend defaults to `http://127.0.0.1:8000/api`. Create an administrator with `python manage.py createsuperuser` if needed. The Django admin is available at `http://127.0.0.1:8000/admin/`.

### 2. Start the frontend

In a second terminal from the repository root:

```powershell
cd frontend
npm ci
npm run dev
```

Vite prints the local frontend URL when it starts (normally `http://localhost:5173`). To point it at a different backend, set `VITE_API_URL` in the frontend's local environment file; the value should be the API base URL including `/api`.

### 3. Configure and start the mailer (optional)

In another terminal:

```powershell
cd evchargex-mailer
npm ci
```

Create `evchargex-mailer/.env` using `.env.example` as a variable-name reference. Configure SMTP sender and credentials and set the mailer's internal API key to match the backend configuration. Replace development defaults with private, locally managed values; never commit them.

Start the service:

```powershell
npm run dev
```

The mailer listens on the configured local port (default `8025`). Its health endpoint is `http://127.0.0.1:8025/health`. A healthy HTTP response does not itself guarantee that a message reaches the recipient; check mailer logs and SMTP delivery status.

## Tests and checks

Run commands from the relevant component directory:

```powershell
# Backend
cd backend
python manage.py check
python manage.py test
```

```powershell
# Frontend
cd frontend
npm run lint
npm run build
```

```powershell
# Mailer
cd evchargex-mailer
npm test
```

## Configuration and security notes

- Keep `.env` files and all credentials private. Environment templates are references only; review them before use.
- Django currently has development-oriented settings. Do not deploy as-is: configure production secrets, disable debug mode, restrict hosts and CORS, and follow Django's deployment checklist.
- Do not expose the internal mailer directly to the public internet. Configure matching private internal-auth values for the backend and mailer.
- The database is selected by Django settings and environment variables; the presence of a local SQLite file does not mean it is active.
- Station imports and route/geocoding features may require network access and external-service configuration.

## Project documentation

[`project_index.md`](project_index.md) is a local architecture and navigation reference. Generated `*_index.md` files and the `kb/` conversation knowledge base are intentionally Git-ignored and may not be present in a fresh clone.
