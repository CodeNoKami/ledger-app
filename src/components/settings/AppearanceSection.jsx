import { useState } from "react";
import { SunMoon, Palette, Vibrate } from "lucide-react";
import {
	getHapticSetting,
	saveHapticSetting,
	haptic,
} from "../../utils/haptics";

const ACCENTS = ["blue", "green", "orange", "purple", "pink"];

export default function AppearanceSection({
	theme,
	accent,
	onToggleTheme,
	onSelectAccent,
	onToast,
}) {
	const [hapticEnabled, setHapticEnabled] = useState(() => getHapticSetting());

	const handleHapticToggle = async (e) => {
		const next = e.target.checked;
		setHapticEnabled(next);
		saveHapticSetting(next);
		if (next) {
			await haptic("light");
		}
		onToast?.(next ? "Haptic Feedback enabled" : "Haptic Feedback disabled");
	};

	return (
		<>
			<div className="ios-section-label">Appearance &amp; Feedback</div>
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
							style={{ backgroundColor: "var(--ios-pink)" }}
						>
							<SunMoon size={16} />
						</span>
						<div>
							<div className="ios-setting-title">Color Scheme</div>
							<div className="ios-setting-desc">
								Switch between Dark and Light surfaces
							</div>
						</div>
					</div>
					<button
						type="button"
						className="ios-chip is-active"
						style={{ marginBottom: 0 }}
						onClick={async () => {
							await haptic("light");
							onToggleTheme?.();
						}}
					>
						<SunMoon size={16} />
						<span>{theme === "dark" ? "Dark" : "Light"}</span>
					</button>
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
							style={{ backgroundColor: "var(--ios-red)" }}
						>
							<Palette size={16} />
						</span>
						<div>
							<div className="ios-setting-title">Accent Color</div>
							<div className="ios-setting-desc">
								Tint for primary actions, highlights, and controls
							</div>
						</div>
					</div>
					<div className="ios-accent-list">
						{ACCENTS.map((c) => (
							<button
								key={c}
								type="button"
								className={`ios-chip ${
									accent === c ? "is-active" : ""
								}`}
								onClick={async () => {
									await haptic("light");
									onSelectAccent?.(c);
								}}
							>
								{c[0].toUpperCase() + c.slice(1)}
							</button>
						))}
					</div>
				</div>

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
							style={{ backgroundColor: "var(--ios-green)" }}
						>
							<Vibrate size={16} />
						</span>
						<div>
							<div className="ios-setting-title">Haptic Feedback</div>
							<div className="ios-setting-desc">
								Enable or disable haptic feedback for button presses and
								notifications
							</div>
						</div>
					</div>

					<label className="ios-switch" aria-label="Haptic Feedback">
						<input
							type="checkbox"
							className="ios-switch__input"
							checked={hapticEnabled}
							onChange={handleHapticToggle}
						/>
						<span className="ios-switch__track" />
					</label>
				</div>
			</div>
		</>
	);
}
