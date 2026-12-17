import { AlertCircle } from "lucide-react";

export default function ResultPreviewSection({
	step2,
	step1,
	shownResult,
	show3d = false,
	result3d = 0,
	submitFeedback,
}) {
	return (
		<>
			<div className="ios-section-label">Result Preview (Nearest 100)</div>
			<div className="ios-group">
				<div className="ios-group-row tabular">
					<span className="ios-calc-sub" style={{ marginTop: 0 }}>
						2D: (2) {step2.toLocaleString()} − (1){" "}
						{step1.toLocaleString()}
					</span>
					<span
						className={`ios-result-amount tabular ${
							shownResult > 0
								? "ios-pos"
								: shownResult < 0
								? "ios-neg"
								: ""
						}`}
					>
						{shownResult.toLocaleString()}
					</span>
				</div>

				{show3d && (
					<div className="ios-group-row tabular">
						<span className="ios-calc-sub" style={{ marginTop: 0 }}>
							3D Net (Separate)
						</span>
						<span
							className={`ios-result-amount tabular ${
								result3d > 0 ? "ios-pos" : result3d < 0 ? "ios-neg" : ""
							}`}
						>
							{result3d.toLocaleString()}
						</span>
					</div>
				)}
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
