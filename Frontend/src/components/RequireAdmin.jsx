
import { useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { adminApi } from "../services/api";

function RequireAdmin({ children }) {
  const location = useLocation();

  const [authStatus, setAuthStatus] = useState("checking");

  useEffect(() => {
    let isMounted = true;

    const checkAdminSession = async () => {
      try {
        const response = await adminApi.me();

        if (!response.success || !response.admin) {
          throw new Error("Admin session not found");
        }

        if (isMounted) {
          setAuthStatus("authenticated");
        }
      } catch (error) {
        console.error("Admin session verification failed:", error);

        if (isMounted) {
          setAuthStatus("unauthenticated");
        }
      }
    };

    checkAdminSession();

    return () => {
      isMounted = false;
    };
  }, []);

  if (authStatus === "checking") {
    return (
      <div style={{ padding: "40px", textAlign: "center" }}>
        Verifying admin session...
      </div>
    );
  }

  if (authStatus === "unauthenticated") {
    return (
      <Navigate
        to="/admin/login"
        replace
        state={{ from: location }}
      />
    );
  }

  return children;
}

export default RequireAdmin;
