import { useMemo } from 'react';
import sortCustomers from "../../utils/sortCustomers";
import CustomSelect from "../CustomSelect";
import CustomDatePicker from "../CustomDatePicker";

export default function Customer3dRateSection({
  customers = [],
  entries = [],
  entries3d = [],
  customerId,
  onCustomerChange,
  commission3d = 0,
  gameX3d = 0,
  roundX3d = 0,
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
      <div className="ios-section-label">3D Customer &amp; Rates</div>
      <div className="ios-group">
        <div className="ios-field-row">
          <label className="ios-field-label" htmlFor="form3dCustomerSelect">
            Customer
          </label>
          <CustomSelect
            id="form3dCustomerSelect"
            ariaLabel="Select 3D Customer"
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
          <label className="ios-field-label" htmlFor="form3dReadOnlyCommission">
            3D Commission % <span className="ios-field-hint">Read only</span>
          </label>
          <input
            type="text"
            id="form3dReadOnlyCommission"
            className="ios-inline-input tabular"
            readOnly
            value={`${commission3d}%`}
          />
        </div>

        <div className="ios-field-row">
          <label className="ios-field-label" htmlFor="form3dReadOnlyGameX">
            DirectX (ဒဲ့) <span className="ios-field-hint">Read only</span>
          </label>
          <input
            type="text"
            id="form3dReadOnlyGameX"
            className="ios-inline-input tabular"
            readOnly
            value={`${gameX3d}x`}
          />
        </div>

        <div className="ios-field-row">
          <label className="ios-field-label" htmlFor="form3dReadOnlyRoundX">
            RoundX (တွဒ်) <span className="ios-field-hint">Read only</span>
          </label>
          <input
            type="text"
            id="form3dReadOnlyRoundX"
            className="ios-inline-input tabular"
            readOnly
            value={`${roundX3d}x`}
          />
        </div>

        <div className="ios-field-row">
          <label className="ios-field-label" htmlFor="form3dDateInput">
            Date{" "}
            {isEditing && (
              <span className="ios-field-hint">Original date kept</span>
            )}
          </label>
          <CustomDatePicker
            id="form3dDateInput"
            ariaLabel="3D Calculation Date"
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
