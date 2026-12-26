import { useMemo, useState } from "react";
import { Check, Save } from "lucide-react";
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
import { useI18n } from "../i18n";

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
	draft,
	defaultDate,
	onConfirmSave,
	onSaveDraft,
	onToast,
	isScrolled,
}) {
	const { t } = useI18n();
	const initialCustomerId =
		editingEntry?.customerId || draft?.customerId || customers[0]?.id || "";

	const [customerId, setCustomerId] = useState(initialCustomerId);
	const [dateVal, setDateVal] = useState(
		editingEntry?.originalDate || draft?.originalDate || defaultDate || getTodayISO(),
	);
	const [figures, setFigures] = useState(() => ({
		morning: editingEntry || draft ? String((editingEntry || draft).morning ?? "") : "",
		evening: editingEntry || draft ? String((editingEntry || draft).evening ?? "") : "",
		morningWin: editingEntry || draft ? String((editingEntry || draft).morningWin ?? "") : "",
		eveningWin: editingEntry || draft ? String((editingEntry || draft).eveningWin ?? "") : "",
		advance: editingEntry || draft ? String((editingEntry || draft).advance ?? "") : "",
	}));
	const [submitFeedback, setSubmitFeedback] = useState("");
	const [savedDraftId, setSavedDraftId] = useState(draft?.id || "");
	const [isDraftSession, setIsDraftSession] = useState(Boolean(draft));

	const activeCust = useMemo(
		() => customers.find((c) => c.id === customerId) || null,
		[customers, customerId],
	);

	const gameX = activeCust
		? Number(activeCust.gameX) || 0
		: Number((editingEntry || draft)?.gameX) || 0;
	const commission = activeCust
		? Number(activeCust.commission) || 0
		: Number((editingEntry || draft)?.commission) || 0;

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
			const msg = customerId
				? t("form.customerMissing")
				: t("form.noCustomersYet");
			setSubmitFeedback(msg);
			await haptic("warning");
			onToast?.(msg);
			return;
		}

		if (!hasAnyFigure(figures)) {
			const msg = t("form.noFigure2d");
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
				: (editingEntry || draft)?.customerId || "",
			customerName: activeCust
				? activeCust.name
				: (editingEntry || draft)?.customerName || t("form.customer"),
			telegram: activeCust
				? activeCust.telegram || ""
				: (editingEntry || draft)?.telegram || "",
			phoneNo: activeCust
				? activeCust.phoneNo || ""
				: (editingEntry || draft)?.phoneNo || "",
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
			draftId: savedDraftId || null,
			draftItem,
			previewText,
		});
	};

	const handleSaveDraft = async () => {
		const source = editingEntry || draft;
		const draftItem = {
			customerId: activeCust?.id || customerId || source?.customerId || "",
			customerName: activeCust?.name || source?.customerName || "",
			telegram: activeCust?.telegram || source?.telegram || "",
			phoneNo: activeCust?.phoneNo || source?.phoneNo || "",
			originalDate: dateVal || defaultDate || getTodayISO(),
			morning: figures.morning,
			evening: figures.evening,
			morningWin: figures.morningWin,
			eveningWin: figures.eveningWin,
			gameX,
			commission,
			advance: figures.advance,
		};
		try {
			const saved = await onSaveDraft?.({
				draftId: savedDraftId || null,
				draftItem,
			});
			if (saved?.id) {
				setCustomerId(customers[0]?.id || "");
				setDateVal(defaultDate || getTodayISO());
				setFigures({
					morning: "",
					evening: "",
					morningWin: "",
					eveningWin: "",
					advance: "",
				});
				setSavedDraftId("");
				setIsDraftSession(false);
				setSubmitFeedback("");
			}
		} catch (error) {
			const message = error?.message || "Could not save draft";
			setSubmitFeedback(message);
			onToast?.(message);
		}
	};

	return (
		<>
			<h1 className={`ios-large-title ios-navigation-title--large ${isScrolled ? "is-scrolled" : ""}`}>
				{editingEntry
					? t("form.editCalculation")
					: isDraftSession
					? t("form.continueDraft2d")
					: t("form.newCalculation")}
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
					customerMissing={Boolean(
						isDraftSession && draft?.customerId && !activeCust,
					)}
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

				<div style={{ display: "flex", gap: "0.65rem" }}>
					{!editingEntry && (
						<button
							type="button"
							className="ios-pill-btn"
							style={{ flex: "0 0 auto", paddingInline: "1rem" }}
							onClick={handleSaveDraft}
						>
							<Save size={16} />
							<span>{t("form.saveToDraft")}</span>
						</button>
					)}
					<button type="submit" className="ios-primary-cta" style={{ flex: 1, marginTop: 0 }}>
						<Check size={18} strokeWidth={2.4} />
						<span>{t("form.done")}</span>
					</button>
				</div>
			</form>
		</>
	);
}

export default function CalcFormView({
	customers,
	entries = [],
	entries3d = [],
	editingEntry,
	draft,
	defaultDate,
	onConfirmSave,
	onSaveDraft,
	onToast,
	isScrolled,
}) {
	const formKey = editingEntry
		? `edit-${editingEntry.id}`
		: draft
		? `draft-${draft.id}`
		: "create-new";

	return (
		<CalcFormInner
			key={formKey}
			customers={customers}
			entries={entries}
			entries3d={entries3d}
			editingEntry={editingEntry}
			draft={draft}
			defaultDate={defaultDate}
			onConfirmSave={onConfirmSave}
			onSaveDraft={onSaveDraft}
			onToast={onToast}
			isScrolled={isScrolled}
		/>
	);
}
