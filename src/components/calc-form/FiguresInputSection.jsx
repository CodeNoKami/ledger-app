import { useI18n } from "../../i18n";

const FIGURE_FIELDS = [
	{ id: "inputMorning", key: "morning", labelKey: "form.morning" },
	{ id: "inputEvening", key: "evening", labelKey: "form.evening" },
	{ id: "inputMorningWin", key: "morningWin", labelKey: "form.morningWin" },
	{ id: "inputEveningWin", key: "eveningWin", labelKey: "form.eveningWin" },
	{ id: "inputAdvance", key: "advance", labelKey: "form.advance" },
];

export default function FiguresInputSection({ values = {}, onFieldChange }) {
	const { t } = useI18n();
	return (
		<>
			<div className="ios-section-label">
				{t("form.figures")}{" "}
				<span className="ios-field-hint">{t("form.atLeastOneRequired")}</span>
			</div>
			<div className="ios-group">
				{FIGURE_FIELDS.map((field) => (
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
