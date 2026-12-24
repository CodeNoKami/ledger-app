import {
	useCallback,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import { haptic } from "../utils/haptics";

function lerp(start, end, factor) {
	return start + (end - start) * factor;
}

export default function IosSegmentedSlider({
	options = [],
	value,
	ariaLabel = "Select option",
	onChange,
	style,
}) {
	const trackRef = useRef(null);
	const thumbRef = useRef(null);
	const itemRefs = useRef([]);

	const [isDragging, setIsDragging] = useState(false);
	const [previewValue, setPreviewValue] = useState(value);
	const [prevPropValue, setPrevPropValue] = useState(value);

	if (value !== prevPropValue) {
		setPrevPropValue(value);
		if (!isDragging) {
			setPreviewValue(value);
		}
	}

	const dragRef = useRef({
		isPointerDown: false,
		isDragging: false,
		startX: 0,
		thumbStartLeft: 0,
		thumbStartWidth: 0,
		targetLeft: 0,
		targetWidth: 0,
		renderedLeft: 0,
		renderedWidth: 0,
		rafId: null,
		suppressNextClick: false,
		latestPreviewValue: value,
	});

	const getBoundsForIndex = useCallback((idx) => {
		const el = itemRefs.current[idx];
		if (!el) return null;
		return {
			left: el.offsetLeft,
			width: el.offsetWidth,
		};
	}, []);

	const applyThumbStyles = useCallback(
		(left, width, scale = 1, animate = true) => {
			const thumb = thumbRef.current;
			if (!thumb) return;

			if (!animate) {
				thumb.style.transition = "none";
			}

			thumb.style.width = `${width}px`;
			thumb.style.transform = `translate3d(${left}px, 0, 0) scale(${scale})`;
			thumb.style.opacity = width > 0 ? "1" : "0";

			if (!animate) {
				thumb.getBoundingClientRect();
				thumb.style.transition = "";
			}
		},
		[],
	);

	const syncThumbToValue = useCallback(
		(targetVal, animate = true) => {
			if (dragRef.current.isDragging) return;
			const activeIdx = Math.max(
				0,
				options.findIndex((opt) => opt.value === targetVal),
			);
			const bounds = getBoundsForIndex(activeIdx);
			if (!bounds) return;

			const d = dragRef.current;
			d.targetLeft = bounds.left;
			d.targetWidth = bounds.width;
			d.renderedLeft = bounds.left;
			d.renderedWidth = bounds.width;
			d.latestPreviewValue = targetVal;

			applyThumbStyles(bounds.left, bounds.width, 1, animate);
		},
		[applyThumbStyles, getBoundsForIndex, options],
	);

	useLayoutEffect(() => {
		syncThumbToValue(value, true);
	}, [syncThumbToValue, value]);

	useEffect(() => {
		const track = trackRef.current;
		if (!track) return;

		const ro = new ResizeObserver(() => {
			if (!dragRef.current.isDragging) {
				syncThumbToValue(value, false);
			}
		});
		ro.observe(track);

		return () => ro.disconnect();
	}, [syncThumbToValue, value]);

	const findClosestIndexByX = useCallback(
		(centerX) => {
			let bestIdx = 0;
			let minDist = Infinity;

			options.forEach((opt, idx) => {
				const el = itemRefs.current[idx];
				if (!el) return;
				const center = el.offsetLeft + el.offsetWidth / 2;
				const dist = Math.abs(centerX - center);
				if (dist < minDist) {
					minDist = dist;
					bestIdx = idx;
				}
			});

			return bestIdx;
		},
		[options],
	);

	const stopDragLoop = useCallback(() => {
		if (dragRef.current.rafId) {
			cancelAnimationFrame(dragRef.current.rafId);
			dragRef.current.rafId = null;
		}
	}, []);

	const startDragLoop = useCallback(() => {
		stopDragLoop();

		const tick = () => {
			const d = dragRef.current;
			if (!d.isDragging) {
				d.rafId = null;
				return;
			}

			d.renderedWidth = lerp(d.renderedWidth, d.targetWidth, 0.24);
			d.renderedLeft = lerp(d.renderedLeft, d.targetLeft, 0.45);

			if (Math.abs(d.targetWidth - d.renderedWidth) < 0.2) {
				d.renderedWidth = d.targetWidth;
			}
			if (Math.abs(d.targetLeft - d.renderedLeft) < 0.2) {
				d.renderedLeft = d.targetLeft;
			}

			applyThumbStyles(d.renderedLeft, d.renderedWidth, 1.02, false);
			d.rafId = requestAnimationFrame(tick);
		};

		dragRef.current.rafId = requestAnimationFrame(tick);
	}, [applyThumbStyles, stopDragLoop]);

	useEffect(() => {
		const handlePointerMove = (e) => {
			const d = dragRef.current;
			if (!d.isPointerDown || options.length === 0) return;

			const deltaX = e.clientX - d.startX;
			if (!d.isDragging && Math.abs(deltaX) > 6) {
				d.isDragging = true;
				setIsDragging(true);
				startDragLoop();
			}

			if (!d.isDragging) return;

			const approxCenter = d.thumbStartLeft + deltaX + d.thumbStartWidth / 2;
			const closestIdx = findClosestIndexByX(approxCenter);
			const closestOpt = options[closestIdx];
			const targetBounds = getBoundsForIndex(closestIdx);
			const firstBounds = getBoundsForIndex(0);
			const lastBounds = getBoundsForIndex(options.length - 1);

			if (!closestOpt || !targetBounds || !firstBounds || !lastBounds)
				return;

			const minLeft = firstBounds.left;
			const maxLeft =
				lastBounds.left + lastBounds.width - targetBounds.width;

			d.targetWidth = targetBounds.width;
			d.targetLeft = Math.max(
				minLeft,
				Math.min(
					d.thumbStartLeft +
						deltaX +
						(d.thumbStartWidth - targetBounds.width) / 2,
					maxLeft,
				),
			);

			if (d.latestPreviewValue !== closestOpt.value) {
				d.latestPreviewValue = closestOpt.value;
				setPreviewValue(closestOpt.value);
				haptic("selection");
			}
		};

		const handlePointerUp = async () => {
			const d = dragRef.current;
			if (!d.isPointerDown) return;
			d.isPointerDown = false;

			if (!d.isDragging) return;
			d.isDragging = false;
			setIsDragging(false);
			stopDragLoop();
			d.suppressNextClick = true;

			const thumbCenter = d.targetLeft + d.targetWidth / 2;
			const snappedIdx = findClosestIndexByX(thumbCenter);
			const snappedOpt = options[snappedIdx] || options[0];

			const snappedBounds = getBoundsForIndex(snappedIdx);
			if (snappedBounds) {
				d.renderedLeft = snappedBounds.left;
				d.renderedWidth = snappedBounds.width;
				d.targetLeft = snappedBounds.left;
				d.targetWidth = snappedBounds.width;
				applyThumbStyles(snappedBounds.left, snappedBounds.width, 1, true);
			}

			if (snappedOpt) {
				setPreviewValue(snappedOpt.value);
				if (snappedOpt.value !== value) {
					await haptic("selection");
					onChange?.(snappedOpt.value);
				}
			}

			setTimeout(() => {
				dragRef.current.suppressNextClick = false;
			}, 0);
		};

		window.addEventListener("pointermove", handlePointerMove);
		window.addEventListener("pointerup", handlePointerUp);
		window.addEventListener("pointercancel", handlePointerUp);

		return () => {
			stopDragLoop();
			window.removeEventListener("pointermove", handlePointerMove);
			window.removeEventListener("pointerup", handlePointerUp);
			window.removeEventListener("pointercancel", handlePointerUp);
		};
	}, [
		findClosestIndexByX,
		getBoundsForIndex,
		onChange,
		options,
		startDragLoop,
		stopDragLoop,
		value,
		applyThumbStyles,
	]);

	const handlePointerDown = (e) => {
		if (
			e.button !== undefined &&
			e.button !== 0 &&
			e.pointerType === "mouse"
		) {
			return;
		}
		const activeIdx = Math.max(
			0,
			options.findIndex((opt) => opt.value === value),
		);
		const bounds = getBoundsForIndex(activeIdx);
		if (!bounds) return;

		const d = dragRef.current;
		d.isPointerDown = true;
		d.isDragging = false;
		d.startX = e.clientX;
		d.thumbStartLeft = bounds.left;
		d.thumbStartWidth = bounds.width;
		d.targetLeft = bounds.left;
		d.targetWidth = bounds.width;
		d.renderedLeft = bounds.left;
		d.renderedWidth = bounds.width;
		d.latestPreviewValue = value;
		setPreviewValue(value);
	};

	const handleItemClick = async (e, nextVal) => {
		if (dragRef.current.suppressNextClick) {
			e.preventDefault();
			e.stopPropagation();
			dragRef.current.suppressNextClick = false;
			return;
		}
		setPreviewValue(nextVal);
		if (nextVal === value) return;
		await haptic("selection");
		onChange?.(nextVal);
	};

	const activeDisplayValue = isDragging ? previewValue : value;

	return (
		<div
			ref={trackRef}
			role="radiogroup"
			aria-label={ariaLabel}
			className={`ios-seg-slider ${isDragging ? "is-dragging" : ""}`}
			onPointerDown={handlePointerDown}
			style={style}
		>
			<span
				ref={thumbRef}
				aria-hidden="true"
				className="ios-seg-slider__thumb"
			/>

			{options.map((opt, idx) => {
				const isSelected = opt.value === activeDisplayValue;
				return (
					<button
						key={opt.value}
						ref={(node) => {
							itemRefs.current[idx] = node;
						}}
						type="button"
						role="radio"
						aria-checked={opt.value === value}
						className={`ios-seg-slider__item tabular ${
							isSelected ? "is-selected" : ""
						}`}
						onClick={(e) => handleItemClick(e, opt.value)}
					>
						{opt.label}
					</button>
				);
			})}
		</div>
	);
}
