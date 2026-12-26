import { useState } from "react";
import { haptic } from "../../utils/haptics";
import { useOverlayStack } from "../../utils/overlayStack";
import LoadingIndicator from "../LoadingIndicator";
import { useI18n } from "../../i18n";

function HardConfirmModalBody({
	title,
	description,
	confirmWord = "DELETE",
	confirmLabel = "Delete All",
	onClose,
	onConfirm,
}) {
	const { t } = useI18n();
	const [typedWord, setTypedWord] = useState("");
	const [submitting, setSubmitting] = useState(false);
	const [actionError, setActionError] = useState("");
	useOverlayStack(true, onClose);

	const isMatched = typedWord.trim() === confirmWord;

	const handleConfirm = async () => {
		if (!isMatched || submitting) return;
		setSubmitting(true);
		setActionError("");
		try {
			await haptic("error");
			await onConfirm?.();
			onClose?.();
		} catch (error) {
			setActionError(
				error?.message || t("confirm.actionFailed"),
			);
		} finally {
			setSubmitting(false);
		}
	};

	return (
		<div
			className="ios-modal-backdrop is-open"
			onClick={() => {
				if (submitting) return;
				haptic("light");
				onClose?.();
			}}
		>
			<div className="ios-modal" onClick={(e) => e.stopPropagation()}>
				<div className="ios-modal__head">
					<h3 className="ios-modal__title">{title}</h3>
					<p className="ios-modal__sub">{description}</p>
				</div>

				<div className="ios-modal__body">
					<p className="ios-modal__confirm-text">
						{t("confirm.typeToConfirm", { word: confirmWord })}
					</p>
					<input
						type="text"
						className="ios-inline-input"
						style={{
							maxWidth: "100%",
							width: "100%",
							marginTop: "0.65rem",
							textAlign: "center",
							fontWeight: 600,
						}}
						placeholder={confirmWord}
						value={typedWord}
						onChange={(e) => setTypedWord(e.target.value)}
						autoFocus
					/>
					{actionError ? (
						<p role="alert" className="ios-modal__confirm-text">
							{actionError}
						</p>
					) : null}
				</div>

				<div className="ios-modal__foot">
					<button
						type="button"
						className="ios-modal__btn"
						disabled={submitting}
						onClick={() => {
							haptic("light");
							onClose?.();
						}}
					>
						{t("confirm.cancel")}
					</button>
					<button
						type="button"
						className="ios-modal__btn ios-modal__btn--danger"
						disabled={!isMatched || submitting}
						style={{ opacity: isMatched && !submitting ? 1 : 0.4 }}
						onClick={handleConfirm}
>
						{submitting ? (
							<>
								<LoadingIndicator label={t("confirm.working")} />
								<span>{t("confirm.working")}</span>
							</>
						) : (
							confirmLabel
						)}
					</button>
				</div>
			</div>
		</div>
	);
}

export default function HardConfirmModal({ open, modalKey, ...props }) {
	if (!open) return null;
	return <HardConfirmModalBody key={modalKey} {...props} />;
}
