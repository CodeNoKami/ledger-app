import { useMemo, useState } from "react";
import { ChevronDown, Trash2 } from "lucide-react";
import { formatNumber } from "../utils/ledgerCalc";
import { useI18n } from "../i18n";
import CustomSelect from "./CustomSelect";

const METHODS = ["cash", "bank", "mobile"];

export default function EntryPaymentSection({
	entryId,
	customerId,
	settlements = [],
	onRecordPayment,
	onDeletePayment,
}) {
	const { t } = useI18n();
	const [expanded, setExpanded] = useState(false);
	const [amount, setAmount] = useState("");
	const [method, setMethod] = useState("cash");
	const [note, setNote] = useState("");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");

	const payments = useMemo(
		() =>
			settlements
				.filter(
					(payment) =>
						!payment.deletedAt &&
						String(payment.entryId) === String(entryId),
				)
				.slice()
				.sort((left, right) =>
					String(right.settledAt).localeCompare(String(left.settledAt)),
				),
		[entryId, settlements],
	);
	const handleSubmit = async (event) => {
		event.preventDefault();
		const parsedAmount = Number(amount);
		if (!Number.isFinite(parsedAmount) || parsedAmount <= 0 || busy) return;

		setBusy(true);
		setError("");
		try {
			await onRecordPayment({
				entryId,
				customerId,
				amount: parsedAmount,
				method,
				note: note.trim(),
				settledAt: new Date().toISOString(),
			});
			setAmount("");
			setNote("");
		} catch (paymentError) {
			console.error("Could not record entry payment:", paymentError);
			setError(paymentError.message || t("settlement.paymentActionFailed"));
		} finally {
			setBusy(false);
		}
	};

	const handleDelete = async (paymentId) => {
		if (busy) return;
		setBusy(true);
		setError("");
		try {
			await onDeletePayment(paymentId);
		} catch (paymentError) {
			console.error("Could not move entry payment to Trash:", paymentError);
			setError(paymentError.message || t("settlement.paymentActionFailed"));
		} finally {
			setBusy(false);
		}
	};

	return (
		<section className="lg-entry-payments">
			<button
				type="button"
				className="lg-entry-payments__toggle"
				aria-expanded={expanded}
				onClick={() => setExpanded((open) => !open)}
			>
				<span>{t("settlement.entryPaymentTitle")}</span>
				<ChevronDown
					size={16}
					className={expanded ? "is-expanded" : ""}
					aria-hidden="true"
				/>
			</button>

			{expanded ? (
				<div className="lg-entry-payments__details">
					<form
						onSubmit={handleSubmit}
						className="lg-entry-payments__form"
					>
						<label className="lg-field-row">
							<span className="lg-field-label">
								{t("settlement.amount")}
							</span>
							<input
								className="lg-inline-input tabular"
								type="number"
								inputMode="decimal"
								min="0.01"
								step="any"
								value={amount}
								onChange={(event) => setAmount(event.target.value)}
								required
							/>
						</label>
						<div className="lg-field-row lg-entry-payments__method-row">
							<span className="lg-field-label">
								{t("settlement.method")}
							</span>
							<div className="lg-entry-payments__method-select">
								<CustomSelect
									id={`entry-payment-method-${entryId}`}
									ariaLabel={t("settlement.method")}
									value={method}
									options={METHODS.map((value) => ({
										value,
										label: t(`settlement.method.${value}`),
									}))}
									onChange={setMethod}
								/>
							</div>
						</div>
						<label className="lg-field-row">
							<span className="lg-field-label">
								{t("settlement.note")}
							</span>
							<input
								className="lg-inline-input"
								value={note}
								onChange={(event) => setNote(event.target.value)}
								maxLength={240}
							/>
						</label>
						<button
							type="submit"
							style={{ marginTop: "0.5rem" }}
							className="lg-pill-btn lg-pill-btn--tint"
							disabled={busy || !amount}
						>
							{t("settlement.recordPayment")}
						</button>
					</form>

					<div className="lg-section-label">{t("settlement.history")}</div>
					<div className="lg-group">
						{payments.length === 0 ? (
							<div className="lg-group-row">
								{t("settlement.noEntryPayments")}
							</div>
						) : (
							payments.map((payment) => (
								<div className="lg-group-row" key={payment.id}>
									<div>
										<strong>{formatNumber(payment.amount)}</strong>
										<div className="lg-calc-sub">
											{[
												t(`settlement.method.${payment.method}`),
												payment.note,
												payment.settledAt
													? new Date(
															payment.settledAt,
													  ).toLocaleString()
													: "",
											]
												.filter(Boolean)
												.join(" · ")}
										</div>
									</div>
									<button
										type="button"
										className="lg-pill-btn lg-pill-btn--danger"
										aria-label={`${t(
											"settlement.removePayment",
										)}: ${formatNumber(payment.amount)}`}
										title={t("settlement.removePayment")}
										disabled={busy}
										onClick={() => handleDelete(payment.id)}
									>
										<Trash2 size={15} />
									</button>
								</div>
							))
						)}
					</div>
				</div>
			) : null}
			{error ? (
				<p className="lg-calc-sub" role="alert">
					{error}
				</p>
			) : null}
		</section>
	);
}
