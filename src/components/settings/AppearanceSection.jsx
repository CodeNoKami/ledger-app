import { useEffect, useState } from "react";
import { SunMoon, Palette, Type, Vibrate } from "lucide-react";
import {
	getHapticSetting,
	saveHapticSetting,
	haptic,
} from "../../utils/haptics";
import IosSwitch from "../IosSwitch";
import { SETTINGS_RESTORED_EVENT } from "../../utils/settingsBackup";

const ACCENTS = [
	{ key: "blue", label: "Blue", color: "var(--ios-blue)" },
	{ key: "green", label: "Green", color: "var(--ios-green)" },
	{ key: "orange", label: "Orange", color: "var(--ios-orange)" },
	{ key: "purple", label: "Purple", color: "var(--ios-purple)" },
	{ key: "pink", label: "Pink", color: "var(--ios-pink)" },
	{ key: "indigo", label: "Indigo", color: "var(--ios-indigo)" },
	{ key: "fuchsia", label: "Fuchsia", color: "var(--ios-fuchsia)" },
];

const FONTS = [
	{ key: "nunito", label: "Nunito", fontFamily: "Nunito, sans-serif" },
	{ key: "dm-sans", label: "DM Sans", fontFamily: "DM Sans, sans-serif" },
];

export default function AppearanceSection({
	theme,
	accent,
	font,
	onToggleTheme,
	onSelectAccent,
	onSelectFont,
	onToast,
}) {
	const [hapticEnabled, setHapticEnabled] = useState(() => getHapticSetting());
	const isDark = theme === "dark";

	useEffect(() => {
		const refresh = () => setHapticEnabled(getHapticSetting());
		window.addEventListener(SETTINGS_RESTORED_EVENT, refresh);
		return () => window.removeEventListener(SETTINGS_RESTORED_EVENT, refresh);
	}, []);

	const handleThemeSwitch = async () => {
		await haptic("light");
		onToggleTheme?.();
	};

	const handleHapticToggle = async (e) => {
		const next = e.target.checked;
		try {
			saveHapticSetting(next);
			setHapticEnabled(next);
			if (next) {
				await haptic("light");
			}
			onToast?.(
				next ? "Haptic Feedback enabled" : "Haptic Feedback disabled",
			);
		} catch (error) {
			setHapticEnabled(getHapticSetting());
			onToast?.(error?.message || "Could not save haptic setting");
		}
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
							<div
								className="ios-setting-title"
								data-setting-title="Dark Mode"
							>
								Dark Mode
							</div>
							<div className="ios-setting-desc">
								{isDark
									? "Dark surface is active"
									: "Light surface is active"}
							</div>
						</div>
					</div>

					<IosSwitch
						checked={isDark}
						onChange={handleThemeSwitch}
						ariaLabel={"Toggle Dark and Light Mode"}
					/>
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
							<div
								className="ios-setting-title"
								data-setting-title="Accent Color"
							>
								Accent Color
							</div>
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
							<Type size={16} />
						</span>
						<div>
							<div
								className="ios-setting-title"
								data-setting-title="Font"
							>
								Fonts
							</div>
							<div className="ios-setting-desc">
								Choose the typeface used throughout the app
							</div>
						</div>
					</div>

					<div
						role="radiogroup"
						aria-label="Font"
						style={{
							display: "grid",
							gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
							gap: "0.65rem",
							marginTop: "0.65rem",
						}}
					>
						{FONTS.map((item) => {
							const active = font === item.key;
							return (
								<button
									key={item.key}
									type="button"
									role="radio"
									aria-checked={active}
									onClick={async () => {
										await haptic("light");
										onSelectFont?.(item.key);
									}}
									style={{
										minHeight: "fit-content",
										borderRadius: "var(--ios-radius-item)",
										border: active
											? "2px solid var(--ios-accent)"
											: "1px solid var(--ios-separator)",
										backgroundColor: active
											? "var(--ios-accent-soft)"
											: "var(--ios-bg-elevated)",
										color: "var(--ios-label)",
										cursor: "pointer",
										fontFamily: item.fontFamily,
										fontSize: "1rem",
										fontWeight: 600,
										touchAction: "manipulation",
										padding: "5px 10px",
									}}
								>
									{item.label}
								</button>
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
							<div
								className="ios-setting-title"
								data-setting-title="Haptic Feedback"
							>
								Haptic Feedback
							</div>
							<div className="ios-setting-desc">
								Enable or disable haptic feedback for button presses and
								notifications
							</div>
						</div>
					</div>

					<IosSwitch
						checked={hapticEnabled}
						onChange={handleHapticToggle}
						ariaLabel={"Haptic Feedback"}
					/>
				</div>
			</div>
		</>
	);
}
