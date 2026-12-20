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
} from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import { App as CapacitorApp } from "@capacitor/app";
import { SplashScreen } from "@capacitor/splash-screen";
import { Haptics, ImpactStyle } from "@capacitor/haptics";
import Topbar from "./components/Topbar";
import Modal from "./components/Modal";
import Toast from "./components/Toast";
import BiometricLockOverlay from "./components/BiometricLockOverlay";
import UpdatePromptModal from "./components/common/UpdatePromptModal";
import LoadingIndicator from "./components/LoadingIndicator";
import HomeView from "./views/HomeView";
import {
	initLedgerDB,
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
	restoreLedgerData,
	restoreLedgerDataBatch,
	loadPrefs,
	savePrefs,
} from "./db/ledgerDb";
import {
	getBiometricSetting,
	getBiometricGraceMs,
	promptBiometricUnlock,
} from "./utils/biometricLock";
import { getStartWeekMarker } from "./utils/startWeekMarker";
import { getHolidayDates } from "./utils/holidayDates";
import { SETTINGS_RESTORED_EVENT } from "./utils/settingsBackup";
import { syncStatusBar } from "./utils/statusBar";
import { getTodayISO, formatSlashDate } from "./utils/ledgerCalc";

const EditCalcRoute = lazy(() => import("./components/EditCalcRoute"));
const CalcFormView = lazy(() => import("./views/CalcFormView"));
const Calc3dFormView = lazy(() => import("./views/Calc3dFormView"));
const CustomersView = lazy(() => import("./views/CustomersView"));
const SettingsView = lazy(() => import("./views/SettingsView"));

const HAPTIC_STORAGE_KEY = "ledger_haptic_enabled";
const UNDO_TIMEOUT_MS = 5000;

const ROUTE_TITLES = {
	"/create": "New 2D Calculation",
	"/create3d": "New 3D Calculation",
	"/customers": "Customers",
	"/settings": "Settings",
};

const HOME_TAB_TITLES = {
	daily: "2D Entries",
	compound: "Compound",
	"3d": "Lottery 3D",
};

const SETTINGS_CATEGORY_TITLES = {
	appearance: "Appearance & Feedback",
	calendar: "Calendar & Schedule",
	security: "Security & Backup",
	about: "About & Support",
	danger: "Data Management",
};

function isHapticSettingEnabled() {
	try {
		const raw = localStorage.getItem(HAPTIC_STORAGE_KEY);
		return raw === null ? true : raw === "true";
	} catch {
		return true;
	}
}

function getPageTitle(path, tab) {
	if (path.startsWith("/settings/")) {
		const categoryKey = path.split("/")[2];
		return SETTINGS_CATEGORY_TITLES[categoryKey] || "Settings";
	}
	if (path.startsWith("/edit/")) return "Edit 2D Calculation";
	if (path.startsWith("/edit3d/")) return "Edit 3D Calculation";
	if (ROUTE_TITLES[path]) return ROUTE_TITLES[path];
	if (path === "/") return HOME_TAB_TITLES[tab] || "Calculations";
	return HOME_TAB_TITLES[tab] || "Calculations";
}

function LedgerShell() {
	const navigate = useNavigate();
	const location = useLocation();
	const path = location.pathname || "/";

	const initialPrefs = loadPrefs();
	const appRootRef = useRef(null);
	const scrollTopRef = useRef({ winScrollY: 0, rootScrollY: 0 });
	const undoTimerRef = useRef(null);

	const [isScrolled, setIsScrolled] = useState(false);
	const [theme, setTheme] = useState(initialPrefs.theme || "dark");
	const [accent, setAccent] = useState(initialPrefs.accent || "blue");
	const [font, setFont] = useState(initialPrefs.font || "nunito");
	const [startWeekMarker, setStartWeekMarker] = useState(() =>
		getStartWeekMarker(),
	);
	const [holidayDates, setHolidayDates] = useState(() => getHolidayDates());
	const [customers, setCustomers] = useState([]);
	const [entries, setEntries] = useState([]);
	const [entries3d, setEntries3d] = useState([]);
	const [editing3dEntry, setEditing3dEntry] = useState(null);
	const [homeTab, setHomeTab] = useState("daily");
	const [selectedDate, setSelectedDate] = useState(getTodayISO);
	const [showAllDates, setShowAllDates] = useState(false);
	const [editingCustomerId, setEditingCustomerId] = useState(null);
	const [modal, setModal] = useState(null);
	const [toastMsg, setToastMsg] = useState("");
	const [ledgerLoadError, setLedgerLoadError] = useState(null);
	const [resettingLedger, setResettingLedger] = useState(false);
	const [undoAction, setUndoAction] = useState(null);
	const [undoSeconds, setUndoSeconds] = useState(0);
	const [isLocked, setIsLocked] = useState(() => getBiometricSetting());
	const [unlocking, setUnlocking] = useState(false);
	const [updateModalOpen, setUpdateModalOpen] = useState(false);

	const lastBackPressRef = useRef(0);
	const unlockingRef = useRef(false);
	const backgroundAtRef = useRef(null);
	const justUnlockedAtRef = useRef(0);

	const isAnyModalOpen = Boolean(modal) || isLocked || updateModalOpen;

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

		const syncFontMode = async () => {
			const isOnline = typeof navigator !== "undefined" && navigator.onLine;
			root.setAttribute("data-ios-font", font);

			if (!isOnline) {
				root.classList.remove("font-online");
				root.classList.add("font-offline");
				return;
			}

			try {
				if (font === "dm-sans" && document.fonts?.load) {
					await document.fonts.load('400 16px "DM Sans"');
				}
			} catch {
				// Fallback to system font if font load fails
			}

			root.classList.remove("font-offline");
			root.classList.add("font-online");
		};

		syncFontMode();

		window.addEventListener("online", syncFontMode);
		window.addEventListener("offline", syncFontMode);

		return () => {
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
		if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)
			return;
		try {
			if (Capacitor.isNativePlatform()) {
				const map = {
					light: ImpactStyle.Light,
					selection: ImpactStyle.Medium,
					medium: ImpactStyle.Heavy,
				};
				await Haptics.impact({ style: map[style] || ImpactStyle.Light });
			} else if (typeof navigator.vibrate === "function") {
				navigator.vibrate(
					style === "light" ? 8 : style === "selection" ? 10 : 16,
				);
			}
		} catch (error) {
			console.error("Haptic feedback error:", error);
		}
	}, []);

	useEffect(() => {
		document.documentElement.setAttribute("data-ios-theme", theme);
		document.documentElement.setAttribute("data-ios-accent", accent);
		try {
			savePrefs({ theme, accent, font });
		} catch (error) {
			console.error("Failed to persist appearance settings:", error);
			queueMicrotask(() =>
				showToast("Could not save appearance settings"),
			);
		}
		syncStatusBar({ theme, accent });
	}, [theme, accent, font, showToast]);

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
		const [custList, entryList, entry3dList] = await Promise.all([
			getCustomers(),
			getEntries(),
			typeof get3dEntries === "function" ? get3dEntries() : [],
		]);
		setCustomers(custList);
		setEntries(entryList);
		setEntries3d(Array.isArray(entry3dList) ? entry3dList : []);
		setLedgerLoadError(null);
	}, []);

	const retryLedgerLoad = useCallback(async () => {
		try {
			await loadLedgerData();
			showToast("Ledger data loaded");
		} catch (error) {
			const code = error?.code || "LEDGER_INIT_UNKNOWN";
			const stage = error?.stage || "startup";
			setLedgerLoadError({ code, stage });
			console.error(`Ledger retry failed [${code}/${stage}]:`, error);
			showToast(
				import.meta.env.DEV
					? `Could not load ledger data [${code}/${stage}]`
					: "Could not load ledger data",
			);
		}
	}, [loadLedgerData, showToast]);

	const resetLedger = useCallback(async () => {
		if (
			!window.confirm(
				"Delete all local ledger data and recreate a fresh database? Initial sample records may be restored. Google Drive backups and app settings will be kept.",
			)
		) {
			return;
		}

		setResettingLedger(true);
		try {
			await resetLedgerDatabase();
			await loadLedgerData();
			showToast("Local ledger database reset");
		} catch (error) {
			const code = error?.code || "NATIVE_DB_RESET_FAILED";
			const stage = error?.stage || "reset_database";
			setLedgerLoadError({ code, stage });
			console.error(`Ledger reset failed [${code}/${stage}]:`, error);
			showToast(
				import.meta.env.DEV
					? `Could not reset ledger data [${code}/${stage}]`
					: "Could not reset ledger data",
			);
		} finally {
			setResettingLedger(false);
		}
	}, [loadLedgerData, showToast]);

	useEffect(() => {
		(async () => {
			try {
				await loadLedgerData();
			} catch (error) {
				const code = error?.code || "LEDGER_INIT_UNKNOWN";
				const stage = error?.stage || "startup";
				setLedgerLoadError({ code, stage });
				console.error(
					`Ledger initialization failed [${code}/${stage}]:`,
					error,
				);
				showToast(
					import.meta.env.DEV
						? `Could not load ledger data [${code}/${stage}]`
						: "Could not load ledger data",
				);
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
		// eslint-disable-next-line react-hooks/exhaustive-deps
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
						if (
							!unlockingRef.current &&
							backgroundAtRef.current === null
						) {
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
			haptic("light");
			navigate(targetRoute);
		},
		[haptic, navigate],
	);

	useEffect(() => {
		if (!Capacitor.isNativePlatform()) return;

		let listenerHandle;
		let cancelled = false;
		(async () => {
			try {
				const handle = await CapacitorApp.addListener("backButton", () => {
				if (isLocked) return;

				if (modal) {
					haptic("light");
					setModal(null);
					return;
				}

				if (path !== "/") {
					haptic("light");
					setEditing3dEntry(null);
					navigate("/");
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
				});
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
	}, [path, modal, isLocked, haptic, navigate, showToast]);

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
				showToast("2D card restored");
			} else if (currentUndo.type === "3d") {
				const saved = await upsert3dEntry(restoredItem);
				setEntries3d((list) => {
					const exists = list.some((e) => e.id === saved.id);
					return exists
						? list.map((e) => (e.id === saved.id ? saved : e))
						: [saved, ...list];
				});
				showToast("3D card restored");
			} else if (currentUndo.type === "customer") {
				const saved = await upsertCustomer(restoredItem);
				setCustomers((list) => {
					const exists = list.some((c) => c.id === saved.id);
					return exists
						? list.map((c) => (c.id === saved.id ? saved : c))
						: [...list, saved];
				});
				showToast("Customer restored");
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
				showToast("All calculations restored");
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
				showToast("All customers restored");
			}
		} catch (error) {
			console.error("Undo restore error:", error);
			showToast("Undo failed");
		}
	}, [undoAction, clearUndoTimer, haptic, showToast]);

	const titleText = getPageTitle(path, homeTab);

	const handleConfirmCalcSave = ({
		editingEntry: prev,
		draftItem,
		previewText,
	}) => {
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
					const created = {
						...draftItem,
						createdAt: draftItem.createdAt || new Date().toISOString(),
						deletedAt: null,
						edited: false,
						editedAt: null,
					};
					await upsertEntry(created);
					setEntries((list) => [created, ...list]);
					setSelectedDate(draftItem.originalDate);
					setShowAllDates(false);
					showToast("Calculation created");
				}
				setHomeTab("daily");
				navigateTo("/");
			},
		});
	};

	const handleDeleteEntry = (item) => {
		haptic("selection");
		setModal({
			title: "Delete Calculation?",
			subtitle: `${item.customerName} · ${formatSlashDate(
				item.originalDate,
			)}`,
			message:
				"Move this calculation card to sync tombstones? You can undo for 5 seconds.",
			confirmLabel: "Delete",
			danger: true,
			onConfirm: async () => {
				haptic("medium");
				await deleteEntryById(item.id);
				setEntries((list) => list.filter((e) => e.id !== item.id));
				showToast("Card deleted", { type: "2d", item });
			},
		});
	};

	const handleConfirm3dSave = ({
		editingEntry: prev,
		draftItem,
		previewText,
	}) => {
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
					const created = {
						...draftItem,
						createdAt: draftItem.createdAt || new Date().toISOString(),
						deletedAt: null,
						edited: false,
						editedAt: null,
					};
					if (typeof upsert3dEntry === "function") {
						await upsert3dEntry(created);
					}
					setEntries3d((list) => [created, ...list]);
					setEditing3dEntry(null);
					setSelectedDate(draftItem.originalDate);
					setShowAllDates(false);
					showToast("3D calculation created");
				}
				setHomeTab("3d");
				navigateTo("/");
			},
		});
	};

	const handleDelete3dEntry = (item) => {
		haptic("selection");
		setModal({
			title: "Delete 3D Calculation?",
			subtitle: `${item.customerName} · ${formatSlashDate(
				item.originalDate,
			)}`,
			message:
				"Move this 3D calculation card to sync tombstones? You can undo for 5 seconds.",
			confirmLabel: "Delete",
			danger: true,
			onConfirm: async () => {
				haptic("medium");
				if (typeof delete3dEntryById === "function") {
					await delete3dEntryById(item.id);
				}
				setEntries3d((list) => list.filter((e) => e.id !== item.id));
				showToast("3D card deleted", { type: "3d", item });
			},
		});
	};

	const handleSaveCustomer = async (payload, isEdit) => {
		haptic("medium");
		await upsertCustomer({ ...payload, deletedAt: null });
		setCustomers((list) => {
			if (isEdit)
				return list.map((c) => (c.id === payload.id ? payload : c));
			return [...list, payload];
		});
		if (isEdit) setEditingCustomerId(null);
		showToast(isEdit ? "Customer updated" : "Customer added");
	};

	const handleDeleteCustomer = (id) => {
		const target = customers.find((c) => c.id === id);
		if (!target) return;

		haptic("selection");
		setModal({
			title: "Delete Customer?",
			subtitle: `${target.name}${
				target.telegram || target.phoneNo
					? ` · ${target.telegram || target.phoneNo}`
					: ""
			}`,
			message:
				"Are you sure you want to delete this customer? Existing calculation entries will remain.",
			confirmLabel: "Delete",
			danger: true,
			onConfirm: async () => {
				haptic("medium");
				await deleteCustomerById(id);
				setCustomers((list) => list.filter((c) => c.id !== id));
				if (editingCustomerId === id) setEditingCustomerId(null);
				showToast("Customer deleted", { type: "customer", item: target });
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
		showToast("All calculations marked deleted", {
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
		showToast("All customers marked deleted", {
			type: "all-customers",
			customers: current,
		});
	};

	const handleRestoreComplete = useCallback((restored) => {
		if (!restored) return;
		if (restored.type === "settings") {
			const prefs = loadPrefs();
			setTheme(prefs.theme || "dark");
			setAccent(prefs.accent || "blue");
			setFont(prefs.font || "nunito");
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
		setEditingCustomerId(null);
	}, []);

	const renderHomeView = () => (
		<HomeView
			customers={customers}
			entries={entries}
			entries3d={entries3d}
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
				navigateTo(`/edit/${id}`);
			}}
			onDeleteEntry={handleDeleteEntry}
			onCreateClick={() => {
				setHomeTab("daily");
				navigateTo("/create");
			}}
			onCreate3dClick={() => {
				setHomeTab("3d");
				setEditing3dEntry(null);
				navigateTo("/create3d");
			}}
			onEdit3dEntry={(id) => {
				setHomeTab("3d");
				const found = entries3d.find((e) => e.id === id) || null;
				setEditing3dEntry(found);
				navigateTo(`/edit3d/${id}`);
			}}
			onDelete3dEntry={handleDelete3dEntry}
		/>
	);

	return (
		<>
			<Topbar
				path={path}
				titleText={titleText}
				isScrolled={isScrolled}
				onNavigate={(target) => {
					if (target === "/") setEditing3dEntry(null);
					navigateTo(target);
				}}
			/>

			<main className="ios-container" id="appRoot" ref={appRootRef}>
				{ledgerLoadError && (
					<div
						role="alert"
						className="ios-group"
						style={{
							display: "flex",
							alignItems: "center",
							justifyContent: "space-between",
							gap: "0.75rem",
							padding: "0.85rem",
							marginBottom: "0.75rem",
						}}
					>
						<div className="ios-setting-desc">
							Ledger unavailable ({ledgerLoadError.code}/
							{ledgerLoadError.stage}). Retry, or open Settings to
							import a backup.
						</div>
						<div style={{ display: "flex", gap: "0.5rem", flexShrink: 0, flexWrap: "wrap" }}>
							<button
								type="button"
								className="ios-pill-btn"
								disabled={resettingLedger}
								onClick={retryLedgerLoad}
							>
								Retry
							</button>
							<button
								type="button"
								className="ios-pill-btn ios-pill-btn--tint"
								disabled={resettingLedger}
								onClick={() => navigateTo("/settings")}
							>
								Settings
							</button>
							<button
								type="button"
								className="ios-pill-btn"
								disabled={resettingLedger}
								onClick={resetLedger}
							>
								{resettingLedger ? "Resetting…" : "Reset Database"}
							</button>
						</div>
					</div>
				)}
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
							path="/create"
							element={
								<CalcFormView
									customers={customers}
									editingEntry={null}
									defaultDate={selectedDate}
									onConfirmSave={handleConfirmCalcSave}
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
								editingEntry={null}
								defaultDate={selectedDate}
								onConfirmSave={handleConfirm3dSave}
								onCancel={() => {
									setHomeTab("3d");
									navigateTo("/");
								}}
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
								editingEntry={editing3dEntry}
								defaultDate={selectedDate}
								onConfirmSave={handleConfirm3dSave}
								onCancel={() => {
									setHomeTab("3d");
									setEditing3dEntry(null);
									navigateTo("/");
								}}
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
								startWeekMarker={startWeekMarker}
								onChangeStartWeekMarker={setStartWeekMarker}
								holidayDates={holidayDates}
								onChangeHolidayDates={setHolidayDates}
								customersCount={customers.length}
								entriesCount={entries.length}
								entries3dCount={entries3d.length}
								onToggleTheme={() => {
									haptic("selection");
									setTheme((t) => (t === "dark" ? "light" : "dark"));
								}}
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
								startWeekMarker={startWeekMarker}
								onChangeStartWeekMarker={setStartWeekMarker}
								holidayDates={holidayDates}
								onChangeHolidayDates={setHolidayDates}
								customersCount={customers.length}
								entriesCount={entries.length}
								entries3dCount={entries3d.length}
								onToggleTheme={() => {
									haptic("selection");
									setTheme((t) =>
										t === "dark" ? "light" : "dark",
									);
								}}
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
			<Modal modal={modal} onClose={() => setModal(null)} />
			<Toast message={toastMsg} />

			{undoAction && (
				<div
					className="ios-undo-toast"
					role="status"
					aria-live="polite"
				>
					<span className="ios-undo-toast__message">
						{toastMsg || "Deleted"}
					</span>
					<button
						type="button"
						className="ios-pill-btn ios-pill-btn--tint"
						onClick={handleUndoDelete}
					>
						<span>Undo</span>
						<span
							className="ios-undo-countdown"
							aria-label={`${undoSeconds} seconds remaining`}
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
