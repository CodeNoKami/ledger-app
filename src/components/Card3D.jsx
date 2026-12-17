import { memo, useEffect, useRef, useState } from "react";
import { Check, Copy, Pencil, Share2, Trash2 } from "lucide-react";
import {
	formatNumber,
	formatSlashDate,
	formatEditedStamp,
	copyPlainText,
} from "../utils/ledgerCalc";
import {
	calculate3dEntry,
	build3dCopyText,
	get3dSign,
} from "../utils/ledger3dCalc";
import { shareLedgerText } from "../utils/shareLedger";

const COPY_FEEDBACK_MS = 1500;

function Card3D({
	entry,
	onCopySuccess,
	onEdit,
	onDelete,
	showActions = true,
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

	const calc3d = calculate3dEntry(entry);
	const result3d = calc3d.result3d;
	const sign3d = get3dSign(result3d);
	const isPos = result3d > 0;
	const isNeg = result3d < 0;

	const rawHandle = entry.telegram || entry.customerHandle || "";
	const handleText = rawHandle
		? rawHandle.startsWith("@")
			? rawHandle
			: `@${rawHandle}`
		: "";
	const phoneText = entry.phoneNo || entry.customerPhone || "";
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
		const text = build3dCopyText(entry);
		try {
			await copyPlainText(text);
			triggerCopyAnimation();
			onCopySuccess?.("Copied 3D calculation");
		} catch {
			onCopySuccess?.("Copy failed");
		}
	};

	const handleShare = async () => {
		const text = build3dCopyText(entry);
		try {
			const res = await shareLedgerText({
				title: `3D - ${entry.customerName} (${dateText})`,
				text,
			});
			if (res.method === "clipboard") {
				triggerCopyAnimation();
				onCopySuccess?.("Copied 3D calculation");
			} else if (res.shared) {
				onCopySuccess?.("Shared 3D calculation");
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

				{showActions && (
					<div className="ios-calc-actions">
						<button
							type="button"
							className={`ios-pill-btn ios-pill-btn--tint ios-copy-btn ${
								copied ? "is-copied" : ""
							}`}
							aria-label={
								copied ? "Copied 3D calculation" : "Copy 3D calculation"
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
							aria-label="Share 3D calculation"
							onClick={handleShare}
						>
							<Share2 size={14} />
						</button>
						<button
							type="button"
							className="ios-pill-btn"
							aria-label="Edit 3D calculation"
							onClick={() => onEdit?.(entry.id)}
						>
							<Pencil size={14} />
						</button>
						<button
							type="button"
							className="ios-pill-btn ios-pill-btn--danger"
							aria-label="Delete 3D calculation"
							onClick={() => onDelete?.(entry)}
						>
							<Trash2 size={14} />
						</button>
					</div>
				)}
			</div>

			<div className="ios-calc-grid tabular">
				<div className="ios-calc-cell">
					<div className="ios-cell-label">3D Sale</div>
					<div className="ios-cell-value">
						{formatNumber(calc3d.sale3d)}
					</div>
				</div>

				<div className="ios-calc-cell">
					<div className="ios-cell-label">ဒဲ့ Win / တွဒ် Win</div>
					<div className="ios-cell-value">
						{formatNumber(calc3d.directWin3d)} /{" "}
						{formatNumber(calc3d.roundWin3d)}
					</div>
				</div>

				<div className="ios-calc-cell">
					<div className="ios-cell-label">ဒဲ့ X / တွဒ် X</div>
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
					<div className="ios-cell-label">3D Result</div>
					<div
						className={`ios-result-amount tabular ${
							isPos ? "ios-pos" : isNeg ? "ios-neg" : ""
						}`}
					>
						{sign3d}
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
}

export default memo(Card3D);
