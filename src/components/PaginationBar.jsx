import { ChevronLeft, ChevronRight } from "lucide-react";

export default function PaginationBar({
	currentPage = 1,
	totalPages = 1,
	totalItems = 0,
	pageSize = 10,
	onPageChange,
	ariaLabel = "Pagination",
}) {
	if (totalPages <= 1 || totalItems <= 0) return null;

	const safePage = Math.min(Math.max(1, Number(currentPage) || 1), totalPages);
	const startItem = (safePage - 1) * pageSize + 1;
	const endItem = Math.min(safePage * pageSize, totalItems);

	return (
		<nav aria-label={ariaLabel} className="ios-group">
			<div className="ios-group-row">
				<button
					type="button"
					className="ios-pill-btn"
					disabled={safePage <= 1}
					onClick={() => onPageChange?.(safePage - 1)}
					aria-label="Previous page"
				>
					<ChevronLeft size={15} />
					<span>Prev</span>
				</button>

				<div
					className="ios-calc-sub tabular"
					style={{
						marginTop: 0,
						textAlign: "center",
					}}
				>
					Page <strong>{safePage}</strong> / {totalPages}{" "}
					<span className="ios-calc-meta-separator"> </span>
					{startItem}–{endItem} of {totalItems}
				</div>

				<button
					type="button"
					className="ios-pill-btn"
					disabled={safePage >= totalPages}
					onClick={() => onPageChange?.(safePage + 1)}
					aria-label="Next page"
				>
					<span>Next</span>
					<ChevronRight size={15} />
				</button>
			</div>
		</nav>
	);
}
