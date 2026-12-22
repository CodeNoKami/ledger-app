import CustomerFormSection from "../components/customers/CustomerFormSection";
import CustomerListSection from "../components/customers/CustomerListSection";

export default function CustomersView({
	customers = [],
	editingCustomerId,
	onSetEditingId,
	onSaveCustomer,
	onDeleteCustomer,
	onToast,
	isScrolled,
}) {
	const editingCust = editingCustomerId
		? customers.find((c) => c.id === editingCustomerId) || null
		: null;

	return (
		<>
			<h1 className={`ios-large-title ios-navigation-title--large ${isScrolled ? "is-scrolled" : ""}`}>
				Customers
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
