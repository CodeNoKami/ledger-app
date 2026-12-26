import { useI18n } from "../../i18n";

const THREE_D_INPUT_FIELDS = [
	{ id: "input3dSale", key: "sale3d", labelKey: "form.sale3d" },
	{ id: "input3dDirectWin", key: "directWin3d", labelKey: "form.directWin" },
	{ id: "input3dRoundWin", key: "roundWin3d", labelKey: "form.roundWin" },
];

export default function Figures3dInputSection({ values = {}, onFieldChange }) {
	const { t } = useI18n();
	return (
		<>
			<div className="ios-section-label">
				{t("form.figures3d")}{" "}
				<span className="ios-field-hint">{t("form.atLeastOneRequired")}</span>
			</div>
			<div className="ios-group">
				{THREE_D_INPUT_FIELDS.map((field) => (
					<div className="ios-field-row" key={field.key}>
						<label className="ios-field-label" htmlFor={field.id}>
							{t(field.labelKey)}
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
