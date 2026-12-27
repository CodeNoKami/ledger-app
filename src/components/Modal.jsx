import { useCallback, useEffect, useState } from "react";
import LoadingIndicator from "./LoadingIndicator";
import { useOverlayStack } from "../utils/overlayStack";

export default function Modal({ modal, onClose }) {
	const [submitting, setSubmitting] = useState(false);
	const [actionError, setActionError] = useState("");

	const handleClose = useCallback(() => {
		setActionError("");
		setSubmitting(false);
		onClose();
	}, [onClose]);
	useOverlayStack(Boolean(modal), handleClose);

	useEffect(() => {
		if (!modal) return;
		const handleKeyDown = (e) => {
			if (e.key === "Escape") handleClose();
		};
		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, [modal, handleClose]);

	if (!modal) return null;

	return (
		<div
			className="lg-modal-backdrop is-open"
			id="iosModalBackdrop"
			aria-hidden="false"
			onClick={(e) => {
				if (e.target === e.currentTarget) handleClose();
			}}
		>
			<div className="lg-modal" role="dialog" aria-modal="true">
				<div className="lg-modal__head">
					<h3 className="lg-modal__title">{modal.title}</h3>
					{modal.subtitle && (
						<p className="lg-modal__sub">{modal.subtitle}</p>
					)}
				</div>

				<div className="lg-modal__body">
					{modal.previewText ? (
						<pre className="lg-preview-box tabular">
							{modal.previewText}
						</pre>
					) : (
						<p className="lg-modal__confirm-text">{modal.message}</p>
					)}
					{actionError ? (
						<p role="alert" className="lg-modal__confirm-text">
							{actionError}
						</p>
					) : null}
				</div>

				<div className="lg-modal__foot">
					<button
						type="button"
						className="lg-modal__btn"
						disabled={submitting}
						onClick={handleClose}
					>
						Cancel
					</button>
					<button
						type="button"
						className={`lg-modal__btn ${
							modal.danger
								? "lg-modal__btn--danger"
								: "lg-modal__btn--primary"
						}`}
						disabled={submitting}
						onClick={async () => {
							const fn = modal.onConfirm;
							if (typeof fn !== "function") {
								handleClose();
								return;
							}
							setSubmitting(true);
							setActionError("");
							try {
								await fn();
								handleClose();
							} catch (error) {
								setActionError(
									error?.message || "The action could not be completed",
								);
							} finally {
								setSubmitting(false);
							}
						}}
					>
						{submitting ? (
							<>
								<LoadingIndicator label="Processing" />
								<span>Please wait...</span>
							</>
						) : (
							modal.confirmLabel || "Confirm"
						)}
					</button>
				</div>
			</div>
		</div>
	);
}
