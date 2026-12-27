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
import { useI18n } from "../i18n";

export default function PaginationBar({
	currentPage = 1,
	totalPages = 1,
	totalItems = 0,
	pageSize = 10,
	onPageChange,
	ariaLabel = "Pagination",
}) {
	const { t } = useI18n();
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
		const label = t(isFirst ? "pagination.first" : "pagination.last");
		const targetPage = isFirst ? 1 : totalPages;

		return (
			<button
				key={direction}
				type="button"
				className={`lg-pill-btn lg-pagination-button lg-pagination-edge ${
					tier === "tablet" ? "is-icon-only" : ""
				}`}
				disabled={disabled}
				onClick={() => changePage(targetPage)}
				aria-label={t(isFirst ? "pagination.firstPage" : "pagination.lastPage")}
				title={t(isFirst ? "pagination.firstPage" : "pagination.lastPage")}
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
			className={`lg-group lg-pagination lg-pagination--${tier}`}
		>
			<div className="lg-group-row lg-pagination-row">
				<div className="lg-pagination-controls">
					{tier !== "mobile" ? renderPageControl("first") : null}
					<button
						type="button"
						className="lg-pill-btn lg-pagination-button lg-pagination-step"
						disabled={safePage <= 1}
						onClick={() => changePage(safePage - 1)}
						aria-label={t("pagination.previousPage")}
					>
						<ChevronLeft size={15} />
						{tier === "mobile" ? null : <span>{t("pagination.previous")}</span>}
					</button>

					<div
						className="lg-pagination-pages"
						role="group"
						aria-label={t("pagination.pageNumbers")}
					>
						{pageRange.map((item, index) =>
							item === "..." ? (
								<span
									key={`ellipsis-${index}`}
									className="lg-pagination-ellipsis"
									aria-hidden="true"
								>
									…
								</span>
							) : (
								<button
									key={item}
									type="button"
									className={`lg-pill-btn lg-pagination-page ${
										item === safePage ? "is-active" : ""
									} ${item === safePage && tier === "mobile" ? "is-editable" : ""}`}
									aria-current={item === safePage ? "page" : undefined}
									aria-label={
										item === safePage && tier === "mobile"
											? t("pagination.jumpCurrent", {
													page: item,
													total: totalPages,
												})
											: t("pagination.page", { page: item })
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
											className="lg-pagination-page-edit-cue"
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
						className="lg-pill-btn lg-pagination-button lg-pagination-step"
						disabled={safePage >= totalPages}
						onClick={() => changePage(safePage + 1)}
						aria-label={t("pagination.nextPage")}
					>
						{tier === "mobile" ? null : <span>{t("pagination.next")}</span>}
						<ChevronRight size={15} />
					</button>
					{tier !== "mobile" ? renderPageControl("last") : null}
				</div>

				<div className="lg-calc-sub tabular-nums lg-pagination-summary">
					<span>
						{t("pagination.range", {
							start: startItem,
							end: endItem,
							total: totalItems.toLocaleString(),
						})}
					</span>
				</div>

				{tier === "laptop" || tier === "pc" ? (
					<form
						className="lg-pagination-jump"
						onSubmit={submitPage}
						noValidate
					>
						<label htmlFor={`pagination-page-${ariaLabel.replace(/\s+/g, "-")}`}>
							{t("pagination.pageLabel")}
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
							aria-label={t("pagination.goToRange", { total: totalPages })}
						/>
						<button type="submit" className="lg-pill-btn lg-pagination-button">
							{t("pagination.go")}
						</button>
					</form>
				) : null}
			</div>
			{tier === "mobile" && isPageEditorOpen ? (
				<div
					className="lg-pagination-sheet-backdrop"
					onClick={(event) => {
						if (event.target === event.currentTarget) {
							setIsPageEditorOpen(false);
						}
					}}
				>
					<form
						className="lg-pagination-sheet"
						role="dialog"
						aria-modal="true"
						aria-label={t("pagination.goTo")}
						onSubmit={submitPage}
						noValidate
						onKeyDown={(event) => {
							if (event.key === "Escape") setIsPageEditorOpen(false);
						}}
					>
						<label htmlFor={`pagination-mobile-page-${ariaLabel.replace(/\s+/g, "-")}`}>
							{t("pagination.pageNumberRange", { total: totalPages })}
						</label>
						<div className="lg-pagination-sheet__actions">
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
								aria-label={t("pagination.pageNumber", { total: totalPages })}
							/>
							<button type="submit" className="lg-pill-btn lg-pill-btn--tint">
								{t("pagination.go")}
							</button>
						</div>
					</form>
				</div>
			) : null}
		</nav>
	);
}
