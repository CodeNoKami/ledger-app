import { useEffect, useState } from "react";
import { SunMoon, Palette, Type, Vibrate, Languages } from "lucide-react";
import {
	getHapticSetting,
	saveHapticSetting,
	haptic,
} from "../../utils/haptics";
import { FONT_PRESETS } from "../../utils/fontPresets";
import LgSwitch from "../LgSwitch";
import CustomSelect from "../CustomSelect";
import { SETTINGS_RESTORED_EVENT } from "../../utils/settingsBackup";
import { useI18n } from "../../i18n";

const ACCENTS = [
	{ key: "blue", labelKey: "appearance.color.blue", color: "var(--lg-blue)" },
	{
		key: "green",
		labelKey: "appearance.color.green",
		color: "var(--lg-green)",
	},
	{
		key: "orange",
		labelKey: "appearance.color.orange",
		color: "var(--lg-orange)",
	},
	{
		key: "purple",
		labelKey: "appearance.color.purple",
		color: "var(--lg-purple)",
	},
	{ key: "pink", labelKey: "appearance.color.pink", color: "var(--lg-pink)" },
	{
		key: "indigo",
		labelKey: "appearance.color.indigo",
		color: "var(--lg-indigo)",
	},
	{
		key: "fuchsia",
		labelKey: "appearance.color.fuchsia",
		color: "var(--lg-fuchsia)",
	},
	{ key: "black", labelKey: "appearance.color.black", color: "#000000" },
	{ key: "white", labelKey: "appearance.color.white", color: "#ffffff" },
];

const FONT_OPTIONS = FONT_PRESETS.map((item) => ({
	value: item.key,
	label: item.label,
	sublabel: item.tag,
}));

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
	const { language, setLanguage, t } = useI18n();
	const isDark = theme === "dark";
	const languageOptions = [
		{ value: "en", label: t("appearance.language.english") },
		{ value: "mm", label: t("appearance.language.myanmar") },
		{ value: "jp", label: t("appearance.language.japanese") },
	];
	const visibleAccents = ACCENTS.filter(
		(item) =>
			!(isDark && item.key === "black") &&
			!(!isDark && item.key === "white"),
	);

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
				t(next ? "appearance.hapticEnabled" : "appearance.hapticDisabled"),
			);
		} catch (error) {
			setHapticEnabled(getHapticSetting());
			onToast?.(error?.message || t("appearance.hapticSaveError"));
		}
	};

	const selectedFont =
		FONT_PRESETS.find((item) => item.key === font) || FONT_PRESETS[0];

	return (
		<>
			<div className="lg-section-label">{t("appearance.section")}</div>
			<div className="lg-group">
				<div className="lg-group-row lg-group-row--col">
					<div
						style={{
							display: "flex",
							alignItems: "center",
							gap: "0.65rem",
						}}
					>
						<span
							className="lg-icon"
							style={{ backgroundColor: "var(--lg-blue)" }}
						>
							<Languages size={16} />
						</span>
						<div
							className="lg-setting-title"
							data-setting-title="Language"
						>
							{t("appearance.language")}
						</div>
					</div>
					<div style={{ width: "100%", marginTop: "0.5rem" }}>
						<CustomSelect
							id="appearanceLanguage"
							ariaLabel={t("appearance.language")}
							value={language}
							options={languageOptions}
							onChange={(nextLanguage) => {
								try {
									setLanguage(nextLanguage);
								} catch (error) {
									console.error(
										"Failed to persist language setting:",
										error,
									);
									onToast?.(t("appearance.language.saveError"));
								}
							}}
						/>
					</div>
				</div>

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
							style={{ backgroundColor: "var(--lg-pink)" }}
						>
							<SunMoon size={16} />
						</span>
						<div>
							<div
								className="lg-setting-title"
								data-setting-title="Dark Mode"
							>
								{t("appearance.darkMode")}
							</div>
							<div className="lg-setting-desc">
								{isDark
									? t("appearance.darkActive")
									: t("appearance.lightActive")}
							</div>
						</div>
					</div>

					<LgSwitch
						checked={isDark}
						onChange={handleThemeSwitch}
						ariaLabel={t("appearance.toggleTheme")}
					/>
				</div>

				<div className="lg-group-row lg-group-row--col">
					<div
						style={{
							display: "flex",
							alignItems: "center",
							gap: "0.65rem",
						}}
					>
						<span
							className="lg-icon"
							style={{ backgroundColor: "var(--lg-red)" }}
						>
							<Palette size={16} />
						</span>
						<div>
							<div
								className="lg-setting-title"
								data-setting-title="Accent Color"
							>
								{t("appearance.accentColor")}
							</div>
							<div className="lg-setting-desc">
								{t("appearance.accentDescription")}
							</div>
						</div>
					</div>

					<div
						className="lg-accent-list"
						role="radiogroup"
						aria-label={t("appearance.accentColor")}
						style={{
							alignItems: "center",
							gap: "0.75rem",
							paddingLeft: "0.2rem",
						}}
					>
						{visibleAccents.map((item) => {
							const active = accent === item.key;
							return (
								<button
									key={item.key}
									type="button"
									role="radio"
									aria-checked={active}
									aria-label={t(item.labelKey)}
									title={t(item.labelKey)}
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
											? `2.5px solid ${
													item.key === "black"
														? "#ffffff"
														: item.key === "white"
														? "#000000"
														: item.color
											  }`
											: "none",
										outlineOffset: active ? "3px" : "0px",
										boxShadow:
											item.key === "black" || item.key === "white"
												? "0 0 0 1px rgba(127, 127, 127, 0.55)"
												: "none",
										transition:
											"transform 0.16s var(--lg-ease-spring), outline-offset 0.16s var(--lg-ease)",
									}}
								/>
							);
						})}
					</div>
				</div>

				<div className="lg-group-row lg-group-row--col">
					<div
						style={{
							display: "flex",
							alignItems: "center",
							gap: "0.65rem",
						}}
					>
						<span
							className="lg-icon"
							style={{ backgroundColor: "var(--lg-blue)" }}
						>
							<Type size={16} />
						</span>
						<div>
							<div
								className="lg-setting-title"
								data-setting-title="Font"
							>
								{t("appearance.font")}
							</div>
							<div className="lg-setting-desc">
								{t("appearance.fontDescription")}
							</div>
						</div>
					</div>

					<div style={{ width: "100%", marginTop: "0.5rem" }}>
						<CustomSelect
							id="appearanceFont"
							ariaLabel={t("settings.setting.font")}
							value={selectedFont.key}
							options={FONT_OPTIONS}
							onChange={onSelectFont}
						/>
					</div>
				</div>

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
							style={{ backgroundColor: "var(--lg-green)" }}
						>
							<Vibrate size={16} />
						</span>
						<div>
							<div
								className="lg-setting-title"
								data-setting-title="Haptic Feedback"
							>
								{t("appearance.haptic")}
							</div>
							<div className="lg-setting-desc">
								{t("appearance.hapticDescription")}
							</div>
						</div>
					</div>

					<LgSwitch
						checked={hapticEnabled}
						onChange={handleHapticToggle}
						ariaLabel={t("appearance.haptic")}
					/>
				</div>
			</div>
		</>
	);
}
