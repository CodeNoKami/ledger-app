export function Icon3D({ size = 18, strokeWidth = 1.8, className = "" }) {
	return (
		<svg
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
		>
			<path d="M12 2.75L20 7.25V16.75L12 21.25L4 16.75V7.25L12 2.75Z" />
			<text
				x="12"
				y="12.5"
				textAnchor="middle"
				dominantBaseline="central"
				fill="currentColor"
				stroke="none"
				fontSize="7.75"
				fontWeight="700"
				fontFamily="system-ui, -apple-system, sans-serif"
				letterSpacing="0.2"
			>
				3D
			</text>
		</svg>
	);
}
