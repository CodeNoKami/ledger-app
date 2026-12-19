<div align="center">

# Ledger

**A private, offline-first Android ledger for 2D and 3D settlement tracking**

Ledger combines fast calculation workflows, local SQLite storage, Google Drive
backup/sync, and an iOS-inspired interface designed for one-handed mobile use.

[![Platform](https://img.shields.io/badge/Platform-Android-3DDC84?style=flat-square&logo=android&logoColor=white)](#)
[![Storage](https://img.shields.io/badge/Storage-Encrypted%20SQLite-0A84FF?style=flat-square)](#)
[![Google Drive](https://img.shields.io/badge/Sync-Google%20Drive-4285F4?style=flat-square&logo=googledrive&logoColor=white)](#)
[![Security](https://img.shields.io/badge/Security-Biometric%20%26%20PIN-30D158?style=flat-square)](#)

</div>

---

## What Ledger Does

Ledger replaces notebook and calculator workflows with a structured mobile
ledger for customer records, 2D entries, 3D entries, and compound summaries.

- Record Morning, Evening, wins, commission, and advance values for 2D entries.
- Manage independent 3D Sale, Direct Win, Round Win, commission, and multiplier values.
- Calculate and round net balances automatically.
- Create customer profiles with Telegram and phone contact details.
- Generate compound summaries across custom date ranges.
- Copy or share formatted 2D, 3D, and compound summaries.
- Search and filter entries, then browse large histories with pagination.
- Protect records with biometric or device-PIN lock.
- Export/import JSON backups and settings.
- Push/pull encrypted app-data backups through Google Drive.

---

## Current App Experience

### 2D and 3D Ledger

- Dedicated Daily and Lottery 3D workflows.
- Customer-linked entries with original date, edit timestamp, and soft-delete tombstones.
- Automatic `u+` / `u-` net-result formatting.
- Search, date filtering, pagination, copy, share, edit, delete, and 5-second Undo.
- Delete All supports exact-snapshot batch Undo.

### Compound Reports

- Select a customer and custom start/end dates.
- Aggregate sales, wins, advances, commission, and net totals.
- Copy or share a formatted weekly/customer summary.

### Customer Directory

- Store customer names, Telegram handles, phone numbers, 2D gameX/commission,
  and 3D commission/multipliers.
- Customer records are used by both 2D and 3D forms.

### Settings

- Full-page Settings hub with a live customer/2D/3D overview.
- Search by category or exact sub-setting.
- Search results open the full category page and highlight the matched setting.
- Appearance, calendar, security, backup, about, and data-management pages.
- Theme, accent color, haptic feedback, start-week marker, holidays,
  biometric lock, lock grace period, JSON backup, and Google Drive controls.

### Security and Storage

- Android uses native encrypted SQLite through SQLCipher.
- Web fallback uses browser localStorage.
- Sensitive records remain in app-private storage.
- Manual JSON backups use schema validation and SHA-256 checksums.
- Google Drive sync uses the private `appDataFolder`.
- Drive sync includes revision/manifest checks, incremental delta files,
  checksum verification, and conflict protection.

---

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
| `u+` | Positive net balance |
| `u-` | Negative net balance |

---

## Technology

- React 19
- Vite 8
- Capacitor 9
- Android native app
- `@capacitor-community/sqlite` with SQLCipher encryption
- Google Sign-In plugin
- Google Drive `appDataFolder` API
- Local JSON backup and settings export
- iOS-inspired CSS, controls, motion, and safe-area handling

---

## Stress Test Results

The following results were collected on the current development build.

### Browser/localStorage fallback

This test measures the web fallback path, not the encrypted Android SQLite path.

| Entries | Browser reload | Stored JSON size |
| ---: | ---: | ---: |
| 1,000 | 788 ms | 0.37 MB |
| 5,000 | 658 ms | 1.85 MB |
| 10,000 | 641 ms | 3.71 MB |
| 20,000 | 692 ms | 7.45 MB |
| 50,000 | 1.085 s | 18.62 MB |
| 100,000 | 1.460 s | 37.27 MB |

- 150,000 entries failed with `QuotaExceededError`.
- 100,000 entries created a 39.17 MB backup JSON in 549.5 ms.
- Validating that 100,000-entry backup took 683 ms.
- Merging 100,000 entries took 1.164 s.
- 100,000 customers wrote 21.07 MB in 242 ms.
- A 50,000-customer table render timed out after 60 seconds; the customer table
  currently renders every customer and should be paginated for very large directories.

### Native SQLite-style approximation

This benchmark used plain in-memory SQLite, not the app's SQLCipher-encrypted
Android database. SQLCipher will add encryption overhead.

| Rows | Insert | Full query |
| ---: | ---: | ---: |
| 100,000 | 0.335 s | 0.350 s |
| 500,000 | 1.733 s | 2.079 s |
| 1,000,000 | 3.312 s | 4.763 s |

### Practical Guidance

- **Android native storage:** designed for hundreds of thousands of ledger rows.
- **Comfortable everyday range:** tens of thousands of entries.
- **Browser fallback:** practical limit is roughly 100,000 entries in this test
  environment because localStorage quota is the constraint.
- **Customer directory:** should remain below roughly 10,000 rows until customer
  table pagination is added.
- **Google Drive:** full snapshots are used for initial/baseline sync, while
  incremental deltas are used for later changes.

---

## Install

1. Open the [Releases](https://github.com/CodeNoKami/ledger-app/releases) page.
2. Download the latest `app-x.x.x.apk`.
3. Open the APK on Android and allow installation from your browser/file manager.

---

## Development

```powershell
npm ci
npm run dev
npm run build
npx cap sync android
```

Android debug build:

```powershell
Set-Location android
.\gradlew.bat assembleDebug
```

---

## License

Intended for personal and private ledger management.
