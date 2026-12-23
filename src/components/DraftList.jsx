import { Pencil, Trash2 } from "lucide-react";
import { formatNumber, formatSlashDate } from "../utils/ledgerCalc";

export default function DraftList({
	kind,
	drafts = [],
	onOpen,
	onDelete,
	onClear,
}) {
	const title = kind === "3d" ? "3D" : "2D";

	return (
		<section className="ios-group" aria-label={`${title} drafts`}>
			<div className="ios-group-row">
				<strong>Drafts ({drafts.length})</strong>
				{drafts.length > 0 && (
					<button
						type="button"
						className="ios-pill-btn"
						onClick={() => onClear?.(kind)}
					>
						Clear All Drafts
					</button>
				)}
			</div>
			{drafts.length === 0 ? (
				<div className="ios-empty">No {title} drafts saved.</div>
			) : (
				drafts.map((draft) => (
					<div
						className="ios-group-row"
						key={draft.id}
						style={{
							display: "flex",
							alignItems: "center",
							justifyContent: "space-between",
							gap: "0.75rem",
						}}
					>
						<div style={{ minWidth: 0 }}>
							<strong>{draft.customerName || "Unnamed draft"}</strong>
							<div className="ios-calc-sub tabular" style={{ marginTop: 0 }}>
								{formatSlashDate(draft.originalDate)}
								{kind === "2d"
									? ` · ${formatNumber(draft.morning)} / ${formatNumber(draft.evening)}`
									: ` · ${formatNumber(draft.sale3d)} 3D sale`}
							</div>
						</div>
						<div style={{ display: "flex", gap: "0.5rem", flexShrink: 0 }}>
							<button
								type="button"
								className="ios-pill-btn"
								aria-label={`Continue ${title} draft`}
								onClick={() => onOpen?.(draft)}
							>
								<Pencil size={14} />
								<span>Continue</span>
							</button>
							<button
								type="button"
								className="ios-pill-btn ios-pill-btn--tint"
								aria-label={`Remove ${title} draft`}
								onClick={() => onDelete?.(draft)}
							>
								<Trash2 size={14} />
								<span>Remove</span>
							</button>
						</div>
					</div>
				))
			)}
		</section>
	);
}
