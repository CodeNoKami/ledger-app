const FIGURE_FIELDS = [
	{ id: "inputMorning", key: "morning", label: "Morning" },
	{ id: "inputEvening", key: "evening", label: "Evening" },
	{ id: "inputMorningWin", key: "morningWin", label: "Morning Win" },
	{ id: "inputEveningWin", key: "eveningWin", label: "Evening Win" },
	{ id: "inputAdvance", key: "advance", label: "Advance" },
];

export default function FiguresInputSection({ values = {}, onFieldChange }) {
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
		</>
	);
}
