import { useState } from "react";
import { SunMoon, Palette, Vibrate } from "lucide-react";
import {
	getHapticSetting,
	saveHapticSetting,
	haptic,
} from "../../utils/haptics";

const ACCENTS = [
	{ key: "blue", label: "Blue", color: "var(--ios-blue)" },
	{ key: "green", label: "Green", color: "var(--ios-green)" },
	{ key: "orange", label: "Orange", color: "var(--ios-orange)" },
	{ key: "purple", label: "Purple", color: "var(--ios-purple)" },
	{ key: "pink", label: "Pink", color: "var(--ios-pink)" },
	{ key: "indigo", label: "Indigo", color: "var(--ios-indigo)" },
	{ key: "fuchsia", label: "Fuchsia", color: "var(--ios-fuchsia)" },
];

export default function AppearanceSection({
	theme,
	accent,
	onToggleTheme,
	onSelectAccent,
	onToast,
}) {
	const [hapticEnabled, setHapticEnabled] = useState(() => getHapticSetting());
	const isDark = theme === "dark";

	const handleThemeSwitch = async () => {
		await haptic("light");
		onToggleTheme?.();
	};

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
							<div className="ios-setting-title">Dark Mode</div>
							<div className="ios-setting-desc">
								{isDark
									? "Dark surface is active"
									: "Light surface is active"}
							</div>
						</div>
					</div>

					<label
						className="ios-switch"
						aria-label="Toggle Dark and Light Mode"
					>
						<input
							type="checkbox"
							className="ios-switch__input"
							checked={isDark}
							onChange={handleThemeSwitch}
						/>
						<span className="ios-switch__track" />
					</label>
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

					<div
						className="ios-accent-list"
						role="radiogroup"
						aria-label="Accent Color"
						style={{
							alignItems: "center",
							gap: "0.75rem",
							paddingLeft: "0.2rem",
						}}
					>
						{ACCENTS.map((item) => {
							const active = accent === item.key;
							return (
								<button
									key={item.key}
									type="button"
									role="radio"
									aria-checked={active}
									aria-label={item.label}
									title={item.label}
									onClick={async () => {
										await haptic("light");
										onSelectAccent?.(item.key);
									}}
									style={{
										width: "1.3rem",
										height: "1.3rem",
										borderRadius: "999px",
										border: "none",
										padding: 0,
										backgroundColor: item.color,
										cursor: "pointer",
										touchAction: "manipulation",
										transform: active
											? "scale(1.07) translateZ(0)"
											: "scale(1) translateZ(0)",
										outline: active
											? `2.5px solid ${item.color}`
											: "none",
										outlineOffset: active ? "3px" : "0px",
										transition:
											"transform 0.16s var(--ios-ease-spring), outline-offset 0.16s var(--ios-ease)",
									}}
								/>
							);
						})}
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
