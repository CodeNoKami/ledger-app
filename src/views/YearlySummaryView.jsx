import { useMemo, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { calcEntryResult, formatNumber } from "../utils/ledgerCalc";
import { calc3dEntryResult } from "../utils/ledger3dCalc";
import CustomSelect from "../components/CustomSelect";
import YearlySummaryBottomLink from "../components/YearlySummaryBottomLink";
import { useI18n } from "../i18n";
import "../styles/yearly-summary.css";

const MONTH_TRANSLATION_KEYS = [
	null,
	"yearly.month.january",
	"yearly.month.february",
	"yearly.month.march",
	"yearly.month.april",
	"yearly.month.may",
	"yearly.month.june",
	"yearly.month.july",
	"yearly.month.august",
	"yearly.month.september",
	"yearly.month.october",
	"yearly.month.november",
	"yearly.month.december",
];
const MONTH_SHORT_TRANSLATION_KEYS = [
	null,
	"yearly.monthShort.january",
	"yearly.monthShort.february",
	"yearly.monthShort.march",
	"yearly.monthShort.april",
	"yearly.monthShort.may",
	"yearly.monthShort.june",
	"yearly.monthShort.july",
	"yearly.monthShort.august",
	"yearly.monthShort.september",
	"yearly.monthShort.october",
	"yearly.monthShort.november",
	"yearly.monthShort.december",
];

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

function formatLedgerDate(date, language, t) {
	if (language === "mm") {
		const [year, month, day] = date.split("-");
		return t("yearly.dateFormat", {
			year,
			month: t(MONTH_TRANSLATION_KEYS[Number(month)]),
			day: Number(day),
		});
	}

	return new Intl.DateTimeFormat("en-GB", {
		day: "numeric",
		month: "short",
		year: "numeric",
		timeZone: "UTC",
	}).format(new Date(`${date}T00:00:00Z`));
}

function formatMonthLabel(month, t) {
	return t(MONTH_TRANSLATION_KEYS[month]);
}

function formatShortMonthLabel(month, t) {
	return t(MONTH_SHORT_TRANSLATION_KEYS[month]);
}

function formatSignedAmount(value) {
	if (value > 0) return `+${formatNumber(value)}`;
	if (value < 0) return `-${formatNumber(Math.abs(value))}`;
	return formatNumber(0);
}

export default function YearlySummaryView({ entries = [], entries3d = [] }) {
	const { language, t } = useI18n();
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
				label: formatMonthLabel(month, t),
				shortLabel: formatShortMonthLabel(month, t),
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
	}, [entries, entries3d, selectedYear, t]);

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
					<p className="yearly-summary__eyebrow">
						{t("yearly.eyebrow")}
					</p>
					<h1
						className="ios-large-title ios-navigation-title--large"
						id="yearly-summary-title"
					>
						{t("yearly.title")}
					</h1>
				</div>

				<div
					className="yearly-year-picker"
					aria-label={t("yearly.selectYear")}
				>
					<button
						type="button"
						className="yearly-year-picker__step"
						aria-label={t("yearly.previousYear")}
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
						<span className="yearly-year-picker__label">
							{t("yearly.year")}
						</span>
						<CustomSelect
							id="yearlySummaryYear"
							ariaLabel={t("yearly.year")}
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
						aria-label={t("yearly.nextYear")}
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
				aria-label={t("yearly.voucherLabel", {
					year: selectedYear,
				})}
			>
				<header className="yearly-voucher__header">
					<p className="yearly-voucher__brand">
						{t("yearly.annualStatement")}
					</p>
					<h2>{selectedYear}</h2>
					<p className="yearly-voucher__caption">
						{t("yearly.monthlyNetSummary")}
					</p>
				</header>

				<div className="yearly-voucher__columns" aria-hidden="true">
					<span>{t("yearly.columnMonth")}</span>
					<span>{t("yearly.columnEntries")}</span>
					<span>{t("yearly.columnNetTotal")}</span>
				</div>

				{summary.days.length ? (
					<ol
						className="yearly-voucher__months"
						aria-label={t("yearly.monthlySummaries", {
							year: selectedYear,
						})}
					>
						{summary.months.map((month) => {
							const isExpanded = expandedMonthKey === month.key;
							const daysId = `yearly-month-days-${month.key}`;
							return (
								<li className="yearly-voucher__month" key={month.key}>
									<button
										type="button"
										className="yearly-voucher__month-toggle"
										aria-label={t("yearly.monthSummaryLabel", {
											month: month.label,
											activeDays: formatNumber(month.activeDays),
											entries: formatNumber(month.totalEntries),
											net: formatSignedAmount(month.netTotal),
										})}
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
												{t("yearly.monthActiveDays", {
													month: month.shortLabel,
													count: formatNumber(month.activeDays),
												})}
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
												aria-label={t("yearly.dailyEntries", {
													month: month.label,
												})}
											>
												{month.days.map((day) => (
													<li
														className="yearly-voucher__day"
														key={day.date}
													>
														<time dateTime={day.date}>
															{formatLedgerDate(
																day.date,
																language,
																t,
															)}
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
												{t("yearly.emptyMonth")}
											</p>
										))}
								</li>
							);
						})}
					</ol>
				) : (
					<p className="yearly-voucher__empty">
						{t("yearly.emptyYear")}
					</p>
				)}

				<div className="yearly-voucher__divider" aria-hidden="true" />

				<footer className="yearly-voucher__summary">
					<p className="yearly-voucher__summary-title">
						{t("yearly.yearEndSummary")}
					</p>
					<dl>
						<div>
							<dt>{t("yearly.activeDays")}</dt>
							<dd>{formatNumber(summary.activeDays)}</dd>
						</div>
						<div>
							<dt>{t("yearly.totalEntries")}</dt>
							<dd>{formatNumber(summary.totalEntries)}</dd>
						</div>
						<div>
							<dt>{t("yearly.totalWins")}</dt>
							<dd className="yearly-voucher__amount--win">
								+{formatNumber(summary.totalWins)}
							</dd>
						</div>
						<div>
							<dt>{t("yearly.totalLosses")}</dt>
							<dd className="yearly-voucher__amount--loss">
								-{formatNumber(summary.totalLosses)}
							</dd>
						</div>
						<div className="yearly-voucher__net">
							<dt>{t("yearly.finalNetTotal")}</dt>
							<dd>{formatSignedAmount(summary.netTotal)}</dd>
						</div>
					</dl>
				</footer>
			</article>
			<nav
				className="floating-bottom-bar floating-bottom-bar--yearly-only"
				aria-label={t("yearly.navigation")}
			>
				<YearlySummaryBottomLink />
			</nav>
		</section>
	);
}
