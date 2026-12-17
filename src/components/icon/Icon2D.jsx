export function Icon2D({ size = 18, strokeWidth = 1.8, className = "" }) {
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
			<rect x="3.5" y="4.5" width="17" height="15" rx="3.5" />
			<text
				x="12"
				y="12.5"
				textAnchor="middle"
				dominantBaseline="central"
				fill="currentColor"
				stroke="none"
				fontSize="8.5"
				fontWeight="700"
				fontFamily="system-ui, -apple-system, sans-serif"
				letterSpacing="0.2"
			>
				2D
			</text>
		</svg>
	);
}
