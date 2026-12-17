import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, Pencil, Plus, Share2, Trash2 } from "lucide-react";
import {
	calculate3dEntry,
	buildEntryCopyText,
	copyPlainText,
	formatEditedStamp,
	formatNumber,
	formatSlashDate,
} from "../utils/ledgerCalc";
import { shareLedgerText } from "../utils/shareLedger";
import CustomDatePicker from "./CustomDatePicker";

const COPY_FEEDBACK_MS = 1500;

const Entry3DCard = memo(function Entry3DCard({
	entry,
	customer,
	onCopySuccess,
	onEditEntry,
	onDeleteEntry,
}) {
	const [copied, setCopied] = useState(false);
	const copyTimerRef = useRef(null);

	useEffect(() => {
		return () => {
			if (copyTimerRef.current) {
				clearTimeout(copyTimerRef.current);
			}
		};
	}, []);

	if (!entry) return null;

	const enriched = {
		...entry,
		commission3d: entry.commission3d ?? customer?.commission3d ?? 0,
		gameX3d: entry.gameX3d ?? customer?.gameX3d ?? 0,
		roundX3d: entry.roundX3d ?? customer?.roundX3d ?? 0,
	};

	const calc3d = calculate3dEntry(enriched);
	const result3d = calc3d.result3d;
	const isPos = result3d > 0;
	const isNeg = result3d < 0;

	const customerName = entry.customerName || customer?.name || "Customer";
	const rawHandle =
		entry.telegram || entry.customerHandle || customer?.telegram || "";
	const handleText = rawHandle
		? rawHandle.startsWith("@")
			? rawHandle
			: `@${rawHandle}`
		: "";
	const phoneText =
		entry.phoneNo || entry.customerPhone || customer?.phoneNo || "";
	const dateText = formatSlashDate(entry.originalDate);
	const primaryContact = handleText || phoneText || "";
	const secondaryMeta = [handleText ? phoneText : "", dateText]
		.filter(Boolean)
		.join(" · ");

	const triggerCopyAnimation = () => {
		setCopied(true);
		if (copyTimerRef.current) {
			clearTimeout(copyTimerRef.current);
		}
		copyTimerRef.current = setTimeout(() => {
			setCopied(false);
			copyTimerRef.current = null;
		}, COPY_FEEDBACK_MS);
	};

	const handleCopy = async () => {
		const text = buildEntryCopyText(enriched);
		try {
			await copyPlainText(text);
			triggerCopyAnimation();
			onCopySuccess?.("Copied calculation");
		} catch {
			onCopySuccess?.("Copy failed");
		}
	};

	const handleShare = async () => {
		const text = buildEntryCopyText(enriched);
		try {
			const res = await shareLedgerText({
				title: `${customerName} (${dateText})`,
				text,
			});
			if (res.method === "clipboard") {
				triggerCopyAnimation();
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
		<article className="ios-group">
			<div className="ios-calc-head">
				<div>
					<h2 className="ios-calc-name">{customerName}</h2>
					<div className="ios-calc-sub tabular">
						{primaryContact ? (
							primaryContact.startsWith("@") ? (
								<a
									href={`https://t.me/${primaryContact.slice(1)}`}
									className="ios-link"
									target="_blank"
									rel="noopener noreferrer"
								>
									{primaryContact}
								</a>
							) : (
								<a href={`tel:${primaryContact}`} className="ios-link">
									{primaryContact}
								</a>
							)
						) : null}
						{primaryContact && secondaryMeta ? (
							<span className="ios-calc-meta-separator"> </span>
						) : null}
						{secondaryMeta ? (
							<span className="ios-calc-meta">{secondaryMeta}</span>
						) : null}
					</div>
				</div>

				<div className="ios-calc-actions">
					<button
						type="button"
						className={`ios-pill-btn ios-pill-btn--tint ios-copy-btn ${
							copied ? "is-copied" : ""
						}`}
						aria-label={
							copied ? "Copied calculation" : "Copy calculation"
						}
						onClick={handleCopy}
					>
						<span
							className="ios-copy-icon-wrap"
							key={copied ? "check" : "copy"}
						>
							{copied ? (
								<Check size={14} strokeWidth={2.5} />
							) : (
								<Copy size={14} />
							)}
						</span>
					</button>
					<button
						type="button"
						className="ios-pill-btn"
						aria-label="Share calculation"
						onClick={handleShare}
					>
						<Share2 size={14} />
					</button>
					{onEditEntry && (
						<button
							type="button"
							className="ios-pill-btn"
							aria-label="Edit calculation"
							onClick={() => onEditEntry(entry.id)}
						>
							<Pencil size={14} />
						</button>
					)}
					{onDeleteEntry && (
						<button
							type="button"
							className="ios-pill-btn ios-pill-btn--danger"
							aria-label="Delete calculation"
							onClick={() => onDeleteEntry(entry)}
						>
							<Trash2 size={14} />
						</button>
					)}
				</div>
			</div>

			<div className="ios-calc-grid tabular">
				<div className="ios-calc-cell">
					<div className="ios-cell-label">3D Sale (Sailing)</div>
					<div className="ios-cell-value">
						{formatNumber(calc3d.sale3d)}
					</div>
				</div>

				<div className="ios-calc-cell">
					<div className="ios-cell-label">ဒဲ့ / တွဒ် Win</div>
					<div className="ios-cell-value">
						{formatNumber(calc3d.directWin3d)} /{" "}
						{formatNumber(calc3d.roundWin3d)}
					</div>
				</div>

				<div className="ios-calc-cell">
					<div className="ios-cell-label">ဒဲ့X / တွဒ်X</div>
					<div className="ios-cell-value">
						{calc3d.gameX3d}x / {calc3d.roundX3d}x
					</div>
				</div>

				<div className="ios-calc-cell">
					<div className="ios-cell-label">3D Commission</div>
					<div className="ios-cell-value">{calc3d.commission3dPct}%</div>
				</div>
			</div>

			<div className="ios-calc-foot">
				<div>
					<div className="ios-cell-label">3D Result (Separate)</div>
					<div
						className={`ios-result-amount tabular ${
							isPos ? "ios-pos" : isNeg ? "ios-neg" : ""
						}`}
					>
						{isPos ? "+" : ""}
						{formatNumber(Math.abs(result3d))}
					</div>
				</div>

				{entry.edited && (
					<div style={{ textAlign: "right" }}>
						<span className="ios-edit-pill">Edit</span>
						{entry.editedAt && (
							<div className="ios-edit-stamp tabular">
								{formatEditedStamp(entry.editedAt)}
							</div>
						)}
					</div>
				)}
			</div>
		</article>
	);
});

export default function Ledger3D({
	customers = [],
	entries = [],
	selectedDate,
	showAllDates,
	isScrolled,
	onDateChange,
	onTodayClick,
	onToggleAllDates,
	onCopySuccess,
	onEditEntry,
	onDeleteEntry,
	onCreateClick,
}) {
	const customerMap = useMemo(() => {
		const map = new Map();
		for (const c of Array.isArray(customers) ? customers : []) {
			if (c && c.id != null) {
				map.set(String(c.id), c);
			}
		}
		return map;
	}, [customers]);

	const filtered3dEntries = useMemo(() => {
		const list = Array.isArray(entries) ? entries : [];
		return list.filter((entry) => {
			if (!entry) return false;
			const dateMatch =
				showAllDates ||
				!selectedDate ||
				String(entry.originalDate || "").slice(0, 10) ===
					String(selectedDate).slice(0, 10);
			if (!dateMatch) return false;

			const cust = entry.customerId
				? customerMap.get(String(entry.customerId))
				: null;
			const enriched = {
				...entry,
				commission3d: entry.commission3d ?? cust?.commission3d ?? 0,
				gameX3d: entry.gameX3d ?? cust?.gameX3d ?? 0,
				roundX3d: entry.roundX3d ?? cust?.roundX3d ?? 0,
			};
			return calculate3dEntry(enriched).active3d;
		});
	}, [entries, customerMap, selectedDate, showAllDates]);

	const total3dNet = useMemo(() => {
		return filtered3dEntries.reduce((sum, entry) => {
			const cust = entry.customerId
				? customerMap.get(String(entry.customerId))
				: null;
			const enriched = {
				...entry,
				commission3d: entry.commission3d ?? cust?.commission3d ?? 0,
				gameX3d: entry.gameX3d ?? cust?.gameX3d ?? 0,
				roundX3d: entry.roundX3d ?? cust?.roundX3d ?? 0,
			};
			return sum + calculate3dEntry(enriched).result3d;
		}, 0);
	}, [filtered3dEntries, customerMap]);

	return (
		<div className={`page-container ${isScrolled ? "is-scrolled" : ""}`}>
			<div className="ios-section-label">Thai 3D Ledger (Separate)</div>

			<div className="ios-group" style={{ marginBottom: "0.75rem" }}>
				<div className="ios-field-row">
					<span className="ios-field-label">Date Filter</span>
					<div
						style={{
							display: "flex",
							alignItems: "center",
							gap: "0.4rem",
						}}
					>
						{!showAllDates && (
							<CustomDatePicker
								id="ledger3dDateFilter"
								ariaLabel="3D Filter Date"
								value={selectedDate || ""}
								compact
								onChange={(e) => onDateChange?.(e.target.value)}
							/>
						)}
						<button
							type="button"
							className="ios-pill-btn"
							onClick={() => onTodayClick?.()}
						>
							Today
						</button>
						<button
							type="button"
							className={`ios-pill-btn ${
								showAllDates ? "ios-pill-btn--tint" : ""
							}`}
							onClick={() => onToggleAllDates?.()}
						>
							{showAllDates ? "All Dates" : "By Date"}
						</button>
					</div>
				</div>

				<div className="ios-group-row tabular">
					<span className="ios-calc-sub" style={{ marginTop: 0 }}>
						3D Net Total ({filtered3dEntries.length} entries)
					</span>
					<span
						className={`ios-result-amount tabular ${
							total3dNet > 0
								? "ios-pos"
								: total3dNet < 0
								? "ios-neg"
								: ""
						}`}
					>
						{total3dNet > 0 ? "+" : "-"}
						{formatNumber(Math.abs(total3dNet))}
					</span>
				</div>
			</div>

			{filtered3dEntries.length === 0 ? (
				<div className="ios-group">
					<div
						className="ios-group-row"
						style={{
							justifyContent: "space-between",
							gap: "0.75rem",
						}}
					>
						<span className="ios-calc-sub" style={{ marginTop: 0 }}>
							No Thai 3D entries for this selection.
						</span>
						{onCreateClick && (
							<button
								type="button"
								className="ios-pill-btn ios-pill-btn--tint"
								onClick={() => onCreateClick()}
							>
								<Plus size={14} />
								<span>Add Entry</span>
							</button>
						)}
					</div>
				</div>
			) : (
				filtered3dEntries.map((entry) => (
					<Entry3DCard
						key={entry.id}
						entry={entry}
						customer={
							entry.customerId
								? customerMap.get(String(entry.customerId))
								: null
						}
						onCopySuccess={onCopySuccess}
						onEditEntry={onEditEntry}
						onDeleteEntry={onDeleteEntry}
					/>
				))
			)}
		</div>
	);
}
