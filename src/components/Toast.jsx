export default function Toast({ message }) {
	return (
		<div
			className={`lg-toast ${message ? "is-visible" : ""}`}
			id="iosToast"
			role="status"
			aria-live="polite"
		>
			{message || ""}
		</div>
	);
}
