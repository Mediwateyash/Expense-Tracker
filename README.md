# Porter & Delivery Earning Tracker

A production MERN stack financial management application built for **Yash** and **Vaibhav** to track delivery earnings, expenses, trip performance, and Cash/UPI partner wallet balances across **Porter**, **Rapido**, and **Shadowfax**.

## Key Features

- **Shared Ledger, Separate Logins**: Individual bcrypt-authenticated JWT accounts for Yash and Vaibhav with full audit trails (`createdBy`, `updatedBy`, `deletedBy`) accessing the same MongoDB database.
- **Automated Dashboard & KPIs**: Dynamic calculations for Total Income, Total Expenses, Net Profit, App Performance (`Total Income`, `Trip Count`, `Avg / Trip` from Income entries only), and Wallet & Partner Balances (`Cash Vaibhav`, `Cash Yash`, `UPI Yash`, `UPI Vaibhav`, `UPI Delivery App`).
- **Date Range & Timezone Accuracy (`Asia/Kolkata`)**: Presets for Today, Yesterday, This Week, This Month, Last Month, This Year, Custom Date Range, and All Time, with consistent `DD/MM/YY` display formatting everywhere.
- **Exact Monetary Precision**: All calculations run in integer paise on the backend to eliminate JavaScript floating-point rounding errors.
- **Full Transaction Management**: Search, multi-criteria filtering (date, type, app, category, payment mode, partner, added by), sorting, server-side pagination, confirmation dialogs for soft-deletes, and instant dashboard refresh.
- **Excel Import & Export**:
  - `.xlsx` Import Preview with auto-detected headers, column mapping, duplicate detection, explicit confirmation for ambiguous dates (e.g. `05/12/26` DD/MM/YY vs MM/DD/YY), and inline correction for invalid/missing-date rows.
  - Formatted `.xlsx` Export for All Transactions, Filtered Transactions, Dashboard Summary, App Performance, Wallet Balances, and Full Multi-Sheet Reports.
- **Reports & Settings**: Daily, Weekly, Monthly, Category-wise Expense, and Partner-wise reports, plus configurable Delivery Apps, Payment Modes, Expense Categories, and Account Settings (without modifying historical transaction records).
- **Responsive & PWA-Ready**: Desktop sidebar layout and mobile compact top bar + bottom navigation.

---

## Project Structure

```
Porter Expense/
├── backend/
│   ├── src/
│   │   ├── config/db.js
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── scripts/seed.js
│   │   ├── services/
│   │   ├── utils/
│   │   ├── app.js
│   │   └── server.js
│   ├── tests/api.test.js
│   ├── .env.example
│   └── package.json
└── frontend/
    ├── public/
    ├── src/
    │   ├── api/
    │   ├── components/
    │   ├── context/
    │   ├── pages/
    │   ├── utils/
    │   ├── App.jsx
    │   └── main.jsx
    ├── .env.example
    └── package.json
```

---

## Setup Instructions

### 1. Prerequisites
- Node.js v20+
- MongoDB Atlas cluster or local MongoDB instance

### 2. Configure Backend
```bash
cd backend
npm install
cp .env.example .env
```
Update `backend/.env` with your `MONGODB_URI`, `JWT_SECRET`, and initial user passwords (`SEED_YASH_PASSWORD`, `SEED_VAIBHAV_PASSWORD`).

Seed the initial users (`Yash` & `Vaibhav`) and default Settings (`Porter`, `Rapido`, `Shadowfax`, payment modes, and categories):
```bash
npm run seed
```

Start the backend API:
```bash
npm run dev
```
The API listens on `http://localhost:5000` (health check: `GET /api/health`).

### 3. Configure Frontend
```bash
cd frontend
npm install
npm run dev
```
The Vite dev server runs on `http://localhost:5173` and proxies `/api` requests to `http://localhost:5000`.

For production builds, set `VITE_API_URL` if hosting frontend and backend on different origins, then run:
```bash
npm run build
```

---

## Running Automated Tests

```bash
cd backend
npm test
```

## Importing Your Historical Excel Workbook

1. Log in as **Yash** or **Vaibhav**.
2. Go to **Transactions** → **Import Excel**.
3. Upload your `.xlsx` file.
4. Review any flagged **Ambiguous Dates** (e.g. `05/12/26`) and click **Confirm All as DD/MM/YY** (or select per row).
5. Fix any **Invalid / Missing Date** rows (such as expense notes typed in the date column) directly in the preview table.
6. Click **Confirm Import**. All Dashboard totals, App Performance, and Wallet Balances update immediately.
