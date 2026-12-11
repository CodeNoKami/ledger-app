import { useMemo, useState } from "react";
import { Calendar, Users, Sigma } from "lucide-react";
import {
	calcEntryResult,
	formatNumber,
	formatSlashDate,
	getUSign,
} from "../utils/ledgerCalc";
import Card from "./Card";

function getDefaultWeekRange() {
	const now = new Date();
	const end = new Date(now);
	const start = new Date(now);
	start.setDate(now.getDate() - 6);

	const toIsoDate = (d) => {
		const year = d.getFullYear();
		const month = String(d.getMonth() + 1).padStart(2, "0");
		const day = String(d.getDate()).padStart(2, "0");
		return `${year}-${month}-${day}`;
	};

	return {
		startDate: toIsoDate(start),
		endDate: toIsoDate(end),
	};
}

export default function Compound({
	customers = [],
	entries = [],
	onCopySuccess,
	onEditEntry,
	onDeleteEntry,
}) {
	const defaultRange = useMemo(() => getDefaultWeekRange(), []);
	const [startDate, setStartDate] = useState(defaultRange.startDate);
	const [endDate, setEndDate] = useState(defaultRange.endDate);
	const [selectedCustomerId, setSelectedCustomerId] = useState(() =>
		customers[0]?.id ? String(customers[0].id) : "",
	);

	// Customer list ထဲမှာ ID မရှိရင် customerName ကနေ fallback options ထုတ်ပေးမယ်
	const customerOptions = useMemo(() => {
		if (Array.isArray(customers) && customers.length > 0) {
			return customers.map((c) => ({
				id: String(c.id),
				name: c.name || "Unnamed",
			}));
		}

		const seen = new Map();
		(Array.isArray(entries) ? entries : []).forEach((item) => {
			const key = String(item.customerId || item.customerName || "").trim();
			if (key && !seen.has(key)) {
				seen.set(key, {
					id: key,
					name: item.customerName || key,
				});
			}
		});
		return Array.from(seen.values());
	}, [customers, entries]);

	const effectiveCustomerId = useMemo(() => {
		if (!customerOptions.length) return "";
		const exists = customerOptions.some(
			(c) => String(c.id) === String(selectedCustomerId),
		);
		return exists
			? String(selectedCustomerId)
			: String(customerOptions[0].id);
	}, [customerOptions, selectedCustomerId]);

	const selectedCustomer = useMemo(
		() =>
			customerOptions.find(
				(c) => String(c.id) === String(effectiveCustomerId),
			) || null,
		[customerOptions, effectiveCustomerId],
	);

	const filteredEntries = useMemo(() => {
		if (!effectiveCustomerId) return [];

		const minDate =
			startDate && endDate && startDate > endDate ? endDate : startDate;
		const maxDate =
			startDate && endDate && startDate > endDate ? startDate : endDate;

		return (Array.isArray(entries) ? entries : [])
			.filter((item) => {
				const sameById =
					String(item.customerId || "") === String(effectiveCustomerId);
				const sameByName =
					selectedCustomer &&
					String(item.customerName || "")
						.trim()
						.toLowerCase() ===
						String(selectedCustomer.name || "")
							.trim()
							.toLowerCase();

				if (!sameById && !sameByName) return false;

				const entryDate = String(item.originalDate || "").slice(0, 10);
				if (!entryDate) return false;
				if (minDate && entryDate < minDate) return false;
				if (maxDate && entryDate > maxDate) return false;

				return true;
			})
			.sort(
				(a, b) =>
					(b.originalDate || "").localeCompare(a.originalDate || "") ||
					(b.createdAt || "").localeCompare(a.createdAt || ""),
			);
	}, [entries, effectiveCustomerId, selectedCustomer, startDate, endDate]);

	const weeklySummary = useMemo(() => {
		const stats = filteredEntries.reduce(
			(acc, item) => {
				acc.count += 1;
				acc.morning += Number(item.morning) || 0;
				acc.evening += Number(item.evening) || 0;
				acc.morningWin += Number(item.morningWin) || 0;
				acc.eveningWin += Number(item.eveningWin) || 0;
				acc.advance += Number(item.advance) || 0;
				acc.netTotal += calcEntryResult(item);
				return acc;
			},
			{
				count: 0,
				morning: 0,
				evening: 0,
				morningWin: 0,
				eveningWin: 0,
				advance: 0,
				netTotal: 0,
			},
		);

		return {
			...stats,
			sign: getUSign(stats.netTotal),
		};
	}, [filteredEntries]);

	const isPos = weeklySummary.netTotal > 0;
	const isNeg = weeklySummary.netTotal < 0;

	return (
		<>
			<h1 className="ios-large-title">Compound</h1>

			{/* Date Range & Customer Filter */}
			<div className="ios-group">
				<div className="ios-group-row" style={{ gap: "0.65rem" }}>
					<div style={{ flex: 1 }}>
						<label
							htmlFor="compoundStartDate"
							className="ios-cell-label"
							style={{
								display: "inline-flex",
								alignItems: "center",
								gap: "0.3rem",
								marginBottom: "0.3rem",
							}}
						>
							<Calendar size={13} />
							<span>Start Date</span>
						</label>
						<input
							id="compoundStartDate"
							type="date"
							className="ios-date-control tabular"
							style={{ width: "100%" }}
							value={startDate}
							onChange={(e) => setStartDate(e.target.value)}
						/>
					</div>

					<div style={{ flex: 1 }}>
						<label
							htmlFor="compoundEndDate"
							className="ios-cell-label"
							style={{
								display: "inline-flex",
								alignItems: "center",
								gap: "0.3rem",
								marginBottom: "0.3rem",
							}}
						>
							<Calendar size={13} />
							<span>End Date</span>
						</label>
						<input
							id="compoundEndDate"
							type="date"
							className="ios-date-control tabular"
							style={{ width: "100%" }}
							value={endDate}
							onChange={(e) => setEndDate(e.target.value)}
						/>
					</div>
				</div>

				<div className="ios-group-row ios-group-row--col">
					<div
						style={{
							display: "flex",
							alignItems: "center",
							justifyContent: "space-between",
							width: "100%",
							gap: "0.5rem",
							marginBottom: "0.45rem",
						}}
					>
						<span
							className="ios-cell-label"
							style={{
								display: "inline-flex",
								alignItems: "center",
								gap: "0.35rem",
							}}
						>
							<Users size={13} />
							<span>Customer Filter</span>
						</span>
						<span
							className="ios-calc-sub tabular"
							style={{ marginTop: 0 }}
						>
							{customerOptions.length}{" "}
							{customerOptions.length === 1 ? "customer" : "customers"}
						</span>
					</div>

					{customerOptions.length === 0 ? (
						<div className="ios-calc-sub">
							No customers available yet.
						</div>
					) : (
						<>
							<select
								aria-label="Select Customer"
								className="ios-inline-input"
								style={{
									width: "100%",
									maxWidth: "100%",
									textAlign: "left",
								}}
								value={effectiveCustomerId}
								onChange={(e) => setSelectedCustomerId(e.target.value)}
							>
								{customerOptions.map((c) => (
									<option key={c.id} value={c.id}>
										{c.name}
									</option>
								))}
							</select>

							<div
								style={{
									display: "flex",
									flexWrap: "wrap",
									gap: "0.4rem",
									marginTop: "0.55rem",
								}}
							>
								{customerOptions.map((c) => {
									const active =
										String(c.id) === String(effectiveCustomerId);
									return (
										<button
											key={c.id}
											type="button"
											className={`ios-chip ${
												active ? "is-active" : ""
											}`}
											onClick={() =>
												setSelectedCustomerId(String(c.id))
											}
										>
											{c.name}
										</button>
									);
								})}
							</div>
						</>
					)}
				</div>
			</div>

			{/* Weekly Summary Box */}
			<article
				className="ios-group"
				style={{ border: "0.5px solid var(--ios-border)" }}
			>
				<div className="ios-calc-head">
					<div>
						<div
							style={{
								width: "100%",
								display: "flex",
								alignItems: "center",
								justifyContent: "space-between",
								gap: "0.5rem",
								marginBottom: "0.3rem",
							}}
						>
							<h2
								className="ios-calc-name"
								style={{
									display: "inline-flex",
									alignItems: "center",
									gap: "0.4rem",
								}}
							>
								<span
									className="ios-icon"
									style={{ backgroundColor: "var(--ios-orange)" }}
								>
									<Sigma size={16} />
								</span>

								<span>
									{selectedCustomer
										? selectedCustomer.name
										: "Weekly Summary"}
								</span>
							</h2>
							<span
								className="ios-calc-sub tabular"
								style={{ marginTop: 0 }}
							>
								Compound Summary
							</span>
						</div>
						<div className="ios-calc-sub tabular">
							{startDate ? formatSlashDate(startDate) : "—"} –{" "}
							{endDate ? formatSlashDate(endDate) : "—"} ·{" "}
							{weeklySummary.count}{" "}
							{weeklySummary.count === 1 ? "card" : "cards"}
						</div>
					</div>
				</div>

				<div className="ios-calc-grid tabular">
					<div className="ios-calc-cell">
						<div className="ios-cell-label">
							Total Selling - Morning / Evening
						</div>
						<div className="ios-cell-value">
							{formatNumber(weeklySummary.morning)} /{" "}
							{formatNumber(weeklySummary.evening)}
						</div>
					</div>

					<div className="ios-calc-cell">
						<div className="ios-cell-label">Total M-Win / E-Win</div>
						<div className="ios-cell-value">
							{formatNumber(weeklySummary.morningWin)} /{" "}
							{formatNumber(weeklySummary.eveningWin)}
						</div>
					</div>

					<div className="ios-calc-cell">
						<div className="ios-cell-label">Total Advance</div>
						<div className="ios-cell-value">
							{formatNumber(weeklySummary.advance)}
						</div>
					</div>

					<div className="ios-calc-cell">
						<div className="ios-cell-label">Net Sign</div>
						<div className="ios-cell-value">
							{weeklySummary.sign === "u+" ? "u-" : "u+"}{" "}
							{formatNumber(Math.abs(weeklySummary.netTotal))}
						</div>
					</div>
				</div>

				<div className="ios-calc-foot">
					<div>
						<div className="ios-cell-label">Weekly Compound Total</div>
						<div
							className={`ios-result-amount tabular ${
								isPos ? "ios-pos" : isNeg ? "ios-neg" : ""
							}`}
						>
							{isPos ? "+" : ""}
							{formatNumber(weeklySummary.netTotal)}
						</div>
					</div>
				</div>
			</article>

			{/* Filtered Customer Cards */}
			{filteredEntries.length === 0 ? (
				<div className="ios-group">
					<div className="ios-empty">
						No calculations found for{" "}
						{selectedCustomer ? selectedCustomer.name : "this customer"}{" "}
						in the selected date range.
					</div>
				</div>
			) : (
				filteredEntries.map((item) => (
					<Card
						key={item.id}
						entry={item}
						onCopySuccess={onCopySuccess}
						onEdit={onEditEntry}
						onDelete={onDeleteEntry}
					/>
				))
			)}
		</>
	);
}
