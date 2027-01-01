import { Component } from "react";

export default class RouteErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("Route rendering failed:", error, errorInfo);
  }

  render() {
    if (this.state.error) {
      return (
        <section
          role="alert"
          style={{ margin: "2rem auto", maxWidth: "40rem", padding: "1rem" }}
        >
          <h2>Page couldn’t be loaded</h2>
          <p>{this.state.error.message || "An unexpected error occurred."}</p>
          <button type="button" onClick={() => this.setState({ error: null })}>
            Try again
          </button>
        </section>
      );
    }

    return this.props.children;
  }
}
