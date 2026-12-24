import { useSyncExternalStore } from "react";

const TIER_QUERIES = [
	["pc", "(min-width: 1280px)"],
	["laptop", "(min-width: 1024px)"],
	["tablet", "(min-width: 640px)"],
];

export function getPaginationRange(currentPage, totalPages, siblingCount = 1) {
	const total = Math.max(0, Math.floor(Number(totalPages) || 0));
	if (total === 0) return [];

	const page = Math.min(
		total,
		Math.max(1, Math.floor(Number(currentPage) || 1)),
	);
	const siblings = Math.max(0, Math.floor(Number(siblingCount) || 0));
	const totalPageNumbers = siblings === 0 ? 3 : siblings * 2 + 5;

	if (total <= totalPageNumbers) {
		return Array.from({ length: total }, (_, index) => index + 1);
	}

	const firstSibling = Math.max(page - siblings, 1);
	const lastSibling = Math.min(page + siblings, total);

	if (firstSibling <= 2) {
		const end = Math.min(3 + siblings * 2, total);
		return [...Array.from({ length: end }, (_, index) => index + 1), "...", total];
	}

	if (lastSibling >= total - 1) {
		const start = Math.max(total - (2 + siblings * 2), 1);
		return [1, "...", ...Array.from(
			{ length: total - start + 1 },
			(_, index) => start + index,
		)];
	}

	return [
		1,
		"...",
		...Array.from(
			{ length: lastSibling - firstSibling + 1 },
			(_, index) => firstSibling + index,
		),
		"...",
		total,
	];
}

export function getPageSlice(totalItems, page, pageSize) {
	const total = Math.max(0, Math.floor(Number(totalItems) || 0));
	const size = Math.max(1, Math.floor(Number(pageSize) || 1));
	const totalPages = Math.max(1, Math.ceil(total / size));
	const safePage = Math.min(
		totalPages,
		Math.max(1, Math.floor(Number(page) || 1)),
	);
	const startIndex = Math.min((safePage - 1) * size, total);

	return {
		startIndex,
		endIndex: Math.min(startIndex + size, total),
	};
}

function getPaginationTier() {
	if (typeof window === "undefined") return "mobile";
	return (
		TIER_QUERIES.find(([, query]) => window.matchMedia(query).matches)?.[0] ??
		"mobile"
	);
}

function subscribeToTierChange(onChange) {
	if (typeof window === "undefined") return () => {};
	const mediaQueries = TIER_QUERIES.map(([, query]) => window.matchMedia(query));
	mediaQueries.forEach((mediaQuery) =>
		mediaQuery.addEventListener("change", onChange),
	);
	return () =>
		mediaQueries.forEach((mediaQuery) =>
			mediaQuery.removeEventListener("change", onChange),
		);
}

export function usePaginationTier() {
	return useSyncExternalStore(
		subscribeToTierChange,
		getPaginationTier,
		() => "mobile",
	);
}

export function scrollToPaginationTop() {
	if (typeof window === "undefined") return;
	const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches
		? "auto"
		: "smooth";
	window.scrollTo({ top: 0, behavior });
}
