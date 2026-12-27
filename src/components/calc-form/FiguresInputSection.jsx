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
			<div className="lg-section-label">
				{t("form.figures")}{" "}
				<span className="lg-field-hint">{t("form.atLeastOneRequired")}</span>
			</div>
			<div className="lg-group">
				{FIGURE_FIELDS.map((field) => (
					<div className="lg-field-row" key={field.key}>
						<label className="lg-field-label" htmlFor={field.id}>
							{t(field.labelKey)}
						</label>
						<input
							type="number"
							step="any"
							id={field.id}
							className="lg-inline-input tabular"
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
