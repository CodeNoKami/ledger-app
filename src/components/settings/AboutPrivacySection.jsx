import {
	CalculatorIcon,
	Smartphone,
	Users,
	Sigma,
	HardDrive,
	History,
} from "lucide-react";

export default function AboutPrivacySection({ customersCount, entriesCount }) {
	return (
		<>
			<div className="ios-section-label">About</div>
			<div className="ios-group">
				<div className="ios-group-row">
					<div
						style={{
							display: "flex",
							alignItems: "center",
							gap: "0.65rem",
						}}
					>
						<span
							className="ios-icon"
							style={{ backgroundColor: "var(--ios-blue)" }}
						>
							<Smartphone size={16} />
						</span>
						<span className="ios-setting-title">Application</span>
					</div>
					<span className="ios-calc-sub tabular" style={{ marginTop: 0 }}>
						Ledger HIG (React + Capacitor)
					</span>
				</div>

				<div className="ios-group-row">
					<div
						style={{
							display: "flex",
							alignItems: "center",
							gap: "0.65rem",
						}}
					>
						<span
							className="ios-icon"
							style={{ backgroundColor: "var(--ios-purple)" }}
						>
							<Users size={16} />
						</span>
						<span className="ios-setting-title">Saved Customers</span>
					</div>
					<span className="ios-calc-sub tabular" style={{ marginTop: 0 }}>
						{customersCount}
					</span>
				</div>

				<div className="ios-group-row">
					<div
						style={{
							display: "flex",
							alignItems: "center",
							gap: "0.65rem",
						}}
					>
						<span
							className="ios-icon"
							style={{ backgroundColor: "var(--ios-teal)" }}
						>
							<CalculatorIcon size={16} />
						</span>
						<span className="ios-setting-title">Calculation Entries</span>
					</div>
					<span className="ios-calc-sub tabular" style={{ marginTop: 0 }}>
						{entriesCount}
					</span>
				</div>

				<div className="ios-group-row ios-group-row--col">
					<div
						style={{
							display: "flex",
							alignItems: "center",
							gap: "0.65rem",
						}}
					>
						<span
							className="ios-icon"
							style={{ backgroundColor: "var(--ios-orange)" }}
						>
							<Sigma size={16} />
						</span>
						<div className="ios-setting-title">Calculation Formula</div>
					</div>
					<div className="ios-setting-desc tabular">
						(Morning + Evening − Commission %) − ((Morning Win + Evening
						Win) × gameX), rounded to the nearest 100.
					</div>
				</div>
			</div>

			<div className="ios-section-label">Privacy and Policy</div>
			<div className="ios-group">
				<div className="ios-group-row ios-group-row--col">
					<div
						style={{
							display: "flex",
							alignItems: "center",
							gap: "0.65rem",
						}}
					>
						<span
							className="ios-icon"
							style={{ backgroundColor: "var(--ios-blue)" }}
						>
							<HardDrive size={16} />
						</span>
						<div className="ios-setting-title">Local Storage Only</div>
					</div>
					<div className="ios-setting-desc">
						All customer profiles, calculation entries, and appearance
						preferences are stored locally on your device. No data is
						uploaded to an external server.
					</div>
				</div>

				<div className="ios-group-row ios-group-row--col">
					<div
						style={{
							display: "flex",
							alignItems: "center",
							gap: "0.65rem",
						}}
					>
						<span
							className="ios-icon"
							style={{ backgroundColor: "var(--ios-green)" }}
						>
							<History size={16} />
						</span>
						<div className="ios-setting-title">
							Data Control &amp; Edit History
						</div>
					</div>
					<div className="ios-setting-desc">
						Editing a past calculation preserves its original date and
						records an &quot;Edit&quot; badge with an &quot;Edit at&quot;
						timestamp.
					</div>
				</div>
			</div>
		</>
	);
}
