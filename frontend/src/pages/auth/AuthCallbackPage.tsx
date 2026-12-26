import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { AuthSkeleton } from "../../components/common/AuthSkeleton";
import { useAuth } from "../../context/AuthContext";
import { POST_LOGIN_REDIRECT_KEY } from "./LoginPage";

function consumePostLoginRedirect(): string {
  try {
    const saved = window.sessionStorage.getItem(POST_LOGIN_REDIRECT_KEY);
    window.sessionStorage.removeItem(POST_LOGIN_REDIRECT_KEY);
    if (
      saved &&
      saved.startsWith("/") &&
      !saved.startsWith("//") &&
      saved !== "/login" &&
      saved !== "/auth/callback"
    ) {
      return saved;
    }
  } catch {
    // Ignore storage errors.
  }
  return "/app";
}

export function AuthCallbackPage() {
  const { completeOAuthCallback } = useAuth();
  const navigate = useNavigate();
  const handledRef = useRef(false);

  useEffect(() => {
    if (handledRef.current) {
      return;
    }
    handledRef.current = true;

    void completeOAuthCallback().then((result) => {
      if (result.ok) {
        navigate(consumePostLoginRedirect(), { replace: true });
      } else {
        navigate("/login", { replace: true });
      }
    });
  }, [completeOAuthCallback, navigate]);

  return <AuthSkeleton label="Completing sign-in" />;
}
