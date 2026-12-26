import { AlertCircle } from "lucide-react";
import { formatNumber } from "../../utils/ledgerCalc";
import { get3dSign } from "../../utils/ledger3dCalc";
import { useI18n } from "../../i18n";

export default function Result3dPreviewSection({
	afterCommission3d = 0,
	winTotal3d = 0,
	result3d = 0,
	submitFeedback,
}) {
	const { t } = useI18n();
	const sign = get3dSign(result3d);

	return (
		<>
			<div className="ios-section-label">
				{t("form.resultPreview3d")}
			</div>
			<div className="ios-group">
				<div className="ios-group-row tabular">
					<span className="ios-calc-sub" style={{ marginTop: 0 }}>
						{t("form.afterCommission")} {formatNumber(afterCommission3d)} − {t("form.win")}{" "}
						{formatNumber(winTotal3d)}
					</span>
					<span
						className={`ios-result-amount tabular ${
							result3d > 0 ? "ios-pos" : result3d < 0 ? "ios-neg" : ""
						}`}
					>
						{sign}
						{formatNumber(Math.abs(result3d))}
					</span>
				</div>
			</div>

			{submitFeedback && (
				<div
					className="ios-group"
					role="alert"
					style={{
						backgroundColor: "var(--ios-red-soft)",
						border: "0.5px solid var(--ios-red)",
						marginBottom: "0.75rem",
					}}
				>
					<div
						className="ios-group-row"
						style={{ justifyContent: "flex-start", gap: "0.5rem" }}
					>
						<AlertCircle
							size={18}
							style={{ color: "var(--ios-red)", flexShrink: 0 }}
						/>
						<span
							style={{
								color: "var(--ios-red)",
								fontSize: "0.84rem",
								fontWeight: 600,
								lineHeight: 1.4,
							}}
						>
							{submitFeedback}
						</span>
					</div>
				</div>
			)}
		</>
	);
}
