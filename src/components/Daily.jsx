import { useMemo, useState } from "react";
import { Plus, ListFilter, Search, X } from "lucide-react";
import {
	calcEntryResult,
	formatNumber,
	formatSlashDate,
	getTodayISO,
} from "../utils/ledgerCalc";
import { getPageSlice } from "../utils/pagination";
import useDebouncedValue from "../utils/useDebouncedValue";
import Card from "./Card";
import CustomDatePicker from "./CustomDatePicker";
import PaginationBar from "./PaginationBar";
import DraftList from "./DraftList";
import LgSegmentedSlider from "./LgSegmentedSlider";
import ListLoadingSkeleton from "./ListLoadingSkeleton";
import { useI18n } from "../i18n";

const PAGE_SIZE = 10;

export default function Daily({
	entries = [],
	settlements = [],
	drafts = [],
	entryEditLockDuration,
	thermalPrinterEnabled = false,
	selectedDate,
	showAllDates,
	isScrolled,
	isKeyboardOpen = false,
	onDateChange,
	onTodayClick,
	onToggleAllDates,
	onCopySuccess,
	onEditEntry,
	onDeleteEntry,
	onRecordPayment,
	onDeletePayment,
	onCreateClick,
	onOpenDraft,
	onDeleteDraft,
	onClearDrafts,
}) {
	const { t } = useI18n();
	const [searchQuery, setSearchQuery] = useState("");
	const debouncedSearchQuery = useDebouncedValue(searchQuery);
	const isSearchPending = searchQuery.trim() !== debouncedSearchQuery.trim();
	const [currentPage, setCurrentPage] = useState(1);
	const [activeView, setActiveView] = useState("entries");
	const [filterSignature, setFilterSignature] = useState(
		`${selectedDate || ""}|${Boolean(showAllDates)}|`,
	);

	const nextSignature = `${selectedDate || ""}|${Boolean(
		showAllDates,
	)}|${searchQuery.trim().toLowerCase()}`;

	if (nextSignature !== filterSignature) {
		setFilterSignature(nextSignature);
		setCurrentPage(1);
	}

	const visibleEntries = useMemo(() => {
		const q = debouncedSearchQuery.trim().toLowerCase();

		const filtered = entries.filter((item) => {
			const dateMatch = showAllDates || item.originalDate === selectedDate;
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
	}, [entries, selectedDate, showAllDates, debouncedSearchQuery]);

	const summaryStats = useMemo(() => {
		const netTotal = visibleEntries.reduce(
			(total, item) => total + calcEntryResult(item),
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
		(!showAllDates && selectedDate !== getTodayISO());
	const resetFilters = () => {
		setSearchQuery("");
		if (!showAllDates) onToggleAllDates?.();
		setCurrentPage(1);
	};

	return (
		<>
			<h1
				className={`lg-large-title lg-navigation-title--large ${
					isScrolled ? "is-scrolled" : ""
				}`}
			>
				{t("page.entries2d")}
			</h1>

			<div className="lg-group">
				<div className="lg-group-row lg-date-filter-row">
					<div className="lg-date-filter-picker">
						<CustomDatePicker
							id="filterDateInput"
							ariaLabel={t("ledger.filterDate")}
							value={selectedDate}
							entries={entries}
							showDotsToggle
							disabled={showAllDates}
							showIcon
							compact
							onChange={(e) => onDateChange?.(e.target.value)}
						/>
					</div>

					<div className="lg-date-filter-actions">
						<button
							type="button"
							className={`lg-chip ${!showAllDates ? "is-active" : ""}`}
							onClick={onTodayClick}
						>
							{t("ledger.today")}
						</button>
						<button
							type="button"
							className={`lg-chip ${showAllDates ? "is-active" : ""}`}
							onClick={onToggleAllDates}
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
							placeholder={t("ledger.search2d")}
							value={searchQuery}
							onChange={(e) => setSearchQuery(e.target.value)}
						/>
						{searchQuery && (
							<button
								type="button"
								className="lg-search-close"
								aria-label={t("ledger.clearSearch")}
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
						style={{ height: "3rem" }}
						value={activeView}
						ariaLabel={t("ledger.entries2dAndDrafts")}
						onChange={setActiveView}
					/>
				</div>
			</div>

			{activeView === "draft" ? (
				<DraftList
					kind="2d"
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
								{showAllDates
									? t("ledger.allDates")
									: ` · ${formatSlashDate(selectedDate)}`}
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
						<ListLoadingSkeleton label={t("ledger.filtering2d")} />
					) : paginatedEntries.length === 0 ? (
						<div className="lg-group">
							<div className="lg-empty">
								{debouncedSearchQuery.trim()
									? t("ledger.noMatch2d", {
											query: debouncedSearchQuery.trim(),
										})
									: showAllDates
									? t("ledger.none2d")
									: t("ledger.noneOnDate2d", {
											date: formatSlashDate(selectedDate),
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
								<Card
									key={item.id}
									entry={item}
									settlements={settlements}
									onRecordPayment={onRecordPayment}
									onDeletePayment={onDeletePayment}
									editLockDuration={entryEditLockDuration}
									thermalPrinterEnabled={thermalPrinterEnabled}
									onCopySuccess={onCopySuccess}
									onEdit={onEditEntry}
									onDelete={onDeleteEntry}
								/>
							))}

							<PaginationBar
								ariaLabel={t("pagination.calculations")}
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
				aria-label={t("page.newCalculation")}
				aria-hidden={isKeyboardOpen}
				onClick={onCreateClick}
			>
				<Plus size={24} strokeWidth={2.4} />
			</button>
		</>
	);
}
