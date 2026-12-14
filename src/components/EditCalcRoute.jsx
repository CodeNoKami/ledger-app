import { useParams } from "react-router-dom";
import CalcFormView from "../views/CalcFormView";

export default function EditCalcRoute({
	customers,
	entries,
	defaultDate,
	onConfirmSave,
	onToast,
	isScrolled,
}) {
	const { id } = useParams();
	const editingEntry = entries.find((item) => item.id === id) || null;

	return (
		<CalcFormView
			customers={customers}
			editingEntry={editingEntry}
			defaultDate={defaultDate}
			onConfirmSave={onConfirmSave}
			onToast={onToast}
			isScrolled={isScrolled}
		/>
	);
}
