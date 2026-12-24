import {
	useCallback,
	useEffect,
	useId,
	useMemo,
	useRef,
	useState,
} from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Check } from "lucide-react";
import { haptic } from "../utils/haptics";
import { useOverlayStack } from "../utils/overlayStack";

export default function CustomSelect({
	id,
	ariaLabel,
	value = "",
	options = [],
	placeholder = "Select an option",
	emptyText = "No options available",
	disabled = false,
	variant = "block", // "block" | "inline"
	onChange,
}) {
	const generatedId = useId();
	const triggerId = id || generatedId;
	const listboxId = `${triggerId}-listbox`;

	const triggerRef = useRef(null);
	const menuRef = useRef(null);
	const optionRefs = useRef([]);
	const [open, setOpen] = useState(false);
	const [activeIndex, setActiveIndex] = useState(-1);
	const [menuStyle, setMenuStyle] = useState(null);

	const normalizedOptions = useMemo(
		() =>
			(Array.isArray(options) ? options : []).map((opt) => ({
				value: String(opt?.value ?? ""),
				label: String(opt?.label ?? ""),
				sublabel: opt?.sublabel ? String(opt.sublabel) : "",
				disabled: Boolean(opt?.disabled),
			})),
		[options],
	);

	const selectedOption = useMemo(
		() =>
			normalizedOptions.find((opt) => opt.value === String(value ?? "")) ||
			null,
		[normalizedOptions, value],
	);

	const updateMenuPosition = useCallback(() => {
		const el = triggerRef.current;
		if (!el) return;
		const rect = el.getBoundingClientRect();
		const viewportHeight = window.innerHeight;
		const viewportWidth = window.innerWidth;

		const minWidth = Math.max(rect.width, 220);
		const maxWidth = Math.min(viewportWidth - 24, 380);
		const width = Math.min(minWidth, maxWidth);

		let left = variant === "inline" ? rect.right - width : rect.left;
		left = Math.max(12, Math.min(left, viewportWidth - width - 12));

		const spaceBelow = viewportHeight - rect.bottom - 16;
		const spaceAbove = rect.top - 16;
		const openUpward = spaceBelow < 180 && spaceAbove > spaceBelow;

		if (openUpward) {
			setMenuStyle({
				position: "fixed",
				left: `${left}px`,
				bottom: `${viewportHeight - rect.top + 6}px`,
				width: `${width}px`,
				maxHeight: `${Math.min(240, Math.max(120, spaceAbove))}px`,
			});
		} else {
			setMenuStyle({
				position: "fixed",
				left: `${left}px`,
				top: `${rect.bottom + 6}px`,
				width: `${width}px`,
				maxHeight: `${Math.min(240, Math.max(120, spaceBelow))}px`,
			});
		}
	}, [variant]);

	useEffect(() => {
		if (!open) return;

		updateMenuPosition();

		const handlePointerDown = (event) => {
			if (
				triggerRef.current?.contains(event.target) ||
				menuRef.current?.contains(event.target)
			) {
				return;
			}
			setOpen(false);
			setActiveIndex(-1);
		};

		const handleKeyDown = (event) => {
			if (event.key === "Escape") {
				event.preventDefault();
				setOpen(false);
				setActiveIndex(-1);
			}
		};

		const handleScrollOrResize = (event) => {
			if (menuRef.current?.contains(event.target)) return;
			updateMenuPosition();
		};

		document.addEventListener("pointerdown", handlePointerDown);
		document.addEventListener("keydown", handleKeyDown);
		window.addEventListener("resize", handleScrollOrResize);
		window.addEventListener("scroll", handleScrollOrResize, true);

		return () => {
			document.removeEventListener("pointerdown", handlePointerDown);
			document.removeEventListener("keydown", handleKeyDown);
			window.removeEventListener("resize", handleScrollOrResize);
			window.removeEventListener("scroll", handleScrollOrResize, true);
		};
	}, [open, updateMenuPosition]);

	useEffect(() => {
		if (!open || activeIndex < 0) return;
		const el = optionRefs.current[activeIndex];
		el?.scrollIntoView({ block: "nearest" });
	}, [open, activeIndex]);

	const findNextEnabledIndex = (startIdx, step) => {
		const len = normalizedOptions.length;
		if (!len) return -1;

		let idx = startIdx;
		for (let i = 0; i < len; i += 1) {
			idx = (idx + step + len) % len;
			if (!normalizedOptions[idx].disabled) {
				return idx;
			}
		}
		return -1;
	};

	const openMenu = async () => {
		if (disabled || normalizedOptions.length === 0) return;
		const currentIdx = normalizedOptions.findIndex(
			(opt) => opt.value === String(value ?? "") && !opt.disabled,
		);
		await haptic("light");
		updateMenuPosition();
		setActiveIndex(
			currentIdx >= 0 ? currentIdx : findNextEnabledIndex(-1, 1),
		);
		setOpen(true);
	};

	const closeMenu = () => {
		setOpen(false);
		setActiveIndex(-1);
	};
	useOverlayStack(open, closeMenu);

	const handleSelectOption = async (opt) => {
		if (opt.disabled) return;
		const prevVal = String(value ?? "");
		closeMenu();
		if (opt.value !== prevVal) {
			await haptic("selection");
			onChange?.(opt.value);
		}
	};

	const handleTriggerKeyDown = async (event) => {
		if (disabled) return;

		if (event.key === "Enter" || event.key === " ") {
			event.preventDefault();
			if (open) {
				if (activeIndex >= 0 && normalizedOptions[activeIndex]) {
					await handleSelectOption(normalizedOptions[activeIndex]);
				} else {
					closeMenu();
				}
			} else {
				await openMenu();
			}
			return;
		}

		if (event.key === "ArrowDown") {
			event.preventDefault();
			if (!open) {
				await openMenu();
			} else {
				setActiveIndex((prev) => findNextEnabledIndex(prev, 1));
			}
			return;
		}

		if (event.key === "ArrowUp") {
			event.preventDefault();
			if (!open) {
				await openMenu();
			} else {
				setActiveIndex((prev) => findNextEnabledIndex(prev, -1));
			}
		}
	};

	const hasOptions = normalizedOptions.length > 0;
	const displayLabel = selectedOption
		? selectedOption.label
		: hasOptions
		? placeholder
		: emptyText;

	return (
		<div
			className={`ios-custom-select ios-custom-select--${variant} ${
				open ? "is-open" : ""
			} ${disabled ? "is-disabled" : ""}`}
		>
			<button
				ref={triggerRef}
				id={triggerId}
				type="button"
				role="combobox"
				aria-label={ariaLabel}
				aria-expanded={open}
				aria-haspopup="listbox"
				aria-controls={listboxId}
				disabled={disabled || !hasOptions}
				className="ios-custom-select__trigger"
				onClick={() => (open ? closeMenu() : openMenu())}
				onKeyDown={handleTriggerKeyDown}
			>
				<span className="ios-custom-select__value">
					<span className="ios-custom-select__primary">
						{displayLabel}
					</span>
					{selectedOption?.sublabel && (
						<span className="ios-custom-select__sub">
							{selectedOption.sublabel}
						</span>
					)}
				</span>
				<ChevronDown
					size={15}
					className={`ios-custom-select__chevron ${
						open ? "is-rotated" : ""
					}`}
				/>
			</button>

			{open &&
				hasOptions &&
				menuStyle &&
				createPortal(
					<div
						ref={menuRef}
						id={listboxId}
						role="listbox"
						aria-label={ariaLabel}
						style={menuStyle}
						className="ios-custom-select__menu"
					>
						{normalizedOptions.map((opt, idx) => {
							const isSelected = opt.value === String(value ?? "");
							const isHighlighted = idx === activeIndex;
							return (
								<button
									key={opt.value || `opt-${idx}`}
									ref={(el) => {
										optionRefs.current[idx] = el;
									}}
									type="button"
									role="option"
									aria-selected={isSelected}
									disabled={opt.disabled}
									className={`ios-custom-select__option ${
										isSelected ? "is-selected" : ""
									} ${isHighlighted ? "is-active" : ""}`}
									onMouseEnter={() => setActiveIndex(idx)}
									onClick={() => handleSelectOption(opt)}
								>
									<span className="ios-custom-select__option-text">
										<span className="ios-custom-select__option-label">
											{opt.label}
										</span>
										{opt.sublabel && (
											<span className="ios-custom-select__option-sub">
												{opt.sublabel}
											</span>
										)}
									</span>
									{isSelected && (
										<Check
											size={15}
											strokeWidth={2.5}
											className="ios-custom-select__check"
										/>
									)}
								</button>
							);
						})}
					</div>,
					document.body,
				)}
		</div>
	);
}
