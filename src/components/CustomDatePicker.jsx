import {
	useCallback,
	useEffect,
	useId,
	useMemo,
	useRef,
	useState,
} from "react";
import { createPortal } from "react-dom";
import { Calendar, ChevronLeft, ChevronRight, X } from "lucide-react";
import { haptic } from "../utils/haptics";
import { useOverlayStack } from "../utils/overlayStack";
import { formatSlashDate } from "../utils/ledgerCalc";
import { getHolidayDates, parseHolidayDateToIso } from "../utils/holidayDates";

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTHS = [
	"January",
	"February",
	"March",
	"April",
	"May",
	"June",
	"July",
	"August",
	"September",
	"October",
	"November",
	"December",
];
const ENTRY_DOTS_STORAGE_KEY = "ledger_calendar_entry_dots_enabled";
const ENTRY_DOTS_CHANGED_EVENT = "ledger:calendar-entry-dots-changed";

function pad2(num) {
	return String(num).padStart(2, "0");
}

function toIsoDate(year, monthIndex, day) {
	return `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`;
}

function normalizeLedgerDate(value) {
	const parts = parseIsoParts(value);
	return parts ? toIsoDate(parts.year, parts.monthIndex, parts.day) : null;
}

function getEntryDotsPreference() {
	try {
		return localStorage.getItem(ENTRY_DOTS_STORAGE_KEY) !== "false";
	} catch {
		return true;
	}
}

function getTodayIsoLocal() {
	const now = new Date();
	return toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
}

function parseIsoParts(iso) {
	if (typeof iso !== "string" || !ISO_RE.test(iso.trim())) return null;
	const [y, m, d] = iso.trim().split("-").map(Number);
	const dt = new Date(y, m - 1, d);
	if (
		dt.getFullYear() !== y ||
		dt.getMonth() !== m - 1 ||
		dt.getDate() !== d
	) {
		return null;
	}
	return { year: y, monthIndex: m - 1, day: d };
}

function shiftIsoDays(iso, deltaDays) {
	const parsed = parseIsoParts(iso) || parseIsoParts(getTodayIsoLocal());
	const dt = new Date(parsed.year, parsed.monthIndex, parsed.day + deltaDays);
	return toIsoDate(dt.getFullYear(), dt.getMonth(), dt.getDate());
}

function buildCalendarCells(year, monthIndex) {
	const firstOfMonth = new Date(year, monthIndex, 1);
	// Monday = 0 ... Sunday = 6
	const startOffset = (firstOfMonth.getDay() + 6) % 7;
	const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
	const daysInPrevMonth = new Date(year, monthIndex, 0).getDate();

	const cells = [];

	for (let i = startOffset - 1; i >= 0; i -= 1) {
		const day = daysInPrevMonth - i;
		const prevMonth = monthIndex === 0 ? 11 : monthIndex - 1;
		const prevYear = monthIndex === 0 ? year - 1 : year;
		cells.push({
			iso: toIsoDate(prevYear, prevMonth, day),
			day,
			inMonth: false,
		});
	}

	for (let day = 1; day <= daysInMonth; day += 1) {
		cells.push({
			iso: toIsoDate(year, monthIndex, day),
			day,
			inMonth: true,
		});
	}

	const remaining = (7 - (cells.length % 7)) % 7;
	for (let day = 1; day <= remaining; day += 1) {
		const nextMonth = monthIndex === 11 ? 0 : monthIndex + 1;
		const nextYear = monthIndex === 11 ? year + 1 : year;
		cells.push({
			iso: toIsoDate(nextYear, nextMonth, day),
			day,
			inMonth: false,
		});
	}

	return cells;
}

export default function CustomDatePicker({
	id,
	ariaLabel = "Select Date",
	value = "",
	placeholder = "Select date",
	entries = [],
	entries3d = [],
	holidayDates,
	disabled = false,
	allowClear = false,
	showIcon = false,
	compact = false,
	fullWidth = false,
	showDotsToggle = false,
	onChange,
}) {
	const generatedId = useId();
	const triggerId = id || generatedId;
	const dialogId = `${triggerId}-popover`;

	const triggerRef = useRef(null);
	const popoverRef = useRef(null);

	const validValue = useMemo(
		() => (parseIsoParts(value) ? String(value).trim() : ""),
		[value],
	);
	const todayIso = useMemo(() => getTodayIsoLocal(), []);

	const holidaySet = useMemo(() => {
		const list = Array.isArray(holidayDates)
			? holidayDates
			: getHolidayDates();
		const set = new Set();
		for (const item of list) {
			const iso = parseHolidayDateToIso(item);
			if (iso) set.add(iso);
		}
		return set;
	}, [holidayDates]);

	const initialView = useMemo(
		() => parseIsoParts(validValue) || parseIsoParts(todayIso),
		[validValue, todayIso],
	);

	const [open, setOpen] = useState(false);
	const [viewYear, setViewYear] = useState(initialView.year);
	const [viewMonth, setViewMonth] = useState(initialView.monthIndex);
	const [popoverStyle, setPopoverStyle] = useState(null);
	const [showEntryDots, setShowEntryDots] = useState(getEntryDotsPreference);
	useOverlayStack(open, () => setOpen(false));

	useEffect(() => {
		const syncPreference = (event) => setShowEntryDots(Boolean(event.detail));
		window.addEventListener(ENTRY_DOTS_CHANGED_EVENT, syncPreference);
		return () =>
			window.removeEventListener(ENTRY_DOTS_CHANGED_EVENT, syncPreference);
	}, []);

	const cells = useMemo(
		() => buildCalendarCells(viewYear, viewMonth),
		[viewYear, viewMonth],
	);
	const entryDateSet = useMemo(() => {
		const dates = new Set();
		if (!showDotsToggle || !showEntryDots) return dates;
		for (const source of [entries, entries3d]) {
			if (!Array.isArray(source)) continue;
			for (const entry of source) {
				const date = normalizeLedgerDate(entry?.originalDate);
				if (date) dates.add(date);
			}
		}
		return dates;
	}, [entries, entries3d, showDotsToggle, showEntryDots]);

	const updatePosition = useCallback(() => {
		const el = triggerRef.current;
		if (!el) return;
		const rect = el.getBoundingClientRect();
		const vw = window.innerWidth;
		const vh = window.innerHeight;

		const width = Math.min(312, vw - 24);
		let left = rect.left;
		if (!fullWidth && rect.left + width > vw - 12) {
			left = rect.right - width;
		}
		left = Math.max(12, Math.min(left, vw - width - 12));

		const estimatedHeight = 356;
		const spaceBelow = vh - rect.bottom - 14;
		const spaceAbove = rect.top - 14;
		const openUpward =
			spaceBelow < estimatedHeight && spaceAbove > spaceBelow;

		if (openUpward) {
			setPopoverStyle({
				position: "fixed",
				left: `${left}px`,
				bottom: `${vh - rect.top + 6}px`,
				width: `${width}px`,
			});
		} else {
			setPopoverStyle({
				position: "fixed",
				left: `${left}px`,
				top: `${rect.bottom + 6}px`,
				width: `${width}px`,
			});
		}
	}, [fullWidth]);

	useEffect(() => {
		if (!open) return;

		updatePosition();

		const handlePointerDown = (event) => {
			if (
				triggerRef.current?.contains(event.target) ||
				popoverRef.current?.contains(event.target)
			) {
				return;
			}
			setOpen(false);
		};

		const handleKeyDown = (event) => {
			if (event.key === "Escape") {
				event.preventDefault();
				setOpen(false);
			}
		};

		const handleScrollOrResize = (event) => {
			if (popoverRef.current?.contains(event.target)) return;
			updatePosition();
		};

		document.addEventListener("pointerdown", handlePointerDown);
		document.addEventListener("keydown", handleKeyDown);
		window.addEventListener("resize", handleScrollOrResize);
		window.addEventListener("scroll", handleScrollOrResize, true);

		return () => {
			document.removeEventListener("pointerdown", handlePointerDown);
			document.removeEventListener("keydown", handleKeyDown);
			window.removeEventListener("resize", handleScrollOrResize);
			window.removeEventListener("scroll", handleScrollOrResize, true);
		};
	}, [open, updatePosition]);

	const openPicker = async () => {
		if (disabled) return;
		const target = parseIsoParts(validValue) || parseIsoParts(todayIso);
		await haptic("light");
		setViewYear(target.year);
		setViewMonth(target.monthIndex);
		updatePosition();
		setOpen(true);
	};

	const emitChange = async (nextIso) => {
		setOpen(false);
		if (nextIso !== validValue) {
			await haptic("selection");
			onChange?.({ target: { value: nextIso } });
		}
	};

	const toggleEntryDots = () => {
		const next = !showEntryDots;
		try {
			localStorage.setItem(ENTRY_DOTS_STORAGE_KEY, String(next));
		} catch (error) {
			console.error("Could not save calendar entry-dot preference:", error);
		}
		setShowEntryDots(next);
		window.dispatchEvent(
			new CustomEvent(ENTRY_DOTS_CHANGED_EVENT, { detail: next }),
		);
	};

	const handlePrevMonth = async () => {
		await haptic("light");
		if (viewMonth === 0) {
			setViewMonth(11);
			setViewYear((y) => y - 1);
		} else {
			setViewMonth((m) => m - 1);
		}
	};

	const handleNextMonth = async () => {
		await haptic("light");
		if (viewMonth === 11) {
			setViewMonth(0);
			setViewYear((y) => y + 1);
		} else {
			setViewMonth((m) => m + 1);
		}
	};

	const handleTriggerKeyDown = async (event) => {
		if (disabled) return;
		if (event.key === "ArrowLeft" && validValue) {
			event.preventDefault();
			await emitChange(shiftIsoDays(validValue, -1));
		} else if (event.key === "ArrowRight" && validValue) {
			event.preventDefault();
			await emitChange(shiftIsoDays(validValue, 1));
		}
	};

	const displayText = validValue ? formatSlashDate(validValue) : placeholder;

	return (
		<div
			className={`ios-datepicker ${compact ? "is-compact" : ""} ${
				fullWidth ? "is-full-width" : ""
			} ${open ? "is-open" : ""} ${disabled ? "is-disabled" : ""}`}
		>
			<button
				ref={triggerRef}
				id={triggerId}
				type="button"
				aria-label={ariaLabel}
				aria-expanded={open}
				aria-haspopup="dialog"
				aria-controls={dialogId}
				disabled={disabled}
				className="ios-datepicker__trigger tabular"
				onClick={() => (open ? setOpen(false) : openPicker())}
				onKeyDown={handleTriggerKeyDown}
			>
				{showIcon && (
					<Calendar size={14} className="ios-datepicker__icon" />
				)}
				<span
					className={`ios-datepicker__text ${
						!validValue ? "is-placeholder" : ""
					}`}
				>
					{displayText}
				</span>
			</button>

			{open &&
				!disabled &&
				popoverStyle &&
				createPortal(
					<div
						ref={popoverRef}
						id={dialogId}
						role="dialog"
						aria-modal="false"
						aria-label={ariaLabel}
						style={popoverStyle}
						className="ios-datepicker__popover"
					>
						<div className="ios-datepicker__head">
							<button
								type="button"
								className="ios-datepicker__nav-btn"
								aria-label="Previous month"
								onClick={handlePrevMonth}
							>
								<ChevronLeft size={16} />
							</button>
							<div className="ios-datepicker__month-label">
								{MONTHS[viewMonth]} {viewYear}
							</div>
							<button
								type="button"
								className="ios-datepicker__nav-btn"
								aria-label="Next month"
								onClick={handleNextMonth}
							>
								<ChevronRight size={16} />
							</button>
						</div>

						<div className="ios-datepicker__weekdays">
							{WEEKDAYS.map((dayName) => (
								<div key={dayName} className="ios-datepicker__weekday">
									{dayName}
								</div>
							))}
						</div>

						<div className="ios-datepicker__grid tabular">
							{cells.map((cell) => {
								const isSelected = cell.iso === validValue;
								const isToday = cell.iso === todayIso;
								const isHoliday = holidaySet.has(cell.iso);
								const hasEntries =
									showDotsToggle &&
									showEntryDots &&
									entryDateSet.has(cell.iso);
								return (
									<button
										key={cell.iso}
										type="button"
										aria-label={
											isHoliday
												? `${formatSlashDate(cell.iso)} (Holiday)`
												: formatSlashDate(cell.iso)
										}
										className={`ios-datepicker__day ${
											!cell.inMonth ? "is-outside" : ""
										} ${isToday ? "is-today" : ""} ${
											isSelected ? "is-selected" : ""
										} ${isHoliday ? "is-holiday" : ""}`}
										onClick={() => emitChange(cell.iso)}
									>
										<span className="ios-datepicker__day-num">
											{cell.day}
										</span>
										{hasEntries && (
											<span
												aria-hidden="true"
												className="ios-datepicker__entry-dot"
											/>
										)}
										{isHoliday && (
											<span
												aria-hidden="true"
												className="ios-datepicker__holiday-x"
											>
												✕
											</span>
										)}
									</button>
								);
							})}
						</div>

						<div
							style={{
								display: "flex",
								alignItems: "center",
								justifyContent: "center",
								marginTop: "0.5rem",
								paddingTop: "0.45rem",
								borderTop: "0.5px solid var(--ios-separator)",
							}}
						>
							<span
								style={{
									display: "inline-flex",
									alignItems: "center",
									gap: "0.3rem",
									fontSize: "0.74rem",
									color: "var(--ios-label-3)",
								}}
							>
								<X size={14} style={{ color: "var(--ios-red)" }} />
								<span>= Holiday ( Day Off )</span>
							</span>
						</div>

						<div className="ios-datepicker__foot">
							{showDotsToggle ? (
								<button
									type="button"
									className={`ios-datepicker__foot-btn is-dot-toggle ${
										showEntryDots ? "is-active" : ""
									}`}
									aria-label={
										showEntryDots
											? "Hide ledger entry indicators"
											: "Show ledger entry indicators"
									}
									aria-pressed={showEntryDots}
									onClick={toggleEntryDots}
								>
									<span
										aria-hidden="true"
										className="ios-datepicker__entry-dot-preview"
									/>
									<span>Dots</span>
								</button>
							) : (
								<span />
							)}
							{allowClear ? (
								<button
									type="button"
									className="ios-datepicker__foot-btn"
									onClick={() => emitChange("")}
								>
									Clear
								</button>
							) : (
								<span />
							)}
							<button
								type="button"
								className="ios-datepicker__foot-btn is-accent"
								onClick={() => {
									const t = parseIsoParts(todayIso);
									if (t) {
										setViewYear(t.year);
										setViewMonth(t.monthIndex);
									}
									emitChange(todayIso);
								}}
							>
								Today
							</button>
						</div>
					</div>,
					document.body,
				)}
		</div>
	);
}
