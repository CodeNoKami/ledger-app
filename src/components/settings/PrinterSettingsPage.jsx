import { useCallback, useEffect, useMemo, useState } from "react";
import {
	Bluetooth,
	ChevronDown,
	Printer,
	RefreshCw,
	Usb,
} from "lucide-react";
import ThermalPrinterSection from "./ThermalPrinterSection";
import { useOverlayStack } from "../../utils/overlayStack";
import { useI18n } from "../../i18n";
import { normalizePrinterSettings } from "../../utils/printerSettings";
import IosSegmentedSlider from "../IosSegmentedSlider";
import {
	connectBluetoothPrinter,
	connectLanPrinter,
	connectUsbPrinter,
	disconnectPrinter,
	getPrinterStatus,
	isAndroidPrinterAvailable,
	listBluetoothPrinters,
	listUsbPrinters,
} from "../../utils/nativeThermalPrinter";
import {
	createThermalReceiptHtml,
	printThermalReceipt,
} from "../../utils/thermalReceipt";

const TRANSPORTS = [
	{ value: "bluetooth", label: "Bluetooth" },
	{ value: "usb", label: "USB OTG" },
	{ value: "lan", label: "LAN" },
];
const PAPER_SIZES = [
	{ value: "58mm", label: "58mm" },
	{ value: "80mm", label: "80mm" },
];

const TEST_RECEIPT = {
	title: "LEDGER PRINTER TEST",
	customer: "Printer connection check",
	date: new Date().toLocaleDateString(),
	totalLabel: "Status",
	totalValue: "READY",
};

function getErrorMessage(error, t) {
	return error?.message || t("printer.operationFailed");
}

function getConfiguredPrinter(settings, t) {
	if (settings.printerTransport === "bluetooth") {
		return settings.bluetoothDeviceName || settings.bluetoothDeviceAddress
			? {
					name: settings.bluetoothDeviceName || t("printer.bluetoothPrinter"),
					address: settings.bluetoothDeviceAddress,
			  }
			: null;
	}
	if (settings.printerTransport === "usb") {
		return settings.usbDeviceName ||
			settings.usbVendorId !== null ||
			settings.usbProductId !== null
			? {
					name: settings.usbDeviceName || t("printer.usbPrinter"),
					vendorId: settings.usbVendorId,
					productId: settings.usbProductId,
			  }
			: null;
	}
	return settings.lanHost
		? {
				name: t("printer.lanPrinter"),
				host: settings.lanHost,
				port: settings.lanPort,
		  }
		: null;
}

function createTestReceipt(settings) {
	return {
		...TEST_RECEIPT,
		rows: [
			["Paper size", settings.paperSize],
			["Connection", "ESC/POS"],
		],
		paperSize: settings.paperSize,
		footerNote: settings.printFooterNote,
	};
}

const PREVIEW_RECEIPT_STYLES = `
	html, body { overflow: hidden !important; }
	@media screen {
		body { max-width: calc(100% - 4mm); padding: 2mm; }
		.row > .value {
			flex: 0 0 auto;
			max-width: 48%;
			white-space: nowrap;
			overflow-wrap: normal;
			word-break: normal;
		}
		.footer-note {
			overflow-wrap: break-word;
			word-break: normal;
		}
	}
`;

function createPreviewHtml(receipt) {
	return createThermalReceiptHtml(receipt).replace(
		"</style>",
		`${PREVIEW_RECEIPT_STYLES}</style>`,
	);
}

export default function PrinterSettingsPage({
	settings: rawSettings,
	onUpdateSettings,
	onToast,
}) {
	const { t } = useI18n();
	const settings = normalizePrinterSettings(rawSettings);
	const [picker, setPicker] = useState(null);
	const [connection, setConnection] = useState({
		connected: false,
		transport: "",
		printer: null,
	});
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const [lanHost, setLanHost] = useState(settings.lanHost);
	const [lanPort, setLanPort] = useState(String(settings.lanPort));
	const [previewExpanded, setPreviewExpanded] = useState(false);
	const { paperSize, printFooterNote } = settings;
	const previewReceipt = useMemo(
		() => createTestReceipt({ paperSize, printFooterNote }),
		[paperSize, printFooterNote],
	);
	const previewHtml = useMemo(
		() => createPreviewHtml(previewReceipt),
		[previewReceipt],
	);

	const closePicker = useCallback(() => setPicker(null), []);
	useOverlayStack(Boolean(picker), closePicker);

	useEffect(() => {
		setLanHost(settings.lanHost);
		setLanPort(String(settings.lanPort));
	}, [settings.lanHost, settings.lanPort]);

	useEffect(() => {
		if (!isAndroidPrinterAvailable()) return undefined;
		let active = true;
		const refresh = async () => {
			try {
				const status = await getPrinterStatus();
				if (active) setConnection(status);
			} catch (statusError) {
				if (active) setError(getErrorMessage(statusError, t));
			}
		};
		void refresh();
		const timer = window.setInterval(refresh, 2500);
		return () => {
			active = false;
			window.clearInterval(timer);
		};
	}, [t]);

	useEffect(() => {
		if (!picker) return undefined;
		const closeOnEscape = (event) => {
			if (event.key === "Escape") closePicker();
		};
		window.addEventListener("keydown", closeOnEscape);
		return () => window.removeEventListener("keydown", closeOnEscape);
	}, [picker, closePicker]);

	const updateSettings = (updates) => {
		onUpdateSettings?.(updates);
		setError("");
	};

	const showError = (operationError) => {
		const message = getErrorMessage(operationError, t);
		setError(message);
		onToast?.(message);
	};

	const openPicker = async (transport) => {
		setError("");
		setPicker({ transport, devices: [], loading: true, error: "" });
		try {
			const result =
				transport === "bluetooth"
					? await listBluetoothPrinters()
					: await listUsbPrinters();
			setPicker((current) =>
				current
					? { ...current, devices: result.devices || [], loading: false }
					: current,
			);
		} catch (pickerError) {
			setPicker((current) =>
				current
					? {
							...current,
							loading: false,
							error: getErrorMessage(pickerError, t),
					  }
					: current,
			);
		}
	};

	const connectSelectedDevice = async (device) => {
		setBusy(true);
		setError("");
		try {
			const status =
				picker.transport === "bluetooth"
					? await connectBluetoothPrinter(device)
					: await connectUsbPrinter(device);
			setConnection(status);
			if (picker.transport === "bluetooth") {
				updateSettings({
					printerTransport: "bluetooth",
					bluetoothDeviceAddress: device.address,
					bluetoothDeviceName: device.name,
				});
			} else {
				updateSettings({
					printerTransport: "usb",
					usbVendorId: device.vendorId,
					usbProductId: device.productId,
					usbDeviceName: device.name,
				});
			}
			setPicker(null);
			onToast?.(
				t("printer.printerNamedConnected", {
					name: device.name || t("printer.printer"),
				}),
			);
		} catch (connectError) {
			showError(connectError);
			setPicker((current) =>
				current
					? { ...current, error: getErrorMessage(connectError, t) }
					: current,
			);
		} finally {
			setBusy(false);
		}
	};

	const reconnect = async () => {
		setBusy(true);
		setError("");
		try {
			let status;
			if (settings.printerTransport === "bluetooth") {
				if (!settings.bluetoothDeviceAddress) {
					throw new Error(t("printer.choosePairedFirst"));
				}
				status = await connectBluetoothPrinter({
					address: settings.bluetoothDeviceAddress,
					name: settings.bluetoothDeviceName,
				});
			} else if (settings.printerTransport === "usb") {
				if (
					settings.usbVendorId === null ||
					settings.usbProductId === null
				) {
					throw new Error(t("printer.chooseUsbFirst"));
				}
				status = await connectUsbPrinter({
					vendorId: settings.usbVendorId,
					productId: settings.usbProductId,
					name: settings.usbDeviceName,
				});
			} else {
				if (!settings.lanHost) {
					throw new Error(t("printer.enterLanAddress"));
				}
				status = await connectLanPrinter(
					settings.lanHost,
					settings.lanPort,
				);
			}
			setConnection(status);
			onToast?.(t("printer.connectedToast"));
		} catch (connectError) {
			showError(connectError);
		} finally {
			setBusy(false);
		}
	};

	const disconnect = async () => {
		setBusy(true);
		try {
			setConnection(await disconnectPrinter());
			onToast?.(t("printer.disconnectedToast"));
		} catch (disconnectError) {
			showError(disconnectError);
		} finally {
			setBusy(false);
		}
	};

	const connectLan = async (event) => {
		event.preventDefault();
		const port = Number(lanPort);
		updateSettings({ printerTransport: "lan", lanHost, lanPort: port });
		setBusy(true);
		try {
			const status = await connectLanPrinter(lanHost.trim(), port);
			setConnection(status);
			onToast?.(t("printer.lanConnectedToast"));
		} catch (connectError) {
			showError(connectError);
		} finally {
			setBusy(false);
		}
	};

	const testPrint = async () => {
		setBusy(true);
		try {
			await printThermalReceipt(previewReceipt);
			onToast?.(t("printer.testSent"));
		} catch (printError) {
			showError(printError);
		} finally {
			setBusy(false);
		}
	};

	const activeTransport = connection.connected
		? connection.transport
		: settings.printerTransport;
	const savedPrinter = getConfiguredPrinter(settings, t);
	const activePrinter = connection.connected
		? connection.printer
		: savedPrinter || connection.printer;
	const transportLabel =
		activeTransport === "usb"
			? "USB"
			: activeTransport === "lan"
			? "LAN"
			: "Bluetooth";
	return (
		<div className="printer-settings-page">
			<ThermalPrinterSection
				enabled={settings.thermalPrinterEnabled}
				onChangeEnabled={(enabled) =>
					updateSettings({ thermalPrinterEnabled: enabled })
				}
				onToast={onToast}
			/>

			<div
				className="ios-section-label"
				data-setting-title="Printer Connection"
			>
				{t("printer.connection")}
			</div>
			<div className="ios-group">
				<div className="ios-group-row ios-group-row--col">
					<IosSegmentedSlider
						options={TRANSPORTS}
						value={settings.printerTransport}
						ariaLabel={t("printer.connectionLabel")}
						onChange={(printerTransport) =>
							updateSettings({ printerTransport })
						}
					/>
				</div>
				{settings.printerTransport === "lan" ? (
					<form
						className="ios-group-row ios-group-row--col"
						onSubmit={connectLan}
					>
						<label className="ios-setting-title" htmlFor="lanPrinterHost">
							{t("printer.hostLabel")}
						</label>
						<input
							id="lanPrinterHost"
							className="ios-input"
							autoComplete="off"
							value={lanHost}
							onChange={(event) => setLanHost(event.target.value)}
							placeholder="192.168.1.100"
						/>
						<label className="ios-setting-title" htmlFor="lanPrinterPort">
							{t("printer.tcpPort")}
						</label>
						<input
							id="lanPrinterPort"
							className="ios-input"
							type="number"
							min="1"
							max="65535"
							value={lanPort}
							onChange={(event) => setLanPort(event.target.value)}
						/>
						<button
							type="submit"
							className="ios-primary-cta"
							disabled={busy || !isAndroidPrinterAvailable()}
						>
							{t("printer.connectLan")}
						</button>
						{!isAndroidPrinterAvailable() && (
							<div className="ios-setting-desc" role="status">
								{t("printer.lanAndroidOnly")}
							</div>
						)}
					</form>
				) : (
					<div className="ios-group-row ios-group-row--col">
						<button
							type="button"
							className="ios-primary-cta"
							disabled={busy || !isAndroidPrinterAvailable()}
							onClick={() => void openPicker(settings.printerTransport)}
						>
							{settings.printerTransport === "bluetooth"
								? t("printer.chooseBluetooth")
								: t("printer.chooseUsb")}
						</button>
						{!isAndroidPrinterAvailable() && (
							<div className="ios-setting-desc" role="status">
								{t("printer.discoveryAndroidOnly")}
							</div>
						)}
					</div>
				)}
			</div>

			<div className="ios-section-label">{t("printer.paperSlip")}</div>
			<div className="ios-group">
				<div className="ios-group-row ios-group-row--col">
					<div>
						<div
							className="ios-setting-title"
							data-setting-title="Paper Size"
						>
							{t("printer.paperSize")}
						</div>
						<div className="ios-setting-desc">
							{t("printer.paperSizeDescription")}
						</div>
					</div>
					<IosSegmentedSlider
						options={PAPER_SIZES}
						value={settings.paperSize}
						ariaLabel={t("printer.paperSizeLabel")}
						onChange={(paperSize) => updateSettings({ paperSize })}
					/>
				</div>
				<div className="ios-group-row ios-group-row--col">
					<label
						className="ios-setting-title"
						htmlFor="printerFooterNote"
						data-setting-title="Print Footer Note"
					>
						{t("printer.footerNote")}
					</label>
					<textarea
						id="printerFooterNote"
						className="ios-inline-input"
						rows={2}
						value={settings.printFooterNote}
						onChange={(event) =>
							updateSettings({ printFooterNote: event.target.value })
						}
						placeholder={t("printer.footerPlaceholder")}
						style={{
							width: "100%",
							maxWidth: "100%",
							textAlign: "left",
							padding: "0.6rem 0.75rem",
							borderRadius: "var(--ios-radius-item)",
							resize: "vertical",
						}}
					/>
					<div className="ios-setting-desc">
						{t("printer.footerDescription")}
					</div>
				</div>
			</div>

			<div
				className="ios-section-label"
				data-setting-title="Connected Printer"
			>
				{t("printer.connectedPrinter")}
			</div>
			<div className="ios-group">
				<div className="ios-group-row ios-group-row--col">
					<div
						style={{
							display: "flex",
							alignItems: "center",
							gap: "0.65rem",
						}}
					>
						<span
							className="ios-icon"
							style={{
								backgroundColor: connection.connected
									? "var(--ios-green)"
									: "var(--ios-orange)",
							}}
						>
							<Printer size={16} />
						</span>
						<div style={{ flex: 1 }}>
							<div
								className="ios-setting-desc"
								style={{
									marginBottom: "0.15rem",
									fontSize: "0.68rem",
									fontWeight: 700,
									letterSpacing: "0.06em",
									textTransform: "uppercase",
								}}
							>
								{connection.connected
									? t("printer.connectedPrinter")
									: savedPrinter
										? t("printer.savedPrinter")
										: t("printer.lastPrinter")}
							</div>
							<div className="ios-setting-title">
								{activePrinter?.name || t("printer.noPrinter")}
							</div>
							<div
								style={{
									display: "flex",
									alignItems: "center",
									flexWrap: "wrap",
									gap: "0.35rem",
									marginTop: "0.35rem",
								}}
							>
								<span
									style={{
										display: "inline-flex",
										alignItems: "center",
										padding: "0.12rem 0.45rem",
										borderRadius: "999px",
										border: "1px solid var(--ios-border)",
										background: "var(--ios-fill-2)",
										color: "var(--ios-label-2)",
										fontSize: "0.72rem",
									}}
								>
									{transportLabel}
								</span>
								<span
									role="status"
									style={{
										display: "inline-flex",
										alignItems: "center",
										padding: "0.12rem 0.5rem",
										borderRadius: "999px",
										border: `1px solid color-mix(in srgb, ${
											connection.connected
												? "var(--ios-green)"
												: "var(--ios-orange)"
										} 48%, transparent)`,
										background: `color-mix(in srgb, ${
											connection.connected
												? "var(--ios-green)"
												: "var(--ios-orange)"
										} 18%, transparent)`,
										color: connection.connected
											? "var(--ios-green)"
											: "var(--ios-orange)",
										fontSize: "0.72rem",
										fontWeight: 700,
									}}
								>
									{t(connection.connected ? "printer.connected" : "printer.notConnected")}
								</span>
								<span className="ios-setting-desc tabular">
									{settings.paperSize}
								</span>
							</div>
						</div>
					</div>
					{activePrinter && (
						<div className="ios-setting-desc printer-settings-page__metadata">
							{activeTransport === "bluetooth" &&
								`MAC address: ${
									activePrinter.address ||
									settings.bluetoothDeviceAddress ||
									"—"
								}`}
							{activeTransport === "usb" &&
								`vendorId: ${
									activePrinter.vendorId ?? settings.usbVendorId ?? "—"
								} · productId: ${
									activePrinter.productId ??
									settings.usbProductId ??
									"—"
								}`}
							{activeTransport === "lan" &&
								`${activePrinter.host || settings.lanHost}:${
									activePrinter.port || settings.lanPort
								}`}
						</div>
					)}
					<div
						style={{
							display: "flex",
							flexDirection: "column",
							gap: "0.5rem",
							width: "100%",
						}}
					>
						<button
							type="button"
							className="ios-primary-cta"
							style={{
								background: "var(--ios-accent-soft)",
								color: "var(--ios-accent)",
								border: "1px solid color-mix(in srgb, var(--ios-accent) 28%, transparent)",
								opacity: busy || !savedPrinter ? 0.5 : 1,
								cursor:
									busy || !savedPrinter ? "not-allowed" : "pointer",
							}}
							disabled={busy || !savedPrinter}
							onClick={reconnect}
						>
							<RefreshCw size={15} /> {t("printer.reconnect")}
						</button>
						<button
							type="button"
							className="ios-primary-cta"
							style={{
								background: "var(--ios-red-soft)",
								color: "var(--ios-red)",
								border: "1px solid color-mix(in srgb, var(--ios-red) 28%, transparent)",
								opacity: busy || !connection.connected ? 0.5 : 1,
								cursor:
									busy || !connection.connected
										? "not-allowed"
										: "pointer",
							}}
							disabled={busy || !connection.connected}
							onClick={disconnect}
						>
							{t("printer.disconnect")}
						</button>
						{settings.thermalPrinterEnabled && (
							<button
								type="button"
								className="ios-primary-cta"
								style={
									busy || !connection.connected
										? {
												background: "var(--ios-fill-3)",
												color: "var(--ios-label-3)",
												opacity: 0.5,
												cursor: "not-allowed",
										  }
										: undefined
								}
								disabled={busy || !connection.connected}
								onClick={testPrint}
							>
								{t("printer.testPrint")}
							</button>
						)}
					</div>
				</div>
			</div>

			{error && (
				<p className="ios-setting-desc" role="alert">
					{error}
				</p>
			)}

			<div
				className="ios-section-label"
				data-setting-title="Receipt Preview"
			>
				{t("printer.slipPreview")}
			</div>
			<div className="ios-group">
				<button
					type="button"
					className="ios-group-row ios-group-row--btn"
					aria-label={
						t(previewExpanded ? "printer.collapsePreview" : "printer.expandPreview")
					}
					aria-expanded={previewExpanded}
					aria-controls="printer-slip-preview-content"
					onClick={() => setPreviewExpanded((expanded) => !expanded)}
					style={{
						display: "flex",
						alignItems: "center",
						justifyContent: "space-between",
						gap: "0.75rem",
						padding: "0.85rem 1rem",
						color: "inherit",
					}}
				>
					<span>
						<span className="ios-setting-title">{t("printer.receiptPreview")}</span>
						<span className="ios-setting-desc" style={{ display: "block" }}>
							{settings.paperSize} {t("printer.paper")}
						</span>
					</span>
					<ChevronDown
						size={17}
						aria-hidden="true"
						style={{
							flexShrink: 0,
							transform: previewExpanded ? "rotate(180deg)" : "none",
							transition: "transform 180ms ease",
						}}
					/>
				</button>
				<div
					id="printer-slip-preview-content"
					hidden={!previewExpanded}
				>
					{previewExpanded && (
						<div className="ios-group-row ios-group-row--col">
							<div className="printer-slip-preview-scroll">
								<iframe
									title={`${settings.paperSize} thermal receipt preview`}
									srcDoc={previewHtml}
									onLoad={(event) => {
										const previewDocument =
											event.currentTarget.contentDocument;
										const previewHeight = Math.max(
											previewDocument?.documentElement?.scrollHeight ?? 0,
											previewDocument?.body?.scrollHeight ?? 0,
										);
										if (previewHeight > 0) {
											event.currentTarget.style.height = `${previewHeight}px`;
										}
									}}
									style={{
										display: "block",
										width: settings.paperSize,
										maxWidth: "100%",
										height: "23rem",
										margin: "0 auto",
										boxSizing: "border-box",
										border: "1px solid var(--ios-border)",
										borderRadius: "var(--ios-radius-item)",
										background: "#fff",
									}}
								/>
							</div>
						</div>
					)}
				</div>
			</div>

			{picker && (
				<div
					className="ios-modal-backdrop is-open"
					role="presentation"
					onClick={(event) => {
						if (event.target === event.currentTarget) closePicker();
					}}
				>
					<div
						className="ios-modal"
						role="dialog"
						aria-modal="true"
						aria-labelledby="printerPickerTitle"
					>
						<div className="ios-modal__head">
							<h2 id="printerPickerTitle" className="ios-modal__title">
								{t(
									picker.transport === "bluetooth"
										? "printer.bluetoothPrinters"
										: "printer.usbPrinters",
								)}
							</h2>
							<p className="ios-modal__sub">
								{picker.transport === "bluetooth"
									? t("printer.chooseEscPos")
									: t("printer.usbAdapterHint")}
							</p>
						</div>
						<div className="ios-modal__body">
							{picker.loading ? (
								<p className="ios-modal__confirm-text">
									{t("printer.searching")}
								</p>
							) : picker.error ? (
								<p className="ios-modal__confirm-text" role="alert">
									{picker.error}
								</p>
							) : picker.devices.length === 0 ? (
								<p className="ios-modal__confirm-text">
									{picker.transport === "bluetooth"
										? t("printer.noBluetooth")
										: t("printer.noUsb")}
								</p>
							) : (
								<div className="ios-group">
									{picker.devices.map((device) => (
										<button
											key={`${device.transport}-${
												device.address ||
												`${device.vendorId}-${device.productId}`
											}`}
											type="button"
											className="ios-group-row ios-group-row--btn"
											disabled={busy}
											onClick={() => connectSelectedDevice(device)}
										>
											<span
												className="ios-icon"
												style={{
													backgroundColor: "var(--ios-blue)",
												}}
											>
												{picker.transport === "bluetooth" ? (
													<Bluetooth size={16} />
												) : (
													<Usb size={16} />
												)}
											</span>
											<span style={{ flex: 1, textAlign: "left" }}>
												<span className="ios-setting-title">
													{device.name}
												</span>
												<span className="ios-setting-desc">
													{picker.transport === "bluetooth"
														? device.address
														: `vendorId ${device.vendorId} · productId ${device.productId}`}
												</span>
											</span>
										</button>
									))}
								</div>
							)}
							{busy && (
								<p className="ios-modal__confirm-text" role="status">
									{t("printer.connecting")}
								</p>
							)}
						</div>
						<div className="ios-modal__foot">
							<button
								type="button"
								className="ios-modal__btn"
								onClick={closePicker}
							>
								{t("printer.close")}
							</button>
							{!picker.loading && (
								<button
									type="button"
									className="ios-modal__btn ios-modal__btn--primary"
									onClick={() => openPicker(picker.transport)}
								>
									{t("printer.searchAgain")}
								</button>
							)}
						</div>
					</div>
				</div>
			)}
		</div>
	);
}
