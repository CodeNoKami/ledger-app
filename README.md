<div align="center">

# 📒 Ledger

**Fast, Offline-First Personal Ledger & Calculation Manager**

_Clean, private, and effortless 2D & 3D calculation tracking designed with iOS Human Interface Guidelines in mind._

[![Platform](https://img.shields.io/badge/Platform-Android-3DDC84?style=flat-square&logo=android&logoColor=white)](#)
[![Offline First](https://img.shields.io/badge/Storage-100%25%20Offline%20%26%20Local-0A84FF?style=flat-square)](#)
[![Biometric Lock](https://img.shields.io/badge/Security-Biometric%20%26%20PIN%20Lock-30D158?style=flat-square)](#)

</div>

---

## ✨ What You Can Do With Ledger

Ledger is built to replace messy notebooks and manual calculator checks with a fast, structured, and private mobile workflow for both **2D** and **3D** settlement tracking:

-  **Track Daily 2D Customer Balances:** Record Morning & Evening entries, commissions, wins, and advances for each customer in seconds.
-  **Dedicated Lottery 3D Ledger:** Manage 3D entries independently with Sale, Direct Win, Round Win, 3D Commission %, Direct (`gameX3d`), and Round (`roundX3d`) multipliers.
-  **Instant Net Calculation:** Automatically computes rounded net totals (`u+` / `u-`) without manual math errors.
-  **Multi-Day Compound Summaries:** Combine records across any custom date range to settle weekly or monthly balances in one tap.
-  **One-Tap Receipt Sharing:** Copy or share clean, formatted 2D/3D calculation cards and summaries directly to Telegram, Viber, Messenger, or SMS.
-  **100% Private & Offline:** Every record stays strictly on your phone—no accounts, no cloud sync, and no internet connection required.

---

## 🚀 Key Features

### 🧮 Smart Calculation & Ledger Entries (2D & 3D)

-  **Per-Customer Entries:** Create, edit, and delete daily 2D and 3D records linked directly to each customer.
-  **Independent 3D Workflow:** Dedicated **Lottery 3D** tab, form (`Calc3dFormView`), card (`Card3D`), and ledger view (`Ledger3D`) with search, date filtering, and pagination.
-  **Customer-Perspective Copy Formatting:** Cards show raw settlement results from the operator's view, while 3D copy output flips signs (`u-` / `u+`) to match the customer's perspective.
-  **Edit History Tracking:** Keeps the original creation date intact when modifying an entry while clearly displaying an `Edited` badge and timestamp.
-  **Flexible Date Filtering:** Jump straight to **Today**, filter by a **specific date**, or browse **All Dates** effortlessly.
-  **Quick Share Cards:** Copy or send individual 2D or 3D entry breakdowns using the native mobile share sheet.

### 📊 Compound Summary & Date-Range Reporting

-  **Custom Date Ranges:** Aggregate any customer's records between a chosen **Start Date** and **End Date**.
-  **Complete Breakdown:** Automatically totals Morning/Evening sales, Morning/Evening wins, Advances, and final Net balance (`u+` / `u-`).
-  **Share-Ready Summaries:** Generates clean, advance-excluded text summaries formatted for quick customer confirmation.

### 👥 Customer Directory

-  **Organized Profiles:** Store customer names alongside contact details (Phone / Telegram) and calculation settings in one central directory.
-  **Fast Selection:** Instantly filter and pick customers when adding new 2D or 3D entries or generating compound reports.

### 🔒 Security & Data Backup

-  **100% Local Storage:** All customer profiles, 2D & 3D ledger entries, and app settings remain stored locally on your device.
-  **Biometric & PIN Lock:** Protect sensitive financial records with Fingerprint, Face Unlock, or device PIN.
-  **Custom Auto-Lock Delay:** Choose your preferred lock grace period (**Immediate**, **10s**, **30s**, **1m**, or **5m**) when switching apps.
-  **Flexible JSON Backup & Restore:** Export backups with **No Customer** toggle, **3D Entries** mode (**2D + 3D**, **No 3D**, **3D Only**), and scope options (**Customers Only**, **Export Today**, **Export in Date Range**, **Export All**), verified with SHA-256 checksums on restore.

### 🎨 Clean iOS-Inspired Experience

-  **Dynamic Tab & Topbar Sync:** Topbar titles and tab state stay aligned across **Daily** (`Calculations`), **Compound**, and **Lottery 3D** views.
-  **Customizable Themes:** Switch between **Light** and **Dark** modes with 7 accent color options (**Blue**, **Green**, **Orange**, **Purple**, **Pink**, **Indigo**, **Fuchsia**).
-  **Smooth & Responsive:** Built for fast one-handed mobile use with subtle haptic feedback, custom 2D/3D icons, and clean grouped layouts.

---

## 📐 How Calculation Works

### 2D Calculation

Every 2D entry automatically calculates the net balance using the following formula (rounded to the nearest `100`):

```text
Net Result = ((Morning + Evening) - Commission %) - ((Morning Win + Evening Win) × gameX) ± Advance
```

### 3D Calculation

Every 3D entry automatically calculates the net result using the following formula (rounded to the nearest `100`):

```text
3D Net Result = ((Sale - 3D Commission %) - ((Direct Win × directX3d) + (Round Win × roundX3d)))
```

| Indicator | Meaning              |
| --------- | -------------------- |
| u+        | Positive net balance |
| u-        | Negative net balance |

---

## 📥 Download & Install

-  Open the **[Releases](https://github.com/CodeNoKami/ledger-app/releases)** page of this repository.
-  Download the latest `app-x.x.x.apk` file onto your Android device.
-  Open the downloaded file and allow installation from your browser/file manager if prompted.

## 📄 License

Intended for personal and private ledger management.
