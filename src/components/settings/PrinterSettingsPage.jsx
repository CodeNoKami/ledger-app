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

function getErrorMessage(error) {
	return (
		error?.message ||
		"Printer operation failed. Check the connection and try again."
	);
}

function getConfiguredPrinter(settings) {
	if (settings.printerTransport === "bluetooth") {
		return settings.bluetoothDeviceName || settings.bluetoothDeviceAddress
			? {
					name: settings.bluetoothDeviceName || "Bluetooth printer",
					address: settings.bluetoothDeviceAddress,
			  }
			: null;
	}
	if (settings.printerTransport === "usb") {
		return settings.usbDeviceName ||
			settings.usbVendorId !== null ||
			settings.usbProductId !== null
			? {
					name: settings.usbDeviceName || "USB thermal printer",
					vendorId: settings.usbVendorId,
					productId: settings.usbProductId,
			  }
			: null;
	}
	return settings.lanHost
		? {
				name: "LAN thermal printer",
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
				if (active) setError(getErrorMessage(statusError));
			}
		};
		void refresh();
		const timer = window.setInterval(refresh, 2500);
		return () => {
			active = false;
			window.clearInterval(timer);
		};
	}, []);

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
		const message = getErrorMessage(operationError);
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
							error: getErrorMessage(pickerError),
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
			onToast?.(`${device.name || "Printer"} connected`);
		} catch (connectError) {
			showError(connectError);
			setPicker((current) =>
				current
					? { ...current, error: getErrorMessage(connectError) }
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
					throw new Error("Choose a paired Bluetooth printer first.");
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
					throw new Error("Choose a USB printer first.");
				}
				status = await connectUsbPrinter({
					vendorId: settings.usbVendorId,
					productId: settings.usbProductId,
					name: settings.usbDeviceName,
				});
			} else {
				if (!settings.lanHost) {
					throw new Error("Enter the LAN printer address first.");
				}
				status = await connectLanPrinter(
					settings.lanHost,
					settings.lanPort,
				);
			}
			setConnection(status);
			onToast?.("Printer connected");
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
			onToast?.("Printer disconnected");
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
			onToast?.("LAN printer connected");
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
			onToast?.("Test receipt sent to printer");
		} catch (printError) {
			showError(printError);
		} finally {
			setBusy(false);
		}
	};

	const activeTransport = connection.connected
		? connection.transport
		: settings.printerTransport;
	const savedPrinter = getConfiguredPrinter(settings);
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

			<div className="ios-section-label">Connection</div>
			<div className="ios-group">
				<div className="ios-group-row ios-group-row--col">
					<IosSegmentedSlider
						options={TRANSPORTS}
						value={settings.printerTransport}
						ariaLabel="Printer connection"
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
							Printer host / IP address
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
							TCP port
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
							Connect LAN Printer
						</button>
						{!isAndroidPrinterAvailable() && (
							<div className="ios-setting-desc" role="status">
								LAN socket printing requires the Ledger Android app.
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
								? "Choose Paired Bluetooth Printer"
								: "Choose USB OTG Printer"}
						</button>
						{!isAndroidPrinterAvailable() && (
							<div className="ios-setting-desc" role="status">
								Bluetooth and USB discovery require the Ledger Android app.
							</div>
						)}
					</div>
				)}
			</div>

			<div className="ios-section-label">Paper &amp; Slip</div>
			<div className="ios-group">
				<div className="ios-group-row ios-group-row--col">
					<div>
						<div className="ios-setting-title">Paper Size</div>
						<div className="ios-setting-desc">
							Choose the width used by the slip preview and receipt output
						</div>
					</div>
					<IosSegmentedSlider
						options={PAPER_SIZES}
						value={settings.paperSize}
						ariaLabel="Receipt paper size"
						onChange={(paperSize) => updateSettings({ paperSize })}
					/>
				</div>
				<div className="ios-group-row ios-group-row--col">
					<label className="ios-setting-title" htmlFor="printerFooterNote">
						Print Footer Note
					</label>
					<textarea
						id="printerFooterNote"
						className="ios-inline-input"
						rows={2}
						value={settings.printFooterNote}
						onChange={(event) =>
							updateSettings({ printFooterNote: event.target.value })
						}
						placeholder="Optional note printed at the bottom of receipts"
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
						Long notes wrap within the selected paper width.
					</div>
				</div>
			</div>

			<div className="ios-section-label">Connected Printer</div>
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
									? "Connected Printer"
									: savedPrinter
										? "Saved Printer"
										: "Last Printer"}
							</div>
							<div className="ios-setting-title">
								{activePrinter?.name || "No printer selected"}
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
									{connection.connected ? "Connected" : "Not connected"}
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
							<RefreshCw size={15} /> Reconnect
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
							Disconnect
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
								Test Print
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

			<div className="ios-section-label">Slip Preview</div>
			<div className="ios-group">
				<button
					type="button"
					className="ios-group-row ios-group-row--btn"
					aria-label={
						previewExpanded ? "Collapse slip preview" : "Expand slip preview"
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
						<span className="ios-setting-title">Receipt Preview</span>
						<span className="ios-setting-desc" style={{ display: "block" }}>
							{settings.paperSize} paper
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
								{picker.transport === "bluetooth"
									? "Paired Bluetooth Printers"
									: "USB OTG Printers"}
							</h2>
							<p className="ios-modal__sub">
								{picker.transport === "bluetooth"
									? "Choose a paired ESC/POS printer."
									: "Connect a printer with a USB OTG adapter, then select it."}
							</p>
						</div>
						<div className="ios-modal__body">
							{picker.loading ? (
								<p className="ios-modal__confirm-text">
									Searching for printers…
								</p>
							) : picker.error ? (
								<p className="ios-modal__confirm-text" role="alert">
									{picker.error}
								</p>
							) : picker.devices.length === 0 ? (
								<p className="ios-modal__confirm-text">
									{picker.transport === "bluetooth"
										? "No paired printers found. Pair your printer in Android Bluetooth settings, then try again."
										: "No USB devices found. Check the OTG adapter and printer power."}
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
									Connecting…
								</p>
							)}
						</div>
						<div className="ios-modal__foot">
							<button
								type="button"
								className="ios-modal__btn"
								onClick={closePicker}
							>
								Close
							</button>
							{!picker.loading && (
								<button
									type="button"
									className="ios-modal__btn ios-modal__btn--primary"
									onClick={() => openPicker(picker.transport)}
								>
									Search again
								</button>
							)}
						</div>
					</div>
				</div>
			)}
		</div>
	);
}
