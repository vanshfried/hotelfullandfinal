
import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import styles from "./styles/Admin.module.css";
import { adminApi } from "../services/api";

const AdminLogin = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const [form, setForm] = useState({
    email: "",
    password: "",
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();

    setError("");
    setLoading(true);

    try {
      const response = await adminApi.login({
        email: form.email.trim().toLowerCase(),
        password: form.password,
      });

      if (!response.success || !response.admin) {
        throw new Error(response.message || "Admin login failed.");
      }

      // Backend sets the HTTP-only adminToken cookie.
      // No JWT is stored in localStorage.

      const destination = location.state?.from;

      navigate(
        destination
          ? `${destination.pathname}${destination.search || ""}${destination.hash || ""}`
          : "/admin",
        { replace: true }
      );
    } catch (err) {
      setError(err.message || "Unable to login. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.loginPage}>
      <form className={styles.loginCard} onSubmit={handleSubmit}>
        <h1>Admin Login</h1>
        <p>Manage rooms and their status</p>

        {error && <div className={styles.error}>{error}</div>}

        <label>
          Email
          <input
            type="email"
            value={form.email}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, email: e.target.value }))
            }
            autoComplete="username"
            required
          />
        </label>

        <label>
          Password
          <input
            type="password"
            value={form.password}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, password: e.target.value }))
            }
            autoComplete="current-password"
            required
          />
        </label>

        <button
          type="submit"
          className={styles.primaryBtn}
          disabled={loading}
        >
          {loading ? "Signing in..." : "Sign in"}
        </button>
      </form>
    </div>
  );
};

export default AdminLogin;
