import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarOff, ChevronDown, Plus, Trash2, X } from "lucide-react";
import { haptic } from "../../utils/haptics";
import { useOverlayStack } from "../../utils/overlayStack";
import {
	getHolidayDates,
	saveHolidayDates,
	addHolidayDatesBulk,
	removeHolidayDate,
	formatHolidayDisplayDate,
	parseHolidayDateToIso,
} from "../../utils/holidayDates";
import CustomDatePicker from "../CustomDatePicker";
import { useI18n } from "../../i18n";

export default function HolidaySection({
	holidayDates,
	onChangeHolidayDates,
	onToast,
}) {
	const { t } = useI18n();
	const [localHolidays, setLocalHolidays] = useState(() =>
		Array.isArray(holidayDates) ? holidayDates : getHolidayDates(),
	);
	const [prevPropHolidays, setPrevPropHolidays] = useState(holidayDates);
	const [pickerDate, setPickerDate] = useState("");
	const [bulkText, setBulkText] = useState("");
	const [yearFilter, setYearFilter] = useState("all");
	const [isExpanded, setIsExpanded] = useState(false);
	const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false);
	useOverlayStack(isClearConfirmOpen, () => setIsClearConfirmOpen(false));

	if (Array.isArray(holidayDates) && holidayDates !== prevPropHolidays) {
		setPrevPropHolidays(holidayDates);
		setLocalHolidays(holidayDates);
	}

	const activeHolidays = Array.isArray(holidayDates)
		? holidayDates
		: localHolidays;

	const syncHolidays = (nextList) => {
		setLocalHolidays(nextList);
		setPrevPropHolidays(nextList);
		onChangeHolidayDates?.(nextList);
	};

	const handleToggleExpand = async () => {
		await haptic("light");
		setIsExpanded((prev) => !prev);
	};

	const handlePickerChange = async (e) => {
		const nextIso = parseHolidayDateToIso(e.target.value);
		setPickerDate(nextIso);
		if (!nextIso) return;

		if (activeHolidays.includes(nextIso)) {
			await haptic("light");
			onToast?.(
				t("holiday.alreadyExists", {
					date: formatHolidayDisplayDate(nextIso),
				}),
			);
			return;
		}

		const updated = saveHolidayDates([...activeHolidays, nextIso]);
		syncHolidays(updated);
		setPickerDate("");
		await haptic("selection");
		onToast?.(
			t("holiday.added", { date: formatHolidayDisplayDate(nextIso) }),
		);
	};

	const handleBulkAdd = async (e) => {
		e.preventDefault();
		if (!bulkText.trim()) return;

		const { holidays, addedCount, invalid } = addHolidayDatesBulk(
			activeHolidays,
			bulkText,
		);

		if (addedCount > 0) {
			syncHolidays(holidays);
			setBulkText("");
			await haptic("selection");
			if (invalid.length > 0) {
				onToast?.(
					t("holiday.addedManySkipped", {
						added: addedCount,
						skipped: invalid.length,
					}),
				);
			} else {
				onToast?.(t("holiday.addedMany", { count: addedCount }));
			}
		} else {
			await haptic("error");
			onToast?.(t("holiday.formatHint"));
		}
	};

	const handleRemoveOne = async (isoDate) => {
		const updated = removeHolidayDate(activeHolidays, isoDate);
		syncHolidays(updated);
		await haptic("light");
		onToast?.(
			t("holiday.removed", { date: formatHolidayDisplayDate(isoDate) }),
		);
	};

	const handleRequestClearAll = async () => {
		if (activeHolidays.length === 0) return;
		await haptic("light");
		setIsClearConfirmOpen(true);
	};

	const handleCancelClearAll = async () => {
		await haptic("light");
		setIsClearConfirmOpen(false);
	};

	const handleConfirmClearAll = async () => {
		if (activeHolidays.length === 0) {
			setIsClearConfirmOpen(false);
			return;
		}
		const updated = saveHolidayDates([]);
		syncHolidays(updated);
		setYearFilter("all");
		setIsClearConfirmOpen(false);
		await haptic("light");
		onToast?.(t("holiday.cleared"));
	};

	const availableYears = useMemo(() => {
		const years = new Set(
			activeHolidays.map((iso) => String(iso).slice(0, 4)).filter(Boolean),
		);
		return Array.from(years).sort();
	}, [activeHolidays]);

	const activeYearFilter =
		yearFilter === "all" || availableYears.includes(yearFilter)
			? yearFilter
			: "all";

	if (yearFilter !== activeYearFilter) {
		setYearFilter(activeYearFilter);
	}

	const filteredHolidays = useMemo(() => {
		if (activeYearFilter === "all") return activeHolidays;
		return activeHolidays.filter(
			(iso) => String(iso).slice(0, 4) === activeYearFilter,
		);
	}, [activeHolidays, activeYearFilter]);

	return (
		<>
			<div className="ios-section-label">{t("holiday.section")}</div>
			<div className="ios-group">
				{/* Single Date Add via Calendar Picker */}
				<div className="ios-group-row">
					<div
						style={{
							display: "flex",
							alignItems: "center",
							gap: "0.65rem",
							flex: 1,
							minWidth: 0,
						}}
					>
						<span
							className="ios-icon"
							style={{ backgroundColor: "var(--ios-red)" }}
						>
							<CalendarOff size={16} />
						</span>
						<div>
							<div
								className="ios-setting-title"
								data-setting-title="Add Holiday Date"
							>
								{t("holiday.addDate")}
							</div>
							<div className="ios-setting-desc">
								{t("holiday.markedDatePicker", {
									count: activeHolidays.length,
								})}
							</div>
						</div>
					</div>

					<CustomDatePicker
						id="settingsHolidayDatePicker"
						ariaLabel={t("holiday.pickDate")}
						value={pickerDate}
						placeholder={t("holiday.pick")}
						holidayDates={activeHolidays}
						compact
						onChange={handlePickerChange}
					/>
				</div>

				{/* Bulk / DD/MM/YYYY List Input */}
				<form
					className="ios-group-row ios-group-row--col"
					onSubmit={handleBulkAdd}
				>
					<div
						className="ios-setting-title"
						data-setting-title="Quick List"
					>
						{t("holiday.quickList")}
					</div>
					<div className="ios-setting-desc">
						{t("holiday.quickListDescription")}
					</div>

					<textarea
						aria-label={t("holiday.listLabel")}
						rows={3}
						className="ios-inline-input"
						style={{
							maxWidth: "100%",
							width: "100%",
							textAlign: "left",
							marginTop: "0.55rem",
							padding: "0.6rem 0.75rem",
							borderRadius: "var(--ios-radius-item)",
							border: "1px solid var(--ios-border)",
							background: "var(--ios-fill-3)",
							resize: "vertical",
						}}
						placeholder={"1/1/2026\n5/1/2026\n31/1/2026\n7/2/2026"}
						value={bulkText}
						onChange={(e) => setBulkText(e.target.value)}
					/>

					<div
						style={{
							display: "flex",
							alignItems: "center",
							justifyContent: "space-between",
							gap: "0.5rem",
							marginTop: "0.6rem",
							flexWrap: "wrap",
						}}
					>
						<button
							type="submit"
							className="ios-pill-btn ios-pill-btn--tint"
						>
							<Plus size={14} />
							<span>{t("holiday.addList")}</span>
						</button>

						{activeHolidays.length > 0 && (
							<button
								type="button"
								className="ios-pill-btn ios-pill-btn--danger"
								onClick={handleRequestClearAll}
							>
								<Trash2 size={13} />
								<span>{t("holiday.clearAll")}</span>
							</button>
						)}
					</div>
				</form>

				{/* Collapsible Saved Holiday List */}
				<div className="ios-group-row ios-group-row--col">
					<button
						type="button"
						aria-expanded={isExpanded}
						onClick={handleToggleExpand}
						style={{
							width: "100%",
							display: "flex",
							alignItems: "center",
							justifyContent: "space-between",
							gap: "0.5rem",
							padding: 0,
							border: "none",
							background: "transparent",
							color: "inherit",
							cursor: "pointer",
							textAlign: "left",
							fontFamily: "inherit",
						}}
					>
						<span
							className="ios-setting-title tabular"
							data-setting-title="Saved Holidays"
						>
							{t("holiday.saved", { count: filteredHolidays.length })}
						</span>
						<span
							style={{
								display: "inline-flex",
								alignItems: "center",
								gap: "0.3rem",
								fontSize: "0.8rem",
								fontWeight: 600,
								color: "var(--ios-label-3)",
							}}
						>
							<span>
								{t(isExpanded ? "holiday.collapse" : "holiday.expand")}
							</span>
							<ChevronDown
								size={16}
								style={{
									transform: isExpanded
										? "rotate(180deg)"
										: "rotate(0deg)",
									transition: "transform 0.18s var(--ios-ease)",
								}}
							/>
						</span>
					</button>

					{isExpanded && (
						<div style={{ marginTop: "0.65rem" }}>
							{availableYears.length > 1 && (
								<div
									style={{
										display: "flex",
										gap: "0.25rem",
										flexWrap: "wrap",
										marginBottom: "0.4rem",
									}}
								>
									<button
										type="button"
										className={`ios-chip ${
											activeYearFilter === "all" ? "is-active" : ""
										}`}
										style={{
											minHeight: "1.75rem",
											paddingInline: "0.5rem",
											fontSize: "0.75rem",
										}}
										onClick={() => setYearFilter("all")}
									>
										{t("holiday.all")}
									</button>
									{availableYears.map((yr) => (
										<button
											key={yr}
											type="button"
											className={`ios-chip tabular ${
												activeYearFilter === yr ? "is-active" : ""
											}`}
											style={{
												minHeight: "1.75rem",
												paddingInline: "0.5rem",
												fontSize: "0.75rem",
											}}
											onClick={() => setYearFilter(yr)}
										>
											{yr}
										</button>
									))}
								</div>
							)}

							{filteredHolidays.length === 0 ? (
								<div className="ios-setting-desc">
									{t("holiday.none")}
								</div>
							) : (
								<div
									style={{
										display: "flex",
										flexWrap: "wrap",
										gap: "0.25rem",
									}}
								>
									{filteredHolidays.map((iso) => (
										<span
											key={iso}
											className="ios-chip tabular"
											style={{
												minHeight: "1.75rem",
												padding: "0 0.35rem 0 0.5rem",
												gap: "0.2rem",
												fontSize: "0.75rem",
											}}
										>
											<span>{formatHolidayDisplayDate(iso)}</span>
											<button
												type="button"
												aria-label={t("holiday.remove", {
													date: formatHolidayDisplayDate(iso),
												})}
												onClick={() => handleRemoveOne(iso)}
												style={{
													display: "inline-flex",
													alignItems: "center",
													justifyContent: "center",
													border: "none",
													background: "transparent",
													color: "inherit",
													cursor: "pointer",
													minWidth: "1.5rem",
													minHeight: "1.5rem",
													padding: 0,
												}}
											>
												<X size={12} />
											</button>
										</span>
									))}
								</div>
							)}
						</div>
					)}
				</div>
			</div>

			{isClearConfirmOpen &&
				createPortal(
					<div
						className="ios-modal-backdrop"
						role="dialog"
						aria-modal="true"
						aria-labelledby="clearHolidaysTitle"
						onClick={handleCancelClearAll}
					>
						<div
							className="ios-modal"
							onClick={(e) => e.stopPropagation()}
						>
							<div className="ios-modal__head">
								<h3
									id="clearHolidaysTitle"
									className="ios-modal__title"
								>
									{t("holiday.clearTitle")}
								</h3>
								<p className="ios-modal__sub tabular">
									{t("holiday.clearDescription", {
										count: activeHolidays.length,
									})}
								</p>
							</div>
							<div className="ios-modal__body">
								<p className="ios-modal__confirm-text">
									{t("holiday.clearWarning")}
								</p>
							</div>
							<div className="ios-modal__foot">
								<button
									type="button"
									className="ios-modal__btn"
									onClick={handleCancelClearAll}
								>
									{t("security.cancel")}
								</button>
								<button
									type="button"
									className="ios-modal__btn ios-modal__btn--danger"
									onClick={handleConfirmClearAll}
								>
									{t("holiday.clearAll")}
								</button>
							</div>
						</div>
					</div>,
					document.body,
				)}
		</>
	);
}
