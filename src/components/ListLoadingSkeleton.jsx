export default function ListLoadingSkeleton({ label = "Loading results" }) {
	return (
		<div
			className="ios-list-skeleton"
			role="status"
			aria-label={label}
			aria-busy="true"
		>
			{[0, 1, 2].map((item) => (
				<div className="ios-list-skeleton__item" key={item}>
					<span />
					<span />
					<span />
				</div>
			))}
		</div>
	);
}
