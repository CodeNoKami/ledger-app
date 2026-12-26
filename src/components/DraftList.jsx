import { Pencil, Trash2 } from "lucide-react";
import {
	calcEntryResult,
	formatNumber,
	formatSlashDate,
} from "../utils/ledgerCalc";
import { calculate3dEntry } from "../utils/ledger3dCalc";
import { useI18n } from "../i18n";

function hasValue(value) {
	if (value === null || value === undefined) return false;
	return typeof value !== "string" || value.trim() !== "";
}

function firstValue(...values) {
	return values.find(hasValue);
}

function formatDraftNumber(value) {
	return hasValue(value) ? formatNumber(value) : "—";
}

function formatDraftValueWithUnit(value, unit) {
	return hasValue(value) ? `${formatNumber(value)}${unit}` : "—";
}

export default function DraftList({
	kind,
	drafts = [],
	onOpen,
	onDelete,
	onClear,
}) {
	const { t } = useI18n();
	return (
		<section
			className="draft-list"
			aria-label={t(kind === "3d" ? "draft.list3d" : "draft.list2d")}
		>
			<div className="ios-group-row draft-list__header">
				<strong>{t("draft.title", { count: drafts.length })}</strong>
				{drafts.length > 0 && (
					<button
						type="button"
						className="ios-pill-btn"
						onClick={() => onClear?.(kind)}
					>
						{t("draft.clearAll")}
					</button>
				)}
			</div>
			{drafts.length === 0 ? (
				<div className="ios-empty">
					{t(kind === "3d" ? "draft.none3d" : "draft.none2d")}
				</div>
			) : (
				drafts.map((draft) => {
					const customerName = hasValue(draft.customerName)
						? String(draft.customerName).trim()
						: t("draft.unnamed");
					const phone = firstValue(draft.phoneNo, draft.customerPhone);
					const rawHandle = firstValue(
						draft.telegram,
						draft.customerHandle,
					);
					const handle = rawHandle ? String(rawHandle).trim() : "";
					const contact = hasValue(phone)
						? String(phone).trim()
						: handle
						? handle.startsWith("@")
							? handle
							: `@${handle}`
						: "";
					const date = hasValue(draft.originalDate)
						? formatSlashDate(draft.originalDate)
						: "";
					const result =
						kind === "2d"
							? calcEntryResult(draft)
							: calculate3dEntry(draft).result3d;

					return (
						<article className="ios-group draft-card" key={draft.id}>
							<div className="ios-calc-head draft-card__head">
								<div className="draft-card__identity">
									<h2 className="ios-calc-name">{customerName}</h2>
									{(contact || date) && (
										<div className="ios-calc-sub tabular">
											{contact}
											{contact && date ? " - " : ""}
											{date}
										</div>
									)}
								</div>
								<span className="draft-card__badge">{t("draft.badge")}</span>
							</div>
							{kind === "2d" ? (
								<div className="ios-calc-grid tabular">
									<div className="ios-calc-cell">
										<div className="ios-cell-label">
											{t("draft.morningEvening")}
										</div>
										<div className="ios-cell-value">
											{formatDraftNumber(draft.morning)} /{" "}
											{formatDraftNumber(draft.evening)}
										</div>
									</div>
									<div className="ios-calc-cell">
										<div className="ios-cell-label">
											{t("draft.morningWinEveningWin")}
										</div>
										<div className="ios-cell-value">
											{formatDraftNumber(draft.morningWin)} /{" "}
											{formatDraftNumber(draft.eveningWin)}
										</div>
									</div>
									<div className="ios-calc-cell">
										<div className="ios-cell-label">{t("draft.gameXCommission")}</div>
										<div className="ios-cell-value">
											{formatDraftValueWithUnit(draft.gameX, "x")} /{" "}
											{formatDraftValueWithUnit(
												draft.commission,
												"%",
											)}
										</div>
									</div>
									<div className="ios-calc-cell">
										<div className="ios-cell-label">{t("card.advance")}</div>
										<div className="ios-cell-value">
											{formatDraftNumber(draft.advance)}
										</div>
									</div>
								</div>
							) : (
								<div className="ios-calc-grid tabular">
									<div className="ios-calc-cell">
										<div className="ios-cell-label">{t("card.sale3d")}</div>
										<div className="ios-cell-value">
											{formatDraftNumber(
												firstValue(draft.sale3d, draft.sailing3d),
											)}
										</div>
									</div>
									<div className="ios-calc-cell">
										<div className="ios-cell-label">
											{t("draft.directWinRoundWin")}
										</div>
										<div className="ios-cell-value">
											{formatDraftNumber(
												firstValue(
													draft.directWin3d,
													draft.direct3d,
												),
											)}{" "}
											/{" "}
											{formatDraftNumber(
												firstValue(draft.roundWin3d, draft.round3d),
											)}
										</div>
									</div>
									<div className="ios-calc-cell">
										<div className="ios-cell-label">
											{t("draft.directXRoundX")}
										</div>
										<div className="ios-cell-value">
											{formatDraftValueWithUnit(
												firstValue(draft.gameX3d, draft.directX3d),
												"x",
											)}{" "}
											/{" "}
											{formatDraftValueWithUnit(draft.roundX3d, "x")}
										</div>
									</div>
									<div className="ios-calc-cell">
										<div className="ios-cell-label">{t("draft.commission")}</div>
										<div className="ios-cell-value">
											{formatDraftValueWithUnit(
												draft.commission3d,
												"%",
											)}
										</div>
									</div>
								</div>
							)}
							<div className="ios-calc-foot draft-card__bottom-row">
								<div>
									<div className="ios-cell-label">{t("draft.total")}</div>
									<div
										className={`ios-result-amount tabular ${
											result > 0
												? "ios-pos"
												: result < 0
												? "ios-neg"
												: ""
										}`}
									>
										{result > 0 ? "+" : result < 0 ? "-" : ""}
										{formatNumber(Math.abs(result))}
									</div>
								</div>
								<div className="draft-card__actions">
									<button
										type="button"
										className="ios-pill-btn"
										aria-label={t(
											kind === "3d" ? "draft.continue3d" : "draft.continue2d",
										)}
										onClick={() => onOpen?.(draft)}
									>
										<Pencil size={14} />
									</button>
									<button
										type="button"
										className="ios-pill-btn ios-pill-btn--tint"
										aria-label={t(
											kind === "3d" ? "draft.remove3d" : "draft.remove2d",
										)}
										onClick={() => onDelete?.(draft)}
									>
										<Trash2 size={14} />
									</button>
								</div>
							</div>
						</article>
					);
				})
			)}
		</section>
	);
}
