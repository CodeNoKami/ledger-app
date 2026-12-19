export default function LoadingIndicator({
	label = "Loading",
	size = "small",
	className = "",
}) {
	return (
		<span
			className={`ios-loading-indicator ios-loading-indicator--${size} ${className}`}
			role="status"
			aria-label={label}
		>
			<span className="ios-loading-indicator__spinner" aria-hidden="true" />
			<span className="ios-loading-indicator__sr-only">{label}</span>
		</span>
	);
}
