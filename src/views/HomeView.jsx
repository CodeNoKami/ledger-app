import { useMemo, useState } from "react";
import {
	Copy,
	Pencil,
	Plus,
	Share2,
	Trash2,
	Calendar,
	ListFilter,
	Search,
	X,
} from "lucide-react";
import {
	calcEntryResult,
	formatNumber,
	formatSlashDate,
	formatEditedStamp,
	getUSign,
	buildEntryCopyText,
	copyPlainText,
} from "../utils/ledgerCalc";
import { shareLedgerText } from "../utils/shareLedger";

export default function HomeView({
	entries,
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

	const handleCopy = async (item) => {
		const text = buildEntryCopyText(item);
		try {
			await copyPlainText(text);
			onCopySuccess?.("Copied calculation");
		} catch {
			onCopySuccess?.("Copy failed");
		}
	};

	const handleShare = async (item) => {
		const text = buildEntryCopyText(item);
		try {
			const res = await shareLedgerText({
				title: `${item.customerName} (${formatSlashDate(
					item.originalDate,
				)})`,
				text,
			});
			if (res.method === "clipboard") {
				onCopySuccess?.("Copied calculation");
			} else if (res.shared) {
				onCopySuccess?.("Shared calculation");
			}
		} catch (error) {
			if (error?.name !== "AbortError") {
				onCopySuccess?.("Share failed");
			}
		}
	};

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
							{summaryStats.sign == "u+" ? "u-" : "u+"}{" "}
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
				visibleEntries.map((item) => {
					const result = calcEntryResult(item);
					const isPos = result > 0;
					const isNeg = result < 0;
					const rawHandle = item.telegram || item.customerHandle || "";
					const handleText = rawHandle
						? rawHandle.startsWith("@")
							? rawHandle
							: `@${rawHandle}`
						: "";
					const phoneText = item.phoneNo || item.customerPhone || "";
					const subMetaParts = [
						handleText,
						phoneText,
						formatSlashDate(item.originalDate),
					].filter(Boolean);

					return (
						<article className="ios-group" key={item.id}>
							<div className="ios-calc-head">
								<div>
									<h2 className="ios-calc-name">
										{item.customerName}
									</h2>
									<div className="ios-calc-sub tabular">
										{subMetaParts.join(" · ")}
									</div>
								</div>

								<div className="ios-calc-actions">
									<button
										type="button"
										className="ios-pill-btn ios-pill-btn--tint"
										aria-label="Copy calculation"
										onClick={() => handleCopy(item)}
									>
										<Copy size={14} />
									</button>
									<button
										type="button"
										className="ios-pill-btn ios-pill-btn--tint"
										aria-label="Share calculation"
										onClick={() => handleShare(item)}
									>
										<Share2 size={14} />
									</button>
									<button
										type="button"
										className="ios-pill-btn"
										aria-label="Edit calculation"
										onClick={() => onEditEntry?.(item.id)}
									>
										<Pencil size={14} />
									</button>
									<button
										type="button"
										className="ios-pill-btn ios-pill-btn--danger"
										aria-label="Delete calculation"
										onClick={() => onDeleteEntry?.(item)}
									>
										<Trash2 size={14} />
									</button>
								</div>
							</div>

							<div className="ios-calc-grid tabular">
								<div className="ios-calc-cell">
									<div className="ios-cell-label">
										Morning / Evening
									</div>
									<div className="ios-cell-value">
										{formatNumber(item.morning)} /{" "}
										{formatNumber(item.evening)}
									</div>
								</div>

								<div className="ios-calc-cell">
									<div className="ios-cell-label">
										Morning Win / Evening Win
									</div>
									<div className="ios-cell-value">
										{formatNumber(item.morningWin)} /{" "}
										{formatNumber(item.eveningWin)}
									</div>
								</div>

								<div className="ios-calc-cell">
									<div className="ios-cell-label">
										gameX / Commission
									</div>
									<div className="ios-cell-value">
										{item.gameX}x / {item.commission}%
									</div>
								</div>

								<div className="ios-calc-cell">
									<div className="ios-cell-label">Advance</div>
									<div className="ios-cell-value">
										{formatNumber(item.advance)}
									</div>
								</div>
							</div>

							<div className="ios-calc-foot">
								<div>
									<div className="ios-cell-label">Result</div>
									<div
										className={`ios-result-amount tabular ${
											isPos ? "ios-pos" : isNeg ? "ios-neg" : ""
										}`}
									>
										{isPos ? "+" : ""}
										{formatNumber(result)}
									</div>
								</div>

								{item.edited && (
									<div style={{ textAlign: "right" }}>
										<span className="ios-edit-pill">Edit</span>
										{item.editedAt && (
											<div className="ios-edit-stamp tabular">
												{formatEditedStamp(item.editedAt)}
											</div>
										)}
									</div>
								)}
							</div>
						</article>
					);
				})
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
