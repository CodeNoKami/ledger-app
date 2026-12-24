import { useEffect, useRef } from "react";

const overlays = [];

export function registerOverlay(onClose) {
	const entry = { token: Symbol("overlay"), onClose };
	overlays.push(entry);
	return () => {
		const index = overlays.findIndex((overlay) => overlay.token === entry.token);
		if (index >= 0) overlays.splice(index, 1);
	};
}

export function closeTopOverlay() {
	const topOverlay = overlays[overlays.length - 1];
	if (!topOverlay) return false;
	topOverlay.onClose();
	return true;
}

export function useOverlayStack(isOpen, onClose) {
	const closeRef = useRef(onClose);
	useEffect(() => {
		closeRef.current = onClose;
	}, [onClose]);

	useEffect(() => {
		if (!isOpen) return undefined;
		return registerOverlay(() => closeRef.current?.());
	}, [isOpen]);
}
