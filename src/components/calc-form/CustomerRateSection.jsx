import { useMemo } from "react";
import sortCustomers from "../../utils/sortCustomers";
import CustomSelect from "../CustomSelect";
import CustomDatePicker from "../CustomDatePicker";

export default function CustomerRateSection({
	customers = [],
	customerId,
	onCustomerChange,
	gameX,
	commission,
	show3d = false,
	commission3d = 0,
	gameX3d = 0,
	roundX3d = 0,
	dateVal,
	onDateChange,
	isEditing,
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

				{show3d && (
					<>
						<div className="ios-field-row">
							<label
								className="ios-field-label"
								htmlFor="formReadOnlyCommission3d"
							>
								3D Commission %{" "}
								<span className="ios-field-hint">Read only</span>
							</label>
							<input
								type="text"
								id="formReadOnlyCommission3d"
								className="ios-inline-input tabular"
								readOnly
								value={`${commission3d}%`}
							/>
						</div>

						<div className="ios-field-row">
							<label
								className="ios-field-label"
								htmlFor="formReadOnly3dRates"
							>
								3D Rates (ဒဲ့X / တွဒ်X){" "}
								<span className="ios-field-hint">Read only</span>
							</label>
							<input
								type="text"
								id="formReadOnly3dRates"
								className="ios-inline-input tabular"
								readOnly
								value={`${gameX3d}x / ${roundX3d}x`}
							/>
						</div>
					</>
				)}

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
						disabled={Boolean(isEditing)}
						compact
						onChange={(e) => onDateChange?.(e.target.value)}
					/>
				</div>
			</div>
		</>
	);
}
