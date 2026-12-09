export type AuthDecision =
  | { action: "next" }
  | { action: "redirect"; pathname: string; params?: Record<string, string> }
  | { action: "unauthorized" };

export function isOpenPath(pathname: string) {
  return (
    pathname === "/" ||
    pathname === "/design" ||
    pathname === "/login" ||
    pathname === "/signup" ||
    pathname === "/s" ||
    pathname.startsWith("/s/") ||
    pathname.startsWith("/api/auth/") ||
    pathname === "/api/health"
  );
}

export function isAuthPage(pathname: string) {
  return pathname === "/login" || pathname === "/signup";
}

/** Signed-in users never return to the marketing page from Login/Signup. Desktop skips landing entirely. */
export function authNavigation(input: {
  pathname: string;
  search?: string;
  userId: string | null;
  desktop: boolean;
}): AuthDecision {
  const { pathname, userId, desktop } = input;
  const search = input.search || "";

  if (pathname.startsWith("/api/auth/") || pathname === "/api/health") {
    return { action: "next" };
  }

  if (userId) {
    if (isAuthPage(pathname) || (desktop && pathname === "/")) {
      return { action: "redirect", pathname: "/home" };
    }
    return { action: "next" };
  }

  if (desktop) {
    const next = pathname === "/" || isAuthPage(pathname) ? "/home" : `${pathname}${search}`;
    return { action: "redirect", pathname: "/api/auth/desktop", params: { next } };
  }

  if (isOpenPath(pathname)) {
    return { action: "next" };
  }

  if (pathname.startsWith("/api/")) {
    return { action: "unauthorized" };
  }

  return { action: "redirect", pathname: "/login", params: { next: pathname } };
}
