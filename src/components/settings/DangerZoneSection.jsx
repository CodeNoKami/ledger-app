import { AlertTriangle, Trash2, Users } from "lucide-react";
import { haptic } from "../../utils/haptics";
import { useI18n } from "../../i18n";

export default function DangerZoneSection({ onSelectDangerAction }) {
	const { t } = useI18n();

	return (
		<>
			<div className="ios-section-label">{t("settings.danger.section")}</div>
			<div className="ios-group">
				<div className="ios-group-row">
					<div
						style={{
							display: "flex",
							alignItems: "center",
							gap: "0.65rem",
							flex: 1,
						}}
					>
						<span
							className="ios-icon"
							style={{ backgroundColor: "var(--ios-red)" }}
						>
							<AlertTriangle size={16} />
						</span>
						<div>
							<div
								className="ios-setting-title"
								data-setting-title="Delete All Calculation Entries"
								style={{ color: "var(--ios-red)" }}
							>
								{t("settings.danger.entriesTitle")}
							</div>
							<div className="ios-setting-desc">
								{t("settings.danger.entriesDescription")}
							</div>
						</div>
					</div>
					<button
						type="button"
						className="ios-pill-btn ios-pill-btn--danger"
						onClick={async () => {
							await haptic("warning");
							onSelectDangerAction?.("entries");
						}}
					>
						<Trash2 size={15} />
						<span>{t("settings.danger.deleteAll")}</span>
					</button>
				</div>

				<div className="ios-group-row">
					<div
						style={{
							display: "flex",
							alignItems: "center",
							gap: "0.65rem",
							flex: 1,
						}}
					>
						<span
							className="ios-icon"
							style={{ backgroundColor: "var(--ios-red)" }}
						>
							<Users size={16} />
						</span>
						<div>
							<div
								className="ios-setting-title"
								data-setting-title="Delete All Customers"
								style={{ color: "var(--ios-red)" }}
							>
								{t("settings.danger.customersTitle")}
							</div>
							<div className="ios-setting-desc">
								{t("settings.danger.customersDescription")}
							</div>
						</div>
					</div>
					<button
						type="button"
						className="ios-pill-btn ios-pill-btn--danger"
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
