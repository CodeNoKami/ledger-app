export default function ListLoadingSkeleton({ label = "Loading results" }) {
	return (
		<div
			className="lg-list-skeleton"
			role="status"
			aria-label={label}
			aria-busy="true"
		>
			{[0, 1, 2].map((item) => (
				<div className="lg-list-skeleton__item" key={item}>
					<span />
					<span />
					<span />
				</div>
			))}
		</div>
	);
}
