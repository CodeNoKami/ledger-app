import CustomerRow from "./CustomerRow";
import sortCustomers from "../../utils/sortCustomers";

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
	const sortedCustomers = sortCustomers(customers);

	return (
		<>
			<div className="ios-section-label">
				Customer List{" "}
				{sortedCustomers.length > 0 ? `(${sortedCustomers.length})` : ""}
			</div>
			<div className="ios-group">
				{sortedCustomers.length === 0 ? (
					<div className="ios-group-row">
						<span className="ios-calc-sub" style={{ marginTop: 0 }}>
							No customers yet.
						</span>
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
									<th style={STICKY_NAME_TH_STYLE}>Name</th>
									<th className="is-num">2D GameX</th>
									<th className="is-num">2D Comm</th>
									<th className="is-num">3D Comm</th>
									<th className="is-num">3D DirectX</th>
									<th className="is-num">3D RoundX</th>
									<th>Telegram</th>
									<th>Phone No</th>
									<th className="is-actions">Actions</th>
								</tr>
							</thead>
							<tbody>
								{sortedCustomers.map((c) => (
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
		</>
	);
}
