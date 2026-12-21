import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import {
  ArrowRight,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  ShieldCheck,
  AlertCircle,
  Info,
  Building2,
  Wrench,
  ClipboardCheck,
  HardHat,
  Settings,
  LoaderCircle,
} from "lucide-react";

import api from "../../../services/api";
import "../styles/login.css";

// ==========================================
// ROLE BASED ROUTING
// ==========================================

const ROLE_ROUTES = {
  ADMIN: "/admin/dashboard",
  SUPER_ADMIN: "/admin/dashboard",
  BLOCK_ADMIN: "/block-admin/dashboard",
  HOSTEL_DIRECTOR: "/hostel-director/dashboard",
  WARDEN: "/warden/dashboard",
  MAINTENANCE_MANAGER: "/maintenance/dashboard",
  STORE_MANAGER: "/store/dashboard",
  ASSISTANT_STORE_MANAGER: "/store/dashboard",
  MESS_MANAGER: "/mess/dashboard",
  STUDENT: "/dashboard",
  TECHNICIAN: "/worker/dashboard",
  WORKER: "/worker/dashboard",
};

// ==========================================
// BRAND LOGO
// ==========================================

function BrandLogo() {
  return (
    <div className="aml-brand">
      <svg
        className="aml-logo"
        viewBox="0 0 80 80"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient
            id="amlLogoGold"
            x1="0"
            y1="0"
            x2="80"
            y2="80"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#fff1c7" />
            <stop offset=".45" stopColor="#d9af63" />
            <stop offset="1" stopColor="#98601c" />
          </linearGradient>
        </defs>

        <path
          d="M10 67V35L40 12L70 35V67"
          stroke="url(#amlLogoGold)"
          strokeWidth="6"
          strokeLinejoin="round"
        />

        <path
          d="M24 67V43L40 30V67M53 67V42L40 30"
          stroke="url(#amlLogoGold)"
          strokeWidth="6"
          strokeLinejoin="round"
        />

        <path d="M10 48L24 37" stroke="#fff4da" strokeWidth="5" />
      </svg>

      <div className="aml-brand-name">
        AMIMAINT<span>.</span>
      </div>

      <div className="aml-brand-subtitle">
        Amity Maintenance Management System
      </div>
    </div>
  );
}

// ==========================================
// BACKGROUND ARTWORK
// ==========================================

function BackgroundArtwork() {
  return (
    <div className="aml-artwork" aria-hidden="true">
      <div className="aml-watermark">AMIMAINT.</div>

      <div className="aml-orbit aml-orbit-one" />
      <div className="aml-orbit aml-orbit-two" />
      <div className="aml-orbit aml-orbit-three" />

      <div className="aml-star aml-star-one" />
      <div className="aml-star aml-star-two" />
      <div className="aml-star aml-star-three" />

      <ClipboardCheck className="aml-art-icon aml-icon-one" />

      <Wrench className="aml-art-icon aml-icon-two" />

      <HardHat className="aml-art-icon aml-icon-three" />

      <Settings className="aml-art-icon aml-icon-four" />

      <Building2 className="aml-art-icon aml-icon-five" />

      <svg className="aml-building-art" viewBox="0 0 600 250" fill="none">
        <g stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round">
          <path d="M20 240H590" />
          <path d="M65 240V115L180 55L290 115V240" />
          <path d="M180 55V240" />
          <path d="M290 240V90L405 25L525 90V240" />
          <path d="M405 25V240" />
          <path d="M525 240V150L570 125V240" />

          {[0, 1, 2, 3].map((i) => (
            <g key={i}>
              <path d={`M85 ${135 + i * 24}L160 ${98 + i * 24}`} />
              <path d={`M200 ${98 + i * 24}L270 ${135 + i * 24}`} />
              <path d={`M310 ${110 + i * 30}L385 ${68 + i * 30}`} />
              <path d={`M425 ${68 + i * 30}L505 ${110 + i * 30}`} />
            </g>
          ))}
        </g>
      </svg>

      <svg
        className="aml-gold-wave"
        viewBox="0 0 1000 350"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="amlWaveGold">
            <stop stopColor="#815018" />
            <stop offset=".3" stopColor="#d5a34b" />
            <stop offset=".52" stopColor="#fff1bd" />
            <stop offset=".72" stopColor="#b27a2a" />
            <stop offset="1" stopColor="#e8c987" />
          </linearGradient>

          <linearGradient id="amlWaveIvory" x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="#f9f0e1" />
            <stop offset="1" stopColor="#e5d5bc" />
          </linearGradient>
        </defs>

        <path
          d="M0 280C340 310 660 5 1000 20V350H0Z"
          fill="url(#amlWaveGold)"
        />

        <path
          d="M0 300C340 330 660 30 1000 45V350H0Z"
          fill="url(#amlWaveIvory)"
        />

        <path
          d="M0 330C340 345 700 100 1000 95V350H0Z"
          fill="#fffaf1"
          opacity=".65"
        />
      </svg>
    </div>
  );
}

// ==========================================
// LOGIN COMPONENT
// ==========================================

export default function Login() {
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [alert, setAlert] = useState(null);

  // ========================================
  // LOGIN HANDLER
  // ========================================

  const handleLogin = async (event) => {
    event.preventDefault();

    if (loading) return;

    setAlert(null);

    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail || !password) {
      setAlert({
        type: "error",
        text: "Please enter your email and password.",
      });

      return;
    }

    setLoading(true);

    try {
      const response = await api.post("/auth/login", {
        email: cleanEmail,
        password,
      });

      const auth = response.data?.data || response.data;

      const user = auth?.user;
      const token = auth?.token;

      if (!user || !token) {
        throw new Error(
          "Login response is incomplete. Please contact the administrator.",
        );
      }

      const role = String(user.role || "")
        .trim()
        .toUpperCase();

      // STUDENT HOSTEL APPROVAL

      if (
        role === "STUDENT" &&
        user.isHosteller &&
        (user.isApproved === false || user.permissionPending === true)
      ) {
        setAlert({
          type: "warning",
          text: "Your hostel account is waiting for Warden approval.",
        });

        return;
      }

      // BLOCK ADMIN VALIDATION

      if (role === "BLOCK_ADMIN" && !user.assignedBlock) {
        throw new Error(
          "No Academic Block is assigned to your account. Please contact Admin.",
        );
      }

      // LEGACY WORKER MIGRATION

      if (role === "WORKER") {
        throw new Error(
          "Your legacy Worker account must be upgraded by the Maintenance Manager before login.",
        );
      }

      // DASHBOARD MAPPING

      const destination = ROLE_ROUTES[role];

      if (!destination) {
        throw new Error("No dashboard is configured for your account role.");
      }

      // STORE SESSION

      const storedUser = {
        ...user,
        role,
      };

      localStorage.setItem("token", token);

      localStorage.setItem("user", JSON.stringify(storedUser));

      localStorage.setItem("role", role);

      navigate(destination, {
        replace: true,
      });
    } catch (error) {
      const message =
        error?.response?.data?.message ||
        error?.message ||
        "Unable to sign in. Please check your credentials.";

      setAlert({
        type: "error",
        text: message,
      });
    } finally {
      setLoading(false);
    }
  };

  // ========================================
  // LOGIN UI
  // ========================================

  return (
    <main className="aml-page">
      <BackgroundArtwork />

      <div className="aml-layout">
        {/* LEFT BRANDING SECTION */}

        <section className="aml-brand-panel">
          <BrandLogo />

          <div className="aml-brand-content">
            <div className="aml-gold-line" />

            <h1>
              Excellence in
              <br />
              Campus <span>Maintenance.</span>
            </h1>

            <p>
              A unified digital platform for efficient maintenance operations,
              complaint management and campus infrastructure.
            </p>

            <div className="aml-brand-features">
              <div>
                <ShieldCheck size={19} />
                Secure Access
              </div>

              <div>
                <ClipboardCheck size={19} />
                Smart Management
              </div>

              <div>
                <Wrench size={19} />
                Efficient Operations
              </div>
            </div>
          </div>

          <div className="aml-brand-footer">
            AMI MAINT. — Campus Maintenance Management
          </div>
        </section>

        {/* RIGHT LOGIN SECTION */}

        <section className="aml-login-panel">
          <div className="aml-login-card">
            {/* SECURITY LABEL */}

            <div className="aml-security-label">
              <span className="aml-security-icon">
                <LockKeyhole size={18} />
              </span>

              <span>SECURE PORTAL</span>
            </div>

            {/* HEADING */}

            <header className="aml-card-header">
              <h2>Welcome Back.</h2>

              <p>Sign in to access your AMI MAINT. workspace.</p>
            </header>

            {/* ALERT */}

            {alert && (
              <div
                role="alert"
                aria-live="polite"
                className={`aml-alert aml-alert--${alert.type}`}
              >
                {alert.type === "warning" ? (
                  <Info size={19} />
                ) : (
                  <AlertCircle size={19} />
                )}

                <span>{alert.text}</span>
              </div>
            )}

            {/* LOGIN FORM */}

            <form onSubmit={handleLogin} className="aml-form">
              {/* EMAIL */}

              <div className="aml-field">
                <label htmlFor="aml-email">Registered Email</label>

                <div className="aml-input-wrapper">
                  <Mail size={19} />

                  <input
                    id="aml-email"
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="Enter your registered email"
                    autoComplete="email"
                    required
                    disabled={loading}
                  />
                </div>
              </div>

              {/* PASSWORD */}

              <div className="aml-field">
                <label htmlFor="aml-password">Password</label>

                <div className="aml-input-wrapper">
                  <LockKeyhole size={19} />

                  <input
                    id="aml-password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Enter your password"
                    autoComplete="current-password"
                    required
                    disabled={loading}
                  />

                  <button
                    type="button"
                    className="aml-password-toggle"
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword((current) => !current)}
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              {/* SECURITY AND FORGOT PASSWORD */}

              <div className="aml-form-options">
                <span className="aml-protected">
                  <ShieldCheck size={15} />
                  Protected access
                </span>

                <Link to="/forgot-password">Forgot Password?</Link>
              </div>

              {/* SIGN IN BUTTON */}

              <button
                type="submit"
                className="aml-submit-button"
                disabled={loading}
              >
                {loading ? (
                  <>
                    <LoaderCircle size={19} className="aml-spinner" />
                    Signing in...
                  </>
                ) : (
                  <>
                    Sign In
                    <ArrowRight size={20} />
                  </>
                )}
              </button>

              {/* REGISTER LINK */}

              <div className="aml-register-row">
                <span>New Student?</span>

                <Link to="/register">
                  Create an Account
                  <ArrowRight size={15} />
                </Link>
              </div>

              {/* TECHNICIAN INFORMATION */}

              <div className="aml-account-note">
                <Info size={15} />

                <p>
                  Technician accounts are created by the Maintenance Manager.
                  Please use your assigned email and password.
                </p>
              </div>
            </form>
          </div>

          <footer className="aml-login-footer">
            <ShieldCheck size={14} />
            Secure University Maintenance Portal
          </footer>
        </section>
      </div>
    </main>
  );
}
