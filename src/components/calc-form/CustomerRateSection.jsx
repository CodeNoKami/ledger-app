import { useMemo } from "react";
import sortCustomers from "../../utils/sortCustomers";
import CustomSelect from "../CustomSelect";
import CustomDatePicker from "../CustomDatePicker";

export default function CustomerRateSection({
	customers = [],
	entries = [],
	entries3d = [],
	customerId,
	onCustomerChange,
	gameX,
	commission,
	dateVal,
	onDateChange,
	isEditing,
	customerMissing = false,
}) {
	const sortedCustomers = sortCustomers(customers);

	const customerSelectOptions = useMemo(
		() =>
			sortedCustomers.map((c) => ({
				value: String(c.id),
				label: c.name || "Unnamed",
				sublabel: c.telegram || c.phoneNo || "No contact",
			})),
		[sortedCustomers],
	);

	return (
		<>
			<div className="ios-section-label">Customer &amp; Rate</div>
			<div className="ios-group">
				<div className="ios-field-row">
					<label className="ios-field-label" htmlFor="formCustomerSelect">
						Customer
					</label>
					<CustomSelect
						id="formCustomerSelect"
						ariaLabel="Select Customer"
						variant="inline"
						value={customerId ?? ""}
						options={customerSelectOptions}
						placeholder="Select customer"
						emptyText="No customers"
						onChange={(nextId) => onCustomerChange?.(nextId)}
					/>
				</div>
				{customerMissing && (
					<div className="ios-group-row" role="status">
						<span className="ios-calc-sub">
							Customer not found. Select a valid customer before completing.
						</span>
					</div>
				)}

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
					<CustomDatePicker
						id="formDateInput"
						ariaLabel="Calculation Date"
						value={dateVal}
						entries={entries}
						entries3d={entries3d}
						disabled={Boolean(isEditing)}
						compact
						onChange={(e) => onDateChange?.(e.target.value)}
					/>
				</div>
			</div>
		</>
	);
}
