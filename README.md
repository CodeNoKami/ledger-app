# Ledger

A fast, offline-first personal ledger and calculation management application built with **React**, **Vite**, and **Capacitor**, designed following **iOS Human Interface Guidelines (HIG)**.

---

## Key Features

-  **Calculation & Ledger Management**

   -  Create, edit, and delete daily calculation entries per customer.
   -  Preserves original creation dates on edits while tracking modification history (`Edited` badge & timestamp).
   -  Filter entries by specific date, jump to **Today**, or view **All Dates**.
   -  One-tap copy and native share formatting for individual calculation cards.

-  **Compound Summary & Reporting**

   -  Aggregate customer calculations across custom date ranges (`Start Date` to `End Date`).
   -  Displays combined totals for Morning/Evening sales, Morning/Evening wins, Advances, and Net totals (`u+` / `u-`).
   -  Generates clean, advance-excluded text summaries ready for quick copying or sharing via native share sheet.

-  **Customer Directory**

   -  Manage customer profiles with contact details (Phone / Telegram).
   -  Quick filtering across calculation forms and compound reports.

-  **Security & Local Data Privacy**

   -  **100% Local Storage:** All customer profiles, calculation entries, and preferences are stored locally on the device—no external server uploads.
   -  **Biometric App Lock:** Fingerprint, Face ID, or device PIN authentication powered by `@aparajita/capacitor-biometric-auth`.
   -  **Configurable Lock Delay:** Choose background grace periods (`Immediate`, `10s`, `30s`, `1m`) to balance convenience and security.
   -  **JSON Backup & Restore:** Export full ledger snapshots to JSON files and restore data seamlessly.

-  **iOS-Inspired UI & Performance**
   -  Clean grouped-row settings architecture, native-feel switches, and custom accent color themes (`Blue`, `Green`, `Orange`, `Purple`, `Pink`) with **Dark** and **Light** surface modes.
   -  Smooth WebView performance optimized with hardware-accelerated CSS transitions (`transform` / `opacity`) and native haptic feedback.

---

## Calculation Formula

Each entry computes the net balance using the following formula (rounded to the nearest `100`):

```text
Net Result = ((Morning + Evening) - Commission %) - ((Morning Win + Evening Win) × gameX) ± Advance

```

---

## Tech Stack

-  **Frontend:** React, React Router, Vite, Lucide React
-  **Mobile Runtime:** Capacitor (Android)
-  **Capacitor Plugins:**
-  `@capacitor/app` — App lifecycle (`appStateChange`) & hardware back button handling
-  `@capacitor/haptics` — Tactile feedback on interactions
-  `@capacitor/share` — Native share sheet integration
-  `@capacitor/splash-screen` & `@capacitor/status-bar` — Native launch & status bar theming
-  `@aparajita/capacitor-biometric-auth` — Biometric & device credential lock

---

## Project Structure

```text
src/
├── components/          # Reusable UI components (Card, Compound, Modal, Topbar, BiometricLockOverlay, etc.)
│   ├── settings/        # Modular settings sections (AppearanceSection, BackupSecuritySection, etc.)
│   ├── customers/       # Modular customers sections
│   └── calc-form/       # Modular calculator form sections
├── db/                  # Local database & preference persistence (ledgerDb.js)
├── utils/               # Calculation engine, biometric lock, haptics, backup/restore, status bar helpers
├── views/               # Route views (HomeView, CalcFormView, CustomersView, SettingsView)
├── App.jsx              # Main shell, routing, lifecycle listeners & lock state management
└── main.jsx             # Application entry point

```

---

## Getting Started

### Prerequisites

-  **Node.js** (v18+ recommended)
-  **Android Studio** & Android SDK (for native Android builds)

### Installation

```bash
# Clone the repository
git clone <your-repository-url>
cd <your-project-folder>

# Install dependencies
npm install

```

### Development (Web)

```bash
npm run dev

```

### Build & Sync for Android

```bash
# 1. Build the production web bundle
npm run build

# 2. Sync assets and plugins with the Android project
npx cap sync android

# 3. Open in Android Studio to run or generate an APK/AAB
npx cap open android

```

---

## License

This project is intended for personal and private ledger management.
