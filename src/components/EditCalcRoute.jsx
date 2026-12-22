import { useParams } from "react-router-dom";
import CalcFormView from "../views/CalcFormView";

export default function EditCalcRoute({
	customers,
	entries,
	entries3d = [],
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
			entries={entries}
			entries3d={entries3d}
			editingEntry={editingEntry}
			defaultDate={defaultDate}
			onConfirmSave={onConfirmSave}
			onToast={onToast}
			isScrolled={isScrolled}
		/>
	);
}
