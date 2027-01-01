import {
  useEffect,
  useState,
  useCallback,
  useRef,
  lazy,
  Suspense,
} from "react";
import {
  HashRouter,
  Routes,
  Route,
  useNavigate,
  useLocation,
  useNavigationType,
} from "react-router-dom";
import { Capacitor, registerPlugin } from "@capacitor/core";
import { App as CapacitorApp } from "@capacitor/app";
import { SplashScreen } from "@capacitor/splash-screen";
import { Haptics, ImpactStyle } from "@capacitor/haptics";
import { Trash2 } from "lucide-react";
import Topbar from "./components/Topbar";
import Modal from "./components/Modal";
import Toast from "./components/Toast";
import BiometricLockOverlay from "./components/BiometricLockOverlay";
import UpdatePromptModal from "./components/common/UpdatePromptModal";
import LoadingIndicator from "./components/LoadingIndicator";
import HomeView from "./views/HomeView";
import {
  initLedgerDB,
  clearLedgerDbCache,
  resetLedgerDatabase,
  getCustomers,
  upsertCustomer,
  deleteCustomerById,
  getEntries,
  upsertEntry,
  deleteEntryById,
  get3dEntries,
  upsert3dEntry,
  delete3dEntryById,
  getSettlements,
  upsertSettlement,
  deleteSettlementById,
  getLedgerAnalytics,
  getDrafts,
  upsertDraft,
  deleteDraftById,
  clearDrafts,
  publishDraft,
  restoreLedgerData,
  restoreLedgerDataBatch,
  loadPrefs,
  savePrefs,
} from "./db/ledgerDb";
import { parseAndValidateBackupJson } from "./utils/backupLedger";
import { closeTopOverlay, useOverlayStack } from "./utils/overlayStack";
import {
  getBiometricSetting,
  getBiometricGraceMs,
  promptBiometricUnlock,
} from "./utils/biometricLock";
import { getStartWeekMarker } from "./utils/startWeekMarker";
import { getHolidayDates } from "./utils/holidayDates";
import { getFontPreset } from "./utils/fontPresets";
import { useI18n } from "./i18n";
import {
  DEFAULT_ENTRY_EDIT_LOCK_DURATION,
  isEntryEditLocked,
  normalizeEntryEditLockDuration,
} from "./utils/entryEditLock";
import { SETTINGS_RESTORED_EVENT } from "./utils/settingsBackup";
import {
  DEFAULT_PRINTER_SETTINGS,
  normalizePrinterSettings,
} from "./utils/printerSettings";
import { syncStatusBar } from "./utils/statusBar";
import {
  calcEntryResult,
  getTodayISO,
  formatSlashDate,
} from "./utils/ledgerCalc";
import { calc3dEntryResult } from "./utils/ledger3dCalc";
import { vibrateWithUserGesture } from "./utils/haptics";
import { getSafeInternalRoute } from "./utils/navigation";
import RouteErrorBoundary from "./components/RouteErrorBoundary";
import {
  captureDiagnosticError,
  clearDiagnosticHistory,
  consumePendingDiagnostic,
  copyDiagnosticError,
  DEVELOPER_MODE_CHANGED_EVENT,
  DIAGNOSTIC_CAPTURED_EVENT,
  DIAGNOSTICS_UPDATED_EVENT,
  DEV_OPS_UNLOCKED_CHANGED_EVENT,
  ERUDA_CONSOLE_CHANGED_EVENT,
  getDevOpsUnlocked,
  getDeveloperMode,
  getErudaConsole,
  initializeDevOpsUnlocked,
  initializeDeveloperMode,
  initializeErudaConsole,
} from "./utils/developerDiagnostics";

const EditCalcRoute = lazy(() => import("./components/EditCalcRoute"));
const CalcFormView = lazy(() => import("./views/CalcFormView"));
const Calc3dFormView = lazy(() => import("./views/Calc3dFormView"));
const CustomersView = lazy(() => import("./views/CustomersView"));
const SettingsView = lazy(() => import("./views/SettingsView"));
const YearlySummaryView = lazy(() => import("./views/YearlySummaryView"));
const UserGuideView = lazy(() => import("./views/UserGuideView"));
const TrashView = lazy(() => import("./views/TrashView"));

const HAPTIC_STORAGE_KEY = "ledger_haptic_enabled";
const UNDO_TIMEOUT_MS = 5000;
const MAX_BACKUP_IMPORT_BYTES = 25 * 1024 * 1024;
const LedgerWidget = registerPlugin("LedgerWidget");

function getAccentForTheme(theme, accent) {
  if (theme === "light" && accent === "white") return "blue";
  if (theme === "dark" && accent === "black") return "white";
  return accent;
}

const ROUTE_TITLES = {
  "/create": "page.newCalculation",
  "/create3d": "page.newCalculation3d",
  "/customers": "page.customers",
  "/settings": "nav.settings",
  "/user-guide": "nav.userGuide",
  "/yearly": "nav.yearlySummary",
  "/trash": "trash.title",
};

const HOME_TAB_TITLES = {
  daily: "page.entries2d",
  compound: "nav.tab.compound",
  "3d": "page.calculations3d",
};

const SETTINGS_CATEGORY_TITLES = {
  appearance: "settings.appearance",
  calendar: "settings.calendar",
  security: "settings.security",
  printer: "settings.printer",
  about: "settings.about",
  diagnostics: "settings.diagnostics",
  danger: "settings.dataManagement",
};

function isHapticSettingEnabled() {
  try {
    const raw = localStorage.getItem(HAPTIC_STORAGE_KEY);
    return raw === null ? true : raw === "true";
  } catch {
    return true;
  }
}

function getPageTitle(path, tab, t) {
  if (path.startsWith("/settings/")) {
    const categoryKey = path.split("/")[2];
    return t(SETTINGS_CATEGORY_TITLES[categoryKey] || "nav.settings");
  }
  if (path.startsWith("/edit/")) return t("form.editCalculation");
  if (path.startsWith("/edit3d/")) return t("form.editCalculation3d");
  if (ROUTE_TITLES[path]) return t(ROUTE_TITLES[path]);
  if (path === "/") return t(HOME_TAB_TITLES[tab] || "page.calculations");
  return t(HOME_TAB_TITLES[tab] || "page.calculations");
}

function LedgerShell() {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useI18n();
  const navigationType = useNavigationType();
  const path = location.pathname || "/";

  const initialPrefs = loadPrefs();
  const appRootRef = useRef(null);
  const routeStackRef = useRef({
    entries: [
      {
        key: location.key,
        path: `${location.pathname}${location.search}${location.hash}`,
      },
    ],
    index: 0,
  });
  const backupFileInputRef = useRef(null);
  const scrollTopRef = useRef({ winScrollY: 0, rootScrollY: 0 });
  const undoTimerRef = useRef(null);
  const erudaInstanceRef = useRef(null);
  const erudaAllowedRef = useRef(false);

  const [isScrolled, setIsScrolled] = useState(false);
  const [theme, setTheme] = useState(initialPrefs.theme || "dark");
  const [accent, setAccent] = useState(() =>
    getAccentForTheme(
      initialPrefs.theme || "dark",
      initialPrefs.accent || "blue",
    ),
  );
  const [font, setFont] = useState(getFontPreset(initialPrefs.font).key);
  const [printerSettings, setPrinterSettings] = useState(() =>
    normalizePrinterSettings({
      ...DEFAULT_PRINTER_SETTINGS,
      ...initialPrefs,
    }),
  );
  const thermalPrinterEnabled = printerSettings.thermalPrinterEnabled;
  const [entryEditLockDuration, setEntryEditLockDuration] = useState(() =>
    normalizeEntryEditLockDuration(
      initialPrefs.entryEditLockDuration ?? DEFAULT_ENTRY_EDIT_LOCK_DURATION,
    ),
  );
  const [startWeekMarker, setStartWeekMarker] = useState(() =>
    getStartWeekMarker(),
  );
  const [holidayDates, setHolidayDates] = useState(() => getHolidayDates());
  const [customers, setCustomers] = useState([]);
  const [entries, setEntries] = useState([]);
  const [entries3d, setEntries3d] = useState([]);
  const [settlements, setSettlements] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [drafts2d, setDrafts2d] = useState([]);
  const [drafts3d, setDrafts3d] = useState([]);
  const [activeDraft2d, setActiveDraft2d] = useState(null);
  const [activeDraft3d, setActiveDraft3d] = useState(null);
  const [editing3dEntry, setEditing3dEntry] = useState(null);
  const [homeTab, setHomeTab] = useState("daily");
  const [selectedDate, setSelectedDate] = useState(getTodayISO);
  const [showAllDates, setShowAllDates] = useState(false);
  const [editingCustomerId, setEditingCustomerId] = useState(null);
  const [modal, setModal] = useState(null);
  const [toastMsg, setToastMsg] = useState("");
  const [developerMode, setDeveloperMode] = useState(getDeveloperMode);
  const [devOpsUnlocked, setDevOpsUnlocked] = useState(false);
  const [erudaEnabled, setErudaEnabled] = useState(false);
  const [devOpsStateReady, setDevOpsStateReady] = useState(false);
  const [ledgerLoadError, setLedgerLoadError] = useState(null);
  const [activeErrorLog, setActiveErrorLog] = useState(null);
  const [resettingLedger, setResettingLedger] = useState(false);
  const [undoAction, setUndoAction] = useState(null);
  const [undoSeconds, setUndoSeconds] = useState(0);
  const [isLocked, setIsLocked] = useState(() => getBiometricSetting());
  const [unlocking, setUnlocking] = useState(false);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);

  const destroyEruda = useCallback(() => {
    if (!erudaInstanceRef.current) return;
    erudaInstanceRef.current.destroy();
    erudaInstanceRef.current = null;
  }, []);

  const lastBackPressRef = useRef(0);
  const unlockingRef = useRef(false);
  const backgroundAtRef = useRef(null);
  const justUnlockedAtRef = useRef(0);

  const isAnyModalOpen =
    Boolean(modal) ||
    Boolean(activeErrorLog && developerMode) ||
    isLocked ||
    updateModalOpen;
  useOverlayStack(
    Boolean(activeErrorLog && developerMode),
    () => setActiveErrorLog(null),
  );

  const clearUndoTimer = useCallback(() => {
    if (undoTimerRef.current) {
      clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
  }, []);

  const showToast = useCallback(
    (msg, nextUndo = null) => {
      clearUndoTimer();
      setToastMsg(msg);
      setUndoAction(nextUndo);
      if (nextUndo) {
        setUndoSeconds(Math.ceil(UNDO_TIMEOUT_MS / 1000));
        undoTimerRef.current = setTimeout(() => {
          setUndoAction(null);
          setToastMsg("");
          undoTimerRef.current = null;
        }, UNDO_TIMEOUT_MS);
      } else {
        setUndoSeconds(0);
      }
    },
    [clearUndoTimer],
  );

  useEffect(() => {
    let mounted = true;
    const handleDevOpsChange = () => {
      const unlocked = getDevOpsUnlocked();
      setDevOpsUnlocked(unlocked);
      if (!unlocked) {
        erudaAllowedRef.current = false;
        destroyEruda();
      } else {
        erudaAllowedRef.current = getErudaConsole();
      }
    };
    const handleErudaChange = () => {
      const enabled = getErudaConsole();
      setErudaEnabled(enabled);
      if (!enabled) {
        erudaAllowedRef.current = false;
        destroyEruda();
      } else {
        erudaAllowedRef.current = getDevOpsUnlocked();
      }
    };
    const handleDeveloperModeChange = (event) => {
      if (!event.detail) {
        erudaAllowedRef.current = false;
        destroyEruda();
      }
    };

    window.addEventListener(
      DEV_OPS_UNLOCKED_CHANGED_EVENT,
      handleDevOpsChange,
    );
    window.addEventListener(ERUDA_CONSOLE_CHANGED_EVENT, handleErudaChange);
    window.addEventListener(
      DEVELOPER_MODE_CHANGED_EVENT,
      handleDeveloperModeChange,
    );

    Promise.all([initializeDevOpsUnlocked(), initializeErudaConsole()]).then(
      ([unlocked, erudaOn]) => {
        if (!mounted) return;
        setDevOpsUnlocked(unlocked);
        setErudaEnabled(erudaOn);
        setDevOpsStateReady(true);
      },
    );

    return () => {
      mounted = false;
      window.removeEventListener(
        DEV_OPS_UNLOCKED_CHANGED_EVENT,
        handleDevOpsChange,
      );
      window.removeEventListener(
        ERUDA_CONSOLE_CHANGED_EVENT,
        handleErudaChange,
      );
      window.removeEventListener(
        DEVELOPER_MODE_CHANGED_EVENT,
        handleDeveloperModeChange,
      );
    };
  }, [destroyEruda]);

  useEffect(() => {
    let cancelled = false;
    if (!devOpsStateReady || !devOpsUnlocked || !erudaEnabled) {
      erudaAllowedRef.current = false;
      destroyEruda();
      return undefined;
    }

    erudaAllowedRef.current = true;
    import("eruda")
      .then(({ default: eruda }) => {
        if (cancelled || !erudaAllowedRef.current) return;
        eruda.init();
        erudaInstanceRef.current = eruda;
      })
      .catch((error) => {
        if (cancelled) return;
        console.error("Could not initialize Eruda Console:", error);
        showToast("Could not load Eruda Console");
      });

    return () => {
      cancelled = true;
      erudaAllowedRef.current = false;
      destroyEruda();
    };
  }, [
    devOpsStateReady,
    devOpsUnlocked,
    destroyEruda,
    erudaEnabled,
    showToast,
  ]);

  useEffect(() => {
    let ready = false;
    let isMounted = true;
    const queuedErrors = [];
    const handleCapturedError = (entry) => {
      if (!entry) return;
      if (entry.source === "db-recovery") {
        setLedgerLoadError(entry);
      }
      if (getDeveloperMode()) {
        setActiveErrorLog(entry);
      } else {
        showToast("An error was captured. View Settings > Diagnostics.");
      }
    };
    const handleCaptureEvent = (event) => {
      consumePendingDiagnostic();
      if (!ready) {
        queuedErrors.push(event.detail);
        return;
      }
      handleCapturedError(event.detail);
    };
    const handleModeChange = (event) => {
      const enabled = Boolean(event.detail);
      setDeveloperMode(enabled);
      if (!enabled) setActiveErrorLog(null);
    };
    const handleDiagnosticsUpdated = (event) => {
      if (event.detail === null) {
        setActiveErrorLog(null);
        setLedgerLoadError(null);
      }
    };

    window.addEventListener(DIAGNOSTIC_CAPTURED_EVENT, handleCaptureEvent);
    window.addEventListener(DEVELOPER_MODE_CHANGED_EVENT, handleModeChange);
    window.addEventListener(
      DIAGNOSTICS_UPDATED_EVENT,
      handleDiagnosticsUpdated,
    );

    initializeDeveloperMode().then((enabled) => {
      if (!isMounted) return;
      setDeveloperMode(enabled);
      ready = true;
      const pending = consumePendingDiagnostic();
      const latestQueuedError =
        queuedErrors.length > 0
          ? queuedErrors[queuedErrors.length - 1]
          : pending;
      if (latestQueuedError) handleCapturedError(latestQueuedError);
    });

    return () => {
      isMounted = false;
      window.removeEventListener(DIAGNOSTIC_CAPTURED_EVENT, handleCaptureEvent);
      window.removeEventListener(
        DEVELOPER_MODE_CHANGED_EVENT,
        handleModeChange,
      );
      window.removeEventListener(
        DIAGNOSTICS_UPDATED_EVENT,
        handleDiagnosticsUpdated,
      );
    };
  }, [showToast]);

  useEffect(() => {
    return () => clearUndoTimer();
  }, [clearUndoTimer]);

  useEffect(() => {
    if (!undoAction) return;
    const interval = setInterval(() => {
      setUndoSeconds((seconds) => Math.max(0, seconds - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [undoAction]);

  useEffect(() => {
    if (!isAnyModalOpen) return;

    const rootEl = appRootRef.current;
    const prevBodyOverflow = document.body.style.overflow;
    const prevBodyPosition = document.body.style.position;
    const prevBodyTop = document.body.style.top;
    const prevBodyWidth = document.body.style.width;
    const prevRootOverflow = rootEl ? rootEl.style.overflow : "";

    const winScrollY = window.scrollY || 0;
    const rootScrollY = rootEl ? rootEl.scrollTop || 0 : 0;
    scrollTopRef.current = { winScrollY, rootScrollY };

    document.body.style.overflow = "hidden";
    if (winScrollY > 0) {
      document.body.style.position = "fixed";
      document.body.style.top = `-${winScrollY}px`;
      document.body.style.width = "100%";
    }
    if (rootEl) {
      rootEl.style.overflow = "hidden";
    }

    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.body.style.position = prevBodyPosition;
      document.body.style.top = prevBodyTop;
      document.body.style.width = prevBodyWidth;
      if (rootEl) {
        rootEl.style.overflow = prevRootOverflow;
        rootEl.scrollTop = scrollTopRef.current.rootScrollY;
      }
      if (winScrollY > 0) {
        window.scrollTo(0, scrollTopRef.current.winScrollY);
      }
    };
  }, [isAnyModalOpen]);

  useEffect(() => {
    const root = document.documentElement;
    let active = true;
    const preset = getFontPreset(font);

    const syncFontMode = async () => {
      const isOnline = typeof navigator !== "undefined" && navigator.onLine;
      root.setAttribute("data-lg-font", font);

      if (!isOnline) {
        root.classList.remove("font-online");
        root.classList.add("font-offline");
        root.style.removeProperty("--lg-font");
        root.style.removeProperty("--lg-font-rounded");
        return;
      }

      try {
        if (document.fonts?.load) {
          await Promise.all([
            document.fonts.load(`400 16px "${preset.primaryFont}"`),
            document.fonts.load(`400 16px "${preset.myanmarFont}"`),
          ]);
        }
      } catch {
        // Fallback to system font if font load fails
      }

      if (!active) return;
      root.style.setProperty("--lg-font", preset.fontFamily);
      root.style.setProperty("--lg-font-rounded", preset.fontFamily);
      root.classList.remove("font-offline");
      root.classList.add("font-online");
    };

    syncFontMode();

    window.addEventListener("online", syncFontMode);
    window.addEventListener("offline", syncFontMode);

    return () => {
      active = false;
      window.removeEventListener("online", syncFontMode);
      window.removeEventListener("offline", syncFontMode);
    };
  }, [font]);

  useEffect(() => {
    if (!toastMsg || undoAction) return;
    const t = setTimeout(() => setToastMsg(""), 1800);
    return () => clearTimeout(t);
  }, [toastMsg, undoAction]);

  const haptic = useCallback(async (style = "light") => {
    if (!isHapticSettingEnabled()) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    try {
      if (Capacitor.isNativePlatform()) {
        const map = {
          light: ImpactStyle.Light,
          selection: ImpactStyle.Medium,
          medium: ImpactStyle.Heavy,
        };
        await Haptics.impact({ style: map[style] || ImpactStyle.Light });
      } else {
        vibrateWithUserGesture(
          style === "light" ? 8 : style === "selection" ? 10 : 16,
        );
      }
    } catch (error) {
      console.error("Haptic feedback error:", error);
    }
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute("data-lg-theme", theme);
    document.documentElement.setAttribute("data-lg-accent", accent);
    try {
      savePrefs({
        theme,
        accent,
        font,
        entryEditLockDuration,
        ...printerSettings,
      });
    } catch (error) {
      console.error("Failed to persist appearance settings:", error);
      queueMicrotask(() => showToast("Could not save appearance settings"));
    }
    syncStatusBar({ theme, accent });
  }, [
    theme,
    accent,
    font,
    entryEditLockDuration,
    printerSettings,
    showToast,
  ]);

  const triggerUnlock = useCallback(async () => {
    if (unlockingRef.current) return;
    if (Date.now() - justUnlockedAtRef.current < 1200) return;

    unlockingRef.current = true;
    setUnlocking(true);
    try {
      const res = await promptBiometricUnlock({
        reason: "Unlock Ledger",
        title: "Biometric Unlock",
        subtitle: "Authenticate to view your ledger records",
      });
      if (res.unlocked) {
        justUnlockedAtRef.current = Date.now();
        backgroundAtRef.current = null;
        setIsLocked(false);
        haptic("light");
      } else {
        setIsLocked(true);
        showToast("Authentication required");
      }
    } finally {
      unlockingRef.current = false;
      setUnlocking(false);
    }
  }, [haptic, showToast]);

  const loadLedgerData = useCallback(async () => {
    await initLedgerDB();
    const [
      custList,
      entryList,
      entry3dList,
      settlementList,
      draftList,
      draft3dList,
    ] =
      await Promise.all([
        getCustomers(),
        getEntries(),
        typeof get3dEntries === "function" ? get3dEntries() : [],
        getSettlements(),
        getDrafts({ kind: "2d" }),
        getDrafts({ kind: "3d" }),
      ]);
    setCustomers(custList);
    setEntries(entryList);
    setEntries3d(Array.isArray(entry3dList) ? entry3dList : []);
    setSettlements(Array.isArray(settlementList) ? settlementList : []);
    setDrafts2d(draftList);
    setDrafts3d(draft3dList);
    setLedgerLoadError(null);
    setActiveErrorLog(null);
  }, []);

  useEffect(() => {
    let active = true;
    getLedgerAnalytics()
      .then((result) => {
        if (active) setAnalytics(result);
      })
      .catch((error) => {
        console.error("Could not load analytics summary:", error);
      });
    return () => {
      active = false;
    };
  }, [customers, entries, entries3d, settlements]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform() || !analytics) return;
    const today = getTodayISO();
    const todayNet2d = entries
      .filter((entry) => entry.originalDate === today && !entry.deletedAt)
      .reduce((sum, entry) => sum + calcEntryResult(entry), 0);
    const todayNet3d = entries3d
      .filter((entry) => entry.originalDate === today && !entry.deletedAt)
      .reduce((sum, entry) => sum + calc3dEntryResult(entry), 0);
    const summary = JSON.stringify({
      todayNet2d,
      todayNet3d,
      unpaidTotal: analytics.unpaidTotal,
      theme,
      accent,
      updatedAt: new Date().toLocaleTimeString(),
    });
    LedgerWidget.updateSummary({ summary }).catch((error) => {
      console.error("Could not update the Android ledger widget:", error);
    });
  }, [accent, analytics, entries, entries3d, settlements, theme]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return undefined;
    let active = true;
    let listener;
    let lastHandledUrl = "";
    const handleUrl = async (value) => {
      if (!active || !value || value === lastHandledUrl) return;
      lastHandledUrl = value;
      try {
        const url = new URL(value);
        if (url.protocol !== "com.nyi.ledger:") return;
        if (url.hostname === "entry" && url.pathname === "/new") {
          navigate("/create");
        } else if (url.hostname === "widget" && url.pathname === "/refresh") {
          await loadLedgerData();
          showToast(t("widget.refreshed"));
        }
      } catch (error) {
        console.error("Could not handle Ledger deep link:", error);
      }
    };

    CapacitorApp.addListener("appUrlOpen", (event) => {
      void handleUrl(event.url);
    })
      .then((handle) => {
        if (active) listener = handle;
        else handle.remove();
      })
      .catch((error) => {
        console.error("Could not register Ledger deep-link listener:", error);
      });
    CapacitorApp.getLaunchUrl()
      .then((launch) => {
        if (launch?.url) void handleUrl(launch.url);
      })
      .catch((error) => {
        console.error("Could not read the initial Ledger deep link:", error);
      });

    return () => {
      active = false;
      listener?.remove();
    };
  }, [loadLedgerData, navigate, showToast, t]);

  const forceRetryLedgerLoad = useCallback(async () => {
    setResettingLedger(true);
    try {
      clearLedgerDbCache();
      await loadLedgerData();
      showToast("Ledger data loaded");
    } catch (error) {
      captureDiagnosticError(error, {
        source: "db-recovery",
        code: "LEDGER_LOAD_FAILED",
        stage: "init",
      });
    } finally {
      setResettingLedger(false);
    }
  }, [loadLedgerData, showToast]);

  useEffect(() => {
    (async () => {
      try {
        await loadLedgerData();
      } catch (error) {
        captureDiagnosticError(error, {
          source: "db-recovery",
          code: "LEDGER_LOAD_FAILED",
          stage: "init",
        });
      } finally {
        if (Capacitor.isNativePlatform()) {
          try {
            await SplashScreen.hide({ fadeOutDuration: 250 });
          } catch (error) {
            console.error("SplashScreen hide error:", error);
          }
        }
        if (getBiometricSetting()) {
          await triggerUnlock();
        } else {
          setIsLocked(false);
        }
      }
    })();
  }, [loadLedgerData, triggerUnlock]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    let stateListenerHandle;
    let cancelled = false;
    (async () => {
      try {
        const handle = await CapacitorApp.addListener(
          "appStateChange",
          async ({ isActive }) => {
            if (!getBiometricSetting()) {
              backgroundAtRef.current = null;
              setIsLocked(false);
              return;
            }

            if (!isActive) {
              if (!unlockingRef.current && backgroundAtRef.current === null) {
                backgroundAtRef.current = Date.now();
              }
              return;
            }

            if (isActive) {
              const leftAt = backgroundAtRef.current;
              backgroundAtRef.current = null;
              const graceMs = getBiometricGraceMs();

              if (
                leftAt !== null &&
                !unlockingRef.current &&
                Date.now() - leftAt >= graceMs
              ) {
                setIsLocked(true);
                await triggerUnlock();
              }
            }
          },
        );
        if (cancelled) {
          handle.remove();
        } else {
          stateListenerHandle = handle;
        }
      } catch (error) {
        console.error("Failed to register app-state listener:", error);
      }
    })();

    return () => {
      cancelled = true;
      stateListenerHandle?.remove();
    };
  }, [triggerUnlock]);

  useEffect(() => {
    const rootEl = appRootRef.current;
    const syncScroll = () => {
      if (isAnyModalOpen) return;
      const winY = window.scrollY || 0;
      const rootY = rootEl ? rootEl.scrollTop || 0 : 0;
      setIsScrolled(Math.max(winY, rootY) > 28);
    };

    syncScroll();
    window.addEventListener("scroll", syncScroll, { passive: true });
    rootEl?.addEventListener("scroll", syncScroll, { passive: true });

    return () => {
      window.removeEventListener("scroll", syncScroll);
      rootEl?.removeEventListener("scroll", syncScroll);
    };
  }, [path, isAnyModalOpen]);

  const navigateTo = useCallback(
    (targetRoute) => {
      const safeRoute = getSafeInternalRoute(targetRoute);
      if (!safeRoute) return;
      haptic("light");
      navigate(safeRoute);
    },
    [haptic, navigate],
  );

  useEffect(() => {
    const stack = routeStackRef.current;
    const currentRoute = {
      key: location.key,
      path: `${location.pathname}${location.search}${location.hash}`,
    };

    if (stack.entries[stack.index]?.key === currentRoute.key) return;

    if (navigationType === "PUSH") {
      stack.entries = stack.entries.slice(0, stack.index + 1);
      stack.entries.push(currentRoute);
      stack.index += 1;
    } else if (navigationType === "REPLACE") {
      stack.entries[stack.index] = currentRoute;
    } else {
      const previousIndex = stack.entries.findIndex(
        (entry) => entry.key === currentRoute.key,
      );
      if (previousIndex >= 0) {
        stack.index = previousIndex;
      } else {
        stack.entries = [currentRoute];
        stack.index = 0;
      }
    }
  }, [
    location.hash,
    location.key,
    location.pathname,
    location.search,
    navigationType,
  ]);

  const handleBack = useCallback(() => {
    if (isLocked) return;

    if (closeTopOverlay()) {
      haptic("light");
      return;
    }

    if (modal) {
      haptic("light");
      setModal(null);
      return;
    }

    if (path !== "/") {
      haptic("light");
      const stack = routeStackRef.current;
      if (stack.index > 0) {
        const destination = stack.entries[stack.index - 1]?.path;
        if (destination === "/") {
          setEditing3dEntry(null);
          setActiveDraft2d(null);
          setActiveDraft3d(null);
        }
        navigate(-1);
        return;
      }

      const returnTo = location.state?.returnTo;
      const safeReturnTo =
        returnTo != null && getSafeInternalRoute(returnTo) && returnTo !== path
          ? returnTo
          : null;
      const fallback = path.startsWith("/settings/")
        ? "/settings"
        : path === "/user-guide"
          ? "/settings/about"
          : "/";
      const target = safeReturnTo || fallback;
      if (target === "/") {
        setEditing3dEntry(null);
        setActiveDraft2d(null);
        setActiveDraft3d(null);
      }
      const safeTarget = getSafeInternalRoute(target);
      if (safeTarget) navigate(safeTarget, { replace: true });
      return;
    }

    const now = Date.now();
    if (now - lastBackPressRef.current < 2000) {
      CapacitorApp.exitApp();
    } else {
      lastBackPressRef.current = now;
      haptic("light");
      showToast("Press back again to exit");
    }
  }, [
    haptic,
    isLocked,
    location.state,
    modal,
    navigate,
    path,
    showToast,
  ]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    let listenerHandle;
    let cancelled = false;
    (async () => {
      try {
        const handle = await CapacitorApp.addListener("backButton", handleBack);
        if (cancelled) {
          handle.remove();
        } else {
          listenerHandle = handle;
        }
      } catch (error) {
        console.error("Failed to register back-button listener:", error);
      }
    })();

    return () => {
      cancelled = true;
      listenerHandle?.remove();
    };
  }, [handleBack]);

  const handleUndoDelete = useCallback(async () => {
    if (!undoAction) return;
    const currentUndo = undoAction;
    clearUndoTimer();
    setUndoAction(null);
    setToastMsg("");

    try {
      await haptic("light");
      const restoredItem = {
        ...currentUndo.item,
        deletedAt: null,
        updatedAt: new Date().toISOString(),
      };

      if (currentUndo.type === "2d") {
        const saved = await upsertEntry(restoredItem);
        setEntries((list) => {
          const exists = list.some((e) => e.id === saved.id);
          return exists
            ? list.map((e) => (e.id === saved.id ? saved : e))
            : [saved, ...list];
        });
        showToast(t("undo.cardRestored"));
      } else if (currentUndo.type === "3d") {
        const saved = await upsert3dEntry(restoredItem);
        setEntries3d((list) => {
          const exists = list.some((e) => e.id === saved.id);
          return exists
            ? list.map((e) => (e.id === saved.id ? saved : e))
            : [saved, ...list];
        });
        showToast(t("undo.cardRestored3d"));
      } else if (currentUndo.type === "customer") {
        const saved = await upsertCustomer(restoredItem);
        setCustomers((list) => {
          const exists = list.some((c) => c.id === saved.id);
          return exists
            ? list.map((c) => (c.id === saved.id ? saved : c))
            : [...list, saved];
        });
        showToast(t("undo.customerRestored"));
      } else if (currentUndo.type === "all-calculations") {
        const restored = await restoreLedgerDataBatch({
          jobs: [
            {
              entries: currentUndo.entries,
              entries3d: currentUndo.entries3d,
              hasCustomers: false,
              hasEntries: true,
              hasEntries3d: true,
              mode: "merge",
              force: true,
            },
          ],
        });
        setEntries(restored.entries);
        setEntries3d(restored.entries3d);
        showToast(t("undo.calculationsRestored"));
      } else if (currentUndo.type === "all-customers") {
        const restored = await restoreLedgerDataBatch({
          jobs: [
            {
              customers: currentUndo.customers,
              hasCustomers: true,
              hasEntries: false,
              hasEntries3d: false,
              mode: "merge",
              force: true,
            },
          ],
        });
        setCustomers(restored.customers);
        showToast(t("undo.customersRestored"));
      }
    } catch (error) {
      console.error("Undo restore error:", error);
      showToast(t("undo.undoFailed"));
    }
  }, [undoAction, clearUndoTimer, haptic, showToast, t]);

  const titleText = getPageTitle(path, homeTab, t);

  const handleSaveDraft = async ({ kind, draftId, draftItem }) => {
    const saved = await upsertDraft({
      id: draftId || undefined,
      kind,
      payload: draftItem,
    });
    if (kind === "2d") {
      setDrafts2d((list) => [
        saved,
        ...list.filter((item) => item.id !== saved.id),
      ]);
      setActiveDraft2d(null);
    } else {
      setDrafts3d((list) => [
        saved,
        ...list.filter((item) => item.id !== saved.id),
      ]);
      setActiveDraft3d(null);
    }
    showToast("Draft saved");
    return saved;
  };

  const handleDeleteDraft = (draft) => {
    haptic("selection");
    setModal({
      title: "Remove Draft?",
      subtitle: draft.customerName || "Draft",
      message: "This draft will be permanently removed from this device.",
      confirmLabel: "Remove",
      danger: true,
      onConfirm: async () => {
        await deleteDraftById(draft.id);
        if (draft.kind === "2d") {
          setDrafts2d((list) => list.filter((item) => item.id !== draft.id));
        } else {
          setDrafts3d((list) => list.filter((item) => item.id !== draft.id));
        }
        showToast("Draft removed");
      },
    });
  };

  const handleClearDrafts = (kind) => {
    const count = kind === "2d" ? drafts2d.length : drafts3d.length;
    if (!count) return;
    haptic("selection");
    setModal({
      title: `Clear All ${kind === "2d" ? "2D" : "3D"} Drafts?`,
      message: `Permanently remove all ${count} drafts of this type from this device?`,
      confirmLabel: "Clear All",
      danger: true,
      onConfirm: async () => {
        await clearDrafts({ kind });
        if (kind === "2d") setDrafts2d([]);
        else setDrafts3d([]);
        showToast("Drafts cleared");
      },
    });
  };

  const handleToggleTheme = () => {
    haptic("selection");
    const nextTheme = theme === "dark" ? "light" : "dark";
    setTheme(nextTheme);
    setAccent((currentAccent) => getAccentForTheme(nextTheme, currentAccent));
  };

  const handleConfirmCalcSave = ({
    editingEntry: prev,
    draftId,
    draftItem,
    previewText,
  }) => {
    if (prev && isEntryEditLocked(prev, entryEditLockDuration)) {
      showToast(t("card.entryEditLocked"));
      return;
    }
    haptic("selection");
    setModal({
      title: prev ? "Confirm Edit" : "Confirm Create",
      subtitle: "Preview of resulting copy output",
      previewText,
      confirmLabel: prev ? "Save Edit" : "Create",
      danger: false,
      onConfirm: async () => {
        haptic("medium");
        if (prev) {
          if (isEntryEditLocked(prev, entryEditLockDuration)) {
            setModal(null);
            showToast(t("card.entryEditLocked"));
            return;
          }
          const updated = {
            ...prev,
            ...draftItem,
            originalDate: prev.originalDate,
            deletedAt: null,
            edited: true,
            editedAt: new Date().toISOString(),
          };
          await upsertEntry(updated);
          setEntries((list) =>
            list.map((e) => (e.id === prev.id ? updated : e)),
          );
          showToast("Calculation updated");
        } else {
          const now = new Date().toISOString();
          const created = {
            ...draftItem,
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
            edited: false,
            editedAt: null,
          };
          const saved = draftId
            ? await publishDraft(draftId, created)
            : await upsertEntry(created);
          setEntries((list) => [
            saved,
            ...list.filter((entry) => entry.id !== saved.id),
          ]);
          if (draftId) {
            setDrafts2d((list) => list.filter((item) => item.id !== draftId));
            setActiveDraft2d(null);
          }
          setSelectedDate(draftItem.originalDate);
          setShowAllDates(false);
          showToast(draftId ? "Draft published" : "Calculation created");
        }
        setHomeTab("daily");
        navigateTo("/");
      },
    });
  };

  const handleDeleteEntry = (item) => {
    haptic("selection");
    setModal({
      title: t("undo.delete2dTitle"),
      subtitle: `${item.customerName} · ${formatSlashDate(item.originalDate)}`,
      message: t("undo.delete2dMessage"),
      confirmLabel: t("card.delete"),
      danger: true,
      onConfirm: async () => {
        haptic("medium");
        await deleteEntryById(item.id);
        setEntries((list) => list.filter((e) => e.id !== item.id));
        showToast(t("undo.cardDeleted"), { type: "2d", item });
      },
    });
  };

  const handleConfirm3dSave = ({
    editingEntry: prev,
    draftId,
    draftItem,
    previewText,
  }) => {
    if (prev && isEntryEditLocked(prev, entryEditLockDuration)) {
      showToast(t("card.entryEditLocked"));
      return;
    }
    haptic("selection");
    setModal({
      title: prev ? "Confirm 3D Edit" : "Confirm 3D Create",
      subtitle: "Preview of 3D copy output",
      previewText,
      confirmLabel: prev ? "Save Edit" : "Create",
      danger: false,
      onConfirm: async () => {
        haptic("medium");
        if (prev) {
          if (isEntryEditLocked(prev, entryEditLockDuration)) {
            setModal(null);
            showToast(t("card.entryEditLocked"));
            return;
          }
          const updated = {
            ...prev,
            ...draftItem,
            originalDate: prev.originalDate,
            deletedAt: null,
            edited: true,
            editedAt: new Date().toISOString(),
          };
          if (typeof upsert3dEntry === "function") {
            await upsert3dEntry(updated);
          }
          setEntries3d((list) =>
            list.map((e) => (e.id === prev.id ? updated : e)),
          );
          setEditing3dEntry(null);
          showToast("3D calculation updated");
        } else {
          const now = new Date().toISOString();
          const created = {
            ...draftItem,
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
            edited: false,
            editedAt: null,
          };
          const saved = draftId
            ? await publishDraft(draftId, created)
            : await upsert3dEntry(created);
          setEntries3d((list) => [
            saved,
            ...list.filter((entry) => entry.id !== saved.id),
          ]);
          if (draftId) {
            setDrafts3d((list) => list.filter((item) => item.id !== draftId));
          }
          setActiveDraft3d(null);
          setEditing3dEntry(null);
          setSelectedDate(draftItem.originalDate);
          setShowAllDates(false);
          showToast(draftId ? "3D draft published" : "3D calculation created");
        }
        setHomeTab("3d");
        navigateTo("/");
      },
    });
  };

  const handleDelete3dEntry = (item) => {
    haptic("selection");
    setModal({
      title: t("undo.delete3dTitle"),
      subtitle: `${item.customerName} · ${formatSlashDate(item.originalDate)}`,
      message: t("undo.delete3dMessage"),
      confirmLabel: t("card.delete"),
      danger: true,
      onConfirm: async () => {
        haptic("medium");
        if (typeof delete3dEntryById === "function") {
          await delete3dEntryById(item.id);
        }
        setEntries3d((list) => list.filter((e) => e.id !== item.id));
        showToast(t("undo.cardDeleted3d"), { type: "3d", item });
      },
    });
  };

  const handleSaveCustomer = async (payload, isEdit) => {
    haptic("medium");
    await upsertCustomer({ ...payload, deletedAt: null });
    setCustomers((list) => {
      if (isEdit) return list.map((c) => (c.id === payload.id ? payload : c));
      return [...list, payload];
    });
    if (isEdit) setEditingCustomerId(null);
    showToast(isEdit ? "Customer updated" : "Customer added");
  };

  const handleRecordPayment = async (payment) => {
    const saved = await upsertSettlement(payment);
    setSettlements((current) => [
      saved,
      ...current.filter((item) => item.id !== saved.id),
    ]);
    showToast(t("settlement.paymentRecorded"));
  };

  const handleDeletePayment = async (paymentId) => {
    await deleteSettlementById(paymentId);
    setSettlements((current) => current.filter((item) => item.id !== paymentId));
    showToast(t("settlement.paymentRemoved"));
  };

  const handleDeleteCustomer = (id) => {
    const target = customers.find((c) => c.id === id);
    if (!target) return;

    haptic("selection");
    setModal({
      title: t("undo.deleteCustomerTitle"),
      subtitle: `${target.name}${
        target.telegram || target.phoneNo
          ? ` · ${target.telegram || target.phoneNo}`
          : ""
      }`,
      message: t("undo.deleteCustomerMessage"),
      confirmLabel: t("card.delete"),
      danger: true,
      onConfirm: async () => {
        haptic("medium");
        await deleteCustomerById(id);
        setCustomers((list) => list.filter((c) => c.id !== id));
        if (editingCustomerId === id) setEditingCustomerId(null);
        showToast(t("undo.customerDeleted"), { type: "customer", item: target });
      },
    });
  };

  const handleDeleteAllCalculations = async () => {
    const [current2d, current3d] = await Promise.all([
      getEntries({ includeDeleted: true }),
      get3dEntries({ includeDeleted: true }),
    ]);
    const ts = new Date().toISOString();
    await restoreLedgerData({
      entries: current2d.map((e) => ({
        ...e,
        deletedAt: ts,
        updatedAt: ts,
      })),
      entries3d: current3d.map((e) => ({
        ...e,
        deletedAt: ts,
        updatedAt: ts,
      })),
      hasCustomers: false,
      hasEntries: true,
      hasEntries3d: true,
      mode: "merge",
    });
    setEntries([]);
    setEntries3d([]);
    showToast(t("settings.danger.entriesDeleted"), {
      type: "all-calculations",
      entries: current2d,
      entries3d: current3d,
    });
  };

  const handleDeleteAllCustomers = async () => {
    const current = await getCustomers({ includeDeleted: true });
    const ts = new Date().toISOString();
    await restoreLedgerData({
      customers: current.map((c) => ({
        ...c,
        deletedAt: ts,
        updatedAt: ts,
      })),
      hasCustomers: true,
      hasEntries: false,
      hasEntries3d: false,
      mode: "merge",
    });
    setCustomers([]);
    setEditingCustomerId(null);
    showToast(t("settings.danger.customersDeleted"), {
      type: "all-customers",
      customers: current,
    });
  };

  const handleRestoreComplete = useCallback(
    (restored) => {
      if (!restored) return;
      if (restored.type === "settings") {
        const prefs = loadPrefs();
        const restoredTheme = prefs.theme || "dark";
        setTheme(restoredTheme);
        setAccent(getAccentForTheme(restoredTheme, prefs.accent || "blue"));
        setFont(getFontPreset(prefs.font).key);
        setEntryEditLockDuration(
          normalizeEntryEditLockDuration(prefs.entryEditLockDuration),
        );
        setPrinterSettings(
          normalizePrinterSettings({
            ...DEFAULT_PRINTER_SETTINGS,
            ...prefs,
          }),
        );
        setStartWeekMarker(getStartWeekMarker());
        setHolidayDates(getHolidayDates());
        window.dispatchEvent(new Event(SETTINGS_RESTORED_EVENT));
        return;
      }
      if (Array.isArray(restored.customers)) {
        setCustomers(restored.customers);
      }
      if (Array.isArray(restored.entries)) {
        setEntries(restored.entries);
      }
      if (Array.isArray(restored.entries3d)) {
        setEntries3d(restored.entries3d);
      }
      if (Array.isArray(restored.settlements)) {
        setSettlements(restored.settlements);
      }
      setEditingCustomerId(null);
    },
    [
      setAccent,
      setCustomers,
      setEditingCustomerId,
      setEntries,
      setEntries3d,
      setSettlements,
      setFont,
      setHolidayDates,
      setStartWeekMarker,
      setTheme,
    ],
  );

  const handleImportBackupFileChange = useCallback(
    async (event) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (!file) return;

      setResettingLedger(true);
      try {
        if (file.size > MAX_BACKUP_IMPORT_BYTES) {
          throw new Error("Backup file is too large (max 25 MB)");
        }
        const parsed = await parseAndValidateBackupJson(await file.text());
        if (
          !window.confirm(
            `Verified backup preview (schema v${parsed.schemaVersion}; checksum and record counts verified): ${parsed.counts.customers} customers, ${parsed.counts.entries} 2D entries, ${parsed.counts.entries3d} 3D entries, ${parsed.counts.settlements || 0} payments. Replace local ledger data with ${file.name}?`,
          )
        ) {
          return;
        }
        const restoringAfterFailure = Boolean(ledgerLoadError);
        if (restoringAfterFailure) {
          clearLedgerDbCache();
          await resetLedgerDatabase();
        }
        const restored = await restoreLedgerData({
          customers: parsed.customers,
          entries: parsed.entries,
          entries3d: parsed.entries3d,
          settlements: parsed.settlements,
          hasCustomers: parsed.hasCustomers || restoringAfterFailure,
          hasEntries: parsed.hasEntries || restoringAfterFailure,
          hasEntries3d: parsed.hasEntries3d || restoringAfterFailure,
          hasSettlements: parsed.hasSettlements || restoringAfterFailure,
          mode: "replace",
        });
        handleRestoreComplete(restored);
        setLedgerLoadError(null);
        setActiveErrorLog(null);
        showToast("Backup restored");
      } catch (error) {
        captureDiagnosticError(error, {
          source: "db-recovery",
          code: "BACKUP_IMPORT_FAILED",
          stage: "restore",
        });
      } finally {
        setResettingLedger(false);
      }
    },
    [handleRestoreComplete, ledgerLoadError, showToast],
  );

  const renderHomeView = () => (
    <HomeView
      customers={customers}
      entries={entries}
      entries3d={entries3d}
      settlements={settlements}
      onRecordPayment={handleRecordPayment}
      onDeletePayment={handleDeletePayment}
      thermalPrinterEnabled={thermalPrinterEnabled}
      drafts2d={drafts2d}
      drafts3d={drafts3d}
      entryEditLockDuration={entryEditLockDuration}
      defaultTab={homeTab}
      onTabChange={(tab) => setHomeTab(tab)}
      selectedDate={selectedDate}
      showAllDates={showAllDates}
      isScrolled={isScrolled}
      onDateChange={(val) => {
        haptic("light");
        setSelectedDate(val);
      }}
      onTodayClick={() => {
        haptic("light");
        setShowAllDates(false);
        setSelectedDate(getTodayISO());
      }}
      onToggleAllDates={() => {
        haptic("light");
        setShowAllDates((prev) => !prev);
      }}
      onCopySuccess={(msg) => {
        haptic("selection");
        showToast(msg);
      }}
      onEditEntry={(id) => {
        setHomeTab("daily");
        const found = entries.find((entry) => entry.id === id);
        if (isEntryEditLocked(found, entryEditLockDuration)) {
          showToast(t("card.entryEditLocked"));
          return;
        }
        navigateTo(`/edit/${id}`);
      }}
      onDeleteEntry={handleDeleteEntry}
      onCreateClick={() => {
        setHomeTab("daily");
        setActiveDraft2d(null);
        navigateTo("/create");
      }}
      onOpen2dDraft={(draft) => {
        setHomeTab("daily");
        setActiveDraft2d(draft);
        navigateTo("/create");
      }}
      onDeleteDraft={handleDeleteDraft}
      onClearDrafts={handleClearDrafts}
      onCreate3dClick={() => {
        setHomeTab("3d");
        setEditing3dEntry(null);
        setActiveDraft3d(null);
        navigateTo("/create3d");
      }}
      onOpen3dDraft={(draft) => {
        setHomeTab("3d");
        setEditing3dEntry(null);
        setActiveDraft3d(draft);
        navigateTo("/create3d");
      }}
      onEdit3dEntry={(id) => {
        setHomeTab("3d");
        const found = entries3d.find((e) => e.id === id) || null;
        if (isEntryEditLocked(found, entryEditLockDuration)) {
          showToast(t("card.entryEditLocked"));
          return;
        }
        setEditing3dEntry(found);
        navigateTo(`/edit3d/${id}`);
      }}
      onDelete3dEntry={handleDelete3dEntry}
    />
  );

  return (
    <>
      <Topbar
        key={location.key}
        path={path}
        titleText={titleText}
        isScrolled={isScrolled}
        onBack={handleBack}
        onNavigate={(target) => {
          if (target === "/") {
            setHomeTab("daily");
            setEditing3dEntry(null);
            setActiveDraft2d(null);
            setActiveDraft3d(null);
          }
          navigateTo(target);
        }}
      />

      <main
        className="lg-container lg-safe-area"
        id="appRoot"
        ref={appRootRef}
      >
        <RouteErrorBoundary key={location.key}>
          <Suspense
            fallback={
              <div
                style={{
                  display: "grid",
                  minHeight: "40vh",
                  placeItems: "center",
                }}
              >
                <LoadingIndicator label="Loading page" size="medium" />
              </div>
            }
          >
            <Routes>
            <Route path="/" element={renderHomeView()} />
            <Route
              path="/trash"
              element={
                <TrashView
                  onDataChanged={loadLedgerData}
                  onToast={showToast}
                  isScrolled={isScrolled}
                />
              }
            />
            <Route
              path="/yearly"
              element={
                <YearlySummaryView entries={entries} entries3d={entries3d} />
              }
            />

            <Route path="/user-guide" element={<UserGuideView />} />

            <Route
              path="/create"
              element={
                <CalcFormView
                  customers={customers}
                  entries={entries}
                  entries3d={entries3d}
                  editingEntry={null}
                  draft={activeDraft2d}
                  defaultDate={selectedDate}
                  onConfirmSave={handleConfirmCalcSave}
                  onSaveDraft={({ draftId, draftItem }) =>
                    handleSaveDraft({
                      kind: "2d",
                      draftId,
                      draftItem,
                    })
                  }
                  onToast={showToast}
                  isScrolled={isScrolled}
                />
              }
            />

            <Route
              path="/create3d"
              element={
                <Calc3dFormView
                  customers={customers}
                  entries={entries}
                  entries3d={entries3d}
                  editingEntry={null}
                  draft={activeDraft3d}
                  defaultDate={selectedDate}
                  onConfirmSave={handleConfirm3dSave}
                  onSaveDraft={({ draftId, draftItem }) =>
                    handleSaveDraft({
                      kind: "3d",
                      draftId,
                      draftItem,
                    })
                  }
                  onToast={showToast}
                  isScrolled={isScrolled}
                />
              }
            />

            <Route
              path="/edit3d/:id"
              element={
                <Calc3dFormView
                  customers={customers}
                  entries={entries}
                  entries3d={entries3d}
                  editingEntry={editing3dEntry}
                  defaultDate={selectedDate}
                  onConfirmSave={handleConfirm3dSave}
                  onToast={showToast}
                  isScrolled={isScrolled}
                />
              }
            />

            <Route
              path="/edit/:id"
              element={
                <EditCalcRoute
                  customers={customers}
                  entries={entries}
                  entries3d={entries3d}
                  defaultDate={selectedDate}
                  onConfirmSave={handleConfirmCalcSave}
                  onToast={showToast}
                  isScrolled={isScrolled}
                />
              }
            />

            <Route
              path="/customers"
              element={
                <CustomersView
                  customers={customers}
                  editingCustomerId={editingCustomerId}
                  onSetEditingId={(id) => {
                    haptic("light");
                    setEditingCustomerId(id);
                  }}
                  onSaveCustomer={handleSaveCustomer}
                  onDeleteCustomer={handleDeleteCustomer}
                  onToast={showToast}
                  isScrolled={isScrolled}
                />
              }
            />

            <Route
              path="/settings"
              element={
                <SettingsView
                  theme={theme}
                  accent={accent}
                  font={font}
                  printerSettings={printerSettings}
                  onUpdatePrinterSettings={(updates) =>
                    setPrinterSettings((current) =>
                      normalizePrinterSettings({ ...current, ...updates }),
                    )
                  }
                  entryEditLockDuration={entryEditLockDuration}
                  onChangeEntryEditLockDuration={setEntryEditLockDuration}
                  startWeekMarker={startWeekMarker}
                  onChangeStartWeekMarker={setStartWeekMarker}
                  holidayDates={holidayDates}
                  onChangeHolidayDates={setHolidayDates}
                  customersCount={customers.length}
                  entriesCount={entries.length}
                  entries3dCount={entries3d.length}
                  onToggleTheme={handleToggleTheme}
                  onSelectAccent={(c) => {
                    haptic("light");
                    setAccent(c);
                  }}
                  onSelectFont={(f) => {
                    haptic("light");
                    setFont(f);
                  }}
                  onDeleteAllCalculations={handleDeleteAllCalculations}
                  onDeleteAllCustomers={handleDeleteAllCustomers}
                  onRestoreComplete={handleRestoreComplete}
                  onToast={showToast}
                  isScrolled={isScrolled}
                />
              }
            />

            <Route
              path="/settings/:category"
              element={
                <SettingsView
                  theme={theme}
                  accent={accent}
                  font={font}
                  printerSettings={printerSettings}
                  onUpdatePrinterSettings={(updates) =>
                    setPrinterSettings((current) =>
                      normalizePrinterSettings({ ...current, ...updates }),
                    )
                  }
                  entryEditLockDuration={entryEditLockDuration}
                  onChangeEntryEditLockDuration={setEntryEditLockDuration}
                  startWeekMarker={startWeekMarker}
                  onChangeStartWeekMarker={setStartWeekMarker}
                  holidayDates={holidayDates}
                  onChangeHolidayDates={setHolidayDates}
                  customersCount={customers.length}
                  entriesCount={entries.length}
                  entries3dCount={entries3d.length}
                  onToggleTheme={handleToggleTheme}
                  onSelectAccent={(c) => {
                    haptic("light");
                    setAccent(c);
                  }}
                  onSelectFont={(f) => {
                    haptic("light");
                    setFont(f);
                  }}
                  onDeleteAllCalculations={handleDeleteAllCalculations}
                  onDeleteAllCustomers={handleDeleteAllCustomers}
                  onRestoreComplete={handleRestoreComplete}
                  onToast={showToast}
                  isScrolled={isScrolled}
                />
              }
            />

            <Route path="*" element={renderHomeView()} />
            </Routes>
          </Suspense>
        </RouteErrorBoundary>
      </main>

      {Capacitor.isNativePlatform() && (
        <BiometricLockOverlay
          isLocked={isLocked}
          unlocking={unlocking}
          onUnlock={triggerUnlock}
        />
      )}

      <UpdatePromptModal
        enabled={!isLocked}
        onVisibilityChange={setUpdateModalOpen}
      />
      {developerMode && activeErrorLog && (
        <div
          className="lg-modal-backdrop is-open"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setActiveErrorLog(null);
            }
          }}
        >
          <section
            className="lg-modal lg-modal--diagnostics"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="ledger-error-title"
          >
            <button
              type="button"
              className="lg-modal__floating-action"
              aria-label="Clear diagnostic error log"
              onClick={() => {
                try {
                  clearDiagnosticHistory();
                  setActiveErrorLog(null);
                  setLedgerLoadError(null);
                  showToast("Error log cleared");
                } catch (error) {
                  showToast(error.message || "Could not clear error log");
                }
              }}
            >
              <Trash2 size={15} aria-hidden="true" />
              <span>Clear</span>
            </button>
            <header className="lg-modal__head">
              <h2 className="lg-modal__title" id="ledger-error-title">
                {activeErrorLog.source === "db-recovery"
                  ? "Ledger recovery error"
                  : "Application error"}
              </h2>
            </header>
            <div className="lg-modal__body">
              <pre className="lg-preview-box lg-preview-box--wrapped">
                {JSON.stringify(activeErrorLog, null, 2)}
              </pre>
            </div>
            <footer className="lg-modal__foot lg-modal__foot--wrap">
              <button
                type="button"
                className="lg-modal__btn"
                onClick={async () => {
                  try {
                    await copyDiagnosticError(activeErrorLog);
                    showToast("Error details copied");
                  } catch (error) {
                    showToast(error?.message || "Could not copy error");
                  }
                }}
              >
                Copy Error
              </button>
              <button
                type="button"
                className="lg-modal__btn"
                aria-label="Dismiss error details"
                onClick={() => setActiveErrorLog(null)}
              >
                Dismiss
              </button>
              {activeErrorLog.source === "db-recovery" && (
                <>
                  <button
                    type="button"
                    className="lg-modal__btn"
                    disabled={resettingLedger}
                    onClick={forceRetryLedgerLoad}
                  >
                    {resettingLedger ? "Retrying…" : "Force Reset & Retry"}
                  </button>
                  <button
                    type="button"
                    className="lg-modal__btn lg-modal__btn--primary"
                    disabled={resettingLedger}
                    onClick={() => backupFileInputRef.current?.click()}
                  >
                    Import JSON Backup
                  </button>
                  <input
                    ref={backupFileInputRef}
                    type="file"
                    accept="application/json,.json"
                    hidden
                    onChange={handleImportBackupFileChange}
                  />
                </>
              )}
            </footer>
          </section>
        </div>
      )}
      <Modal modal={modal} onClose={() => setModal(null)} />
      <Toast message={toastMsg} />

      {undoAction && (
        <div className="lg-undo-toast" role="status" aria-live="polite">
          <span className="lg-undo-toast__message">
            {toastMsg || t("undo.deleted")}
          </span>
          <button
            type="button"
            className="lg-pill-btn lg-pill-btn--tint"
            onClick={handleUndoDelete}
          >
            <span>{t("undo.action")}</span>
            <span
              className="lg-undo-countdown"
              aria-label={t("undo.secondsRemaining", { count: undoSeconds })}
            >
              {undoSeconds}s
            </span>
          </button>
        </div>
      )}
    </>
  );
}

export default function App() {
  return (
    <HashRouter>
      <LedgerShell />
    </HashRouter>
  );
}
