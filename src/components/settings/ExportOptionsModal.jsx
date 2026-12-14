import { useEffect, useId, useMemo, useState } from "react";
import { haptic } from "../../utils/haptics";
import { getTodayISO, formatSlashDate } from "../../utils/ledgerCalc";
import { filterEntriesForExport } from "../../utils/backupLedger";
import CustomDatePicker from "../CustomDatePicker";

const EXPORT_RADIO_OPTIONS = [
	{
		value: "customers-only",
		label: "Customers Only",
		desc: "Export customer profiles only (no calculation entries)", // Export customer profiles only (no calculation entries)
		requiresCustomer: true,
	},
	{
		value: "today",
		label: "Export Today",
		desc: "Export today's calculation entries", // Export today's calculation entries
		requiresCustomer: false,
	},
	{
		value: "date-range",
		label: "Export in Date Range",
		desc: "Export entries within a selected start and end date", // Export entries within a selected start and end date
		requiresCustomer: false,
	},
	{
		value: "all",
		label: "Export All",
		desc: "Export all calculation entries", // Export all calculation entries
		requiresCustomer: false,
	},
];

function ExportOptionsModalBody({
	customersCount = 0,
	entries = [],
	submitting = false,
	onClose,
	onDone,
}) {
	const groupName = useId();
	const todayIso = useMemo(() => getTodayISO(), []);

	const [noCustomer, setNoCustomer] = useState(false);
	const [selectedOption, setSelectedOption] = useState("all");
	const [startDate, setStartDate] = useState(todayIso);
	const [endDate, setEndDate] = useState(todayIso);

	const handleToggleNoCustomer = async (e) => {
		const checked = e.target.checked;
		await haptic("light");
		setNoCustomer(checked);
		if (checked && selectedOption === "customers-only") {
			setSelectedOption("today");
		}
	};

	const handleSelectOption = async (opt) => {
		if (submitting) return;
		if (noCustomer && opt.requiresCustomer) return;
		await haptic("selection");
		setSelectedOption(opt.value);
	};

	const previewCounts = useMemo(() => {
		const effectiveOption =
			noCustomer && selectedOption === "customers-only"
				? "today"
				: selectedOption;
		const matchedEntries = filterEntriesForExport(entries, {
			exportOption: effectiveOption,
			todayDate: todayIso,
			startDate,
			endDate,
		});

		return {
			customers: noCustomer ? 0 : customersCount,
			entries: matchedEntries.length,
			effectiveOption,
		};
	}, [
		noCustomer,
		selectedOption,
		entries,
		customersCount,
		todayIso,
		startDate,
		endDate,
	]);

	const handleDone = async () => {
		if (submitting) return;
		await haptic("light");
		onDone?.({
			noCustomer,
			exportOption: previewCounts.effectiveOption,
			todayDate: todayIso,
			startDate,
			endDate,
		});
	};

	return (
		<div
			className="ios-modal-backdrop is-open"
			onClick={() => {
				if (submitting) return;
				haptic("light");
				onClose?.();
			}}
		>
			<div
				className="ios-modal"
				role="dialog"
				aria-modal="true"
				aria-label="Export JSON Options"
				style={{ maxWidth: "400px" }}
				onClick={(e) => e.stopPropagation()}
			>
				<div className="ios-modal__head">
					<h3 className="ios-modal__title">Export JSON</h3>
					<p className="ios-modal__sub">
						Choose customer inclusion and export scope
					</p>
				</div>

				<div
					className="ios-modal__body"
					style={{ textAlign: "left", paddingTop: "0.75rem" }}
				>
					{/* 1. No Customer On/Off */}
					<div
						style={{
							display: "flex",
							alignItems: "center",
							justifyContent: "space-between",
							gap: "0.75rem",
							padding: "0.65rem 0.75rem",
							borderRadius: "var(--ios-radius-item)",
							background: "var(--ios-fill-3)",
							border: "1px solid var(--ios-border)",
						}}
					>
						<div>
							<div className="ios-setting-title">No Customer</div>
							<div className="ios-setting-desc">
								{noCustomer
									? "On — Customer data excluded"
									: "Off — Customer data included"}
							</div>
						</div>

						<label className="ios-switch" aria-label="No Customer">
							<input
								type="checkbox"
								className="ios-switch__input"
								checked={noCustomer}
								disabled={submitting}
								onChange={handleToggleNoCustomer}
							/>
							<span className="ios-switch__track" />
						</label>
					</div>

					{/* 2. Radio Options (4 Options, 1 Selection) */}
					<div
						role="radiogroup"
						aria-label="Export Options"
						style={{
							display: "flex",
							flexDirection: "column",
							gap: "0.45rem",
							marginTop: "0.75rem",
						}}
					>
						{EXPORT_RADIO_OPTIONS.map((opt) => {
							const isDisabled =
								submitting || (noCustomer && opt.requiresCustomer);
							const isChecked =
								!isDisabled && selectedOption === opt.value;

							return (
								<label
									key={opt.value}
									onClick={() => handleSelectOption(opt)}
									style={{
										display: "flex",
										alignItems: "flex-start",
										gap: "0.6rem",
										padding: "0.6rem 0.75rem",
										borderRadius: "var(--ios-radius-item)",
										background: isChecked
											? "var(--ios-fill-2)"
											: "var(--ios-fill-3)",
										border: `1px solid ${
											isChecked
												? "var(--ios-accent)"
												: "var(--ios-border)"
										}`,
										opacity: isDisabled ? 0.42 : 1,
										cursor: isDisabled ? "not-allowed" : "pointer",
									}}
								>
									<input
										type="radio"
										name={groupName}
										value={opt.value}
										checked={isChecked}
										disabled={isDisabled}
										onChange={() => {}}
										style={{
											border: isChecked
												? "1px solid var(--ios-accent)"
												: "1px solid var(--ios-border)",
											marginTop: "0.2rem",
											accentColor: "var(--ios-accent)",
											cursor: isDisabled ? "not-allowed" : "pointer",
										}}
									/>
									<div style={{ flex: 1, minWidth: 0 }}>
										<div className="ios-setting-title">
											{opt.label}
										</div>
										<div className="ios-setting-desc">
											{opt.value === "today"
												? `${opt.desc} (${formatSlashDate(
														todayIso,
												  )})`
												: opt.value === "customers-only" &&
												  noCustomer
												? "Disabled while No Customer is On"
												: opt.desc}
										</div>
									</div>
								</label>
							);
						})}
					</div>

					{/* Date Range Pickers when "date-range" is selected */}
					{selectedOption === "date-range" && (
						<div
							style={{
								display: "flex",
								gap: "0.55rem",
								marginTop: "0.65rem",
								padding: "0.65rem 0.75rem",
								borderRadius: "var(--ios-radius-item)",
								background: "var(--ios-fill-3)",
								border: "1px solid var(--ios-border)",
							}}
						>
							<div style={{ flex: 1 }}>
								<span
									className="ios-cell-label"
									style={{
										display: "block",
										marginBottom: "0.25rem",
									}}
								>
									Start Date
								</span>
								<CustomDatePicker
									ariaLabel="Export Start Date"
									value={startDate}
									fullWidth
									disabled={submitting}
									onChange={(e) => setStartDate(e.target.value)}
								/>
							</div>

							<div style={{ flex: 1 }}>
								<span
									className="ios-cell-label"
									style={{
										display: "block",
										marginBottom: "0.25rem",
									}}
								>
									End Date
								</span>
								<CustomDatePicker
									ariaLabel="Export End Date"
									value={endDate}
									fullWidth
									disabled={submitting}
									onChange={(e) => setEndDate(e.target.value)}
								/>
							</div>
						</div>
					)}

					{/* Selection Summary Preview */}
					<div
						className="ios-calc-sub tabular"
						style={{
							marginTop: "0.65rem",
							textAlign: "center",
						}}
					>
						Will export: <strong>{previewCounts.customers}</strong>{" "}
						{previewCounts.customers === 1 ? "customer" : "customers"} ·{" "}
						<strong>{previewCounts.entries}</strong>{" "}
						{previewCounts.entries === 1 ? "entry" : "entries"}
					</div>
				</div>

				<div className="ios-modal__foot">
					<button
						type="button"
						className="ios-modal__btn"
						style={{ color: "var(--ios-red)" }}
						disabled={submitting}
						onClick={() => {
							haptic("light");
							onClose?.();
						}}
					>
						Cancel
					</button>
					<button
						type="button"
						className="ios-modal__btn ios-modal__btn--primary"
						disabled={submitting}
						onClick={handleDone}
					>
						{submitting ? "Exporting..." : "Done"}
					</button>
				</div>
			</div>
		</div>
	);
}

export default function ExportOptionsModal({ open, modalKey, ...props }) {
	useEffect(() => {
		if (!open) return;
		const onKeyDown = (e) => {
			if (e.key === "Escape" && !props.submitting) {
				haptic("light");
				props.onClose?.();
			}
		};
		document.addEventListener("keydown", onKeyDown);
		return () => document.removeEventListener("keydown", onKeyDown);
	}, [open, props]);

	if (!open) return null;
	return <ExportOptionsModalBody key={modalKey} {...props} />;
}
