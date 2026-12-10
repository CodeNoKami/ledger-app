import { useMemo, useState } from "react";
import { Check, AlertCircle } from "lucide-react";
import { v4 as uuidv4 } from "uuid";
import {
	calculateEntry,
	roundNearest100,
	buildCopyText,
	getTodayISO,
} from "../utils/ledgerCalc";
import { haptic } from "../utils/haptics";

function hasAnyFigure({ morning, evening, morningWin, eveningWin }) {
	const values = [morning, evening, morningWin, eveningWin];
	return values.some((val) => {
		if (val === null || val === undefined) return false;
		const trimmed = String(val).trim();
		if (trimmed === "") return false;
		const num = Number(trimmed);
		return !Number.isNaN(num) && num !== 0;
	});
}

function CalcFormInner({
	customers,
	editingEntry,
	defaultDate,
	onConfirmSave,
	onToast,
}) {
	const initialCustomerId = editingEntry?.customerId || customers[0]?.id || "";

	const [customerId, setCustomerId] = useState(initialCustomerId);
	const [dateVal, setDateVal] = useState(
		editingEntry?.originalDate || defaultDate || getTodayISO(),
	);
	const [morning, setMorning] = useState(
		editingEntry ? String(editingEntry.morning) : "",
	);
	const [evening, setEvening] = useState(
		editingEntry ? String(editingEntry.evening) : "",
	);
	const [morningWin, setMorningWin] = useState(
		editingEntry ? String(editingEntry.morningWin) : "",
	);
	const [eveningWin, setEveningWin] = useState(
		editingEntry ? String(editingEntry.eveningWin) : "",
	);
	const [advance, setAdvance] = useState(
		editingEntry ? String(editingEntry.advance) : "",
	);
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

	const advNum = Number(advance) || 0;
	const calc = calculateEntry({
		morning,
		evening,
		morningWin,
		eveningWin,
		gameX,
		commission,
		advance: advNum,
	});
	const shownResult = advNum
		? roundNearest100(calc.result, advNum)
		: calc.result;

	const clearFeedbackIfNeeded = () => {
		if (submitFeedback) {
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

		if (!hasAnyFigure({ morning, evening, morningWin, eveningWin })) {
			const msg =
				"Cannot complete — Please fill at least one of the following: Morning, Evening, Morning Win, or Evening Win.";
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
			morning: Number(morning) || 0,
			evening: Number(evening) || 0,
			morningWin: Number(morningWin) || 0,
			eveningWin: Number(eveningWin) || 0,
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
			<h1 className="ios-large-title">
				{editingEntry ? "Edit Calculation" : "New Calculation"}
			</h1>

			<form onSubmit={handleSubmit}>
				<div className="ios-section-label">Customer &amp; Rate</div>
				<div className="ios-group">
					<div className="ios-field-row">
						<label
							className="ios-field-label"
							htmlFor="formCustomerSelect"
						>
							Customer
						</label>
						<select
							id="formCustomerSelect"
							className="ios-inline-select"
							value={customerId}
							onChange={(e) => {
								setCustomerId(e.target.value);
								clearFeedbackIfNeeded();
							}}
						>
							{customers.length === 0 ? (
								<option value="">No customers</option>
							) : (
								customers.map((c) => (
									<option key={c.id} value={c.id}>
										{c.name} (
										{c.telegram || c.phoneNo || "No contact"})
									</option>
								))
							)}
						</select>
					</div>

					<div className="ios-field-row">
						<label
							className="ios-field-label"
							htmlFor="formReadOnlyGameX"
						>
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
							Commission %{" "}
							<span className="ios-field-hint">Read only</span>
						</label>
						<input
							type="text"
							id="formReadOnlyCommission"
							className="ios-inline-input tabular"
							readOnly
							value={`${commission}%`}
						/>
					</div>

					<div className="ios-field-row">
						<label className="ios-field-label" htmlFor="formDateInput">
							Date{" "}
							{editingEntry && (
								<span className="ios-field-hint">
									Original date kept
								</span>
							)}
						</label>
						<input
							type="date"
							id="formDateInput"
							className="ios-date-control tabular"
							value={dateVal}
							disabled={Boolean(editingEntry)}
							onChange={(e) => setDateVal(e.target.value)}
						/>
					</div>
				</div>

				<div className="ios-section-label">
					Figures{" "}
					<span className="ios-field-hint">(At least one required)</span>
				</div>
				<div className="ios-group">
					<div className="ios-field-row">
						<label className="ios-field-label" htmlFor="inputMorning">
							Morning
						</label>
						<input
							type="number"
							step="any"
							id="inputMorning"
							className="ios-inline-input tabular"
							placeholder="0"
							value={morning}
							onChange={(e) => {
								setMorning(e.target.value);
								clearFeedbackIfNeeded();
							}}
						/>
					</div>

					<div className="ios-field-row">
						<label className="ios-field-label" htmlFor="inputEvening">
							Evening
						</label>
						<input
							type="number"
							step="any"
							id="inputEvening"
							className="ios-inline-input tabular"
							placeholder="0"
							value={evening}
							onChange={(e) => {
								setEvening(e.target.value);
								clearFeedbackIfNeeded();
							}}
						/>
					</div>

					<div className="ios-field-row">
						<label className="ios-field-label" htmlFor="inputMorningWin">
							Morning Win
						</label>
						<input
							type="number"
							step="any"
							id="inputMorningWin"
							className="ios-inline-input tabular"
							placeholder="0"
							value={morningWin}
							onChange={(e) => {
								setMorningWin(e.target.value);
								clearFeedbackIfNeeded();
							}}
						/>
					</div>

					<div className="ios-field-row">
						<label className="ios-field-label" htmlFor="inputEveningWin">
							Evening Win
						</label>
						<input
							type="number"
							step="any"
							id="inputEveningWin"
							className="ios-inline-input tabular"
							placeholder="0"
							value={eveningWin}
							onChange={(e) => {
								setEveningWin(e.target.value);
								clearFeedbackIfNeeded();
							}}
						/>
					</div>

					<div className="ios-field-row">
						<label className="ios-field-label" htmlFor="inputAdvance">
							Advance
						</label>
						<input
							type="number"
							step="any"
							id="inputAdvance"
							className="ios-inline-input tabular"
							placeholder="0"
							value={advance}
							onChange={(e) => setAdvance(e.target.value)}
						/>
					</div>
				</div>

				<div className="ios-section-label">
					Result Preview (Nearest 100)
				</div>
				<div className="ios-group">
					<div className="ios-group-row tabular">
						<span className="ios-calc-sub" style={{ marginTop: 0 }}>
							(2) {calc.step2.toLocaleString()} − (1){" "}
							{calc.step1.toLocaleString()}
						</span>
						<span
							className={`ios-result-amount tabular ${
								shownResult > 0
									? "ios-pos"
									: shownResult < 0
										? "ios-neg"
										: ""
							}`}
						>
							{shownResult.toLocaleString()}
						</span>
					</div>
				</div>

				{submitFeedback && (
					<div
						className="ios-group"
						role="alert"
						style={{
							backgroundColor: "var(--ios-red-soft)",
							border: "0.5px solid var(--ios-red)",
							marginBottom: "0.75rem",
						}}
					>
						<div
							className="ios-group-row"
							style={{ justifyContent: "flex-start", gap: "0.5rem" }}
						>
							<AlertCircle
								size={18}
								style={{ color: "var(--ios-red)", flexShrink: 0 }}
							/>
							<span
								style={{
									color: "var(--ios-red)",
									fontSize: "0.84rem",
									fontWeight: 600,
									lineHeight: 1.4,
								}}
							>
								{submitFeedback}
							</span>
						</div>
					</div>
				)}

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
		/>
	);
}
