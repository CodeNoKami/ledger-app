import { useMemo, useState } from "react";
import { Check, Save } from "lucide-react";
import { v4 as uuidv4 } from "uuid";
import { calculate3dEntry, build3dCopyText } from "../utils/ledger3dCalc";
import { getTodayISO } from "../utils/ledgerCalc";
import { haptic } from "../utils/haptics";
import sortCustomers from "../utils/sortCustomers";
import Customer3dRateSection from "../components/calc3d-form/Customer3dRateSection";
import Figures3dInputSection from "../components/calc3d-form/Figures3dInputSection";
import Result3dPreviewSection from "../components/calc3d-form/Result3dPreviewSection";
import { useI18n } from "../i18n";

function hasNonZeroNumber(val) {
	if (val === null || val === undefined) return false;
	const trimmed = String(val).trim();
	if (trimmed === "") return false;
	const num = Number(trimmed);
	return !Number.isNaN(num) && num !== 0;
}

function hasAny3dFigure({ sale3d, directWin3d, roundWin3d }) {
	return [sale3d, directWin3d, roundWin3d].some(hasNonZeroNumber);
}

function Calc3dFormInner({
	customers = [],
	entries = [],
	entries3d = [],
	editingEntry = null,
	draft,
	defaultDate,
	onConfirmSave,
	onSaveDraft,
	onToast,
	isScrolled = false,
}) {
	const { t } = useI18n();
	const sortedCustomers = useMemo(() => sortCustomers(customers), [customers]);

	const initialCustomerId =
		editingEntry?.customerId ||
		draft?.customerId ||
		sortedCustomers[0]?.id ||
		"";

	const [customerId, setCustomerId] = useState(initialCustomerId);
	const [dateVal, setDateVal] = useState(
		editingEntry?.originalDate ||
		draft?.originalDate ||
		defaultDate ||
		getTodayISO(),
	);
	const [figures, setFigures] = useState(() => ({
		sale3d: editingEntry || draft
			? String((editingEntry || draft).sale3d ?? (editingEntry || draft).sailing3d ?? "")
			: "",
		directWin3d: editingEntry || draft
			? String((editingEntry || draft).directWin3d ?? (editingEntry || draft).direct3d ?? "")
			: "",
		roundWin3d: editingEntry || draft
			? String((editingEntry || draft).roundWin3d ?? (editingEntry || draft).round3d ?? "")
			: "",
	}));
	const [submitFeedback, setSubmitFeedback] = useState("");
	const [savedDraftId, setSavedDraftId] = useState(draft?.id || "");
	const [isDraftSession, setIsDraftSession] = useState(Boolean(draft));

	const activeCust = useMemo(
		() =>
			sortedCustomers.find((c) => String(c.id) === String(customerId)) ||
			null,
		[sortedCustomers, customerId],
	);

	const commission3d = activeCust
		? Number(activeCust.commission3d) || 0
		: Number((editingEntry || draft)?.commission3d) || 0;
	const gameX3d = activeCust
		? Number(activeCust.gameX3d) || 0
		: Number((editingEntry || draft)?.gameX3d ?? (editingEntry || draft)?.directX3d) || 0;
	const roundX3d = activeCust
		? Number(activeCust.roundX3d) || 0
		: Number((editingEntry || draft)?.roundX3d) || 0;

	const calc3d = calculate3dEntry({
		sale3d: figures.sale3d,
		directWin3d: figures.directWin3d,
		roundWin3d: figures.roundWin3d,
		commission3d,
		gameX3d,
		roundX3d,
	});

	const handleFieldChange = (fieldKey, value) => {
		setFigures((prev) => ({ ...prev, [fieldKey]: value }));
		if (submitFeedback) {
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

		if (!hasAny3dFigure(figures)) {
			const msg = t("form.noFigure3d");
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
			sale3d: Number(figures.sale3d) || 0,
			directWin3d: Number(figures.directWin3d) || 0,
			roundWin3d: Number(figures.roundWin3d) || 0,
			commission3d,
			gameX3d,
			roundX3d,
		};

		await haptic("light");
		const previewText = build3dCopyText(draftItem);
		onConfirmSave?.({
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
			sale3d: figures.sale3d,
			directWin3d: figures.directWin3d,
			roundWin3d: figures.roundWin3d,
			commission3d,
			gameX3d,
			roundX3d,
		};
		try {
			const saved = await onSaveDraft?.({
				draftId: savedDraftId || null,
				draftItem,
			});
			if (saved?.id) {
				setCustomerId(sortedCustomers[0]?.id || "");
				setDateVal(defaultDate || getTodayISO());
				setFigures({
					sale3d: "",
					directWin3d: "",
					roundWin3d: "",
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
					? t("form.editCalculation3d")
					: isDraftSession
					? t("form.continueDraft3d")
					: t("form.newCalculation3d")}
			</h1>

			<form onSubmit={handleSubmit}>
				<Customer3dRateSection
					customers={sortedCustomers}
					entries={entries}
					entries3d={entries3d}
					customerId={customerId}
					onCustomerChange={(nextId) => {
						setCustomerId(nextId);
						if (submitFeedback) setSubmitFeedback("");
					}}
					commission3d={commission3d}
					gameX3d={gameX3d}
					roundX3d={roundX3d}
					dateVal={dateVal}
					onDateChange={setDateVal}
					isEditing={Boolean(editingEntry)}
					customerMissing={Boolean(
						isDraftSession && draft?.customerId && !activeCust,
					)}
				/>

				<Figures3dInputSection
					values={figures}
					onFieldChange={handleFieldChange}
				/>

				<Result3dPreviewSection
					afterCommission3d={calc3d.afterCommission3d}
					winTotal3d={calc3d.winTotal3d}
					result3d={calc3d.result3d}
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
					<button
						type="submit"
						className="ios-primary-cta"
						style={{ flex: 1, marginTop: 0 }}
					>
						<Check size={18} strokeWidth={2.4} />
						<span>{t("form.done")}</span>
					</button>
				</div>
			</form>
		</>
	);
}

export default function Calc3dFormView({
	customers = [],
	entries = [],
	entries3d = [],
	editingEntry = null,
	draft,
	defaultDate,
	onConfirmSave,
	onSaveDraft,
	onToast,
	isScrolled = false,
}) {
	const formKey = editingEntry
		? `edit-3d-${editingEntry.id}`
		: draft
		? `draft-3d-${draft.id}`
		: "create-3d";

	return (
		<Calc3dFormInner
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
