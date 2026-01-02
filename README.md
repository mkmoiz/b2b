# frontend-b2b

Modern login/registration UI with role-based dashboards (Admin + Trainer).

## Setup
1) `cp .env.example .env` and set `VITE_API_BASE_URL` + `VITE_ECOM_API_BASE_URL`.
2) `npm install`
3) `npm run dev`

## Pages
- `/` Auth screen with Admin login and Trainer login/register
- `/admin` Admin dashboard (protected)
- `/trainer` Trainer dashboard (protected)

## State
Uses Zustand (`src/store/authStore.ts`); auth is cookie-based (httpOnly JWT set by backend).
# b2b
