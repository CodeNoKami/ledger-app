import { useMemo, useState } from "react";
import { Plus, ListFilter, Search, X } from "lucide-react";
import {
	formatNumber,
	formatSlashDate,
	getTodayISO,
} from "../utils/ledgerCalc";
import { calculate3dEntry } from "../utils/ledger3dCalc";
import { haptic } from "../utils/haptics";
import { getPageSlice } from "../utils/pagination";
import useDebouncedValue from "../utils/useDebouncedValue";
import Card3D from "./Card3D";
import CustomDatePicker from "./CustomDatePicker";
import PaginationBar from "./PaginationBar";
import DraftList from "./DraftList";
import LgSegmentedSlider from "./LgSegmentedSlider";
import ListLoadingSkeleton from "./ListLoadingSkeleton";
import { useI18n } from "../i18n";

const PAGE_SIZE = 10;

export default function Ledger3D({
	entries3d = [],
	settlements = [],
	drafts = [],
	entryEditLockDuration,
	thermalPrinterEnabled = false,
	selectedDate,
	showAllDates,
	isScrolled = false,
	isKeyboardOpen = false,
	onDateChange,
	onTodayClick,
	onToggleAllDates,
	onCopySuccess,
	onEdit3d,
	onDelete3d,
	onRecordPayment,
	onDeletePayment,
	onCreate3d,
	onOpenDraft,
	onDeleteDraft,
	onClearDrafts,
}) {
	const { t } = useI18n();
	const [internalDate, setInternalDate] = useState(() => getTodayISO());
	const [internalShowAll, setInternalShowAll] = useState(false);
	const [searchQuery, setSearchQuery] = useState("");
	const debouncedSearchQuery = useDebouncedValue(searchQuery);
	const isSearchPending = searchQuery.trim() !== debouncedSearchQuery.trim();
	const [currentPage, setCurrentPage] = useState(1);
	const [activeView, setActiveView] = useState("entries");

	const activeDate = selectedDate ?? internalDate;
	const activeShowAll =
		typeof showAllDates === "boolean" ? showAllDates : internalShowAll;

	const [filterSignature, setFilterSignature] = useState(
		`${activeDate || ""}|${Boolean(activeShowAll)}|`,
	);

	const nextSignature = `${activeDate || ""}|${Boolean(
		activeShowAll,
	)}|${searchQuery.trim().toLowerCase()}`;

	if (nextSignature !== filterSignature) {
		setFilterSignature(nextSignature);
		setCurrentPage(1);
	}

	const handleDatePick = async (e) => {
		const nextDate = e?.target ? e.target.value : e;
		await haptic("light");
		if (onDateChange) {
			onDateChange(nextDate);
		} else {
			setInternalDate(nextDate);
			setInternalShowAll(false);
		}
	};

	const handleToday = async () => {
		const todayStr = getTodayISO();
		await haptic("light");
		if (onTodayClick) {
			onTodayClick();
		} else {
			setInternalShowAll(false);
			setInternalDate(todayStr);
		}
	};

	const handleToggleAll = async () => {
		await haptic("light");
		if (onToggleAllDates) {
			onToggleAllDates();
		} else {
			setInternalShowAll((prev) => !prev);
		}
	};

	const visibleEntries = useMemo(() => {
		const q = debouncedSearchQuery.trim().toLowerCase();

		const filtered = entries3d.filter((item) => {
			const dateMatch = activeShowAll || item.originalDate === activeDate;
			if (!dateMatch) return false;
			if (!q) return true;

			const nameMatch = String(item.customerName || "")
				.toLowerCase()
				.includes(q);
			const handleMatch = String(item.telegram || item.customerHandle || "")
				.toLowerCase()
				.includes(q);
			const phoneMatch = String(item.phoneNo || item.customerPhone || "")
				.toLowerCase()
				.includes(q);
			const dateTextMatch = String(formatSlashDate(item.originalDate) || "")
				.toLowerCase()
				.includes(q);

			return nameMatch || handleMatch || phoneMatch || dateTextMatch;
		});

		return [...filtered].sort((a, b) =>
			(b.createdAt || "").localeCompare(a.createdAt || ""),
		);
	}, [entries3d, activeDate, activeShowAll, debouncedSearchQuery]);

	const summaryStats = useMemo(() => {
		const netTotal = visibleEntries.reduce(
			(total, item) => total + calculate3dEntry(item).result3d,
			0,
		);
		return {
			count: visibleEntries.length,
			netTotal,
			sign: netTotal > 0 ? "+" : netTotal < 0 ? "-" : "",
		};
	}, [visibleEntries]);

	const totalPages = Math.max(1, Math.ceil(visibleEntries.length / PAGE_SIZE));
	const safePage = Math.min(Math.max(1, currentPage), totalPages);

	const paginatedEntries = useMemo(() => {
		const { startIndex, endIndex } = getPageSlice(
			visibleEntries.length,
			safePage,
			PAGE_SIZE,
		);
		return visibleEntries.slice(startIndex, endIndex);
	}, [visibleEntries, safePage]);

	const goToPage = async (nextPage) => {
		const clamped = Math.min(Math.max(1, nextPage), totalPages);
		if (clamped === safePage) return;
		setCurrentPage(clamped);
	};

	const hasActiveFilters =
		Boolean(searchQuery.trim()) ||
		(!activeShowAll && activeDate !== getTodayISO());
	const resetFilters = () => {
		setSearchQuery("");
		if (!activeShowAll) handleToggleAll();
		setCurrentPage(1);
	};

	return (
		<>
			<h1
				className={`lg-large-title lg-navigation-title--large ${
					isScrolled ? "is-scrolled" : ""
				}`}
			>
				{t("page.calculations3d")}
			</h1>

			<div className="lg-group">
				<div className="lg-group-row lg-date-filter-row">
					<div className="lg-date-filter-picker">
						<CustomDatePicker
							id="filter3dDateInput"
							ariaLabel={t("ledger.filterDate")}
							value={activeDate}
							entries3d={entries3d}
							showDotsToggle
							disabled={activeShowAll}
							showIcon
							compact
							onChange={handleDatePick}
						/>
					</div>

					<div className="lg-date-filter-actions">
						<button
							type="button"
							className={`lg-chip ${!activeShowAll ? "is-active" : ""}`}
							onClick={handleToday}
						>
							{t("ledger.today")}
						</button>
						<button
							type="button"
							className={`lg-chip ${activeShowAll ? "is-active" : ""}`}
							onClick={handleToggleAll}
						>
							<ListFilter size={13} />
							<span>{t("ledger.showAll")}</span>
						</button>
					</div>
				</div>

				<div className="lg-group-row">
					<div
						style={{
							display: "flex",
							alignItems: "center",
							gap: "0.5rem",
							flex: 1,
						}}
					>
						<Search size={15} style={{ color: "var(--lg-label-3)" }} />
						<input
							type="text"
							className="lg-inline-input"
							style={{
								maxWidth: "100%",
								width: "100%",
								textAlign: "left",
							}}
							placeholder={t("ledger.search3d")}
							value={searchQuery}
							onChange={(e) => setSearchQuery(e.target.value)}
						/>
						{searchQuery && (
							<button
								type="button"
								className="lg-search-close"
								aria-label={t("ledger.clearSearch3d")}
								onClick={() => setSearchQuery("")}
							>
								<X size={12} />
							</button>
						)}
					</div>
				</div>

				<div className="lg-group-row">
					<LgSegmentedSlider
						options={[
							{ value: "entries", label: t("ledger.entriesTab") },
							{
								value: "draft",
								label: t("ledger.draftTab", { count: drafts.length }),
							},
						]}
						value={activeView}
						style={{ height: "3rem" }}
						ariaLabel={t("ledger.entries3dAndDrafts")}
						onChange={setActiveView}
					/>
				</div>
			</div>

			{activeView === "draft" ? (
				<DraftList
					kind="3d"
					drafts={drafts}
					onOpen={onOpenDraft}
					onDelete={onDeleteDraft}
					onClear={onClearDrafts}
				/>
			) : (
				<>
					<div className="lg-group">
						<div className="lg-group-row">
							<div className="lg-calc-sub tabular" style={{ marginTop: 0 }}>
								{summaryStats.count}{" "}
								{t(summaryStats.count === 1 ? "ledger.entry" : "ledger.entries")}
								{activeShowAll
									? t("ledger.allDates")
									: ` · ${formatSlashDate(activeDate)}`}
							</div>
							<div className="lg-calc-sub tabular" style={{ marginTop: 0 }}>
								{t("ledger.net")}{" "}
								<strong
									className={
										summaryStats.netTotal > 0
											? "lg-pos"
											: summaryStats.netTotal < 0
											? "lg-neg"
											: ""
									}
								>
									{summaryStats.sign}
									{formatNumber(Math.abs(summaryStats.netTotal))}
								</strong>
							</div>
						</div>
					</div>

					{isSearchPending ? (
						<ListLoadingSkeleton label={t("ledger.filtering3d")} />
					) : paginatedEntries.length === 0 ? (
						<div className="lg-group">
							<div className="lg-empty">
								{debouncedSearchQuery.trim()
									? t("ledger.noMatch3d", {
											query: debouncedSearchQuery.trim(),
										})
									: activeShowAll
									? t("ledger.none3d")
									: t("ledger.noneOnDate3d", {
											date: formatSlashDate(activeDate),
										})}
								{hasActiveFilters ? (
									<button
										type="button"
										className="lg-pill-btn lg-pill-btn--tint lg-filter-reset"
										onClick={resetFilters}
									>
										{t("ledger.resetFilter")}
									</button>
								) : null}
							</div>
						</div>
					) : (
						<>
							{paginatedEntries.map((item) => (
								<Card3D
									key={item.id}
									entry={item}
									settlements={settlements}
									onRecordPayment={onRecordPayment}
									onDeletePayment={onDeletePayment}
									editLockDuration={entryEditLockDuration}
									thermalPrinterEnabled={thermalPrinterEnabled}
									onCopySuccess={onCopySuccess}
									onEdit={onEdit3d}
									onDelete={onDelete3d}
								/>
							))}

							<PaginationBar
								ariaLabel={t("pagination.calculations3d")}
								currentPage={safePage}
								totalPages={totalPages}
								totalItems={visibleEntries.length}
								pageSize={PAGE_SIZE}
								onPageChange={goToPage}
							/>
						</>
					)}
				</>
			)}

			<button
				type="button"
				className={`lg-fab ${isKeyboardOpen ? "is-keyboard-open" : ""}`}
				aria-label={t("page.newCalculation3d")}
				aria-hidden={isKeyboardOpen}
				onClick={onCreate3d}
			>
				<Plus size={24} strokeWidth={2.4} />
			</button>
		</>
	);
}
