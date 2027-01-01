<div align="center">

# Ledger

**A private, offline-first Android ledger for 2D and 3D settlement tracking**

Replace scattered notebook and calculator work with customer-linked entries,
clear totals, portable backups, and thermal receipts—all in one mobile ledger.

[![Android](https://img.shields.io/badge/Platform-Android-3DDC84?style=for-the-badge&logo=android&logoColor=white)](#install)
[![SQLite v6](https://img.shields.io/badge/Storage-SQLite%20v6-0A84FF?style=for-the-badge)](#backup-edit-lock--securitystorage)
[![Google Drive](https://img.shields.io/badge/Backup-Google%20Drive%20appDataFolder-4285F4?style=for-the-badge&logo=googledrive&logoColor=white)](#backup-edit-lock--securitystorage)
[![ESC/POS](https://img.shields.io/badge/Printing-58mm%20%2F%2080mm%20ESC%2FPOS-5E5CE6?style=for-the-badge)](#thermal--lan-printing)
[![Biometric / PIN Lock](https://img.shields.io/badge/Security-Biometric%20%2F%20PIN%20Lock-30D158?style=for-the-badge)](#backup-edit-lock--securitystorage)

[Why Ledger?](#why-ledger)
· [Who It's For](#who-is-ledger-for)
· [At a Glance](#at-a-glance)
· [Workflows](#workflows)
· [Printing](#thermal--lan-printing)
· [Calculation Rules](#calculation-rules)
· [Backup & Security](#backup-edit-lock--securitystorage)
· [Install](#install)
· [OTA Updates](#ota-web-bundle-hotfix-vs-apk-release)

</div>

---

## Why Ledger?

Ledger keeps everyday 2D and 3D calculations, customer details, summaries, and
receipts together. Entries are stored on the device, with optional Google Drive
backup and sync when you want an additional copy.

### Key Benefits

- **Work faster:** save customer details and rates, review calculated results,
  and search entries instead of recounting handwritten pages.
- **Keep work organized:** separate 2D and 3D flows, unfinished drafts, and
  customer-specific compound summaries.
- **Recover from mistakes:** undo recent deletions and restore from a validated
  JSON backup.
- **Protect entries over time:** new 2D and 3D records are editable at first and
  become locked for editing once the selected number of days has passed.
- **Print receipts:** connect Bluetooth, USB OTG, or LAN thermal printers and
  preview 58mm or 80mm output.
- **Choose your setup:** use the dark or light theme, customize accent colors,
  and keep local data on-device with optional account-scoped Drive sync.

## Who Is Ledger For?

| If you... | Ledger can help you... |
| --- | --- |
| Track daily 2D calculations | Record sales, wins, commission, advances, and net results in one flow |
| Track Lottery 3D calculations | Keep Sale, Direct Win, Round Win, and their multipliers together |
| Work with multiple customers | Reuse saved customer details and review customer-specific totals |
| Need a paper trail | Preview and print compact thermal receipts |
| Want a recovery option | Export local JSON backups or optionally use Google Drive |

## At a Glance

| Area | What’s included |
| --- | --- |
| Platform | Android app; browser fallback uses `localStorage` |
| Ledger | Customer-linked 2D and 3D entries, drafts, search, date filters, and summaries |
| Android storage | Native SQLite, schema `DB_VERSION` 6; browser fallback uses `localStorage` |
| Payments | Settlement history with customer balances calculated from entries minus active payments |
| Recovery | Recently Deleted keeps soft-deleted records restorable for 30 days |
| Backups | Local JSON export/import; optional Google Drive `appDataFolder` sync |
| Dashboard | 2D/3D net, settlement rate, and customer balance filters |
| Android widget | Today’s summary, unpaid total, manual refresh, and app deep link |
| Printing | Bluetooth, USB OTG, and LAN ESC/POS printers; 58mm/80mm preview |
| Security | Biometric or device-PIN App Lock; configurable Entry Edit Lock |
| Personalization | Dark/light appearance, accent colors, fonts, and haptic feedback |

## Workflows

<details>
<summary><strong>2D &amp; 3D entries</strong></summary>

- Create a customer-linked entry with its date and calculation figures.
- Review the calculated result before saving.
- Search or filter entries, then copy, share, edit, or delete them.
- The 2D flow records Morning and Evening values, wins, commission, and advance.
- The 3D flow records Sale, Direct Win, Round Win, commission, and separate
  multipliers.

</details>

<details>
<summary><strong>Drafts</strong></summary>

Save unfinished 2D or 3D calculations as drafts. Drafts stay separate from
saved ledger entries until completed and saved normally.

</details>

<details>
<summary><strong>5-second Undo</strong></summary>

Undo an individual deletion for five seconds. Delete All also provides an
exact-snapshot batch Undo. Sync tombstones preserve deleted-entry history.

</details>

<details>
<summary><strong>Compound reports</strong></summary>

Choose a customer and date range to aggregate entries, sales, wins, advances,
commission, and net totals. Copy or share the formatted summary, and optionally
set a default start date in Calendar &amp; Schedule settings.

</details>

<details>
<summary><strong>Customer directory</strong></summary>

Maintain customer names, Telegram handles, phone numbers, and calculation
rates. Find a profile with search and browse the directory in pages.

</details>

<details>
<summary><strong>Payments, Recently Deleted &amp; dashboard</strong></summary>

Record customer payments with a method, date, and optional note. Balances are
calculated from saved entries minus active payments; historical entries are not
rewritten. The dashboard summarizes 2D/3D net totals, settlement rate, and top
balances, with quick filters for customer status and activity.

Deleted customers, entries, and payments appear in Recently Deleted. Restore is
available for 30 days after deletion. Older records remain visible until the
user explicitly confirms permanent deletion.

</details>

<details>
<summary><strong>Android home-screen widget</strong></summary>

The resizable Ledger Summary widget shows today's 2D/3D summary and the unpaid
total. Its refresh action opens the app to refresh its SQLite-backed summary;
the widget also links to creating a new entry. Native widget support requires
an APK release and is not added by a web-only OTA bundle.

</details>

<details>
<summary><strong>Settings, themes, fonts &amp; topbar</strong></summary>

The Settings hub includes category and sub-setting search, a customer/entry
overview, and separate pages for appearance, calendar, security, printing,
diagnostics, and support. Choose a light or dark theme, accent color, haptic
feedback, and Latin/Myanmar font pairings.

The topbar mark is the inline SVG from `src/assets/svg/icon.svg`.

</details>

<details>
<summary><strong>Interactive User Guide</strong></summary>

The in-app `UserGuideView` includes keyword search, quick-jump topic chips, and
accessible expandable sections with steps, tips, and warnings.

</details>

## Thermal &amp; LAN Printing

- Connect an Android printer over **Bluetooth**, **USB OTG**, or **LAN**.
- Set the LAN printer host/IP address and TCP port together in the **Connection**
  card.
- Use the **Reconnect**, **Disconnect**, and **Test Print** controls to manage
  and check the selected printer.
- Choose **58mm** or **80mm** paper and inspect the matching receipt preview
  before printing.
- Printer verification: **Xprinter XP-C2008**.

## Calculation Rules

### 2D

```text
Net Result =
((Morning + Evening) - Commission %)
- ((Morning Win + Evening Win) × gameX)
```

The result is rounded to the nearest `100`. Advance is applied separately in
the displayed total.

### 3D

```text
3D Net Result =
(Sale - 3D Commission %)
- ((Direct Win × DirectX) + (Round Win × RoundX))
```

The result is rounded to the nearest `100`.

| Indicator | Meaning |
| --- | --- |
| `u+` | Negative calculated result |
| `u-` | Positive calculated result |
| `u` | Zero |

## Backup, Edit Lock &amp; Security/Storage

### Backup and Restore

- Export and import JSON backups containing customer, 2D/3D entry, and payment
  data. Older backups without payment fields remain supported.
- Imports are structurally validated and their SHA-256 checksum is verified
  before the restore can be confirmed.
- App settings can be exported and imported separately.
- Google Drive backup and sync are optional and use the signed-in account’s
  private `appDataFolder`. Sync state and metadata are scoped to that account.
- Drive sync uses snapshot/revision checks and incremental deltas. Checksums
  help detect corruption; the app’s Drive sync layer does **not** encrypt
  snapshots or deltas.

### Entry and App Locks

- **Entry Edit Lock** lets newly created 2D and 3D entries remain editable at
  first, then locks editing after 7, 10 (default), 15, or 30 days. Choose Never
  to disable automatic edit locking.
- **Biometric App Lock** uses biometric authentication or the device PIN, with
  a configurable grace period when returning from the background.

### Storage

Android stores ledger data in native SQLite (`DB_VERSION` 6). In a browser,
the fallback storage is `localStorage`. OTA checks and bundle resets do not
change local ledger records or account-scoped Drive sync data.

## Install

1. Open [Ledger releases](https://github.com/CodeNoKami/ledger-app/releases).
2. Download the latest APK asset.
3. Open it on Android and allow installation from your browser or file manager.

## OTA Web-Bundle Hotfix vs. APK Release

An **APK release** is required for Android native-code changes. A **web-bundle
OTA** is for web-only hotfixes and is checked when you choose **Check for
Bug-Fix Update** in Settings → About; the app does not check for OTA updates at
startup.

Each OTA manifest includes `minNativeVersionCode`. The installed APK must meet
that minimum. If it does not, install the required APK release first, then
check again. The app verifies the bundle’s SHA-256 checksum before applying it.
A built-in bundle reset is available in Settings while an OTA bundle is active.

## Technology

- React 19 and Vite 8
- Capacitor 9 for the Android app
- `@capacitor-community/sqlite` with `DB_VERSION` 6
- Capacitor Biometric Auth, Filesystem, Haptics, and Preferences
- Google Sign-In and Google Drive `appDataFolder` sync
- `@capgo/capacitor-updater` for Android web-bundle updates
- CSS custom properties and component styles for dark/light themes, accents,
  motion, and safe-area layout; Tailwind CSS is not currently configured

## Stress Test Results

These measurements are environment-specific, not performance guarantees.
Browser results below measure the `localStorage` fallback, not Android SQLite.
The SQLite figures are from a separate in-memory benchmark, not the app’s
on-device database.

### Browser / `localStorage` fallback

| Entries | Browser reload | Stored JSON size |
| ---: | ---: | ---: |
| 1,000 | 788 ms | 0.37 MB |
| 5,000 | 658 ms | 1.85 MB |
| 10,000 | 641 ms | 3.71 MB |
| 20,000 | 692 ms | 7.45 MB |
| 50,000 | 1.085 s | 18.62 MB |
| 100,000 | 1.460 s | 37.27 MB |

- 150,000 entries failed with `QuotaExceededError` in this test environment.
- Creating a 100,000-entry backup (39.17 MB) took 549.5 ms; validating it took
  683 ms, and merging it took 1.164 s.
- Writing 100,000 customers (21.07 MB) took 242 ms.

### In-memory SQLite approximation

| Rows | Insert | Full query |
| ---: | ---: | ---: |
| 100,000 | 0.335 s | 0.350 s |
| 500,000 | 1.733 s | 2.079 s |
| 1,000,000 | 3.312 s | 4.763 s |

The browser test reached roughly 100,000 entries before localStorage quota was
the practical constraint. The in-memory SQLite results illustrate SQLite
throughput only; actual Android capacity and performance depend on the device.

## License

No separate license file is included in this repository. The project has been
described as intended for personal and private ledger management.
