import { useMemo, useState } from "react";
import { Plus, Calendar, ListFilter, Search, X } from "lucide-react";
import {
	calcEntryResult,
	formatNumber,
	formatSlashDate,
	getUSign,
} from "../utils/ledgerCalc";
import Card from "./Card";

export default function Daily({
	entries = [],
	selectedDate,
	showAllDates,
	onDateChange,
	onTodayClick,
	onToggleAllDates,
	onCopySuccess,
	onEditEntry,
	onDeleteEntry,
	onCreateClick,
}) {
	const [searchQuery, setSearchQuery] = useState("");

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

	const summaryStats = useMemo(() => {
		const count = visibleEntries.length;
		const netTotal = visibleEntries.reduce(
			(sum, item) => sum + calcEntryResult(item),
			0,
		);
		return {
			count,
			netTotal,
			sign: getUSign(netTotal),
		};
	}, [visibleEntries]);

	return (
		<>
			<h1 className="ios-large-title">Calculations</h1>

			<div className="ios-group">
				<div className="ios-group-row">
					<div
						style={{
							display: "flex",
							alignItems: "center",
							gap: "0.45rem",
							flexWrap: "wrap",
							flex: 1,
						}}
					>
						<label
							htmlFor="filterDateInput"
							style={{
								display: "inline-flex",
								alignItems: "center",
								gap: "0.3rem",
								fontSize: "0.82rem",
								color: "var(--ios-label-3)",
							}}
						>
							<Calendar size={14} />
						</label>
						<input
							id="filterDateInput"
							type="date"
							className="ios-date-control tabular"
							value={selectedDate}
							disabled={showAllDates}
							onChange={(e) => onDateChange?.(e.target.value)}
						/>
					</div>

					<div
						style={{
							display: "flex",
							alignItems: "center",
							gap: "0.4rem",
						}}
					>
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
								className="ios-pill-btn"
								aria-label="Clear search"
								onClick={() => setSearchQuery("")}
							>
								<X size={14} />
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
							{summaryStats.sign === "u+" ? "u-" : "u+"}{" "}
							{formatNumber(Math.abs(summaryStats.netTotal))}
						</strong>
					</div>
				</div>
			</div>

			{visibleEntries.length === 0 ? (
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
				visibleEntries.map((item) => (
					<Card
						key={item.id}
						entry={item}
						onCopySuccess={onCopySuccess}
						onEdit={onEditEntry}
						onDelete={onDeleteEntry}
					/>
				))
			)}

			<button
				type="button"
				className="ios-fab"
				aria-label="New Calculation"
				onClick={onCreateClick}
			>
				<Plus size={24} strokeWidth={2.4} />
			</button>
		</>
	);
}
