import { useState } from "react";
import {
	ChevronsLeft,
	ChevronsRight,
	ChevronLeft,
	ChevronRight,
	Pencil,
} from "lucide-react";
import { haptic } from "../utils/haptics";
import {
	getPaginationRange,
	scrollToPaginationTop,
	usePaginationTier,
} from "../utils/pagination";
import { useOverlayStack } from "../utils/overlayStack";

export default function PaginationBar({
	currentPage = 1,
	totalPages = 1,
	totalItems = 0,
	pageSize = 10,
	onPageChange,
	ariaLabel = "Pagination",
}) {
	const safePage = Math.min(Math.max(1, Number(currentPage) || 1), totalPages);
	const startItem = (safePage - 1) * pageSize + 1;
	const endItem = Math.min(safePage * pageSize, totalItems);
	const tier = usePaginationTier();
	const siblingCount = tier === "pc" ? 2 : tier === "mobile" ? 0 : 1;
	const pageRange = getPaginationRange(safePage, totalPages, siblingCount);
	const [isPageEditorOpen, setIsPageEditorOpen] = useState(false);
	const [pageInput, setPageInput] = useState({
		page: safePage,
		value: String(safePage),
	});
	const inputPage =
		pageInput.page === safePage ? pageInput.value : String(safePage);
	useOverlayStack(
		tier === "mobile" && isPageEditorOpen,
		() => setIsPageEditorOpen(false),
	);

	const changePage = async (page) => {
		if (page === safePage) return;
		await haptic("light");
		await onPageChange?.(page);
		scrollToPaginationTop();
	};

	const submitPage = async (event) => {
		event.preventDefault();
		const requestedPage = Math.floor(Number(inputPage) || 1);
		const nextPage = Math.min(Math.max(1, requestedPage), totalPages);
		await changePage(nextPage);
		setPageInput({ page: nextPage, value: String(nextPage) });
		setIsPageEditorOpen(false);
	};

	const renderPageControl = (direction) => {
		const isFirst = direction === "first";
		const disabled = isFirst ? safePage <= 1 : safePage >= totalPages;
		const Icon = isFirst ? ChevronsLeft : ChevronsRight;
		const label = isFirst ? "First" : "Last";
		const targetPage = isFirst ? 1 : totalPages;

		return (
			<button
				key={direction}
				type="button"
				className={`ios-pill-btn ios-pagination-button ios-pagination-edge ${
					tier === "tablet" ? "is-icon-only" : ""
				}`}
				disabled={disabled}
				onClick={() => changePage(targetPage)}
				aria-label={`${label} page`}
				title={`${label} page`}
			>
				{isFirst ? <Icon size={16} /> : null}
				<span>{label}</span>
				{!isFirst ? <Icon size={16} /> : null}
			</button>
		);
	};

	if (totalPages <= 1 || totalItems <= 0) return null;

	return (
		<nav
			aria-label={ariaLabel}
			className={`ios-group ios-pagination ios-pagination--${tier}`}
		>
			<div className="ios-group-row ios-pagination-row">
				<div className="ios-pagination-controls">
					{tier !== "mobile" ? renderPageControl("first") : null}
					<button
						type="button"
						className="ios-pill-btn ios-pagination-button ios-pagination-step"
						disabled={safePage <= 1}
						onClick={() => changePage(safePage - 1)}
						aria-label="Previous page"
					>
						<ChevronLeft size={15} />
						{tier === "mobile" ? null : <span>Prev</span>}
					</button>

					<div
						className="ios-pagination-pages"
						role="group"
						aria-label="Page numbers"
					>
						{pageRange.map((item, index) =>
							item === "..." ? (
								<span
									key={`ellipsis-${index}`}
									className="ios-pagination-ellipsis"
									aria-hidden="true"
								>
									…
								</span>
							) : (
								<button
									key={item}
									type="button"
									className={`ios-pill-btn ios-pagination-page ${
										item === safePage ? "is-active" : ""
									} ${item === safePage && tier === "mobile" ? "is-editable" : ""}`}
									aria-current={item === safePage ? "page" : undefined}
									aria-label={
										item === safePage && tier === "mobile"
											? `Jump to page, current page ${item} of ${totalPages}`
											: `Page ${item}`
									}
									onClick={() => {
										if (item === safePage && tier === "mobile") {
											setPageInput({
												page: safePage,
												value: String(safePage),
											});
											setIsPageEditorOpen(true);
										} else {
											changePage(item);
										}
									}}
								>
									{item}
									{item === safePage && tier === "mobile" ? (
										<Pencil
											className="ios-pagination-page-edit-cue"
											size={10}
											aria-hidden="true"
										/>
									) : null}
								</button>
							),
						)}
					</div>

					<button
						type="button"
						className="ios-pill-btn ios-pagination-button ios-pagination-step"
						disabled={safePage >= totalPages}
						onClick={() => changePage(safePage + 1)}
						aria-label="Next page"
					>
						{tier === "mobile" ? null : <span>Next</span>}
						<ChevronRight size={15} />
					</button>
					{tier !== "mobile" ? renderPageControl("last") : null}
				</div>

				<div className="ios-calc-sub tabular-nums ios-pagination-summary">
					<span>{startItem}–{endItem} of {totalItems.toLocaleString()}</span>
				</div>

				{tier === "laptop" || tier === "pc" ? (
					<form
						className="ios-pagination-jump"
						onSubmit={submitPage}
						noValidate
					>
						<label htmlFor={`pagination-page-${ariaLabel.replace(/\s+/g, "-")}`}>
							Page
						</label>
						<input
							id={`pagination-page-${ariaLabel.replace(/\s+/g, "-")}`}
							type="number"
							min="1"
							max={totalPages}
							value={inputPage}
							onChange={(event) =>
								setPageInput({ page: safePage, value: event.target.value })
							}
							aria-label={`Go to page, 1 to ${totalPages}`}
						/>
						<button type="submit" className="ios-pill-btn ios-pagination-button">
							Go
						</button>
					</form>
				) : null}
			</div>
			{tier === "mobile" && isPageEditorOpen ? (
				<div
					className="ios-pagination-sheet-backdrop"
					onClick={(event) => {
						if (event.target === event.currentTarget) {
							setIsPageEditorOpen(false);
						}
					}}
				>
					<form
						className="ios-pagination-sheet"
						role="dialog"
						aria-modal="true"
						aria-label="Go to page"
						onSubmit={submitPage}
						noValidate
						onKeyDown={(event) => {
							if (event.key === "Escape") setIsPageEditorOpen(false);
						}}
					>
						<label htmlFor={`pagination-mobile-page-${ariaLabel.replace(/\s+/g, "-")}`}>
							Page 1–{totalPages}
						</label>
						<div className="ios-pagination-sheet__actions">
							<input
								id={`pagination-mobile-page-${ariaLabel.replace(/\s+/g, "-")}`}
								type="number"
								min="1"
								max={totalPages}
								value={inputPage}
								onChange={(event) =>
									setPageInput({ page: safePage, value: event.target.value })
								}
								autoFocus
								aria-label={`Page number, 1 to ${totalPages}`}
							/>
							<button type="submit" className="ios-pill-btn ios-pill-btn--tint">
								Go
							</button>
						</div>
					</form>
				</div>
			) : null}
		</nav>
	);
}
