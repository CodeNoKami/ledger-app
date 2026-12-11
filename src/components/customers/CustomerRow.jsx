import { memo } from "react";

function CustomerRow({ customer, onEdit, onDelete }) {
	if (!customer) return null;

	return (
		<div className="ios-customer-row">
			<div>
				<div className="ios-customer-title">{customer.name}</div>
				<div className="ios-customer-meta tabular">
					{customer.telegram || customer.phoneNo || "No contact"} · gameX{" "}
					{customer.gameX}x · Comm {customer.commission}%
				</div>
			</div>
			<div style={{ display: "flex", gap: "0.25rem" }}>
				<button
					type="button"
					className="ios-pill-btn ios-pill-btn--tint"
					onClick={() => onEdit?.(customer.id)}
				>
					Edit
				</button>
				<button
					type="button"
					className="ios-pill-btn ios-pill-btn--danger"
					onClick={() => onDelete?.(customer.id)}
				>
					Delete
				</button>
			</div>
		</div>
	);
}

export default memo(CustomerRow);
