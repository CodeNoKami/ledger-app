import { useCallback, useEffect, useRef, useState } from "react";

const OFF_X = 0;
const ON_X = 18;
const DRAG_THRESHOLD = 5;

function clamp(val, min, max) {
	return Math.max(min, Math.min(max, val));
}

export default function IosSwitch({
	checked = false,
	disabled = false,
	ariaLabel,
	className = "",
	onChange,
}) {
	const trackRef = useRef(null);
	const inputRef = useRef(null);

	const [isDragging, setIsDragging] = useState(false);
	const [dragCheckedPreview, setDragCheckedPreview] = useState(checked);

	const dragRef = useRef({
		pointerDown: false,
		dragging: false,
		startX: 0,
		startThumbX: checked ? ON_X : OFF_X,
		currentThumbX: checked ? ON_X : OFF_X,
		suppressNextChange: false,
		latestPreview: checked,
	});

	const setTrackDragVars = useCallback((x, stretch) => {
		const track = trackRef.current;
		if (!track) return;
		track.style.setProperty("--thumb-x", `${x}px`);
		track.style.setProperty("--thumb-stretch", `${stretch}`);
	}, []);

	const clearTrackDragVars = useCallback(() => {
		const track = trackRef.current;
		if (!track) return;
		track.style.removeProperty("--thumb-x");
		track.style.removeProperty("--thumb-stretch");
	}, []);

	const resetVisualState = useCallback(
		(targetChecked, animate = true) => {
			const x = targetChecked ? ON_X : OFF_X;
			const d = dragRef.current;
			d.startThumbX = x;
			d.currentThumbX = x;
			d.latestPreview = targetChecked;
			setDragCheckedPreview(targetChecked);

			const track = trackRef.current;
			if (!track) return;

			clearTrackDragVars();

			if (!animate) {
				track.style.transition = "none";
				track.getBoundingClientRect();
				track.style.transition = "";
			}
		},
		[clearTrackDragVars],
	);

	useEffect(() => {
		if (!dragRef.current.dragging) {
			resetVisualState(checked, true);
		}
	}, [checked, resetVisualState]);

	const triggerChange = useCallback(
		(nextChecked) => {
			if (disabled) return;
			if (nextChecked === checked) {
				resetVisualState(checked, true);
				return;
			}
			onChange?.({
				target: { checked: nextChecked },
				currentTarget: inputRef.current,
			});
		},
		[checked, disabled, onChange, resetVisualState],
	);

	useEffect(() => {
		const handlePointerMove = (e) => {
			const d = dragRef.current;
			if (!d.pointerDown || disabled) return;

			const deltaX = e.clientX - d.startX;
			if (!d.dragging && Math.abs(deltaX) > DRAG_THRESHOLD) {
				d.dragging = true;
				setIsDragging(true);
				setTrackDragVars(d.currentThumbX, 1.08);
			}

			if (!d.dragging) return;

			const nextX = clamp(d.startThumbX + deltaX, OFF_X, ON_X);
			d.currentThumbX = nextX;

			const progress = nextX / ON_X;
			const midCurve = 1 - Math.abs(progress - 0.5) * 2;
			const stretch = 1 + midCurve * 0.12;

			setTrackDragVars(nextX, stretch);

			const nextPreview = nextX >= ON_X / 2;
			if (nextPreview !== d.latestPreview) {
				d.latestPreview = nextPreview;
				setDragCheckedPreview(nextPreview);
			}
		};

		const handlePointerUp = () => {
			const d = dragRef.current;
			if (!d.pointerDown) return;
			d.pointerDown = false;

			if (!d.dragging) return;
			d.dragging = false;
			setIsDragging(false);
			d.suppressNextChange = true;

			const finalChecked = d.currentThumbX >= ON_X / 2;
			resetVisualState(finalChecked, true);
			triggerChange(finalChecked);

			setTimeout(() => {
				dragRef.current.suppressNextChange = false;
			}, 0);
		};

		window.addEventListener("pointermove", handlePointerMove);
		window.addEventListener("pointerup", handlePointerUp);
		window.addEventListener("pointercancel", handlePointerUp);

		return () => {
			window.removeEventListener("pointermove", handlePointerMove);
			window.removeEventListener("pointerup", handlePointerUp);
			window.removeEventListener("pointercancel", handlePointerUp);
		};
	}, [disabled, resetVisualState, setTrackDragVars, triggerChange]);

	const handlePointerDown = (e) => {
		if (disabled) return;
		if (
			e.button !== undefined &&
			e.button !== 0 &&
			e.pointerType === "mouse"
		) {
			return;
		}
		const d = dragRef.current;
		const baseX = checked ? ON_X : OFF_X;
		d.pointerDown = true;
		d.dragging = false;
		d.startX = e.clientX;
		d.startThumbX = baseX;
		d.currentThumbX = baseX;
		d.latestPreview = checked;
		setDragCheckedPreview(checked);
	};

	const handleInputChange = () => {
		if (disabled) return;
		if (dragRef.current.suppressNextChange) {
			dragRef.current.suppressNextChange = false;
			return;
		}
		triggerChange(!checked);
	};

	const visualChecked = isDragging ? dragCheckedPreview : checked;

	return (
		<label
			className={`ios-switch ${
				isDragging ? "is-dragging" : ""
			} ${className}`.trim()}
			aria-label={ariaLabel}
			onPointerDown={handlePointerDown}
		>
			<input
				ref={inputRef}
				type="checkbox"
				className="ios-switch__input"
				checked={checked}
				disabled={disabled}
				onChange={handleInputChange}
			/>
			<span
				ref={trackRef}
				className={`ios-switch__track ${
					visualChecked ? "is-checked" : ""
				} ${isDragging ? "is-dragging" : ""}`}
			/>
		</label>
	);
}
