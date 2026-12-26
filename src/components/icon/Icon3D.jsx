export function Icon3D({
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
			<path d="M6.8 8.6a2 1.4 0 0 1 3.5.9c0 .9-.8 1.5-2 1.5 1.3 0 2.2.7 2.2 1.6a2.1 1.5 0 0 1-3.7.9" />
			<path d="M13.2 8.2h1.6a2.8 2.8 0 0 1 0 5.6h-1.6Z" />
		</svg>
	);
}
