const THREE_D_INPUT_FIELDS = [
	{ id: "input3dSale", key: "sale3d", label: "3D Sale (Sailing)" },
	{ id: "input3dDirectWin", key: "directWin3d", label: "ဒဲ့ Win (Direct)" },
	{ id: "input3dRoundWin", key: "roundWin3d", label: "တွဒ် Win (Round)" },
];

export default function Figures3dInputSection({ values = {}, onFieldChange }) {
	return (
		<>
			<div className="ios-section-label">
				3D Figures{" "}
				<span className="ios-field-hint">(At least one required)</span>
			</div>
			<div className="ios-group">
				{THREE_D_INPUT_FIELDS.map((field) => (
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
