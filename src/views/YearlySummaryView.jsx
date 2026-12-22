import { useMemo, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { calcEntryResult, formatNumber } from "../utils/ledgerCalc";
import { calc3dEntryResult } from "../utils/ledger3dCalc";
import CustomSelect from "../components/CustomSelect";
import YearlySummaryBottomLink from "../components/YearlySummaryBottomLink";
import "../styles/yearly-summary.css";

function getValidDate(entry) {
	const date = String(entry.originalDate || "");
	if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
	const parsed = new Date(`${date}T00:00:00Z`);
	if (
		Number.isNaN(parsed.getTime()) ||
		parsed.toISOString().slice(0, 10) !== date
	) {
		return null;
	}
	return date;
}

function formatLedgerDate(date) {
	return new Intl.DateTimeFormat("en-GB", {
		day: "numeric",
		month: "short",
		year: "numeric",
		timeZone: "UTC",
	}).format(new Date(`${date}T00:00:00Z`));
}

function formatMonthLabel(month) {
	return new Intl.DateTimeFormat("en-GB", {
		month: "short",
		timeZone: "UTC",
	}).format(new Date(Date.UTC(2000, month - 1, 1)));
}

function formatSignedAmount(value) {
	if (value > 0) return `+${formatNumber(value)}`;
	if (value < 0) return `-${formatNumber(Math.abs(value))}`;
	return formatNumber(0);
}

export default function YearlySummaryView({ entries = [], entries3d = [] }) {
	const currentYear = new Date().getFullYear();
	const [selectedYear, setSelectedYear] = useState(currentYear);
	const [expandedMonthKey, setExpandedMonthKey] = useState(null);

	const availableYears = useMemo(() => {
		const years = new Set([currentYear]);
		[...entries, ...entries3d].forEach((entry) => {
			const date = getValidDate(entry);
			if (date) years.add(Number(date.slice(0, 4)));
		});
		return [...years].sort((a, b) => b - a);
	}, [currentYear, entries, entries3d]);

	const selectedYearIndex = availableYears.indexOf(selectedYear);
	const summary = useMemo(() => {
		const daysByDate = new Map();
		const addEntry = (entry, getResult) => {
			const date = getValidDate(entry);
			if (!date || Number(date.slice(0, 4)) !== selectedYear) return;

			const day = daysByDate.get(date) || {
				date,
				entryCount: 0,
				netTotal: 0,
			};
			day.entryCount += 1;
			day.netTotal += getResult(entry);
			daysByDate.set(date, day);
		};

		entries.forEach((entry) => addEntry(entry, calcEntryResult));
		entries3d.forEach((entry) => addEntry(entry, calc3dEntryResult));

		const days = [...daysByDate.values()].sort((a, b) =>
			a.date.localeCompare(b.date),
		);
		const months = Array.from({ length: 12 }, (_, index) => {
			const month = index + 1;
			const monthDays = days.filter(
				(day) => Number(day.date.slice(5, 7)) === month,
			);
			return {
				key: `${selectedYear}-${String(month).padStart(2, "0")}`,
				label: formatMonthLabel(month),
				activeDays: monthDays.length,
				totalEntries: monthDays.reduce(
					(sum, day) => sum + day.entryCount,
					0,
				),
				netTotal: monthDays.reduce((sum, day) => sum + day.netTotal, 0),
				days: monthDays,
			};
		});
		return {
			days,
			months,
			activeDays: days.length,
			totalEntries: days.reduce((sum, day) => sum + day.entryCount, 0),
			totalWins: days.reduce(
				(sum, day) => sum + (day.netTotal > 0 ? day.netTotal : 0),
				0,
			),
			totalLosses: days.reduce(
				(sum, day) => sum + (day.netTotal < 0 ? Math.abs(day.netTotal) : 0),
				0,
			),
			netTotal: days.reduce((sum, day) => sum + day.netTotal, 0),
		};
	}, [entries, entries3d, selectedYear]);

	const changeYear = (year) => {
		setSelectedYear(year);
		setExpandedMonthKey(null);
	};

	return (
		<section
			className="yearly-summary"
			aria-labelledby="yearly-summary-title"
		>
			<header className="yearly-summary__heading">
				<div>
					<p className="yearly-summary__eyebrow">Ledger report</p>
					<h1
						className="ios-large-title ios-navigation-title--large"
						id="yearly-summary-title"
					>
						Yearly Summary
					</h1>
				</div>

				<div
					className="yearly-year-picker"
					aria-label="Select summary year"
				>
					<button
						type="button"
						className="yearly-year-picker__step"
						aria-label="Previous available year"
						disabled={
							selectedYearIndex < 0 ||
							selectedYearIndex >= availableYears.length - 1
						}
						onClick={() =>
							changeYear(availableYears[selectedYearIndex + 1])
						}
					>
						<ChevronLeft size={18} />
					</button>
					<label className="yearly-year-picker__control">
						<span className="yearly-year-picker__label">Year</span>
						<CustomSelect
							id="yearlySummaryYear"
							ariaLabel="Year"
							variant="inline"
							value={String(selectedYear)}
							options={availableYears.map((year) => ({
								value: String(year),
								label: String(year),
							}))}
							onChange={(year) => changeYear(Number(year))}
						/>
					</label>
					<button
						type="button"
						className="yearly-year-picker__step"
						aria-label="Next available year"
						disabled={selectedYearIndex <= 0}
						onClick={() =>
							changeYear(availableYears[selectedYearIndex - 1])
						}
					>
						<ChevronRight size={18} />
					</button>
				</div>
			</header>

			<article
				className="yearly-voucher"
				aria-label={`${selectedYear} yearly ledger voucher`}
			>
				<header className="yearly-voucher__header">
					<p className="yearly-voucher__brand">
						Ledger · Annual Statement
					</p>
					<h2>{selectedYear}</h2>
					<p className="yearly-voucher__caption">Monthly net summary</p>
				</header>

				<div className="yearly-voucher__columns" aria-hidden="true">
					<span>Month · active days</span>
					<span>Entries</span>
					<span>Net total</span>
				</div>

				{summary.days.length ? (
					<ol
						className="yearly-voucher__months"
						aria-label={`${selectedYear} monthly summaries`}
					>
						{summary.months.map((month) => {
							const isExpanded = expandedMonthKey === month.key;
							const daysId = `yearly-month-days-${month.key}`;
							return (
								<li className="yearly-voucher__month" key={month.key}>
									<button
										type="button"
										className="yearly-voucher__month-toggle"
										aria-label={`${month.label}: ${
											month.activeDays
										} active days, ${
											month.totalEntries
										} entries, net ${formatSignedAmount(
											month.netTotal,
										)}`}
										aria-expanded={isExpanded}
										aria-controls={isExpanded ? daysId : undefined}
										onClick={() =>
											setExpandedMonthKey(
												isExpanded ? null : month.key,
											)
										}
									>
										<span className="yearly-voucher__month-label">
											<span>
												{month.label} ·{" "}
												{formatNumber(month.activeDays)}d
											</span>
											<ChevronDown
												className="yearly-voucher__month-chevron"
												size={15}
												aria-hidden="true"
											/>
										</span>
										<span className="yearly-voucher__count">
											{formatNumber(month.totalEntries)}
										</span>
										<strong
											className={
												month.netTotal > 0
													? "yearly-voucher__amount yearly-voucher__amount--win"
													: month.netTotal < 0
													? "yearly-voucher__amount yearly-voucher__amount--loss"
													: "yearly-voucher__amount"
											}
										>
											{formatSignedAmount(month.netTotal)}
										</strong>
									</button>
									{isExpanded &&
										(month.days.length ? (
											<ol
												className="yearly-voucher__days"
												id={daysId}
												aria-label={`${month.label} daily entries`}
											>
												{month.days.map((day) => (
													<li
														className="yearly-voucher__day"
														key={day.date}
													>
														<time dateTime={day.date}>
															{formatLedgerDate(day.date)}
														</time>
														<span className="yearly-voucher__count">
															{formatNumber(day.entryCount)}
														</span>
														<strong
															className={
																day.netTotal > 0
																	? "yearly-voucher__amount yearly-voucher__amount--win"
																	: day.netTotal < 0
																	? "yearly-voucher__amount yearly-voucher__amount--loss"
																	: "yearly-voucher__amount"
															}
														>
															{formatSignedAmount(day.netTotal)}
														</strong>
													</li>
												))}
											</ol>
										) : (
											<p className="yearly-voucher__empty yearly-voucher__empty--month">
												No daily entries recorded for this month.
											</p>
										))}
								</li>
							);
						})}
					</ol>
				) : (
					<p className="yearly-voucher__empty">
						No entries recorded for this year.
					</p>
				)}

				<div className="yearly-voucher__divider" aria-hidden="true" />

				<footer className="yearly-voucher__summary">
					<p className="yearly-voucher__summary-title">Year-end summary</p>
					<dl>
						<div>
							<dt>Active days</dt>
							<dd>{formatNumber(summary.activeDays)}</dd>
						</div>
						<div>
							<dt>Total entries</dt>
							<dd>{formatNumber(summary.totalEntries)}</dd>
						</div>
						<div>
							<dt>Total wins</dt>
							<dd className="yearly-voucher__amount--win">
								+{formatNumber(summary.totalWins)}
							</dd>
						</div>
						<div>
							<dt>Total losses</dt>
							<dd className="yearly-voucher__amount--loss">
								-{formatNumber(summary.totalLosses)}
							</dd>
						</div>
						<div className="yearly-voucher__net">
							<dt>Final net total</dt>
							<dd>{formatSignedAmount(summary.netTotal)}</dd>
						</div>
					</dl>
				</footer>
			</article>
			<nav
				className="floating-bottom-bar floating-bottom-bar--yearly-only"
				aria-label="Yearly Summary navigation"
			>
				<YearlySummaryBottomLink />
			</nav>
		</section>
	);
}
