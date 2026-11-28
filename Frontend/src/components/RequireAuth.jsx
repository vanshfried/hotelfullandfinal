
import { useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { authApi } from "../services/api";

function RequireAuth({ children }) {
  const location = useLocation();

  const [authStatus, setAuthStatus] = useState("checking");

  useEffect(() => {
    let isMounted = true;

    const checkSession = async () => {
      try {
        const response = await authApi.getMe();

        if (!response.success || !response.customer) {
          throw new Error("Session not found");
        }

        if (isMounted) {
          setAuthStatus("authenticated");
        }
      } catch (error) {
        console.error("Session verification failed:", error);

        if (isMounted) {
          setAuthStatus("unauthenticated");
        }
      }
    };

    checkSession();

    return () => {
      isMounted = false;
    };
  }, []);

  // Wait until the backend verifies the cookie.
  if (authStatus === "checking") {
    return (
      <div style={{ padding: "40px", textAlign: "center" }}>
        Checking your session...
      </div>
    );
  }

  // Redirect unauthenticated customers to login.
  if (authStatus === "unauthenticated") {
    return (
      <Navigate
        to="/auth"
        replace
        state={{ from: location }}
      />
    );
  }

  return children;
}

export default RequireAuth;
