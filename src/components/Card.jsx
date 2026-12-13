import { memo } from "react";
import { Copy, Pencil, Share2, Trash2 } from "lucide-react";
import {
	calcEntryResult,
	formatNumber,
	formatSlashDate,
	formatEditedStamp,
	buildEntryCopyText,
	copyPlainText,
} from "../utils/ledgerCalc";
import { shareLedgerText } from "../utils/shareLedger";

function Card({ entry, onCopySuccess, onEdit, onDelete, showActions = true }) {
	if (!entry) return null;

	const result = calcEntryResult(entry);
	const isPos = result > 0;
	const isNeg = result < 0;

	const rawHandle = entry.telegram || entry.customerHandle || "";
	const handleText = rawHandle
		? rawHandle.startsWith("@")
			? rawHandle
			: `@${rawHandle}`
		: "";
	const phoneText = entry.phoneNo || entry.customerPhone || "";
	const subMetaParts = [
		handleText,
		phoneText,
		formatSlashDate(entry.originalDate),
	].filter(Boolean);

	console.log(subMetaParts);

	const handleCopy = async () => {
		const text = buildEntryCopyText(entry);
		try {
			await copyPlainText(text);
			onCopySuccess?.("Copied calculation");
		} catch {
			onCopySuccess?.("Copy failed");
		}
	};

	const handleShare = async () => {
		const text = buildEntryCopyText(entry);
		try {
			const res = await shareLedgerText({
				title: `${entry.customerName} (${formatSlashDate(
					entry.originalDate,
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
		<article className="ios-group">
			<div className="ios-calc-head">
				<div>
					<h2 className="ios-calc-name">{entry.customerName}</h2>
					<div className="ios-calc-sub tabular">
						{subMetaParts[0].startsWith("@") ? (
							<a
								href={`https://t.me/${subMetaParts[0].slice(1)}`}
								className="ios-link"
								target="_blank"
								rel="noopener noreferrer"
							>
								{subMetaParts[0]}
							</a>
						) : (
							<a
								href={`tel:${subMetaParts[0]}`}
								target="_blank"
								rel="noopener noreferrer"
								className="ios-link"
							>
								{subMetaParts[0]}
							</a>
						)}
						<span className="ios-calc-meta-separator"> </span>
						<span className="ios-calc-meta">{subMetaParts[1]}</span>
					</div>
				</div>

				{showActions && (
					<div className="ios-calc-actions">
						<button
							type="button"
							className="ios-pill-btn ios-pill-btn--tint"
							aria-label="Copy calculation"
							onClick={handleCopy}
						>
							<Copy size={14} />
						</button>
						<button
							type="button"
							className="ios-pill-btn ios-pill-btn--tint"
							aria-label="Share calculation"
							onClick={handleShare}
						>
							<Share2 size={14} />
						</button>
						<button
							type="button"
							className="ios-pill-btn"
							aria-label="Edit calculation"
							onClick={() => onEdit?.(entry.id)}
						>
							<Pencil size={14} />
						</button>
						<button
							type="button"
							className="ios-pill-btn ios-pill-btn--danger"
							aria-label="Delete calculation"
							onClick={() => onDelete?.(entry)}
						>
							<Trash2 size={14} />
						</button>
					</div>
				)}
			</div>

			<div className="ios-calc-grid tabular">
				<div className="ios-calc-cell">
					<div className="ios-cell-label">Morning / Evening</div>
					<div className="ios-cell-value">
						{formatNumber(entry.morning)} / {formatNumber(entry.evening)}
					</div>
				</div>

				<div className="ios-calc-cell">
					<div className="ios-cell-label">Morning Win / Evening Win</div>
					<div className="ios-cell-value">
						{formatNumber(entry.morningWin)} /{" "}
						{formatNumber(entry.eveningWin)}
					</div>
				</div>

				<div className="ios-calc-cell">
					<div className="ios-cell-label">gameX / Commission</div>
					<div className="ios-cell-value">
						{entry.gameX}x / {entry.commission}%
					</div>
				</div>

				<div className="ios-calc-cell">
					<div className="ios-cell-label">Advance</div>
					<div className="ios-cell-value">
						{formatNumber(entry.advance)}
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
}

export default memo(Card);
