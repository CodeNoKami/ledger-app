const INTERNAL_ROUTE_ORIGIN = "https://ledger.invalid";

function hasControlCharacters(value) {
  return [...value].some((character) => {
    const code = character.charCodeAt(0);
    return code <= 0x1f || code === 0x7f;
  });
}

export function getSafeInternalRoute(route) {
  if (
    typeof route !== "string" ||
    route.length === 0 ||
    route.trim() !== route ||
    !route.startsWith("/") ||
    route.startsWith("//") ||
    route.includes("\\") ||
    hasControlCharacters(route)
  ) {
    console.error("Refusing invalid internal navigation target:", route);
    return null;
  }

  try {
    if (hasControlCharacters(decodeURI(route))) {
      console.error("Refusing invalid internal navigation target:", route);
      return null;
    }

    const parsedRoute = new URL(route, INTERNAL_ROUTE_ORIGIN);
    if (parsedRoute.origin !== INTERNAL_ROUTE_ORIGIN) {
      console.error("Refusing invalid internal navigation target:", route);
      return null;
    }
  } catch (error) {
    console.error("Refusing invalid internal navigation target:", route, error);
    return null;
  }

  return route;
}
