import { Printer } from "lucide-react";
import IosSwitch from "../IosSwitch";

export default function ThermalPrinterSection({
	enabled,
	onChangeEnabled,
	onToast,
}) {
	const handleChange = (event) => {
		const nextEnabled = event.target.checked;
		onChangeEnabled?.(nextEnabled);
		onToast?.(
			nextEnabled
				? "Thermal receipt printing enabled"
				: "Thermal receipt printing disabled",
		);
	};

	return (
		<>
			<div className="ios-section-label">Receipt Printing</div>
			<div className="ios-group">
				<div className="ios-group-row">
					<div
						style={{
							display: "flex",
							alignItems: "center",
							gap: "0.65rem",
							flex: 1,
						}}
					>
						<span
							className="ios-icon"
							style={{ backgroundColor: "var(--ios-blue)" }}
						>
							<Printer size={16} />
						</span>
						<div>
							<div
								className="ios-setting-title"
								data-setting-title="Receipt Printer"
							>
								Receipt Printer
							</div>
							<div className="ios-setting-desc">
								Show thermal printing options in entry menus
							</div>
						</div>
					</div>
					<IosSwitch
						checked={enabled === true}
						onChange={handleChange}
						ariaLabel="Enable thermal receipt printing"
					/>
				</div>
			</div>
		</>
	);
}
