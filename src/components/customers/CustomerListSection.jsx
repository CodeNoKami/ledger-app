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
					sortedCustomers.map((c) => (
						<CustomerRow
							key={c.id}
							customer={c}
							onEdit={onEditCustomer}
							onDelete={onDeleteCustomer}
						/>
					))
				)}
			</div>
		</>
	);
}
