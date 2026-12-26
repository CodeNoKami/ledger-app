import { useEffect, useState } from "react";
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

const DANGER_CONFIGS = {
  entries: {
    modalKey: "entries-modal",
    title: "Delete All Calculation Entries?",
    description:
      "All calculation entries will be deleted. You can undo this action for 5 seconds.",
    toastMessage: "All calculation entries have been deleted.",
    handlerKey: "onDeleteAllCalculations",
  },
  customers: {
    modalKey: "customers-modal",
    title: "Delete All Customer?",
    description:
      "All customer records will be deleted. You can undo this action for 5 seconds.",
    toastMessage: "All customers have been deleted.",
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
  const [dangerModal, setDangerModal] = useState(null); // "entries" | "customers" | null
  const [settingsSearch, setSettingsSearch] = useState("");
  const [devOpsUnlocked, setDevOpsUnlocked] = useState(getDevOpsUnlocked);
  const [devOpsReady, setDevOpsReady] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { category: categoryParam } = useParams();
  const [searchParams] = useSearchParams();
  const highlightSetting = searchParams.get("highlight") || "";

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
      title: "Appearance & Feedback",
      description: "Theme, font, accent color, and haptic feedback",
      icon: Palette,
      color: "var(--ios-pink)",
      keywords:
        "theme dark light font nunito dm sans inter jakarta noto sans myanmar padauk roboto jetbrains mono plex serif haptic",
      settings: [
        { title: "Dark Mode", keywords: "theme dark light" },
        { title: "Accent Color", keywords: "color tint theme" },
        {
          title: "Font",
          keywords:
            "typeface typography nunito dm sans inter jakarta noto sans myanmar padauk roboto jetbrains mono ibm plex serif",
        },
        { title: "Haptic Feedback", keywords: "vibration haptic" },
      ],
    },
    {
      key: "calendar",
      title: "Calendar & Schedule",
      description: "Start week marker and holiday dates",
      icon: CalendarDays,
      color: "var(--ios-orange)",
      keywords: "week holiday dates schedule",
      settings: [
        { title: "Start Week Marker", keywords: "compound week start date" },
        { title: "Add Holiday Date", keywords: "calendar holiday" },
        { title: "Quick List", keywords: "bulk dates dd/mm/yyyy" },
        { title: "Saved Holidays", keywords: "holiday list remove" },
      ],
    },
    {
      key: "security",
      title: "Security & Backup",
      description: "App lock, JSON backup, and Google Drive",
      icon: ShieldCheck,
      color: "var(--ios-green)",
      keywords: "biometric lock backup json google drive sync",
      settings: [
        { title: "Biometric App Lock", keywords: "fingerprint pin security" },
        {
          title: "Entry Edit Lock",
          keywords: "2d 3d edit lock duration prevent changes",
        },
        { title: "Lock After Background", keywords: "grace delay timeout" },
        { title: "Export JSON Backup", keywords: "download backup entries" },
        { title: "Import JSON Backup", keywords: "restore upload entries" },
        { title: "Export Settings", keywords: "download theme preferences" },
        { title: "Import Settings", keywords: "restore preferences" },
        { title: "Google Drive Account", keywords: "sign in account cloud" },
        { title: "Push to Google Drive", keywords: "upload sync cloud" },
        { title: "Pull from Google Drive", keywords: "download merge sync" },
      ],
    },
    {
      key: "printer",
      title: "Printer Settings",
      description: "Bluetooth, USB OTG, and LAN thermal printer setup",
      icon: Printer,
      color: "var(--ios-blue)",
      keywords: "receipt printer thermal 58mm 80mm bluetooth usb otg lan escpos",
      settings: [
        {
          title: "Printer Settings",
          keywords: "receipt thermal 58mm 80mm bluetooth usb otg lan escpos",
        },
      ],
    },
    {
      key: "about",
      title: "About & Support",
      description: "App details, updates, and privacy information",
      icon: Info,
      color: "var(--ios-blue)",
      keywords: "privacy update version support",
      settings: [
        { title: "Application", keywords: "app ledger technology" },
        { title: "User Guide", keywords: "help instructions usage" },
        { title: "Check for Updates", keywords: "github release update" },
        {
          title: "Check for Bug-Fix Update",
          keywords: "ota web bundle bug fix github release",
        },
        { title: "Saved Customers", keywords: "customer count" },
        { title: "Calculation Entries", keywords: "entry count" },
        { title: "Calculation Formula", keywords: "2d formula" },
        { title: "Local Storage Only", keywords: "privacy storage" },
        { title: "App Version & Build", keywords: "version build" },
      ],
    },
    {
      key: "diagnostics",
      title: "Diagnostics",
      description: "Developer Mode, Eruda Console, and sanitized error logs",
      icon: Bug,
      color: "var(--ios-orange)",
      keywords: "developer dev ops eruda error log errors logs diagnostics copy",
      settings: [
        { title: "Developer Mode", keywords: "automatic error popup logs" },
        { title: "Eruda Console", keywords: "eruda developer dev ops console" },
        { title: "View / Copy Last Error", keywords: "diagnostics share log" },
      ],
    },
    {
      key: "danger",
      title: "Data Management",
      description: "Delete all entries or customers",
      icon: Trash2,
      color: "var(--ios-red)",
      danger: true,
      keywords: "delete remove clear entries customers",
      settings: [
        {
          title: "Delete All Calculation Entries",
          keywords: "remove clear 2d 3d entries",
        },
        {
          title: "Delete All Customers",
          keywords: "remove clear customers",
        },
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
        const matchingSettings = category.settings.filter((setting) =>
          `${setting.title} ${setting.keywords}`.toLowerCase().includes(normalizedSearch),
        );
        if (matchingSettings.length > 0) {
          return matchingSettings.map((setting) => ({ category, setting }));
        }
        const categoryText =
          `${category.title} ${category.description} ${category.keywords}`.toLowerCase();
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
    if (!categoryParam || !highlightSetting) return;
    const frame = requestAnimationFrame(() => {
      const target = document.querySelector(
        `[data-setting-title="${CSS.escape(highlightSetting)}"]`,
      );
      if (!target) return;
      target.scrollIntoView({ behavior: "smooth", block: "center" });
      target.classList.add("settings-search-highlight");
      setTimeout(
        () => target.classList.remove("settings-search-highlight"),
        1800,
      );
    });
    return () => cancelAnimationFrame(frame);
  }, [categoryParam, highlightSetting]);

  if (categoryParam) {
    if (!activeConfig) {
      return (
        <section className="settings-not-found">
          <h1 className={`ios-large-title ios-navigation-title--large ${isScrolled ? "is-scrolled" : ""}`}>
            Setting not found
          </h1>
          <p className="settings-not-found__description">
            This Settings category does not exist.
          </p>
          <button
            type="button"
            className="ios-primary-cta"
            onClick={() => navigate("/settings")}
          >
            Back to Settings
          </button>
        </section>
      );
    }

    return (
      <>
        <header className="settings-category-page__header">
          <h1
            className={`ios-large-title ios-navigation-title--large ${isScrolled ? "is-scrolled" : ""}`}
          >
            {activeConfig.title}
          </h1>
          <p className="settings-category-page__subtitle">
            {activeConfig.description}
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
          title={activeDangerConfig?.title}
          description={activeDangerConfig?.description}
          confirmWord="DELETE"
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
      <h1 className={`ios-large-title ios-navigation-title--large ${isScrolled ? "is-scrolled" : ""}`}>
        Settings
      </h1>

      <section
        className="settings-overview ios-inset-grouped"
        aria-labelledby="settings-overview-title"
      >
        <div className="settings-overview__header">
          <div>
            <h2 id="settings-overview-title" className="settings-overview__title">
              At a glance
            </h2>
            <p className="settings-overview__subtitle">
              Your current Ledger data
            </p>
          </div>
          <span className="settings-overview__status">Local</span>
        </div>
        <div className="settings-overview__metrics">
          <div className="settings-overview__metric">
            <strong>{customersCount}</strong>
            <span>Customers</span>
          </div>
          <div className="settings-overview__metric">
            <strong>{entriesCount}</strong>
            <span>2D entries</span>
          </div>
          <div className="settings-overview__metric">
            <strong>{entries3dCount}</strong>
            <span>3D entries</span>
          </div>
        </div>
      </section>

      <div className="ios-section-label">Settings Categories</div>
      <label className="settings-search">
        <Search size={16} aria-hidden="true" />
        <input
          type="search"
          value={settingsSearch}
          onChange={(event) => setSettingsSearch(event.target.value)}
          placeholder="Search settings"
          aria-label="Search settings"
        />
      </label>
      <div className="settings-category-list ios-inset-grouped">
        {searchResults.map(({ category, setting }) => {
          const Icon = category.icon;
          return (
            <button
              key={`${category.key}-${setting?.title || "category"}`}
              type="button"
              className={`settings-category-row ${
                category.danger ? "settings-category-row--danger" : ""
              }`}
              onClick={() =>
                navigate(
                  `/settings/${category.key}${
                    setting
                      ? `?highlight=${encodeURIComponent(setting.title)}`
                      : ""
                  }`,
                )
              }
            >
              <span
                className="ios-icon"
                style={{ backgroundColor: category.color }}
              >
                <Icon size={17} />
              </span>
              <span className="settings-category-row__copy">
                <span className="settings-category-row__title">
                  {setting?.title || category.title}
                </span>
                <span className="settings-category-row__description">
                  {setting
                    ? `${category.title} · ${setting.keywords}`
                    : category.description}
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
          No settings match &ldquo;{settingsSearch.trim()}&rdquo;
        </div>
      )}

      <HardConfirmModal
        open={Boolean(activeDangerConfig)}
        modalKey={activeDangerConfig?.modalKey}
        title={activeDangerConfig?.title}
        description={activeDangerConfig?.description}
        confirmWord="DELETE"
        onClose={() => setDangerModal(null)}
        onConfirm={async () => {
          if (!activeDangerConfig) return;
          await handlers[activeDangerConfig.handlerKey]?.();
        }}
      />
    </>
  );
}
