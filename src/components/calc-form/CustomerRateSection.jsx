import { useMemo } from "react";
import sortCustomers from "../../utils/sortCustomers";
import CustomSelect from "../CustomSelect";
import CustomDatePicker from "../CustomDatePicker";
import { useI18n } from "../../i18n";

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
	const { t } = useI18n();
	const sortedCustomers = sortCustomers(customers);

	const customerSelectOptions = useMemo(
		() =>
			sortedCustomers.map((c) => ({
				value: String(c.id),
				label: c.name || t("draft.unnamed"),
				sublabel: c.telegram || c.phoneNo || t("form.noContact"),
			})),
		[sortedCustomers, t],
	);

	return (
		<>
			<div className="lg-section-label">{t("form.customerRate")}</div>
			<div className="lg-group">
				<div className="lg-field-row">
					<label className="lg-field-label" htmlFor="formCustomerSelect">
						{t("form.customer")}
					</label>
					<CustomSelect
						id="formCustomerSelect"
						ariaLabel={t("form.selectCustomer")}
						variant="inline"
						value={customerId ?? ""}
						options={customerSelectOptions}
						placeholder={t("form.selectCustomer")}
						emptyText={t("form.noCustomers")}
						onChange={(nextId) => onCustomerChange?.(nextId)}
					/>
				</div>
				{customerMissing && (
					<div className="lg-group-row" role="status">
						<span className="lg-calc-sub">
							{t("form.customerMissing")}
						</span>
					</div>
				)}

				<div className="lg-field-row">
					<label className="lg-field-label" htmlFor="formReadOnlyGameX">
						gameX <span className="lg-field-hint">{t("form.readOnly")}</span>
					</label>
					<input
						type="text"
						id="formReadOnlyGameX"
						className="lg-inline-input tabular"
						readOnly
						value={`${gameX}x`}
					/>
				</div>

				<div className="lg-field-row">
					<label
						className="lg-field-label"
						htmlFor="formReadOnlyCommission"
					>
						{t("form.commission")} <span className="lg-field-hint">{t("form.readOnly")}</span>
					</label>
					<input
						type="text"
						id="formReadOnlyCommission"
						className="lg-inline-input tabular"
						readOnly
						value={`${commission}%`}
					/>
				</div>

				<div className="lg-field-row">
					<label className="lg-field-label" htmlFor="formDateInput">
						{t("form.date")}{" "}
						{isEditing && (
							<span className="lg-field-hint">{t("form.originalDateKept")}</span>
						)}
					</label>
					<CustomDatePicker
						id="formDateInput"
						ariaLabel={t("form.date")}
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
