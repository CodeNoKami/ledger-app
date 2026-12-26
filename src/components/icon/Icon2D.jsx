export function Icon2D({
	size = 24,
	strokeWidth = 2,
	className = "",
	...props
}) {
	return (
		<svg
			xmlns="http://www.w3.org/2000/svg"
			width={size}
			height={size}
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth={strokeWidth}
			strokeLinecap="round"
			strokeLinejoin="round"
			className={className}
			aria-hidden="true"
			{...props}
		>
			<circle cx="12" cy="12" r="10" />
			<path d="M6.8 9.6a1.9 1.9 0 0 1 3.7-.3c0 1.4-1.3 2.1-3.7 4.7h3.8" />
			<path d="M13.2 8.2h1.6a2.8 2.8 0 0 1 0 5.6h-1.6Z" />
		</svg>
	);
}
