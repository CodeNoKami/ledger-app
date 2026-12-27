import { AlertTriangle, Trash2, Users } from "lucide-react";
import { haptic } from "../../utils/haptics";
import { useI18n } from "../../i18n";

export default function DangerZoneSection({ onSelectDangerAction }) {
	const { t } = useI18n();

	return (
		<>
			<div className="lg-section-label">{t("settings.danger.section")}</div>
			<div className="lg-group">
				<div className="lg-group-row">
					<div
						style={{
							display: "flex",
							alignItems: "center",
							gap: "0.65rem",
							flex: 1,
						}}
					>
						<span
							className="lg-icon"
							style={{ backgroundColor: "var(--lg-red)" }}
						>
							<AlertTriangle size={16} />
						</span>
						<div>
							<div
								className="lg-setting-title"
								data-setting-title="Delete All Calculation Entries"
								style={{ color: "var(--lg-red)" }}
							>
								{t("settings.danger.entriesTitle")}
							</div>
							<div className="lg-setting-desc">
								{t("settings.danger.entriesDescription")}
							</div>
						</div>
					</div>
					<button
						type="button"
						className="lg-pill-btn lg-pill-btn--danger"
						onClick={async () => {
							await haptic("warning");
							onSelectDangerAction?.("entries");
						}}
					>
						<Trash2 size={15} />
						<span>{t("settings.danger.deleteAll")}</span>
					</button>
				</div>

				<div className="lg-group-row">
					<div
						style={{
							display: "flex",
							alignItems: "center",
							gap: "0.65rem",
							flex: 1,
						}}
					>
						<span
							className="lg-icon"
							style={{ backgroundColor: "var(--lg-red)" }}
						>
							<Users size={16} />
						</span>
						<div>
							<div
								className="lg-setting-title"
								data-setting-title="Delete All Customers"
								style={{ color: "var(--lg-red)" }}
							>
								{t("settings.danger.customersTitle")}
							</div>
							<div className="lg-setting-desc">
								{t("settings.danger.customersDescription")}
							</div>
						</div>
					</div>
					<button
						type="button"
						className="lg-pill-btn lg-pill-btn--danger"
						onClick={async () => {
							await haptic("warning");
							onSelectDangerAction?.("customers");
						}}
					>
						<Trash2 size={15} />
						<span>{t("settings.danger.deleteAll")}</span>
					</button>
				</div>
			</div>
		</>
	);
}
