import { Printer } from "lucide-react";
import IosSwitch from "../IosSwitch";
import { useI18n } from "../../i18n";

export default function ThermalPrinterSection({
	enabled,
	onChangeEnabled,
	onToast,
}) {
	const { t } = useI18n();
	const handleChange = (event) => {
		const nextEnabled = event.target.checked;
		onChangeEnabled?.(nextEnabled);
		onToast?.(
			nextEnabled
				? t("printer.enabled")
				: t("printer.disabled"),
		);
	};

	return (
		<>
			<div className="lg-section-label">{t("printer.receiptPrinting")}</div>
			<div className="lg-group">
				<div className="lg-group-row">
					<div
						style={{
							display: "flex",
							alignItems: "center",
							gap: "0.65rem",
							flex: 1,
						}}
					>
						<span
							className="lg-icon"
							style={{ backgroundColor: "var(--lg-blue)" }}
						>
							<Printer size={16} />
						</span>
						<div>
							<div
								className="lg-setting-title"
								data-setting-title="Receipt Printer"
							>
								{t("printer.receiptPrinter")}
							</div>
							<div className="lg-setting-desc">
								{t("printer.receiptPrinterDescription")}
							</div>
						</div>
					</div>
					<IosSwitch
						checked={enabled === true}
						onChange={handleChange}
						ariaLabel={t("printer.enableThermal")}
					/>
				</div>
			</div>
		</>
	);
}
