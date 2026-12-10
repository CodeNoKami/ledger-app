import { useEffect, useState, useCallback, useRef } from "react";
import {
	HashRouter,
	Routes,
	Route,
	useNavigate,
	useLocation,
	useParams,
} from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import { App as CapacitorApp } from "@capacitor/app";
import { SplashScreen } from "@capacitor/splash-screen";
import { Haptics, ImpactStyle } from "@capacitor/haptics";
import { Fingerprint, Lock } from "lucide-react";
import Topbar from "./components/Topbar";
import Modal from "./components/Modal";
import Toast from "./components/Toast";
import HomeView from "./views/HomeView";
import CalcFormView from "./views/CalcFormView";
import CustomersView from "./views/CustomersView";
import SettingsView from "./views/SettingsView";
import {
	initLedgerDB,
	getCustomers,
	upsertCustomer,
	deleteCustomerById,
	deleteAllCustomers,
	getEntries,
	upsertEntry,
	deleteEntryById,
	deleteAllEntries,
	loadPrefs,
	savePrefs,
} from "./db/ledgerDb";
import {
	getBiometricSetting,
	promptBiometricUnlock,
} from "./utils/biometricLock";
import { syncStatusBar } from "./utils/statusBar";
import { getTodayISO, formatSlashDate } from "./utils/ledgerCalc";

const HAPTIC_STORAGE_KEY = "ledger_haptic_enabled";

function isHapticSettingEnabled() {
	try {
		const raw = localStorage.getItem(HAPTIC_STORAGE_KEY);
		return raw === null ? true : raw === "true";
	} catch {
		return true;
	}
}

function EditCalcRoute({
	customers,
	entries,
	defaultDate,
	onConfirmSave,
	onToast,
}) {
	const { id } = useParams();
	const editingEntry = entries.find((item) => item.id === id) || null;

	return (
		<CalcFormView
			customers={customers}
			editingEntry={editingEntry}
			defaultDate={defaultDate}
			onConfirmSave={onConfirmSave}
			onToast={onToast}
		/>
	);
}

function LedgerShell() {
	const navigate = useNavigate();
	const location = useLocation();
	const path = location.pathname || "/";

	const initialPrefs = loadPrefs();

	const [isScrolled, setIsScrolled] = useState(false);
	const [theme, setTheme] = useState(initialPrefs.theme || "dark");
	const [accent, setAccent] = useState(initialPrefs.accent || "blue");
	const [customers, setCustomers] = useState([]);
	const [entries, setEntries] = useState([]);
	const [selectedDate, setSelectedDate] = useState(getTodayISO);
	const [showAllDates, setShowAllDates] = useState(false);
	const [editingCustomerId, setEditingCustomerId] = useState(null);
	const [modal, setModal] = useState(null);
	const [toastMsg, setToastMsg] = useState("");
	const [isLocked, setIsLocked] = useState(() => getBiometricSetting());
	const [unlocking, setUnlocking] = useState(false);

	const lastBackPressRef = useRef(0);
	const unlockingRef = useRef(false);
	const wasBackgroundRef = useRef(false);
	const justUnlockedAtRef = useRef(0);

	const showToast = useCallback((msg) => {
		setToastMsg(msg);
	}, []);

	useEffect(() => {
		const root = document.documentElement;

		const syncFontMode = async () => {
			const isOnline = typeof navigator !== "undefined" && navigator.onLine;

			if (!isOnline) {
				root.classList.remove("font-online");
				root.classList.add("font-offline");
				return;
			}

			try {
				if (document.fonts?.load) {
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
	}, []);

	useEffect(() => {
		if (!toastMsg) return;
		const t = setTimeout(() => setToastMsg(""), 1800);
		return () => clearTimeout(t);
	}, [toastMsg]);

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
		savePrefs({ theme, accent });
		syncStatusBar({ theme, accent });
	}, [theme, accent]);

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
				wasBackgroundRef.current = false;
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

	useEffect(() => {
		(async () => {
			try {
				await initLedgerDB();
				const [custList, entryList] = await Promise.all([
					getCustomers(),
					getEntries(),
				]);
				setCustomers(custList);
				setEntries(entryList);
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
	}, []);

	// Lock when genuinely sent to background; prompt unlock only on resume from background
	useEffect(() => {
		if (!Capacitor.isNativePlatform()) return;

		let stateListenerHandle;
		(async () => {
			stateListenerHandle = await CapacitorApp.addListener(
				"appStateChange",
				async ({ isActive }) => {
					if (!getBiometricSetting()) {
						wasBackgroundRef.current = false;
						setIsLocked(false);
						return;
					}

					if (!isActive) {
						if (!unlockingRef.current) {
							wasBackgroundRef.current = true;
							setIsLocked(true);
						}
						return;
					}

					if (
						isActive &&
						wasBackgroundRef.current &&
						!unlockingRef.current
					) {
						wasBackgroundRef.current = false;
						await triggerUnlock();
					}
				},
			);
		})();

		return () => {
			stateListenerHandle?.remove();
		};
	}, [triggerUnlock]);

	useEffect(() => {
		const onScroll = () => setIsScrolled(window.scrollY > 28);
		window.addEventListener("scroll", onScroll, { passive: true });
		return () => window.removeEventListener("scroll", onScroll);
	}, []);

	const navigateTo = useCallback(
		(targetRoute) => {
			haptic("light");
			navigate(targetRoute);
		},
		[haptic, navigate],
	);

	// 1. Hardware Back Button Handler
	useEffect(() => {
		if (!Capacitor.isNativePlatform()) return;

		let listenerHandle;
		(async () => {
			listenerHandle = await CapacitorApp.addListener("backButton", () => {
				if (isLocked) return;

				if (modal) {
					haptic("light");
					setModal(null);
					return;
				}

				if (path !== "/") {
					haptic("light");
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
		})();

		return () => {
			listenerHandle?.remove();
		};
	}, [path, modal, isLocked, haptic, navigate, showToast]);

	const isEditRoute = path.startsWith("/edit/");
	const titleText =
		path === "/create"
			? "New Calculation"
			: isEditRoute
			? "Edit Calculation"
			: path === "/customers"
			? "Customers"
			: path === "/settings"
			? "Settings"
			: "Calculations";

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
						edited: false,
						editedAt: null,
					};
					await upsertEntry(created);
					setEntries((list) => [created, ...list]);
					setSelectedDate(draftItem.originalDate);
					setShowAllDates(false);
					showToast("Calculation created");
				}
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
				"Are you sure you want to delete this calculation card? This action cannot be undone.",
			confirmLabel: "Delete",
			danger: true,
			onConfirm: async () => {
				haptic("medium");
				await deleteEntryById(item.id);
				setEntries((list) => list.filter((e) => e.id !== item.id));
				showToast("Card deleted");
			},
		});
	};

	const handleSaveCustomer = async (payload, isEdit) => {
		haptic("medium");
		await upsertCustomer(payload);
		setCustomers((list) => {
			if (isEdit)
				return list.map((c) => (c.id === payload.id ? payload : c));
			return [...list, payload];
		});
		if (isEdit) setEditingCustomerId(null);
		showToast(isEdit ? "Customer updated" : "Customer added");
	};

	const handleDeleteCustomer = async (id) => {
		haptic("selection");
		await deleteCustomerById(id);
		setCustomers((list) => list.filter((c) => c.id !== id));
		if (editingCustomerId === id) setEditingCustomerId(null);
		showToast("Customer deleted");
	};

	const handleDeleteAllCalculations = async () => {
		await deleteAllEntries();
		setEntries([]);
	};

	const handleDeleteAllCustomers = async () => {
		await deleteAllCustomers();
		setCustomers([]);
		setEditingCustomerId(null);
	};

	const handleRestoreComplete = useCallback((restored) => {
		if (!restored) return;
		if (Array.isArray(restored.customers)) {
			setCustomers(restored.customers);
		}
		if (Array.isArray(restored.entries)) {
			setEntries(restored.entries);
		}
		setEditingCustomerId(null);
	}, []);

	return (
		<>
			<Topbar
				path={path}
				titleText={titleText}
				isScrolled={isScrolled}
				onNavigate={navigateTo}
			/>

			<main className="ios-container" id="appRoot">
				<Routes>
					<Route
						path="/"
						element={
							<HomeView
								entries={entries}
								selectedDate={selectedDate}
								showAllDates={showAllDates}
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
								onEditEntry={(id) => navigateTo(`/edit/${id}`)}
								onDeleteEntry={handleDeleteEntry}
								onCreateClick={() => navigateTo("/create")}
							/>
						}
					/>

					<Route
						path="/create"
						element={
							<CalcFormView
								customers={customers}
								editingEntry={null}
								defaultDate={selectedDate}
								onConfirmSave={handleConfirmCalcSave}
								onToast={showToast}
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
							/>
						}
					/>

					<Route
						path="/settings"
						element={
							<SettingsView
								theme={theme}
								accent={accent}
								customersCount={customers.length}
								entriesCount={entries.length}
								onToggleTheme={() => {
									haptic("selection");
									setTheme((t) => (t === "dark" ? "light" : "dark"));
								}}
								onSelectAccent={(c) => {
									haptic("light");
									setAccent(c);
								}}
								onDeleteAllCalculations={handleDeleteAllCalculations}
								onDeleteAllCustomers={handleDeleteAllCustomers}
								onRestoreComplete={handleRestoreComplete}
								onToast={showToast}
							/>
						}
					/>

					<Route
						path="*"
						element={
							<HomeView
								entries={entries}
								selectedDate={selectedDate}
								showAllDates={showAllDates}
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
								onEditEntry={(id) => navigateTo(`/edit/${id}`)}
								onDeleteEntry={handleDeleteEntry}
								onCreateClick={() => navigateTo("/create")}
							/>
						}
					/>
				</Routes>
			</main>

			{isLocked && (
				<div className="ios-modal-backdrop is-open" style={{ zIndex: 999 }}>
					<div
						className="ios-modal"
						style={{ textAlign: "center", padding: "1.5rem" }}
					>
						<div
							style={{
								width: 48,
								height: 48,
								borderRadius: "999px",
								margin: "0 auto 0.75rem",
								display: "grid",
								placeItems: "center",
								background: "var(--ios-accent-soft)",
								color: "var(--ios-accent)",
							}}
						>
							<Lock size={22} />
						</div>
						<h3 className="ios-modal__title">Ledger Locked</h3>
						<p
							className="ios-modal__sub"
							style={{ marginTop: "0.35rem" }}
						>
							Authenticate with biometrics to continue
						</p>
						<button
							type="button"
							className="ios-chip is-active"
							style={{ marginTop: "1rem", justifyContent: "center" }}
							disabled={unlocking}
							onClick={triggerUnlock}
						>
							<Fingerprint size={16} />
							<span>{unlocking ? "Verifying..." : "Unlock Now"}</span>
						</button>
					</div>
				</div>
			)}

			<Modal modal={modal} onClose={() => setModal(null)} />
			<Toast message={toastMsg} />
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
