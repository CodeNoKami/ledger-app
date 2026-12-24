import { useCallback, useEffect, useState } from "react";
import { Bluetooth, Check, Printer, RefreshCw, Usb, Wifi } from "lucide-react";
import ThermalPrinterSection from "./ThermalPrinterSection";
import { useOverlayStack } from "../../utils/overlayStack";
import { normalizePrinterSettings } from "../../utils/printerSettings";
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
import { printThermalReceipt } from "../../utils/thermalReceipt";

const TRANSPORTS = [
	{ id: "bluetooth", label: "Bluetooth", Icon: Bluetooth },
	{ id: "usb", label: "USB OTG", Icon: Usb },
];

const TEST_RECEIPT = {
	title: "LEDGER PRINTER TEST",
	customer: "Printer connection check",
	date: new Date().toLocaleDateString(),
	rows: [
		["Paper width", "80mm"],
		["Connection", "ESC/POS"],
	],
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
			await printThermalReceipt(TEST_RECEIPT);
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
	const activePrinter = connection.connected
		? connection.printer
		: getConfiguredPrinter(settings);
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
				{TRANSPORTS.map(({ id, label, Icon }) => (
					<button
						key={id}
						type="button"
						className="ios-group-row ios-group-row--btn"
						aria-pressed={settings.printerTransport === id}
						onClick={() => updateSettings({ printerTransport: id })}
						style={{
							border:
								settings.printerTransport === id
									? "1px solid var(--accent)"
									: undefined,
						}}
					>
						<span
							className="ios-icon"
							style={{ backgroundColor: "var(--ios-blue)" }}
						>
							<Icon size={16} />
						</span>
						<span style={{ flex: 1, textAlign: "left" }}>{label}</span>
						{settings.printerTransport === id && (
							<Check
								size={17}
								color="var(--accent)"
								aria-label="Selected"
							/>
						)}
					</button>
				))}
				<div className="ios-group-row ios-group-row--col">
					<button
						type="button"
						className="ios-primary-cta"
						disabled={!isAndroidPrinterAvailable() || busy}
						onClick={() => openPicker(settings.printerTransport)}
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
			</div>

			<details className="ios-group printer-settings-page__lan">
				<summary className="ios-group-row ios-group-row--btn">
					<span
						className="ios-icon"
						style={{ backgroundColor: "var(--ios-green)" }}
					>
						<Wifi size={16} />
					</span>
					<span style={{ flex: 1 }}>Advanced: LAN printer</span>
					<span className="ios-setting-desc">
						{settings.lanHost
							? `${settings.lanHost}:${settings.lanPort}`
							: "TCP / ESC-POS"}
					</span>
				</summary>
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
			</details>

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
							<div className="ios-setting-title">
								{activePrinter?.name || "No printer selected"}
							</div>
							<div className="ios-setting-desc">
								<span
									style={{
										display: "inline-flex",
										alignItems: "center",
										padding: "0.12rem 0.5rem",
										borderRadius: "999px",
										border: "1px solid var(--accent)",
										color: "var(--accent)",
										marginRight: "0.35rem",
									}}
								>
									{transportLabel}
								</span>
								{connection.connected ? "Connected" : "Not connected"} · Paper width 80mm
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
					<div className="ios-modal__foot ios-modal__foot--wrap">
						<button
							type="button"
							className="ios-modal__btn"
							disabled={busy || !activePrinter}
							onClick={reconnect}
						>
							<RefreshCw size={15} /> Reconnect
						</button>
						<button
							type="button"
							className="ios-modal__btn"
							disabled={busy || !connection.connected}
							onClick={disconnect}
						>
							Disconnect
						</button>
						{settings.thermalPrinterEnabled && (
							<button
								type="button"
								className="ios-modal__btn ios-modal__btn--primary"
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
