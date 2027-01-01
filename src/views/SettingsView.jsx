import { useEffect, useRef, useState } from "react";
import {
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import {
  CalendarDays,
  ChevronRight,
  Bug,
  Info,
  Palette,
  Printer,
  Search,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import AppearanceSection from "../components/settings/AppearanceSection";
import CompoundScheduleSection from "../components/settings/CompoundScheduleSection";
import HolidaySection from "../components/settings/HolidaySection";
import BackupSecuritySection from "../components/settings/BackupSecuritySection";
import AboutPrivacySection from "../components/settings/AboutPrivacySection";
import DangerZoneSection from "../components/settings/DangerZoneSection";
import HardConfirmModal from "../components/settings/HardConfirmModal";
import AppVersionSection from "../components/settings/AppVersionSection";
import DiagnosticsSection from "../components/settings/DiagnosticsSection";
import Disclaimer from "../components/settings/Disclaimer";
import EntryEditLockSection from "../components/settings/EntryEditLockSection";
import PrinterSettingsPage from "../components/settings/PrinterSettingsPage";
import {
  getDriveAccessToken,
  signInGoogleDrive,
  clearDriveAccessToken,
} from "../utils/googleAuthDrive";
import {
  DEVELOPER_MODE_CHANGED_EVENT,
  DEV_OPS_UNLOCKED_CHANGED_EVENT,
  getDevOpsUnlocked,
  initializeDevOpsUnlocked,
} from "../utils/developerDiagnostics";
import { useI18n } from "../i18n";
import { getSafeInternalRoute } from "../utils/navigation";
import en from "../i18n/en";
import mm from "../i18n/mm";

const CATEGORY_TITLE_KEYS = {
  appearance: "settings.category.appearance",
  calendar: "settings.category.calendar",
  security: "settings.category.security",
  printer: "settings.category.printer",
  about: "settings.category.about",
  diagnostics: "settings.category.diagnostics",
  danger: "settings.category.data",
};

const CATEGORY_DESCRIPTION_KEYS = {
  appearance: "settings.category.appearanceDescription",
  calendar: "settings.category.calendarDescription",
  security: "settings.category.securityDescription",
  printer: "settings.category.printerDescription",
  about: "settings.category.aboutDescription",
  diagnostics: "settings.category.diagnosticsDescription",
  danger: "settings.category.dataDescription",
};

const setting = (title, titleKey, searchKeys = [], keywords = "", highlight) => ({
  title,
  titleKey,
  searchKeys,
  keywords,
  highlight,
});

function getLocalizedSearchText(t, keys = [], keywords = "") {
  const translatedValues = keys.flatMap((key) => [t(key), en[key], mm[key]]);
  return [...translatedValues, keywords].filter(Boolean).join(" ").toLowerCase();
}

const DANGER_CONFIGS = {
  entries: {
    modalKey: "entries-modal",
    titleKey: "settings.danger.entriesTitle",
    descriptionKey: "settings.danger.entriesDescription",
    handlerKey: "onDeleteAllCalculations",
  },
  customers: {
    modalKey: "customers-modal",
    titleKey: "settings.danger.customersTitle",
    descriptionKey: "settings.danger.customersDescription",
    handlerKey: "onDeleteAllCustomers",
  },
};

export default function SettingsView({
  theme,
  accent,
  font,
  printerSettings,
  onUpdatePrinterSettings,
  startWeekMarker,
  onChangeStartWeekMarker,
  holidayDates,
  onChangeHolidayDates,
  customersCount,
  entriesCount,
  entries3dCount = 0,
  onToggleTheme,
  onSelectAccent,
  onSelectFont,
  entryEditLockDuration,
  onChangeEntryEditLockDuration,
  onDeleteAllCalculations,
  onDeleteAllCustomers,
  onRestoreComplete,
  onToast,
  isScrolled,
}) {
  const { t } = useI18n();
  const [dangerModal, setDangerModal] = useState(null); // "entries" | "customers" | null
  const [settingsSearch, setSettingsSearch] = useState("");
  const [devOpsUnlocked, setDevOpsUnlocked] = useState(getDevOpsUnlocked);
  const [devOpsReady, setDevOpsReady] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { category: categoryParam } = useParams();
  const [searchParams] = useSearchParams();
  const highlightSetting = searchParams.get("highlight") || "";
  const highlightTimeoutRef = useRef(null);
  const highlightedTargetRef = useRef(null);

  useEffect(() => {
    const refreshDevOps = () => setDevOpsUnlocked(getDevOpsUnlocked());
    window.addEventListener(
      DEV_OPS_UNLOCKED_CHANGED_EVENT,
      refreshDevOps,
    );
    window.addEventListener(DEVELOPER_MODE_CHANGED_EVENT, refreshDevOps);
    initializeDevOpsUnlocked().then((unlocked) => {
      setDevOpsUnlocked(unlocked);
      setDevOpsReady(true);
    });
    return () => {
      window.removeEventListener(
        DEV_OPS_UNLOCKED_CHANGED_EVENT,
        refreshDevOps,
      );
      window.removeEventListener(DEVELOPER_MODE_CHANGED_EVENT, refreshDevOps);
    };
  }, []);

  const activeDangerConfig = dangerModal ? DANGER_CONFIGS[dangerModal] : null;
  const handlers = {
    onDeleteAllCalculations,
    onDeleteAllCustomers,
  };

  const categories = [
    {
      key: "appearance",
      titleKey: "settings.category.appearance",
      descriptionKey: "settings.category.appearanceDescription",
      icon: Palette,
      color: "var(--lg-pink)",
      keywords: "theme appearance feedback အသွင်အပြင်",
      settings: [
        setting(
          "Language",
          "appearance.language",
          ["appearance.language", "appearance.language.english", "appearance.language.myanmar"],
          "language selector language choice English Myanmar ဘာသာစကား အင်္ဂလိပ် မြန်မာ",
          "Language",
        ),
        setting(
          "Dark Mode",
          "settings.setting.darkMode",
          ["appearance.darkMode", "appearance.darkActive", "appearance.lightActive", "appearance.toggleTheme"],
          "theme dark light mode အမှောင် အလင်း",
          "Dark Mode",
        ),
        setting(
          "Accent Color",
          "settings.setting.accentColor",
          [
            "appearance.accentColor",
            "appearance.accentDescription",
            "appearance.color.blue",
            "appearance.color.green",
            "appearance.color.orange",
            "appearance.color.purple",
            "appearance.color.pink",
            "appearance.color.indigo",
            "appearance.color.fuchsia",
            "appearance.color.black",
            "appearance.color.white",
          ],
          "color tint theme blue green orange purple pink indigo fuchsia black white အရောင်",
          "Accent Color",
        ),
        setting(
          "Font",
          "settings.setting.font",
          ["appearance.font", "appearance.fontDescription"],
          "typeface typography nunito dm sans inter jakarta noto sans myanmar padauk roboto jetbrains mono ibm plex serif ဖောင့်",
          "Font",
        ),
        setting(
          "Haptic Feedback",
          "settings.setting.haptic",
          ["appearance.haptic", "appearance.hapticDescription", "appearance.hapticEnabled", "appearance.hapticDisabled"],
          "vibration haptic feedback တုန်ခါမှု",
          "Haptic Feedback",
        ),
      ],
    },
    {
      key: "calendar",
      titleKey: "settings.category.calendar",
      descriptionKey: "settings.category.calendarDescription",
      icon: CalendarDays,
      color: "var(--lg-orange)",
      keywords: "week holiday dates schedule calendar အပတ် ပိတ်ရက် ပြက္ခဒိန်",
      settings: [
        setting(
          "Start Week Marker",
          "settings.setting.startWeek",
          ["calendar.startWeek", "calendar.startWeekDefault", "calendar.startWeekSet", "calendar.startWeekDate", "calendar.pickStartWeek", "calendar.clearStartWeek"],
          "compound week start date clear reset အပတ်စတင်ရက်",
          "Start Week Marker",
        ),
        setting(
          "Add Holiday Date",
          "settings.setting.addHoliday",
          ["holiday.addDate", "holiday.markedDatePicker", "holiday.pickDate", "holiday.pick"],
          "calendar holiday date picker ပိတ်ရက် ရက်စွဲ",
          "Add Holiday Date",
        ),
        setting(
          "Quick List",
          "settings.setting.quickList",
          ["holiday.quickList", "holiday.quickListDescription", "holiday.listLabel", "holiday.formatHint"],
          "bulk dates list dd/mm/yyyy အမြန်စာရင်း ရက်စွဲ",
          "Quick List",
        ),
        setting(
          "Add Holiday List",
          "holiday.addList",
          ["holiday.addList", "holiday.addedMany", "holiday.addedManySkipped"],
          "bulk add submit ထည့်ရန်",
          "Quick List",
        ),
        setting(
          "Clear All Holidays",
          "holiday.clearAll",
          ["holiday.clearAll", "holiday.clearTitle", "holiday.clearDescription", "holiday.clearWarning"],
          "remove delete holidays ပိတ်ရက်အားလုံး ရှင်းရန်",
          "Quick List",
        ),
        setting(
          "Saved Holidays",
          "settings.setting.savedHolidays",
          ["holiday.saved", "holiday.expand", "holiday.collapse", "holiday.all", "holiday.none", "holiday.remove"],
          "holiday list remove filter year ပိတ်ရက်စာရင်း",
          "Saved Holidays",
        ),
      ],
    },
    {
      key: "security",
      titleKey: "settings.category.security",
      descriptionKey: "settings.category.securityDescription",
      icon: ShieldCheck,
      color: "var(--lg-green)",
      keywords: "security backup biometric lock json google drive sync လုံခြုံရေး အရန်သိမ်း",
      settings: [
        setting("Biometric App Lock", "settings.setting.biometric", ["security.biometric", "security.biometricDescription"], "fingerprint face pin security ဇီဝ လက်ဗွေ လော့ခ်", "Biometric App Lock"),
        setting(
          "Entry Edit Lock",
          "settings.setting.entryEditLock",
          ["security.entryEditLock", "security.entryEditDescription", "security.never", "security.days", "security.default"],
          "2d 3d edit lock duration prevent changes never days စာရင်းပြင် လော့ခ်",
          "Entry Edit Lock",
        ),
        setting(
          "Lock After Background",
          "settings.setting.backgroundLock",
          ["security.backgroundLock", "security.graceDescription", "security.gracePeriod", "security.grace.0", "security.grace.10000", "security.grace.30000", "security.grace.60000", "security.grace.300000"],
          "grace delay timeout immediate seconds minutes background biometric လော့ခ်ချိန်",
          "Lock After Background",
        ),
        setting("Export JSON Backup", "settings.setting.exportBackup", ["security.exportBackup", "security.exportBackupDescription", "security.export"], "download backup entries customers 2d 3d JSON ထုတ်ရန်", "Export JSON Backup"),
        setting("Import JSON Backup", "settings.setting.importBackup", ["security.importBackup", "security.importBackupDescription", "security.import"], "restore upload entries customers 2d 3d JSON ပြန်ယူရန်", "Import JSON Backup"),
        setting("Export Settings", "settings.setting.exportSettings", ["security.exportSettings", "security.exportSettingsDescription", "security.export"], "download preferences settings.json ထုတ်ရန်", "Export Settings"),
        setting("Import Settings", "settings.setting.importSettings", ["security.importSettings", "security.importSettingsDescription", "security.import"], "restore preferences settings.json ပြန်ယူရန်", "Import Settings"),
        setting(
          "Google Drive Account",
          "settings.setting.driveAccount",
          ["security.driveAccount", "security.driveConnected", "security.driveConnectedReady", "security.driveNotSignedIn", "security.signIn", "security.signOut"],
          "sign in sign out account cloud google drive ချိတ်ဆက် အကောင့်",
          "Google Drive Account",
        ),
        setting("View Google Drive Snapshot", "security.driveSnapshot", ["security.driveSnapshot", "security.driveSnapshotDescription", "security.view"], "snapshot inspect backup view ကြည့်ရန်", "View Google Drive Snapshot"),
        setting("Push to Google Drive", "settings.setting.drivePush", ["security.drivePush", "security.drivePushDescription", "security.driveSyncTimes", "security.push"], "upload sync cloud backup settings တင်ရန်", "Push to Google Drive"),
        setting("Pull from Google Drive", "settings.setting.drivePull", ["security.drivePull", "security.drivePullDescription", "security.pull"], "download merge sync cloud backup ဆွဲရန်", "Pull from Google Drive"),
      ],
    },
    {
      key: "printer",
      titleKey: "settings.category.printer",
      descriptionKey: "settings.category.printerDescription",
      icon: Printer,
      color: "var(--lg-blue)",
      keywords: "receipt printer thermal 58mm 80mm bluetooth usb otg lan esc/pos ဘောင်ချာ ပရင်တာ",
      settings: [
        setting("Receipt Printer", "printer.receiptPrinter", ["printer.receiptPrinting", "printer.receiptPrinter", "printer.receiptPrinterDescription", "printer.enableThermal"], "thermal receipt printing enable disable ဘောင်ချာ ပုံနှိပ်", "Receipt Printer"),
        setting("Printer Connection", "printer.connection", ["printer.connection", "printer.connectionLabel", "printer.chooseBluetooth", "printer.chooseUsb", "printer.discoveryAndroidOnly", "printer.bluetoothPrinters", "printer.usbPrinters"], "Bluetooth USB OTG LAN connection transport ESC/POS ချိတ်ဆက်မှု", "Printer Connection"),
        setting("Printer Host / IP Address", "printer.hostLabel", ["printer.hostLabel"], "LAN host ip address network 192.168.1.100", "Printer Connection"),
        setting("Printer TCP Port", "printer.tcpPort", ["printer.tcpPort"], "LAN network port TCP", "Printer Connection"),
        setting("Connect LAN Printer", "printer.connectLan", ["printer.connectLan", "printer.lanAndroidOnly"], "LAN connect socket network ချိတ်ရန်", "Printer Connection"),
        setting("Choose Bluetooth Printer", "printer.chooseBluetooth", ["printer.chooseBluetooth", "printer.bluetoothPrinters", "printer.chooseEscPos"], "Bluetooth paired discover printer ESC/POS", "Printer Connection"),
        setting("Choose USB OTG Printer", "printer.chooseUsb", ["printer.chooseUsb", "printer.usbPrinters", "printer.usbAdapterHint"], "USB OTG adapter discover printer", "Printer Connection"),
        setting("Paper Size", "printer.paperSize", ["printer.paperSize", "printer.paperSizeDescription", "printer.paperSizeLabel"], "58mm 80mm receipt width slip paper စက္ကူ", "Paper Size"),
        setting("Print Footer Note", "printer.footerNote", ["printer.footerNote", "printer.footerPlaceholder", "printer.footerDescription"], "receipt footer note bottom text မှတ်ချက်", "Print Footer Note"),
        setting("Connected Printer", "printer.connectedPrinter", ["printer.connectedPrinter", "printer.savedPrinter", "printer.lastPrinter", "printer.noPrinter", "printer.connected", "printer.notConnected"], "status printer name Bluetooth USB LAN connection", "Connected Printer"),
        setting("Reconnect Printer", "printer.reconnect", ["printer.reconnect", "printer.choosePairedFirst", "printer.chooseUsbFirst", "printer.enterLanAddress"], "reconnect connect again ပြန်ချိတ်", "Connected Printer"),
        setting("Disconnect Printer", "printer.disconnect", ["printer.disconnect", "printer.disconnectedToast"], "disconnect ဖြုတ်ရန်", "Connected Printer"),
        setting("Test Print", "printer.testPrint", ["printer.testPrint", "printer.testSent"], "test receipt print စမ်းသပ်ရိုက်", "Connected Printer"),
        setting("Receipt Preview", "printer.receiptPreview", ["printer.slipPreview", "printer.receiptPreview", "printer.expandPreview", "printer.collapsePreview", "printer.paper"], "slip preview paper ဘောင်ချာ preview", "Receipt Preview"),
      ],
    },
    {
      key: "about",
      titleKey: "settings.category.about",
      descriptionKey: "settings.category.aboutDescription",
      icon: Info,
      color: "var(--lg-blue)",
      keywords: "privacy update version support about ကိုယ်ရေးလုံခြုံမှု",
      settings: [
        setting("Application", "settings.setting.application", ["ota.about", "ota.application", "ota.ledgerBuild"], "app ledger technology အက်ပ်", "Application"),
        setting("User Guide", "settings.setting.userGuide", ["settings.setting.userGuide"], "help instructions usage manual လမ်းညွှန်", "User Guide"),
        setting("Check for Updates", "settings.setting.checkUpdates", ["ota.checkForUpdates", "ota.checkingUpdates", "ota.currentBundle", "ota.update"], "github release update web bundle OTA", "Check for Updates"),
        setting("Check for Bug-Fix Update", "settings.setting.checkOta", ["ota.checkBugFix", "ota.checkingBugFix", "ota.unsupported", "ota.noneAvailable"], "OTA hotfix bug fix web bundle update", "Check for Bug-Fix Update"),
        setting("Update Web Bundle", "ota.update", ["ota.currentBundle", "ota.update", "ota.updateAvailable", "ota.localDataUnaffected"], "OTA apply download web bundle update", "Current Web Bundle"),
        setting("Reset to Built-in Bundle", "ota.resetToBuiltIn", ["ota.resetToBuiltIn", "ota.resetDescription", "ota.resetBundle"], "OTA built in bundle restore reset", "Current Web Bundle"),
        setting("Open APK Releases", "ota.apkReleases", ["ota.apkReleases", "ota.requiresNewerApk", "ota.apkInstructions"], "APK release download update", "Current Web Bundle"),
        setting("Saved Customers", "settings.setting.savedCustomers", ["settings.setting.savedCustomers"], "customer count customers ဖောက်သည်", "Saved Customers"),
        setting("Calculation Entries", "settings.setting.calculationEntries", ["settings.setting.calculationEntries"], "2d 3d entries calculations count စာရင်း", "Calculation Entries"),
        setting("Calculation Formula", "settings.setting.calculationFormula", ["settings.setting.calculationFormula"], "2d 3d formula gameX DirectX RoundX calculation တွက်ချက်နည်း", "Calculation Formula"),
        setting("Local Storage Only", "settings.setting.localStorage", ["settings.setting.localStorage", "ota.localStorageOnly", "ota.dataControl", "ota.editHistory"], "privacy data storage local device history ကိုယ်ရေးလုံခြုံမှု", "Local Storage Only"),
        setting("App Version & Build", "settings.setting.appVersion", ["appVersion.section", "appVersion.label"], "version build application version ဗားရှင်း", "App Version & Build"),
      ],
    },
    {
      key: "diagnostics",
      titleKey: "settings.category.diagnostics",
      descriptionKey: "settings.category.diagnosticsDescription",
      icon: Bug,
      color: "var(--lg-orange)",
      keywords: "developer dev ops eruda error log errors logs diagnostics copy စစ်ဆေးချက်",
      settings: [
        setting("Developer Mode", "settings.setting.developerMode", ["diagnostics.developerMode", "diagnostics.developerDescription"], "automatic error popup logs dev ops", "Developer Mode"),
        setting("Eruda Console", "settings.setting.erudaConsole", ["diagnostics.eruda", "diagnostics.erudaDescription"], "developer dev ops console", "Eruda Console"),
        setting("View / Copy Last Error", "settings.setting.lastError", ["diagnostics.lastError", "diagnostics.viewCopyLastError", "diagnostics.capturedAt", "diagnostics.none", "diagnostics.copyError"], "diagnostics share log error copy view", "View / Copy Last Error"),
        setting("Clear Error Log", "diagnostics.clear", ["diagnostics.clearLog", "diagnostics.errorCleared"], "clear delete diagnostic error history", "View / Copy Last Error"),
      ],
    },
    {
      key: "danger",
      titleKey: "settings.category.data",
      descriptionKey: "settings.category.dataDescription",
      icon: Trash2,
      color: "var(--lg-red)",
      danger: true,
      keywords: "delete remove clear entries customers",
      settings: [
        setting("Delete All Calculation Entries", "settings.setting.deleteEntries", ["settings.danger.entriesTitle", "settings.danger.entriesDescription", "settings.danger.deleteAll"], "remove clear 2d 3d entries calculations", "Delete All Calculation Entries"),
        setting("Delete All Customers", "settings.setting.deleteCustomers", ["settings.danger.customersTitle", "settings.danger.customersDescription", "settings.danger.deleteAll"], "remove clear customers profiles", "Delete All Customers"),
      ],
    },
  ];

  const hasDevOpsAccess = devOpsReady && devOpsUnlocked;
  const visibleCategories = hasDevOpsAccess
    ? categories
    : categories.filter((category) => category.key !== "diagnostics");
  const activeConfig =
    visibleCategories.find((category) => category.key === categoryParam) ||
    null;
  const normalizedSearch = settingsSearch.trim().toLowerCase();
  const searchResults = normalizedSearch
    ? visibleCategories.flatMap((category) => {
        const matchingSettings = category.settings.filter((item) =>
          getLocalizedSearchText(
            t,
            [item.titleKey, ...item.searchKeys],
            `${item.title} ${item.keywords}`,
          ).includes(normalizedSearch),
        );
        if (matchingSettings.length > 0) {
          return matchingSettings.map((setting) => ({ category, setting }));
        }
        const categoryText = getLocalizedSearchText(
          t,
          [
            category.titleKey,
            category.descriptionKey,
            CATEGORY_TITLE_KEYS[category.key],
            CATEGORY_DESCRIPTION_KEYS[category.key],
          ],
          category.keywords,
        );
        return categoryText.includes(normalizedSearch)
          ? [{ category, setting: null }]
          : [];
      })
    : visibleCategories.map((category) => ({ category, setting: null }));

  const renderCategoryContent = (categoryKey) => {
    if (categoryKey === "appearance") {
      return (
        <AppearanceSection
          theme={theme}
          accent={accent}
          font={font}
          onToggleTheme={onToggleTheme}
          onSelectAccent={onSelectAccent}
          onSelectFont={onSelectFont}
          onToast={onToast}
        />
      );
    }
    if (categoryKey === "calendar") {
      return (
        <>
          <CompoundScheduleSection
            startWeekMarker={startWeekMarker}
            onChangeStartWeekMarker={onChangeStartWeekMarker}
            onToast={onToast}
          />
          <HolidaySection
            holidayDates={holidayDates}
            onChangeHolidayDates={onChangeHolidayDates}
            onToast={onToast}
          />
        </>
      );
    }
    if (categoryKey === "security") {
      return (
        <>
          <EntryEditLockSection
            duration={entryEditLockDuration}
            onChangeDuration={onChangeEntryEditLockDuration}
          />
          <BackupSecuritySection
            customersCount={customersCount}
            entriesCount={entriesCount}
            entries3dCount={entries3dCount}
            getDriveAccessToken={getDriveAccessToken}
            signInGoogleDrive={signInGoogleDrive}
            clearDriveAccessToken={clearDriveAccessToken}
            onRestoreComplete={onRestoreComplete}
            onToast={onToast}
          />
        </>
      );
    }
    if (categoryKey === "printer") {
      return (
        <PrinterSettingsPage
          settings={printerSettings}
          onUpdateSettings={onUpdatePrinterSettings}
          onToast={onToast}
        />
      );
    }
    if (categoryKey === "about") {
      return (
        <>
          <AboutPrivacySection
            customersCount={customersCount}
            entriesCount={entriesCount}
            onToast={onToast}
            onOpenUserGuide={() =>
              navigate("/user-guide", {
                state: {
                  returnTo: `${location.pathname}${location.search}`,
                },
              })
            }
          />
          <AppVersionSection
            appName="Ledger"
            devOpsUnlocked={hasDevOpsAccess}
            onToast={onToast}
          />
          <Disclaimer />
        </>
      );
    }
    if (categoryKey === "diagnostics" && hasDevOpsAccess) {
      return <DiagnosticsSection onToast={onToast} />;
    }
    if (categoryKey === "danger") {
      return <DangerZoneSection onSelectDangerAction={setDangerModal} />;
    }
    return null;
  };

  useEffect(() => {
    if (categoryParam === "diagnostics" && devOpsReady && !devOpsUnlocked) {
      navigate("/settings", { replace: true });
    }
  }, [categoryParam, devOpsReady, devOpsUnlocked, navigate]);

  useEffect(() => {
    if (highlightTimeoutRef.current) {
      clearTimeout(highlightTimeoutRef.current);
      highlightTimeoutRef.current = null;
    }
    if (highlightedTargetRef.current) {
      highlightedTargetRef.current.classList.remove("settings-search-highlight");
      highlightedTargetRef.current = null;
    }
    if (!categoryParam || !highlightSetting) return undefined;
    const frame = requestAnimationFrame(() => {
      const target = document.querySelector(
        `[data-setting-title="${CSS.escape(highlightSetting)}"]`,
      ) || document.querySelector("[data-setting-highlight-fallback]");
      if (!target) return;
      target.scrollIntoView({ behavior: "smooth", block: "center" });
      void target.offsetWidth;
      target.classList.add("settings-search-highlight");
      highlightedTargetRef.current = target;
      highlightTimeoutRef.current = setTimeout(() => {
        target.classList.remove("settings-search-highlight");
        highlightedTargetRef.current = null;
        highlightTimeoutRef.current = null;
      }, 1800);
    });
    return () => {
      cancelAnimationFrame(frame);
      if (highlightTimeoutRef.current) {
        clearTimeout(highlightTimeoutRef.current);
        highlightTimeoutRef.current = null;
      }
      if (highlightedTargetRef.current) {
        highlightedTargetRef.current.classList.remove("settings-search-highlight");
        highlightedTargetRef.current = null;
      }
    };
  }, [categoryParam, highlightSetting]);

  if (categoryParam) {
    if (!activeConfig) {
      return (
        <section className="settings-not-found">
          <h1 className={`lg-large-title lg-navigation-title--large ${isScrolled ? "is-scrolled" : ""}`}>
            {t("settings.hub.notFound")}
          </h1>
          <p className="settings-not-found__description">
            {t("settings.hub.invalidCategory")}
          </p>
          <button
            type="button"
            className="lg-primary-cta"
            onClick={() => navigate("/settings")}
          >
            {t("settings.hub.back")}
          </button>
        </section>
      );
    }

    return (
      <>
        <header className="settings-category-page__header">
          <h1
            className={`lg-large-title lg-navigation-title--large ${isScrolled ? "is-scrolled" : ""}`}
            data-setting-highlight-fallback
          >
            {t(CATEGORY_TITLE_KEYS[activeConfig.key])}
          </h1>
          <p className="settings-category-page__subtitle">
            {t(CATEGORY_DESCRIPTION_KEYS[activeConfig.key])}
          </p>
        </header>
        <div
          className="settings-category-page__content"
          data-highlight-setting={highlightSetting}
        >
          {renderCategoryContent(activeConfig.key)}
        </div>
        <HardConfirmModal
          open={Boolean(activeDangerConfig)}
          modalKey={activeDangerConfig?.modalKey}
          title={activeDangerConfig ? t(activeDangerConfig.titleKey) : undefined}
          description={
            activeDangerConfig
              ? t(activeDangerConfig.descriptionKey)
              : undefined
          }
          confirmWord="DELETE"
          confirmLabel={t("settings.danger.deleteAll")}
          onClose={() => setDangerModal(null)}
          onConfirm={async () => {
            if (!activeDangerConfig) return;
            await handlers[activeDangerConfig.handlerKey]?.();
          }}
        />
      </>
    );
  }

  return (
    <>
      <h1 className={`lg-large-title lg-navigation-title--large ${isScrolled ? "is-scrolled" : ""}`}>
        {t("settings.hub.title")}
      </h1>

      <section
        className="settings-overview lg-inset-grouped"
        aria-labelledby="settings-overview-title"
      >
        <div className="settings-overview__header">
          <div>
            <h2 id="settings-overview-title" className="settings-overview__title">
              {t("settings.hub.overview")}
            </h2>
            <p className="settings-overview__subtitle">
              {t("settings.hub.overviewDescription")}
            </p>
          </div>
          <span className="settings-overview__status">{t("settings.hub.local")}</span>
        </div>
        <div className="settings-overview__metrics">
          <div className="settings-overview__metric">
            <strong>{customersCount}</strong>
            <span>{t("settings.hub.customers")}</span>
          </div>
          <div className="settings-overview__metric">
            <strong>{entriesCount}</strong>
            <span>{t("settings.hub.entries2d")}</span>
          </div>
          <div className="settings-overview__metric">
            <strong>{entries3dCount}</strong>
            <span>{t("settings.hub.entries3d")}</span>
          </div>
        </div>
      </section>

      <div className="lg-section-label">{t("settings.hub.categories")}</div>
      <label className="settings-search">
        <Search size={16} aria-hidden="true" />
        <input
          type="search"
          value={settingsSearch}
          onChange={(event) => setSettingsSearch(event.target.value)}
          placeholder={t("settings.hub.search")}
          aria-label={t("settings.hub.search")}
        />
      </label>
      <div className="settings-category-list lg-inset-grouped">
        {searchResults.map(({ category, setting }) => {
          const Icon = category.icon;
          return (
            <button
              key={`${category.key}-${setting?.title || "category"}`}
              type="button"
              className={`settings-category-row ${
                category.danger ? "settings-category-row--danger" : ""
              }`}
              onClick={() => {
                const targetRoute = getSafeInternalRoute(
                  `/settings/${category.key}${
                    setting?.highlight
                      ? `?highlight=${encodeURIComponent(setting.highlight)}`
                      : ""
                  }`,
                );
                if (targetRoute) navigate(targetRoute);
              }}
            >
              <span
                className="lg-icon"
                style={{ backgroundColor: category.color }}
              >
                <Icon size={17} />
              </span>
              <span className="settings-category-row__copy">
                <span className="settings-category-row__title">
                  {setting
                    ? t(setting.titleKey)
                    : t(CATEGORY_TITLE_KEYS[category.key])}
                </span>
                <span className="settings-category-row__description">
                  {setting
                    ? t(CATEGORY_TITLE_KEYS[category.key])
                    : t(CATEGORY_DESCRIPTION_KEYS[category.key])}
                </span>
              </span>
              <ChevronRight
                size={17}
                className="settings-category-row__chevron"
              />
            </button>
          );
        })}
      </div>

      {searchResults.length === 0 && (
        <div className="settings-search__empty">
          {t("settings.hub.noMatch", { query: settingsSearch.trim() })}
        </div>
      )}

      <HardConfirmModal
        open={Boolean(activeDangerConfig)}
        modalKey={activeDangerConfig?.modalKey}
        title={activeDangerConfig ? t(activeDangerConfig.titleKey) : undefined}
        description={
          activeDangerConfig
            ? t(activeDangerConfig.descriptionKey)
            : undefined
        }
        confirmWord="DELETE"
        confirmLabel={t("settings.danger.deleteAll")}
        onClose={() => setDangerModal(null)}
        onConfirm={async () => {
          if (!activeDangerConfig) return;
          await handlers[activeDangerConfig.handlerKey]?.();
        }}
      />
    </>
  );
}
