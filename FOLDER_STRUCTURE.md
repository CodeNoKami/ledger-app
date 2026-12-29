# Folder Structure

```text
ledger-app/
├── .github/
│   └── workflows/
│       ├── android-release.yml
│       └── publish-ota.yml
├── android/
│   ├── app/
│   │   ├── src/
│   │   │   ├── androidTest/
│   │   │   │   └── java/
│   │   │   │       └── com/
│   │   │   │           └── getcapacitor/
│   │   │   │               └── myapp/
│   │   │   │                   └── ExampleInstrumentedTest.java
│   │   │   ├── main/
│   │   │   │   ├── java/
│   │   │   │   │   └── com/
│   │   │   │   │       └── nyi/
│   │   │   │   │           └── ledger/
│   │   │   │   │               ├── MainActivity.java
│   │   │   │   │               └── ThermalPrinterPlugin.java
│   │   │   │   ├── res/
│   │   │   │   │   ├── drawable/
│   │   │   │   │   │   ├── ic_launcher_background.xml
│   │   │   │   │   │   └── splash.png
│   │   │   │   │   ├── drawable-land-hdpi/
│   │   │   │   │   │   └── splash.png
│   │   │   │   │   ├── drawable-land-mdpi/
│   │   │   │   │   │   └── splash.png
│   │   │   │   │   ├── drawable-land-xhdpi/
│   │   │   │   │   │   └── splash.png
│   │   │   │   │   ├── drawable-land-xxhdpi/
│   │   │   │   │   │   └── splash.png
│   │   │   │   │   ├── drawable-land-xxxhdpi/
│   │   │   │   │   │   └── splash.png
│   │   │   │   │   ├── drawable-port-hdpi/
│   │   │   │   │   │   └── splash.png
│   │   │   │   │   ├── drawable-port-mdpi/
│   │   │   │   │   │   └── splash.png
│   │   │   │   │   ├── drawable-port-xhdpi/
│   │   │   │   │   │   └── splash.png
│   │   │   │   │   ├── drawable-port-xxhdpi/
│   │   │   │   │   │   └── splash.png
│   │   │   │   │   ├── drawable-port-xxxhdpi/
│   │   │   │   │   │   └── splash.png
│   │   │   │   │   ├── drawable-v24/
│   │   │   │   │   │   └── ic_launcher_foreground.xml
│   │   │   │   │   ├── layout/
│   │   │   │   │   │   └── activity_main.xml
│   │   │   │   │   ├── mipmap-anydpi-v26/
│   │   │   │   │   │   ├── ic_launcher_round.xml
│   │   │   │   │   │   └── ic_launcher.xml
│   │   │   │   │   ├── mipmap-hdpi/
│   │   │   │   │   │   ├── ic_launcher_foreground.webp
│   │   │   │   │   │   ├── ic_launcher_round.webp
│   │   │   │   │   │   └── ic_launcher.webp
│   │   │   │   │   ├── mipmap-mdpi/
│   │   │   │   │   │   ├── ic_launcher_foreground.webp
│   │   │   │   │   │   ├── ic_launcher_round.webp
│   │   │   │   │   │   └── ic_launcher.webp
│   │   │   │   │   ├── mipmap-xhdpi/
│   │   │   │   │   │   ├── ic_launcher_foreground.webp
│   │   │   │   │   │   ├── ic_launcher_round.webp
│   │   │   │   │   │   └── ic_launcher.webp
│   │   │   │   │   ├── mipmap-xxhdpi/
│   │   │   │   │   │   ├── ic_launcher_foreground.webp
│   │   │   │   │   │   ├── ic_launcher_round.webp
│   │   │   │   │   │   └── ic_launcher.webp
│   │   │   │   │   ├── mipmap-xxxhdpi/
│   │   │   │   │   │   ├── ic_launcher_foreground.webp
│   │   │   │   │   │   ├── ic_launcher_round.webp
│   │   │   │   │   │   └── ic_launcher.webp
│   │   │   │   │   ├── values/
│   │   │   │   │   │   ├── ic_launcher_background.xml
│   │   │   │   │   │   ├── strings.xml
│   │   │   │   │   │   └── styles.xml
│   │   │   │   │   └── xml/
│   │   │   │   │       └── file_paths.xml
│   │   │   │   ├── AndroidManifest.xml
│   │   │   │   └── ic_launcher-playstore.png
│   │   │   └── test/
│   │   │       └── java/
│   │   │           └── com/
│   │   │               └── getcapacitor/
│   │   │                   └── myapp/
│   │   │                       └── ExampleUnitTest.java
│   │   ├── .gitignore
│   │   ├── build.gradle
│   │   ├── capacitor.build.gradle
│   │   └── proguard-rules.pro
│   ├── gradle/
│   │   └── wrapper/
│   │       ├── gradle-wrapper.jar
│   │       └── gradle-wrapper.properties
│   ├── .gitignore
│   ├── build.gradle
│   ├── capacitor.settings.gradle
│   ├── gradle.properties
│   ├── gradlew
│   ├── gradlew.bat
│   ├── settings.gradle
│   └── variables.gradle
├── src/
│   ├── assets/
│   │   ├── fonts/
│   │   │   ├── monaspace-neon/
│   │   │   │   ├── MonaspaceNeon-Bold.otf
│   │   │   │   ├── MonaspaceNeon-ExtraBold.otf
│   │   │   │   ├── MonaspaceNeon-Medium.otf
│   │   │   │   ├── MonaspaceNeon-Regular.otf
│   │   │   │   └── MonaspaceNeon-SemiBold.otf
│   │   │   └── nunito/
│   │   │       ├── Nunito-Bold.ttf
│   │   │       ├── Nunito-ExtraBold.ttf
│   │   │       ├── Nunito-Medium.ttf
│   │   │       ├── Nunito-Regular.ttf
│   │   │       └── Nunito-SemiBold.ttf
│   │   └── svg/
│   │       └── icon.svg
│   ├── components/
│   │   ├── calc-form/
│   │   │   ├── CustomerRateSection.jsx
│   │   │   ├── FiguresInputSection.jsx
│   │   │   └── ResultPreviewSection.jsx
│   │   ├── calc3d-form/
│   │   │   ├── Customer3dRateSection.jsx
│   │   │   ├── Figures3dInputSection.jsx
│   │   │   └── Result3dPreviewSection.jsx
│   │   ├── common/
│   │   │   └── UpdatePromptModal.jsx
│   │   ├── customers/
│   │   │   ├── CustomerFormSection.jsx
│   │   │   ├── CustomerListSection.jsx
│   │   │   └── CustomerRow.jsx
│   │   ├── icon/
│   │   │   ├── Icon2D.jsx
│   │   │   ├── Icon3D.jsx
│   │   │   └── LedgerLogo.jsx
│   │   ├── settings/
│   │   │   ├── AboutPrivacySection.jsx
│   │   │   ├── AppearanceSection.jsx
│   │   │   ├── AppVersionSection.jsx
│   │   │   ├── BackupSecuritySection.jsx
│   │   │   ├── CompoundScheduleSection.jsx
│   │   │   ├── DangerZoneSection.jsx
│   │   │   ├── DiagnosticsSection.jsx
│   │   │   ├── Disclaimer.jsx
│   │   │   ├── EntryEditLockSection.jsx
│   │   │   ├── ExportOptionsModal.jsx
│   │   │   ├── HardConfirmModal.jsx
│   │   │   ├── HolidaySection.jsx
│   │   │   ├── PrinterSettingsPage.jsx
│   │   │   └── ThermalPrinterSection.jsx
│   │   ├── BiometricLockOverlay.jsx
│   │   ├── Card.jsx
│   │   ├── Card3D.jsx
│   │   ├── Compound.jsx
│   │   ├── CustomDatePicker.jsx
│   │   ├── CustomSelect.jsx
│   │   ├── Daily.jsx
│   │   ├── DraftList.jsx
│   │   ├── EditCalcRoute.jsx
│   │   ├── Ledger3D.jsx
│   │   ├── LgSegmentedSlider.jsx
│   │   ├── LgSwitch.jsx
│   │   ├── ListLoadingSkeleton.jsx
│   │   ├── LoadingIndicator.jsx
│   │   ├── Modal.jsx
│   │   ├── OtaReadinessSignal.jsx
│   │   ├── PaginationBar.jsx
│   │   ├── Toast.jsx
│   │   ├── Topbar.jsx
│   │   └── YearlySummaryBottomLink.jsx
│   ├── db/
│   │   └── ledgerDb.js
│   ├── i18n/
│   │   ├── en.js
│   │   ├── index.js
│   │   ├── jp.js
│   │   └── mm.js
│   ├── services/
│   │   ├── httpClient.js
│   │   └── otaUpdate.js
│   ├── styles/
│   │   ├── layout-primitives.css
│   │   ├── materials.css
│   │   ├── theme.css
│   │   └── yearly-summary.css
│   ├── utils/
│   │   ├── appUpdate.js
│   │   ├── backupLedger.js
│   │   ├── biometricLock.js
│   │   ├── developerDiagnostics.js
│   │   ├── entryEditLock.js
│   │   ├── fontPresets.js
│   │   ├── googleAuthDrive.js
│   │   ├── googleDriveSync.js
│   │   ├── haptics.js
│   │   ├── holidayDates.js
│   │   ├── ledger3dCalc.js
│   │   ├── ledgerCalc.js
│   │   ├── legacyStorage.js
│   │   ├── nativeThermalPrinter.js
│   │   ├── overlayStack.js
│   │   ├── pagination.js
│   │   ├── printerSettings.js
│   │   ├── settingsBackup.js
│   │   ├── shareLedger.js
│   │   ├── sortCustomers.js
│   │   ├── startWeekMarker.js
│   │   ├── statusBar.js
│   │   ├── thermalReceipt.js
│   │   └── useDebouncedValue.js
│   ├── views/
│   │   ├── Calc3dFormView.jsx
│   │   ├── CalcFormView.jsx
│   │   ├── CustomersView.jsx
│   │   ├── HomeView.jsx
│   │   ├── SettingsView.jsx
│   │   ├── UserGuideView.jsx
│   │   └── YearlySummaryView.jsx
│   ├── App.jsx
│   ├── custom-controls.css
│   ├── index.css
│   └── main.jsx
├── .env
├── .gitignore
├── capacitor.config.json
├── eslint.config.js
├── index.html
├── package-lock.json
├── package.json
├── README.md
└── vite.config.js
```
