import { useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import CustomerRow from "./CustomerRow";
import PaginationBar from "../PaginationBar";
import { getPageSlice } from "../../utils/pagination";
import useDebouncedValue from "../../utils/useDebouncedValue";
import sortCustomers from "../../utils/sortCustomers";
import ListLoadingSkeleton from "../ListLoadingSkeleton";
import { useI18n } from "../../i18n";

const CUSTOMER_PAGE_SIZE = 10;

const STICKY_NAME_TH_STYLE = {
	position: "sticky",
	left: 0,
	zIndex: 2,
	backgroundColor: "var(--ios-grouped-card, var(--ios-card, #1c1c1e))",
	boxShadow: "1px 0 0 var(--ios-separator, rgba(255, 255, 255, 0.12))",
};

export default function CustomerListSection({
	customers = [],
	onEditCustomer,
	onDeleteCustomer,
}) {
	const { t } = useI18n();
	const [searchText, setSearchText] = useState("");
	const debouncedSearchText = useDebouncedValue(searchText);
	const isSearchPending =
		searchText.trim() !== debouncedSearchText.trim();
	const [currentPage, setCurrentPage] = useState(1);
	const normalizedSearch = debouncedSearchText.trim().toLowerCase();
	const sortedCustomers = useMemo(() => sortCustomers(customers), [customers]);
	const filteredCustomers = useMemo(() => {
		if (!normalizedSearch) return sortedCustomers;
		return sortedCustomers.filter((customer) =>
			[
				customer.name,
				customer.telegram,
				customer.phoneNo,
				customer.gameX,
				customer.commission,
				customer.commission3d,
				customer.gameX3d,
				customer.roundX3d,
			].some((value) =>
				String(value ?? "")
					.toLowerCase()
					.includes(normalizedSearch),
			),
		);
	}, [normalizedSearch, sortedCustomers]);
	const totalPages = Math.max(
		1,
		Math.ceil(filteredCustomers.length / CUSTOMER_PAGE_SIZE),
	);
	const safePage = Math.min(currentPage, totalPages);
	const paginatedCustomers = useMemo(() => {
		const { startIndex, endIndex } = getPageSlice(
			filteredCustomers.length,
			safePage,
			CUSTOMER_PAGE_SIZE,
		);
		return filteredCustomers.slice(startIndex, endIndex);
	}, [safePage, filteredCustomers]);

	const handleSearchChange = (event) => {
		setSearchText(event.target.value);
		setCurrentPage(1);
	};
	const resetSearch = () => {
		setSearchText("");
		setCurrentPage(1);
	};

	return (
		<>
			<div className="ios-section-label">
				{t("customer.list")}{" "}
				{filteredCustomers.length > 0
					? `(${filteredCustomers.length})`
					: ""}
			</div>
			<label className="customer-list-search">
				<Search size={16} aria-hidden="true" />
				<input
					type="text"
					value={searchText}
					onChange={handleSearchChange}
					placeholder={t("customer.search")}
					aria-label={t("customer.search")}
				/>
				{searchText ? (
					<button
						type="button"
						className="customer-list-search__clear"
						onClick={() => {
							setSearchText("");
							setCurrentPage(1);
						}}
						aria-label={t("customer.clearSearch")}
					>
						<X size={14} />
					</button>
				) : null}
			</label>
			<div className="ios-group">
				{isSearchPending ? (
					<ListLoadingSkeleton label={t("customer.filtering")} />
				) : filteredCustomers.length === 0 ? (
					<div className="ios-group-row">
						<div className="ios-calc-sub" style={{ marginTop: 0 }}>
							{normalizedSearch
								? t("customer.noMatch", {
										query: debouncedSearchText.trim(),
									})
								: t("customer.none")}
							{normalizedSearch ? (
								<button
									type="button"
									className="ios-pill-btn ios-pill-btn--tint ios-filter-reset"
									onClick={resetSearch}
								>
									{t("customer.resetFilter")}
								</button>
							) : null}
						</div>
					</div>
				) : (
					<div
						className="ios-customer-table-wrap"
						style={{
							overflowX: "auto",
							WebkitOverflowScrolling: "touch",
						}}
					>
						<table className="ios-customer-table">
							<thead>
								<tr>
									<th style={STICKY_NAME_TH_STYLE}>{t("customer.name")}</th>
									<th className="is-num">{t("customer.gameX2d")}</th>
									<th className="is-num">{t("customer.commission2d")}</th>
									<th className="is-num">{t("customer.commission3d")}</th>
									<th className="is-num">{t("customer.directX3d")}</th>
									<th className="is-num">{t("customer.roundX3d")}</th>
									<th>{t("customer.telegram")}</th>
									<th>{t("customer.phoneNo")}</th>
									<th className="is-actions">{t("customer.actions")}</th>
								</tr>
							</thead>
							<tbody>
								{paginatedCustomers.map((c) => (
									<CustomerRow
										key={c.id}
										customer={c}
										onEdit={onEditCustomer}
										onDelete={onDeleteCustomer}
									/>
								))}
							</tbody>
						</table>
					</div>
				)}
			</div>
			<PaginationBar
				currentPage={safePage}
				totalPages={totalPages}
				totalItems={filteredCustomers.length}
				pageSize={CUSTOMER_PAGE_SIZE}
				onPageChange={setCurrentPage}
				ariaLabel={t("pagination.customers")}
			/>
		</>
	);
}
