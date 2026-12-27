export default function LoadingIndicator({
	label = "Loading",
	size = "small",
	className = "",
}) {
	return (
		<span
			className={`lg-loading-indicator lg-loading-indicator--${size} ${className}`}
			role="status"
			aria-label={label}
		>
			<span className="lg-loading-indicator__spinner" aria-hidden="true" />
			<span className="lg-loading-indicator__sr-only">{label}</span>
		</span>
	);
}
