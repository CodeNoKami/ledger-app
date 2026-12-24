import { useMemo, useState } from "react";
import { Plus, ListFilter, Search, X } from "lucide-react";
import {
	calcEntryResult,
	formatNumber,
	formatSlashDate,
} from "../utils/ledgerCalc";
import { haptic } from "../utils/haptics";
import Card from "./Card";
import CustomDatePicker from "./CustomDatePicker";
import PaginationBar from "./PaginationBar";
import DraftList from "./DraftList";
import IosSegmentedSlider from "./IosSegmentedSlider";

const PAGE_SIZE = 10;

export default function Daily({
	entries = [],
	entries3d = [],
	drafts = [],
	entryEditLockDuration,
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
	onCreateClick,
	onOpenDraft,
	onDeleteDraft,
	onClearDrafts,
}) {
	const [searchQuery, setSearchQuery] = useState("");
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
		const q = searchQuery.trim().toLowerCase();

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
	}, [entries, selectedDate, showAllDates, searchQuery]);

	const totalPages = Math.max(1, Math.ceil(visibleEntries.length / PAGE_SIZE));
	const safePage = Math.min(Math.max(1, currentPage), totalPages);

	const paginatedEntries = useMemo(() => {
		const startIdx = (safePage - 1) * PAGE_SIZE;
		return visibleEntries.slice(startIdx, startIdx + PAGE_SIZE);
	}, [visibleEntries, safePage]);

	const summaryStats = useMemo(() => {
		const count = visibleEntries.length;
		const netTotal = visibleEntries.reduce(
			(sum, item) => sum + calcEntryResult(item),
			0,
		);
		return {
			count,
			netTotal,
			sign: netTotal > 0 ? "+" : netTotal < 0 ? "-" : "",
		};
	}, [visibleEntries]);

	const goToPage = async (nextPage) => {
		const clamped = Math.min(Math.max(1, nextPage), totalPages);
		if (clamped === safePage) return;
		await haptic("selection");
		setCurrentPage(clamped);
		window.scrollTo({ top: 0, behavior: "smooth" });
	};

	return (
		<>
			<h1
				className={`ios-large-title ios-navigation-title--large ${
					isScrolled ? "is-scrolled" : ""
				}`}
			>
				2D Entries
			</h1>

			<div className="ios-group">
				<div className="ios-group-row ios-date-filter-row">
					<div className="ios-date-filter-picker">
						<CustomDatePicker
							id="filterDateInput"
							ariaLabel="Filter Date"
							value={selectedDate}
							entries={entries}
							entries3d={entries3d}
							disabled={showAllDates}
							showIcon
							compact
							onChange={(e) => onDateChange?.(e.target.value)}
						/>
					</div>

					<div className="ios-date-filter-actions">
						<button
							type="button"
							className={`ios-chip ${!showAllDates ? "is-active" : ""}`}
							onClick={onTodayClick}
						>
							Today
						</button>
						<button
							type="button"
							className={`ios-chip ${showAllDates ? "is-active" : ""}`}
							onClick={onToggleAllDates}
						>
							<ListFilter size={13} />
							<span>Show All</span>
						</button>
					</div>
				</div>

				<div className="ios-group-row">
					<div
						style={{
							display: "flex",
							alignItems: "center",
							gap: "0.5rem",
							flex: 1,
						}}
					>
						<Search size={15} style={{ color: "var(--ios-label-3)" }} />
						<input
							type="text"
							className="ios-inline-input"
							style={{
								maxWidth: "100%",
								width: "100%",
								textAlign: "left",
							}}
							placeholder="Search customer, @handle, or phone..."
							value={searchQuery}
							onChange={(e) => setSearchQuery(e.target.value)}
						/>
						{searchQuery && (
							<button
								type="button"
								className="ios-search-close"
								aria-label="Clear search"
								onClick={() => setSearchQuery("")}
							>
								<X size={12} />
							</button>
						)}
					</div>
				</div>

				<div className="ios-group-row">
					<div className="ios-calc-sub tabular" style={{ marginTop: 0 }}>
						{summaryStats.count}{" "}
						{summaryStats.count === 1 ? "entry" : "entries"}
						{showAllDates
							? " · All Dates"
							: ` · ${formatSlashDate(selectedDate)}`}
					</div>
					<div className="ios-calc-sub tabular" style={{ marginTop: 0 }}>
						Net:{" "}
						<strong
							className={
								summaryStats.netTotal > 0
									? "ios-pos"
									: summaryStats.netTotal < 0
									? "ios-neg"
									: ""
							}
						>
							{summaryStats.sign}
							{formatNumber(Math.abs(summaryStats.netTotal))}
						</strong>
					</div>
				</div>
				<div className="ios-group-row">
					<IosSegmentedSlider
						options={[
							{ value: "entries", label: "Entries" },
							{ value: "draft", label: `Draft (${drafts.length})` },
						]}
						style={{ height: "3rem" }}
						value={activeView}
						ariaLabel="2D entries and drafts"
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
			) : paginatedEntries.length === 0 ? (
				<div className="ios-group">
					<div className="ios-empty">
						{searchQuery.trim()
							? `No calculations matching "${searchQuery.trim()}".`
							: showAllDates
							? "No calculations yet. Tap + to create one."
							: `No calculations on ${formatSlashDate(selectedDate)}.`}
					</div>
				</div>
			) : (
				<>
					{paginatedEntries.map((item) => (
						<Card
							key={item.id}
							entry={item}
							editLockDuration={entryEditLockDuration}
							onCopySuccess={onCopySuccess}
							onEdit={onEditEntry}
							onDelete={onDeleteEntry}
						/>
					))}

					<PaginationBar
						ariaLabel="Calculations Pagination"
						currentPage={safePage}
						totalPages={totalPages}
						totalItems={visibleEntries.length}
						pageSize={PAGE_SIZE}
						onPageChange={goToPage}
					/>
				</>
			)}

			<button
				type="button"
				className={`ios-fab ${isKeyboardOpen ? "is-keyboard-open" : ""}`}
				aria-label="New Calculation"
				aria-hidden={isKeyboardOpen}
				onClick={onCreateClick}
			>
				<Plus size={24} strokeWidth={2.4} />
			</button>
		</>
	);
}
