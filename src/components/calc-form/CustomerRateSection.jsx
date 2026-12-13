import sortCustomers from "../../utils/sortCustomers";

export default function CustomerRateSection({
	customers = [],
	customerId,
	onCustomerChange,
	gameX,
	commission,
	dateVal,
	onDateChange,
	isEditing,
}) {
	const sortedCustomers = sortCustomers(customers);

	return (
		<>
			<div className="ios-section-label">Customer &amp; Rate</div>
			<div className="ios-group">
				<div className="ios-field-row">
					<label className="ios-field-label" htmlFor="formCustomerSelect">
						Customer
					</label>
					<select
						id="formCustomerSelect"
						className="ios-inline-select"
						value={customerId}
						onChange={(e) => onCustomerChange?.(e.target.value)}
					>
						{customers.length === 0 ? (
							<option value="">No customers</option>
						) : (
							sortedCustomers.map((c) => (
								<option key={c.id} value={c.id}>
									{c.name} ({c.telegram || c.phoneNo || "No contact"})
								</option>
							))
						)}
					</select>
				</div>

				<div className="ios-field-row">
					<label className="ios-field-label" htmlFor="formReadOnlyGameX">
						gameX <span className="ios-field-hint">Read only</span>
					</label>
					<input
						type="text"
						id="formReadOnlyGameX"
						className="ios-inline-input tabular"
						readOnly
						value={`${gameX}x`}
					/>
				</div>

				<div className="ios-field-row">
					<label
						className="ios-field-label"
						htmlFor="formReadOnlyCommission"
					>
						Commission % <span className="ios-field-hint">Read only</span>
					</label>
					<input
						type="text"
						id="formReadOnlyCommission"
						className="ios-inline-input tabular"
						readOnly
						value={`${commission}%`}
					/>
				</div>

				<div className="ios-field-row">
					<label className="ios-field-label" htmlFor="formDateInput">
						Date{" "}
						{isEditing && (
							<span className="ios-field-hint">Original date kept</span>
						)}
					</label>
					<input
						type="date"
						id="formDateInput"
						className="ios-date-control tabular"
						value={dateVal}
						disabled={Boolean(isEditing)}
						onChange={(e) => onDateChange?.(e.target.value)}
					/>
				</div>
			</div>
		</>
	);
}
