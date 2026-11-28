import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import styles from "./styles/AuthPage.module.css";
import { authApi } from "../services/api";

const AuthPage = () => {
  const [mode, setMode] = useState("login");
  const navigate = useNavigate();
  const location = useLocation();
  const [formData, setFormData] = useState({
    name: "",
    phone: "",
    email: "",
    password: "",
    confirmPassword: "",
  });

  const [loginMethod, setLoginMethod] = useState("email");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const isRegister = mode === "register";

  const handleChange = (e) => {
    const { name, value } = e.target;

    if (name === "phone") {
      const digits = value.replace(/\D/g, "").slice(0, 10);

      setFormData((prev) => ({
        ...prev,
        phone: digits,
      }));

      return;
    }

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  // -------------------------
  // FORM SUBMISSION
  // -------------------------

  const handleSubmit = async (e) => {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (isRegister) {
      if (!/^[6-9]\d{9}$/.test(formData.phone)) {
        setError("Enter a valid 10-digit Indian mobile number.");
        return;
      }

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
        setError("Enter a valid email address.");
        return;
      }

      if (formData.password !== formData.confirmPassword) {
        setError("Passwords do not match.");
        return;
      }

      if (formData.password.length < 8) {
        setError("Password must be at least 8 characters.");
        return;
      }
    }

    let credentials;

    if (isRegister) {
      credentials = {
        name: formData.name.trim(),
        email: formData.email.trim().toLowerCase(),
        phone: formData.phone,
        password: formData.password,
      };
    } else {
      credentials = {
        identifier:
          loginMethod === "email"
            ? formData.email.trim().toLowerCase()
            : formData.phone,
        password: formData.password,
      };
    }

    if (
      !isRegister &&
      loginMethod === "phone" &&
      !/^[6-9]\d{9}$/.test(formData.phone)
    ) {
      setError("Enter a valid 10-digit Indian mobile number.");
      return;
    }

    setLoading(true);

    try {
      const response = isRegister
        ? await authApi.register(credentials)
        : await authApi.login(credentials);

      // The backend now sets an HTTP-only cookie.
      // No JWT token is returned to JavaScript.

      if (!response.success || !response.customer) {
        throw new Error(response.message || "Authentication failed.");
      }

      // Temporary compatibility for existing components
      // that read customer profile information from localStorage.
      localStorage.setItem("gsx_customer", JSON.stringify(response.customer));

      // Remove the old JWT token if one exists.
      localStorage.removeItem("gsx_token");

      setSuccess(
        response.message ||
          (isRegister ? "Account created successfully!" : "Login successful!"),
      );

      console.log("Authenticated customer:", response.customer);

      const destination = location.state?.from;

      navigate(
        destination
          ? `${destination.pathname}${destination.search || ""}${destination.hash || ""}`
          : "/",
        { replace: true },
      );
    } catch (err) {
      console.error("Authentication error:", err);

      setError(err.message || "Unable to connect to the server.");
    } finally {
      setLoading(false);
    }
  };

  // -------------------------
  // SWITCH LOGIN / REGISTER
  // -------------------------

  const switchMode = (newMode) => {
    setMode(newMode);

    setError("");
    setSuccess("");

    setFormData({
      name: "",
      phone: "",
      email: "",
      password: "",
      confirmPassword: "",
    });
  };

  // -------------------------
  // UI
  // -------------------------

  return (
    <div className={styles.page}>
      <div className={styles.authCard}>
        <div className={styles.header}>
          <h1>Welcome to Patnitop Hills</h1>

          <p>
            {isRegister
              ? "Create your account to get started."
              : "Sign in to continue to your account."}
          </p>
        </div>

        <div className={styles.toggle}>
          <button
            type="button"
            className={mode === "login" ? styles.activeTab : ""}
            onClick={() => switchMode("login")}
          >
            Login
          </button>

          <button
            type="button"
            className={mode === "register" ? styles.activeTab : ""}
            onClick={() => switchMode("register")}
          >
            Register
          </button>
        </div>

        <form onSubmit={handleSubmit} className={styles.form}>
          {isRegister && (
            <>
              <div className={styles.field}>
                <label>Full Name</label>

                <input
                  type="text"
                  name="name"
                  placeholder="Enter your full name"
                  value={formData.name}
                  onChange={handleChange}
                  required
                  autoComplete="name"
                  minLength={2}
                  maxLength={100}
                />
              </div>

              <div className={styles.field}>
                <label>Mobile Number</label>

                <div className={styles.phoneInput}>
                  <span>+91</span>

                  <input
                    type="tel"
                    name="phone"
                    placeholder="10-digit mobile number"
                    value={formData.phone}
                    onChange={handleChange}
                    inputMode="numeric"
                    maxLength={10}
                    pattern="[6-9][0-9]{9}"
                    required
                    autoComplete="tel-national"
                  />
                </div>
              </div>

              <div className={styles.field}>
                <label>Email Address</label>

                <input
                  type="email"
                  name="email"
                  placeholder="Enter your email"
                  value={formData.email}
                  onChange={handleChange}
                  required
                  autoComplete="email"
                />
              </div>
            </>
          )}

          {!isRegister && (
            <>
              <div className={styles.field}>
                <label>Login With</label>

                <div className={styles.loginOptions}>
                  <button
                    type="button"
                    className={
                      loginMethod === "email" ? styles.selectedOption : ""
                    }
                    onClick={() => {
                      setLoginMethod("email");
                      setError("");
                    }}
                  >
                    Email
                  </button>

                  <button
                    type="button"
                    className={
                      loginMethod === "phone" ? styles.selectedOption : ""
                    }
                    onClick={() => {
                      setLoginMethod("phone");
                      setError("");
                    }}
                  >
                    Mobile Number
                  </button>
                </div>
              </div>

              <div className={styles.field}>
                <label>
                  {loginMethod === "email" ? "Email Address" : "Mobile Number"}
                </label>

                {loginMethod === "email" ? (
                  <input
                    type="email"
                    name="email"
                    placeholder="Enter your email"
                    value={formData.email}
                    onChange={handleChange}
                    required
                    autoComplete="username"
                  />
                ) : (
                  <div className={styles.phoneInput}>
                    <span>+91</span>

                    <input
                      type="tel"
                      name="phone"
                      placeholder="10-digit mobile number"
                      value={formData.phone}
                      onChange={handleChange}
                      inputMode="numeric"
                      maxLength={10}
                      pattern="[6-9][0-9]{9}"
                      required
                      autoComplete="username"
                    />
                  </div>
                )}
              </div>
            </>
          )}

          <div className={styles.field}>
            <label>Password</label>

            <input
              type="password"
              name="password"
              placeholder={
                isRegister ? "Create a password" : "Enter your password"
              }
              value={formData.password}
              onChange={handleChange}
              required
              minLength={8}
              maxLength={72}
              autoComplete={isRegister ? "new-password" : "current-password"}
            />
          </div>

          {isRegister && (
            <div className={styles.field}>
              <label>Confirm Password</label>

              <input
                type="password"
                name="confirmPassword"
                placeholder="Confirm your password"
                value={formData.confirmPassword}
                onChange={handleChange}
                required
                minLength={8}
                maxLength={72}
                autoComplete="new-password"
              />
            </div>
          )}

          {error && (
            <div className={`${styles.message} ${styles.errorMessage}`}>
              {error}
            </div>
          )}

          {success && (
            <div className={`${styles.message} ${styles.successMessage}`}>
              {success}
            </div>
          )}

          <button
            type="submit"
            className={styles.submitButton}
            disabled={loading}
          >
            {loading
              ? "Please wait..."
              : isRegister
                ? "Create Account"
                : "Login"}
          </button>
        </form>

        <div className={styles.footer}>
          {isRegister ? (
            <>
              Already have an account?{" "}
              <button type="button" onClick={() => switchMode("login")}>
                Login
              </button>
            </>
          ) : (
            <>
              Don't have an account?{" "}
              <button type="button" onClick={() => switchMode("register")}>
                Register
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default AuthPage;
