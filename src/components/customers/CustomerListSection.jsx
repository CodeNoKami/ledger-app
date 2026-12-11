import CustomerRow from "./CustomerRow";

export default function CustomerListSection({
	customers = [],
	onEditCustomer,
	onDeleteCustomer,
}) {
	return (
		<>
			<div className="ios-section-label">
				Customer List {customers.length > 0 ? `(${customers.length})` : ""}
			</div>
			<div className="ios-group">
				{customers.length === 0 ? (
					<div className="ios-group-row">
						<span className="ios-calc-sub" style={{ marginTop: 0 }}>
							No customers yet.
						</span>
					</div>
				) : (
					customers.map((c) => (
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
