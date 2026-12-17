import { useMemo, useState } from "react";
import { Check } from "lucide-react";
import { v4 as uuidv4 } from "uuid";
import {
	calculateEntry,
	calculate3dEntry,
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

function hasAnyFigure({
	morning,
	evening,
	morningWin,
	eveningWin,
	sale3d,
	directWin3d,
	roundWin3d,
}) {
	const values = [
		morning,
		evening,
		morningWin,
		eveningWin,
		sale3d,
		directWin3d,
		roundWin3d,
	];
	return values.some(hasNonZeroNumber);
}

function CalcFormInner({
	customers,
	editingEntry,
	defaultDate,
	onConfirmSave,
	onToast,
	isScrolled,
}) {
	const initialCustomerId = editingEntry?.customerId || customers[0]?.id || "";
	const initialShow3d = Boolean(
		editingEntry &&
			(editingEntry.has3d ||
				hasNonZeroNumber(editingEntry.sale3d) ||
				hasNonZeroNumber(editingEntry.directWin3d) ||
				hasNonZeroNumber(editingEntry.roundWin3d)),
	);

	const [customerId, setCustomerId] = useState(initialCustomerId);
	const [dateVal, setDateVal] = useState(
		editingEntry?.originalDate || defaultDate || getTodayISO(),
	);
	const [show3d, setShow3d] = useState(initialShow3d);
	const [figures, setFigures] = useState(() => ({
		morning: editingEntry ? String(editingEntry.morning ?? "") : "",
		evening: editingEntry ? String(editingEntry.evening ?? "") : "",
		morningWin: editingEntry ? String(editingEntry.morningWin ?? "") : "",
		eveningWin: editingEntry ? String(editingEntry.eveningWin ?? "") : "",
		advance: editingEntry ? String(editingEntry.advance ?? "") : "",
		sale3d: editingEntry ? String(editingEntry.sale3d ?? "") : "",
		directWin3d: editingEntry ? String(editingEntry.directWin3d ?? "") : "",
		roundWin3d: editingEntry ? String(editingEntry.roundWin3d ?? "") : "",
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
	const commission3d = activeCust
		? Number(activeCust.commission3d) || 0
		: Number(editingEntry?.commission3d) || 0;
	const gameX3d = activeCust
		? Number(activeCust.gameX3d) || 0
		: Number(editingEntry?.gameX3d) || 0;
	const roundX3d = activeCust
		? Number(activeCust.roundX3d) || 0
		: Number(editingEntry?.roundX3d) || 0;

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

	const calc3d = calculate3dEntry({
		has3d: show3d,
		sale3d: figures.sale3d,
		directWin3d: figures.directWin3d,
		roundWin3d: figures.roundWin3d,
		commission3d,
		gameX3d,
		roundX3d,
	});

	const handleFieldChange = (fieldKey, value) => {
		setFigures((prev) => ({ ...prev, [fieldKey]: value }));
		if (fieldKey !== "advance" && submitFeedback) {
			setSubmitFeedback("");
		}
	};

	const handleToggle3d = async (nextState) => {
		const resolved = typeof nextState === "boolean" ? nextState : !show3d;
		setShow3d(resolved);
		if (submitFeedback) setSubmitFeedback("");
		await haptic("light");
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
			const msg =
				"Cannot complete — Please fill at least one figure (2D or 3D).";
			setSubmitFeedback(msg);
			await haptic("warning");
			onToast?.(msg);
			return;
		}

		setSubmitFeedback("");
		const chosenDate = editingEntry
			? editingEntry.originalDate
			: dateVal || defaultDate || getTodayISO();

		const sale3dNum = show3d ? Number(figures.sale3d) || 0 : 0;
		const directWin3dNum = show3d ? Number(figures.directWin3d) || 0 : 0;
		const roundWin3dNum = show3d ? Number(figures.roundWin3d) || 0 : 0;
		const active3dFlag =
			show3d &&
			(sale3dNum !== 0 || directWin3dNum !== 0 || roundWin3dNum !== 0);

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
			has3d: active3dFlag,
			sale3d: sale3dNum,
			directWin3d: directWin3dNum,
			roundWin3d: roundWin3dNum,
			commission3d,
			gameX3d,
			roundX3d,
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
			<h1 className={`ios-large-title ${isScrolled ? "is-scrolled" : ""}`}>
				{editingEntry ? "Edit Calculation" : "New Calculation"}
			</h1>

			<form onSubmit={handleSubmit}>
				<CustomerRateSection
					customers={customers}
					customerId={customerId}
					onCustomerChange={(nextId) => {
						setCustomerId(nextId);
						if (submitFeedback) setSubmitFeedback("");
					}}
					gameX={gameX}
					commission={commission}
					show3d={show3d}
					commission3d={commission3d}
					gameX3d={gameX3d}
					roundX3d={roundX3d}
					dateVal={dateVal}
					onDateChange={setDateVal}
					isEditing={Boolean(editingEntry)}
				/>

				<FiguresInputSection
					values={figures}
					onFieldChange={handleFieldChange}
					show3d={show3d}
					onToggle3d={handleToggle3d}
				/>

				<ResultPreviewSection
					step2={calc.step2}
					step1={calc.step1}
					shownResult={shownResult}
					show3d={show3d}
					result3d={calc3d.result3d}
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
			editingEntry={editingEntry}
			defaultDate={defaultDate}
			onConfirmSave={onConfirmSave}
			onToast={onToast}
			isScrolled={isScrolled}
		/>
	);
}
