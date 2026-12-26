import CustomerFormSection from "../components/customers/CustomerFormSection";
import CustomerListSection from "../components/customers/CustomerListSection";
import { useI18n } from "../i18n";

export default function CustomersView({
	customers = [],
	editingCustomerId,
	onSetEditingId,
	onSaveCustomer,
	onDeleteCustomer,
	onToast,
	isScrolled,
}) {
	const { t } = useI18n();
	const editingCust = editingCustomerId
		? customers.find((c) => c.id === editingCustomerId) || null
		: null;

	return (
		<>
			<h1 className={`ios-large-title ios-navigation-title--large ${isScrolled ? "is-scrolled" : ""}`}>
				{t("page.customers")}
			</h1>

			<CustomerFormSection
				key={editingCust ? editingCust.id : "new-customer"}
				editingCust={editingCust}
				onSetEditingId={onSetEditingId}
				onSaveCustomer={onSaveCustomer}
				onToast={onToast}
			/>

			<CustomerListSection
				customers={customers}
				onEditCustomer={onSetEditingId}
				onDeleteCustomer={onDeleteCustomer}
			/>
		</>
	);
}
