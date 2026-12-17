import { ChevronDown, ChevronUp } from "lucide-react";

const FIGURE_FIELDS = [
	{ id: "inputMorning", key: "morning", label: "Morning" },
	{ id: "inputEvening", key: "evening", label: "Evening" },
	{ id: "inputMorningWin", key: "morningWin", label: "Morning Win" },
	{ id: "inputEveningWin", key: "eveningWin", label: "Evening Win" },
	{ id: "inputAdvance", key: "advance", label: "Advance" },
];

const THREE_D_FIELDS = [
	{ id: "inputSale3d", key: "sale3d", label: "3D Sale (Sailing)" },
	{ id: "inputDirectWin3d", key: "directWin3d", label: "ဒဲ့ Win (Direct)" },
	{ id: "inputRoundWin3d", key: "roundWin3d", label: "တွဒ် Win (Round)" },
];

export default function FiguresInputSection({
	values = {},
	onFieldChange,
	show3d = false,
	onToggle3d,
}) {
	return (
		<>
			<div className="ios-section-label">
				Figures{" "}
				<span className="ios-field-hint">(At least one required)</span>
			</div>
			<div className="ios-group">
				{FIGURE_FIELDS.map((field) => (
					<div className="ios-field-row" key={field.key}>
						<label className="ios-field-label" htmlFor={field.id}>
							{field.label}
						</label>
						<input
							type="number"
							step="any"
							id={field.id}
							className="ios-inline-input tabular"
							placeholder="0"
							value={values[field.key] ?? ""}
							onChange={(e) =>
								onFieldChange?.(field.key, e.target.value)
							}
						/>
					</div>
				))}
			</div>

			<div
				className="ios-section-label"
				style={{
					display: "flex",
					alignItems: "center",
					justifyContent: "space-between",
				}}
			>
				<span>
					3D Section <span className="ios-field-hint">(Optional)</span>
				</span>
				<button
					type="button"
					className="ios-pill-btn"
					onClick={() => onToggle3d?.(!show3d)}
				>
					<span>{show3d ? "Hide 3D" : "Show 3D"}</span>
					{show3d ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
				</button>
			</div>

			{show3d && (
				<div className="ios-group">
					{THREE_D_FIELDS.map((field) => (
						<div className="ios-field-row" key={field.key}>
							<label className="ios-field-label" htmlFor={field.id}>
								{field.label}
							</label>
							<input
								type="number"
								step="any"
								id={field.id}
								className="ios-inline-input tabular"
								placeholder="0"
								value={values[field.key] ?? ""}
								onChange={(e) =>
									onFieldChange?.(field.key, e.target.value)
								}
							/>
						</div>
					))}
				</div>
			)}
		</>
	);
}
