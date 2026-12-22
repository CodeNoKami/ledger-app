import { useMemo, useState } from "react";
import { Check } from "lucide-react";
import { v4 as uuidv4 } from "uuid";
import {
	calculateEntry,
	roundNearest100,
	buildCopyText,
	getTodayISO,
} from "../utils/ledgerCalc";
import { haptic } from "../utils/haptics";
import CustomerRateSection from "../components/calc-form/CustomerRateSection";
import FiguresInputSection from "../components/calc-form/FiguresInputSection";
import ResultPreviewSection from "../components/calc-form/ResultPreviewSection";

function hasNonZeroNumber(val) {
	if (val === null || val === undefined) return false;
	const trimmed = String(val).trim();
	if (trimmed === "") return false;
	const num = Number(trimmed);
	return !Number.isNaN(num) && num !== 0;
}

function hasAnyFigure({ morning, evening, morningWin, eveningWin }) {
	return [morning, evening, morningWin, eveningWin].some(hasNonZeroNumber);
}

function CalcFormInner({
	customers,
	entries = [],
	entries3d = [],
	editingEntry,
	defaultDate,
	onConfirmSave,
	onToast,
	isScrolled,
}) {
	const initialCustomerId = editingEntry?.customerId || customers[0]?.id || "";

	const [customerId, setCustomerId] = useState(initialCustomerId);
	const [dateVal, setDateVal] = useState(
		editingEntry?.originalDate || defaultDate || getTodayISO(),
	);
	const [figures, setFigures] = useState(() => ({
		morning: editingEntry ? String(editingEntry.morning ?? "") : "",
		evening: editingEntry ? String(editingEntry.evening ?? "") : "",
		morningWin: editingEntry ? String(editingEntry.morningWin ?? "") : "",
		eveningWin: editingEntry ? String(editingEntry.eveningWin ?? "") : "",
		advance: editingEntry ? String(editingEntry.advance ?? "") : "",
	}));
	const [submitFeedback, setSubmitFeedback] = useState("");

	const activeCust = useMemo(
		() => customers.find((c) => c.id === customerId) || null,
		[customers, customerId],
	);

	const gameX = activeCust
		? Number(activeCust.gameX) || 0
		: Number(editingEntry?.gameX) || 0;
	const commission = activeCust
		? Number(activeCust.commission) || 0
		: Number(editingEntry?.commission) || 0;

	const advNum = Number(figures.advance) || 0;
	const calc = calculateEntry({
		morning: figures.morning,
		evening: figures.evening,
		morningWin: figures.morningWin,
		eveningWin: figures.eveningWin,
		gameX,
		commission,
		advance: advNum,
	});
	const shownResult = advNum
		? roundNearest100(calc.result, advNum)
		: calc.result;

	const handleFieldChange = (fieldKey, value) => {
		setFigures((prev) => ({ ...prev, [fieldKey]: value }));
		if (fieldKey !== "advance" && submitFeedback) {
			setSubmitFeedback("");
		}
	};

	const handleSubmit = async (e) => {
		e.preventDefault();

		if (!activeCust && !editingEntry) {
			const msg = "There are no customers yet. Please add a customer first.";
			setSubmitFeedback(msg);
			await haptic("warning");
			onToast?.(msg);
			return;
		}

		if (!hasAnyFigure(figures)) {
			const msg = "Cannot complete — Please fill at least one figure.";
			setSubmitFeedback(msg);
			await haptic("warning");
			onToast?.(msg);
			return;
		}

		setSubmitFeedback("");
		const chosenDate = editingEntry
			? editingEntry.originalDate
			: dateVal || defaultDate || getTodayISO();

		const draftItem = {
			id: editingEntry ? editingEntry.id : uuidv4(),
			customerId: activeCust
				? activeCust.id
				: editingEntry?.customerId || "",
			customerName: activeCust
				? activeCust.name
				: editingEntry?.customerName || "Customer",
			telegram: activeCust
				? activeCust.telegram || ""
				: editingEntry?.telegram || "",
			phoneNo: activeCust
				? activeCust.phoneNo || ""
				: editingEntry?.phoneNo || "",
			originalDate: chosenDate,
			morning: Number(figures.morning) || 0,
			evening: Number(figures.evening) || 0,
			morningWin: Number(figures.morningWin) || 0,
			eveningWin: Number(figures.eveningWin) || 0,
			gameX,
			commission,
			advance: advNum,
		};

		await haptic("light");
		const previewText = buildCopyText(draftItem, calculateEntry(draftItem));
		onConfirmSave({
			editingEntry,
			draftItem,
			previewText,
		});
	};

	return (
		<>
			<h1 className={`ios-large-title ios-navigation-title--large ${isScrolled ? "is-scrolled" : ""}`}>
				{editingEntry ? "Edit Calculation" : "New Calculation"}
			</h1>

			<form onSubmit={handleSubmit}>
				<CustomerRateSection
					customers={customers}
					entries={entries}
					entries3d={entries3d}
					customerId={customerId}
					onCustomerChange={(nextId) => {
						setCustomerId(nextId);
						if (submitFeedback) setSubmitFeedback("");
					}}
					gameX={gameX}
					commission={commission}
					dateVal={dateVal}
					onDateChange={setDateVal}
					isEditing={Boolean(editingEntry)}
				/>

				<FiguresInputSection
					values={figures}
					onFieldChange={handleFieldChange}
				/>

				<ResultPreviewSection
					step2={calc.step2}
					step1={calc.step1}
					shownResult={shownResult}
					submitFeedback={submitFeedback}
				/>

				<button type="submit" className="ios-primary-cta">
					<Check size={18} strokeWidth={2.4} />
					<span>Done</span>
				</button>
			</form>
		</>
	);
}

export default function CalcFormView({
	customers,
	entries = [],
	entries3d = [],
	editingEntry,
	defaultDate,
	onConfirmSave,
	onToast,
	isScrolled,
}) {
	const formKey = editingEntry ? `edit-${editingEntry.id}` : "create-new";

	return (
		<CalcFormInner
			key={formKey}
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
