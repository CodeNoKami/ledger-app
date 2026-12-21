<div align="center">

# Ledger

**A private, offline-first Android ledger for 2D and 3D settlement tracking**

Ledger combines fast calculation workflows, local SQLite storage, Google Drive
backup/sync, and an iOS-inspired interface designed for one-handed mobile use.

[![Platform](https://img.shields.io/badge/Platform-Android-3DDC84?style=flat-square&logo=android&logoColor=white)](#)
[![Storage](https://img.shields.io/badge/Storage-Native%20SQLite-0A84FF?style=flat-square)](#)
[![Google Drive](https://img.shields.io/badge/Sync-Google%20Drive-4285F4?style=flat-square&logo=googledrive&logoColor=white)](#)
[![Security](https://img.shields.io/badge/Security-Biometric%20%26%20PIN-30D158?style=flat-square)](#)

</div>

---

## What Ledger Does

Ledger replaces notebook and calculator workflows with a structured mobile
ledger for customer records, daily 2D entries, Lottery 3D entries, and compound
summaries.

- Record Morning, Evening, wins, commission, and advance values in the 2D ledger.
- Track 3D Sale, Direct Win, Round Win, commission, and separate multipliers.
- Calculate and round net balances automatically.
- Create customer profiles with Telegram and phone contact details.
- Filter entries by date or search by customer, Telegram handle, or phone.
- Generate customer-specific compound summaries across custom date ranges.
- Copy or share formatted 2D, 3D, and compound summaries.
- Browse customer and calculation lists with search and pagination.
- Protect records with biometric or device-PIN lock.
- Export and import ledger backups and app settings as JSON.
- Optionally push and pull ledger backups and settings through Google Drive.

---

## Current App Experience

### 2D and 3D Ledger

- Dedicated Daily and Lottery 3D workflows.
- Customer-linked entries with original date, edit timestamp, and soft-delete tombstones.
- Automatic `u+` / `u-` net-result formatting.
- Date filtering, search, 10-item pagination, copy, share, edit, and delete.
- Deletions can be undone for five seconds; sync tombstones preserve delete history.
- Delete All supports exact-snapshot batch Undo.

### Compound Reports

- Select a customer and custom start/end dates.
- Aggregate entries, sales, wins, advances, commission, and net totals.
- Copy or share a formatted weekly/customer summary.
- Set an optional default start date in Calendar & Schedule settings.

### Customer Directory

- Store customer names, Telegram handles, phone numbers, 2D gameX/commission,
  and 3D commission/multipliers.
- Customer records are used by both 2D and 3D forms.
- Search the directory and browse it 10 customers per page.

### Settings

- Full-page Settings hub with a live customer/2D/3D overview.
- Search by category or exact sub-setting.
- Search results open the full category page and highlight the matched setting.
- Appearance includes light/dark themes, seven accent colors, haptic feedback,
  and a scroll-wheel font picker with Latin/Myanmar Google Fonts pairings.
- Font presets include Inter (default), Plus Jakarta Sans, DM Sans, Roboto,
  JetBrains Mono, IBM Plex Mono, Nunito, and a second DM Sans pairing.
- Calendar & Schedule includes the default Compound start date and a holiday
  list with bulk entry and year filtering.
- Security & Backup includes biometric/device-PIN lock, a configurable lock
  grace period, local JSON backup/settings import and export, and Google Drive.
- About & Support includes APK checks, manual OTA bug-fix checks, and privacy
  information. Diagnostics includes Developer Mode and sanitized error logs.
- Data Management provides guarded Delete All actions with a five-second Undo.

### Security and Storage

- Android stores ledger data in native SQLite; the browser fallback uses
  `localStorage`.
- Biometric/device-PIN App Lock gates access to the app.
- Local JSON imports are schema-validated and checksummed with SHA-256.
- Google Drive is opt-in and uses the signed-in account's private
  `appDataFolder`. The Drive UI shows the connected Gmail address, and sync
  timestamps and metadata are isolated by account.
- Drive sync includes revision/manifest checks, incremental delta files,
  checksum verification, and conflict protection. Drive checksums detect
  corruption; Drive snapshots and deltas are not encrypted by the app's sync
  layer.
- Signing out or changing Google accounts clears the previous account's visible
  sync state. Drive snapshot, push, and pull actions are shown only while
  connected.
- OTA checks and bundle resets do not modify local ledger records or
  account-scoped Drive sync data.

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
| `u+` | Negative calculated result |
| `u-` | Positive calculated result |
| `u` | Zero |

---

## Technology

- React 19
- Vite 8
- Capacitor 9
- Android native app
- `@capacitor-community/sqlite`
- Google Sign-In plugin
- Google Drive `appDataFolder` API
- Local JSON backup and settings export
- `@capgo/capacitor-updater` for manual Android web-bundle updates
- Google Fonts for selectable Latin/Myanmar typeface pairings
- iOS-inspired CSS, controls, motion, and safe-area handling

---

## Stress Test Results

These are development measurements, not device-independent guarantees. Browser
tests use the `localStorage` fallback; the SQLite approximation below is a
separate in-memory benchmark.

### Browser/localStorage fallback

This test measures the web fallback path, not Android's native SQLite storage.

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
- Customer lists now render 10 rows per page; searching still checks the full
  in-memory customer list.

### Native SQLite-style approximation

This benchmark used plain in-memory SQLite, not the app's on-device database.
Treat it as an illustration of SQLite throughput rather than an app performance
or capacity guarantee.

| Rows | Insert | Full query |
| ---: | ---: | ---: |
| 100,000 | 0.335 s | 0.350 s |
| 500,000 | 1.733 s | 2.079 s |
| 1,000,000 | 3.312 s | 4.763 s |

### Practical Guidance

- **Comfortable everyday range:** tens of thousands of entries.
- **Browser fallback:** practical limit is roughly 100,000 entries in this test
  environment because localStorage quota is the constraint.
- **Android native SQLite:** actual capacity and performance depend on the
  device; the in-memory approximation above is not a native-device benchmark.
- **Customer directory:** uses search and 10-row pagination.
- **Google Drive:** full snapshots are used for initial/baseline sync, while
  incremental deltas are used for later changes.

---

## Install

1. Open the [Releases](https://github.com/CodeNoKami/ledger-app/releases) page.
2. Download the latest `app-x.x.x.apk`.
3. Open the APK on Android and allow installation from your browser/file manager.

---

## Manual OTA Bug-Fix Updates

The Android release workflow continues to publish a full APK and now also adds
`web-bundle.zip` and `ota-manifest.json` to that same GitHub Release. The app
checks for OTA updates only when **Check for Bug-Fix Update** is selected in
Settings → About; it does not fetch updates during startup. The updater verifies
the bundle SHA-256 before queuing it for the next app restart/background.

For a web-only hotfix, run the **Publish Android OTA Bundle** workflow manually:

1. Select the current latest APK release tag as `target_tag`.
2. Choose a new semantic version greater than the installed app/bundle version,
   such as `2.2.2-hotfix.1` for an app at `2.2.1`.
3. Set `min_native_version_code` to the oldest compatible Android build.
4. Enter a short update note.

The workflow replaces only `web-bundle.zip` and `ota-manifest.json` on that
existing release, preserving its APK assets and keeping it as the latest
release. Builds below the manifest's minimum native version are directed to the
APK Releases page instead. A built-in bundle reset is available in Settings
while an OTA bundle is active. OTA checks and resets do not modify local ledger
records or Google Drive sync data.

Both workflows require the `VITE_GOOGLE_DRIVE_CLIENT_ID` repository variable.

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
