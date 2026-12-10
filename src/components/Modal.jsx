import { useEffect } from "react";

export default function Modal({ modal, onClose }) {
	useEffect(() => {
		if (!modal) return;
		const handleKeyDown = (e) => {
			if (e.key === "Escape") onClose();
		};
		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, [modal, onClose]);

	if (!modal) return null;

	return (
		<div
			className="ios-modal-backdrop is-open"
			id="iosModalBackdrop"
			aria-hidden="false"
			onClick={(e) => {
				if (e.target === e.currentTarget) onClose();
			}}
		>
			<div className="ios-modal" role="dialog" aria-modal="true">
				<div className="ios-modal__head">
					<h3 className="ios-modal__title">{modal.title}</h3>
					{modal.subtitle && (
						<p className="ios-modal__sub">{modal.subtitle}</p>
					)}
				</div>

				<div className="ios-modal__body">
					{modal.previewText ? (
						<pre className="ios-preview-box tabular">
							{modal.previewText}
						</pre>
					) : (
						<p className="ios-modal__confirm-text">{modal.message}</p>
					)}
				</div>

				<div className="ios-modal__foot">
					<button
						type="button"
						className="ios-modal__btn"
						onClick={onClose}
					>
						Cancel
					</button>
					<button
						type="button"
						className={`ios-modal__btn ${
							modal.danger
								? "ios-modal__btn--danger"
								: "ios-modal__btn--primary"
						}`}
						onClick={() => {
							const fn = modal.onConfirm;
							onClose();
							if (typeof fn === "function") fn();
						}}
					>
						{modal.confirmLabel || "Confirm"}
					</button>
				</div>
			</div>
		</div>
	);
}
