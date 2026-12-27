import { AlertCircle } from "lucide-react";
import { useI18n } from "../../i18n";

export default function ResultPreviewSection({
	step2,
	step1,
	shownResult,
	submitFeedback,
}) {
	const { t } = useI18n();
	return (
		<>
			<div className="lg-section-label">{t("form.resultPreview")}</div>
			<div className="lg-group">
				<div className="lg-group-row tabular">
					<span className="lg-calc-sub" style={{ marginTop: 0 }}>
						(2) {step2.toLocaleString()} − (1) {step1.toLocaleString()}
					</span>
					<span
						className={`lg-result-amount tabular ${
							shownResult > 0
								? "lg-pos"
								: shownResult < 0
								? "lg-neg"
								: ""
						}`}
					>
						{shownResult.toLocaleString()}
					</span>
				</div>
			</div>

			{submitFeedback && (
				<div
					className="lg-group"
					role="alert"
					style={{
						backgroundColor: "var(--lg-red-soft)",
						border: "0.5px solid var(--lg-red)",
						marginBottom: "0.75rem",
					}}
				>
					<div
						className="lg-group-row"
						style={{ justifyContent: "flex-start", gap: "0.5rem" }}
					>
						<AlertCircle
							size={18}
							style={{ color: "var(--lg-red)", flexShrink: 0 }}
						/>
						<span
							style={{
								color: "var(--lg-red)",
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
