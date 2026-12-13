import CustomerRow from "./CustomerRow";
import sortCustomers from "../../utils/sortCustomers";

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
					<div className="ios-customer-table-wrap">
						<table className="ios-customer-table">
							<thead>
								<tr>
									<th>Name</th>
									<th className="is-num">Game X</th>
									<th className="is-num">Comm</th>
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
