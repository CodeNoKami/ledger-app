import { useMemo } from 'react';
import sortCustomers from "../../utils/sortCustomers";
import CustomSelect from "../CustomSelect";
import CustomDatePicker from "../CustomDatePicker";
import { useI18n } from "../../i18n";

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
      <div className="ios-section-label">{t("form.customerRate3d")}</div>
      <div className="ios-group">
        <div className="ios-field-row">
          <label className="ios-field-label" htmlFor="form3dCustomerSelect">
            {t("form.customer")}
          </label>
          <CustomSelect
            id="form3dCustomerSelect"
            ariaLabel={t("form.selectCustomer3d")}
            variant="inline"
            value={customerId ?? ""}
            options={customerSelectOptions}
            placeholder={t("form.selectCustomer")}
            emptyText={t("form.noCustomers")}
            onChange={(nextId) => onCustomerChange?.(nextId)}
          />
        </div>
        {customerMissing && (
          <div className="ios-group-row" role="status">
            <span className="ios-calc-sub">
              {t("form.customerMissing")}
            </span>
          </div>
        )}

        <div className="ios-field-row">
          <label className="ios-field-label" htmlFor="form3dReadOnlyCommission">
            {t("form.commission")} <span className="ios-field-hint">{t("form.readOnly")}</span>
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
            DirectX (ဒဲ့) <span className="ios-field-hint">{t("form.readOnly")}</span>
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
            RoundX (တွဒ်) <span className="ios-field-hint">{t("form.readOnly")}</span>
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
            {t("form.date")}{" "}
            {isEditing && (
              <span className="ios-field-hint">{t("form.originalDateKept")}</span>
            )}
          </label>
          <CustomDatePicker
            id="form3dDateInput"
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
