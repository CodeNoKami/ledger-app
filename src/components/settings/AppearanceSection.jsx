import { useEffect, useRef, useState } from "react";
import { SunMoon, Palette, Type, Vibrate } from "lucide-react";
import {
	getHapticSetting,
	saveHapticSetting,
	haptic,
} from "../../utils/haptics";
import { FONT_PRESETS } from "../../utils/fontPresets";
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
	{ key: "black", label: "Pure Black", color: "#000000" },
	{ key: "white", label: "White", color: "#ffffff" },
];

function getFontWheelTransform(distance) {
	const clampedDistance = Math.max(-1.7, Math.min(1.7, distance));
	const rotation = Math.max(-65, Math.min(65, -clampedDistance * 28));
	const scale = Math.max(0.78, 1 - Math.abs(clampedDistance) * 0.12);
	const opacity = Math.max(0.35, 1 - Math.abs(clampedDistance) * 0.32);

	return {
		transform: `perspective(600px) rotateX(${rotation}deg) scale(${scale})`,
		opacity,
		centered: Math.abs(distance) < 0.16,
	};
}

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
	const fontSelectorRef = useRef(null);
	const fontScrollTimeoutRef = useRef(null);
	const fontWheelFrameRef = useRef(null);
	const [fontWheelTransforms, setFontWheelTransforms] = useState({});
	const isDark = theme === "dark";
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

	useEffect(() => {
		const selector = fontSelectorRef.current;
		if (!selector) return;
		const selectedOption = Array.from(
			selector.querySelectorAll("[data-font-key]"),
		).find((option) => option.dataset.fontKey === font);
		if (!selectedOption) return;

		selector.scrollTop =
			selectedOption.offsetTop +
			selectedOption.offsetHeight / 2 -
			selector.clientHeight / 2;
	}, [font]);

	useEffect(
		() => () => {
			if (fontScrollTimeoutRef.current) {
				clearTimeout(fontScrollTimeoutRef.current);
			}
			if (fontWheelFrameRef.current) {
				cancelAnimationFrame(fontWheelFrameRef.current);
			}
		},
		[],
	);

	const updateFontWheelTransforms = () => {
		const selector = fontSelectorRef.current;
		if (!selector || fontWheelFrameRef.current) return;

		fontWheelFrameRef.current = requestAnimationFrame(() => {
			fontWheelFrameRef.current = null;
			const center = selector.scrollTop + selector.clientHeight / 2;
			const transforms = {};

			for (const option of selector.querySelectorAll("[data-font-key]")) {
				const distance =
					(option.offsetTop + option.offsetHeight / 2 - center) /
					option.offsetHeight;
				transforms[option.dataset.fontKey] =
					getFontWheelTransform(distance);
			}

			setFontWheelTransforms(transforms);
		});
	};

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

	const selectedFont =
		FONT_PRESETS.find((item) => item.key === font) || FONT_PRESETS[0];
	const selectedFontIndex = FONT_PRESETS.findIndex(
		(item) => item.key === selectedFont.key,
	);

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
						{visibleAccents.map((item) => {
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
						aria-live="polite"
						style={{
							display: "flex",
							flexDirection: "column",
							gap: "0.3rem",
							marginTop: "0.65rem",
							padding: "0.7rem 0.9rem",
							border:
								"1px solid color-mix(in srgb, var(--ios-accent) 28%, var(--ios-separator))",
							borderRadius: "var(--ios-radius-item)",
							backgroundColor:
								"color-mix(in srgb, var(--ios-accent) 5%, var(--ios-bg-elevated))",
							transition:
								"background-color 220ms ease, border-color 220ms ease",
						}}
					>
						<span
							style={{
								fontSize: "0.78rem",
								fontWeight: 600,
								color: "var(--ios-label-2)",
							}}
						>
							{selectedFont.label}
						</span>
						<div
							style={{
								display: "flex",
								flexWrap: "wrap",
								alignItems: "baseline",
								gap: "0.35rem",
								color: "var(--ios-label)",
							}}
						>
							<span
								style={{
									fontFamily: selectedFont.fontFamily,
									fontSize: "1.1rem",
									fontWeight: 600,
									lineHeight: 1.35,
									fontVariantNumeric: "tabular-nums",
								}}
							>
								Aa Bb 123
							</span>
							<span
								style={{
									fontFamily: `"${selectedFont.myanmarFont}", sans-serif`,
									fontSize: "1rem",
									lineHeight: 1.35,
									fontVariantNumeric: "tabular-nums",
								}}
							>
								မြန်မာစာ ၁၂၃
							</span>
						</div>
					</div>

					<div
						style={{
							position: "relative",
							marginTop: "0.5rem",
						}}
					>
						<div
							ref={fontSelectorRef}
							role="listbox"
							aria-label="Font"
							aria-activedescendant={`font-option-${selectedFont.key}`}
							tabIndex={0}
							onKeyDown={(event) => {
								if (
									event.key !== "ArrowDown" &&
									event.key !== "ArrowUp"
								) {
									return;
								}
								event.preventDefault();
								const nextIndex = Math.max(
									0,
									Math.min(
										FONT_PRESETS.length - 1,
										selectedFontIndex +
											(event.key === "ArrowDown" ? 1 : -1),
									),
								);
								const nextOption = Array.from(
									fontSelectorRef.current?.querySelectorAll(
										"[data-font-key]",
									) || [],
								).find(
									(option) =>
										option.dataset.fontKey ===
										FONT_PRESETS[nextIndex].key,
								);
								if (nextOption) {
									fontSelectorRef.current.scrollTo({
										top:
											nextOption.offsetTop +
											nextOption.offsetHeight / 2 -
											fontSelectorRef.current.clientHeight / 2,
										behavior: "smooth",
									});
								}
							}}
							onScroll={() => {
								updateFontWheelTransforms();
								const selector = fontSelectorRef.current;
								if (!selector) return;
								if (fontScrollTimeoutRef.current) {
									clearTimeout(fontScrollTimeoutRef.current);
								}
								fontScrollTimeoutRef.current = setTimeout(() => {
									const center =
										selector.scrollTop + selector.clientHeight / 2;
									const options = Array.from(
										selector.querySelectorAll("[data-font-key]"),
									);
									const selectedOption = options.reduce(
										(closest, option) => {
											const distance = Math.abs(
												option.offsetTop +
													option.offsetHeight / 2 -
													center,
											);
											return distance < closest.distance
												? { option, distance }
												: closest;
										},
										{ option: null, distance: Infinity },
									).option;
									const nextFont = selectedOption?.dataset.fontKey;
									if (nextFont && nextFont !== font) {
										onSelectFont?.(nextFont);
									}
								}, 120);
							}}
							style={{
								position: "relative",
								display: "flex",
								flexDirection: "column",
								height: "10.2rem",
								overflowY: "auto",
								overscrollBehaviorY: "contain",
								scrollbarWidth: "none",
								scrollSnapType: "y mandatory",
								paddingBlock: "3.4rem",
							}}
						>
							{FONT_PRESETS.map((item, index) => {
								const transform =
									fontWheelTransforms[item.key] ||
									getFontWheelTransform(index - selectedFontIndex);
								const centered =
									transform.centered ?? font === item.key;
								return (
									<div
										key={item.key}
										id={`font-option-${item.key}`}
										data-font-key={item.key}
										role="option"
										aria-selected={font === item.key}
										onClick={() => {
											const selector = fontSelectorRef.current;
											const option = selector?.querySelector(
												`[data-font-key="${item.key}"]`,
											);
											if (!selector || !option) return;
											selector.scrollTo({
												top:
													option.offsetTop +
													option.offsetHeight / 2 -
													selector.clientHeight / 2,
												behavior: "smooth",
											});
										}}
										style={{
											width: "100%",
											height: "3.4rem",
											flex: "0 0 3.4rem",
											position: "relative",
											display: "flex",
											alignItems: "center",
											justifyContent: "center",
											borderRadius: "999px",
											scrollSnapAlign: "center",
											transform: transform.transform,
											transformOrigin: "center center",
											transition:
												"transform 80ms linear, opacity 80ms linear, background-color 220ms ease, color 220ms ease, border-color 220ms ease, box-shadow 220ms ease",
											opacity: transform.opacity,
											backgroundColor: centered
												? "color-mix(in srgb, var(--ios-accent) 18%, var(--ios-bg-elevated))"
												: "color-mix(in srgb, var(--ios-accent) 8%, var(--ios-bg-elevated))",
											border: centered
												? "1px solid color-mix(in srgb, var(--ios-accent) 55%, var(--ios-separator))"
												: "1px solid color-mix(in srgb, var(--ios-accent) 18%, var(--ios-separator))",
											boxShadow: centered
												? "0 0 0 2px color-mix(in srgb, var(--ios-accent) 12%, transparent)"
												: "none",
											color: centered
												? "var(--ios-label)"
												: "var(--ios-label-2)",
											padding: "0.3rem 0.75rem",
											cursor: "pointer",
										}}
									>
										<span
											style={{
												display: "grid",
												gridTemplateColumns:
													"1.5rem minmax(0, 1fr) 1.5rem",
												alignItems: "center",
												width: "100%",
												fontFamily: item.fontFamily,
												lineHeight: 1.2,
												fontVariantNumeric: "tabular-nums",
											}}
										>
											<span
												aria-hidden="true"
												style={{
													display: "flex",
													justifyContent: "center",
													color: "var(--ios-label-2)",
												}}
											>
												<Type size={14} />
											</span>
											<span
												style={{
													minWidth: 0,
													fontSize: "0.76rem",
													fontWeight: 600,
													textAlign: "center",
													overflowWrap: "anywhere",
												}}
											>
												{item.label}
											</span>
											<span aria-hidden="true" />
										</span>
									</div>
								);
							})}
						</div>
						<div
							aria-hidden="true"
							style={{
								position: "absolute",
								insetInline: 0,
								top: "50%",
								height: "3.4rem",
								transform: "translateY(-50%)",
								border:
									"1px solid color-mix(in srgb, var(--ios-accent) 35%, transparent)",
								borderRadius: "999px",
								backgroundColor:
									"color-mix(in srgb, var(--ios-accent) 12%, transparent)",
								transition:
									"background-color 220ms ease, border-color 220ms ease",
								pointerEvents: "none",
								zIndex: 1,
							}}
						/>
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
