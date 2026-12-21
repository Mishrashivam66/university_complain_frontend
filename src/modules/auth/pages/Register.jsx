import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Building2,
  CheckCircle2,
  ChevronDown,
  Eye,
  EyeOff,
  GraduationCap,
  LockKeyhole,
  Mail,
  ShieldCheck,
  UserRound,
} from "lucide-react";

import api from "../../../services/api";
import "../styles/amimaint-register-exact.css";

// ==========================================
// LIVE INDIAN TIME
// ==========================================

const formatIndianTime = (date) => {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
};

// ==========================================
// INITIAL FORM
// ==========================================

const INITIAL = {
  name: "",
  amizoneId: "",
  email: "",
  password: "",
  confirmPassword: "",
  isHosteller: false,
  hostel: "",
  floor: "",
  pocket: "",
  roomNumber: "",
};

const LEGACY_HOSTELS = ["H1", "H2", "H3", "H4", "H5"].map((name) => ({
  value: name,
  label: name,
}));

const DEFAULT_FLOORS = [
  { value: "GROUND", label: "Ground Floor" },
  { value: "FIRST", label: "First Floor" },
  { value: "SECOND", label: "Second Floor" },
  { value: "THIRD", label: "Third Floor" },
];

// ==========================================
// NORMALIZE HOSTELS
// ==========================================

const normalizeHostels = (payload) => {
  const root = payload?.data ?? payload;

  const list = Array.isArray(root)
    ? root
    : (root?.hostels ?? root?.items ?? []);

  if (!Array.isArray(list)) return [];

  return list
    .filter(
      (item) =>
        typeof item === "string" ||
        (item && item.isActive !== false && item.isDeleted !== true),
    )
    .map((item) =>
      typeof item === "string"
        ? {
            value: item,
            label: item,
          }
        : {
            value: String(
              item.code || item.hostelCode || item.name || "",
            ).trim(),

            label: item.name || item.hostelName || item.code || "Hostel",

            floors: item.floors,
          },
    )
    .filter((item) => item.value);
};

const normalizeFloors = (floors) => {
  if (!Array.isArray(floors) || !floors.length) {
    return DEFAULT_FLOORS;
  }

  return floors
    .map((item) =>
      typeof item === "string"
        ? {
            value: item,
            label: item,
          }
        : {
            value: String(item.value || item.code || item.name || ""),

            label: String(item.label || item.name || item.value || "Floor"),
          },
    )
    .filter((item) => item.value);
};

// ==========================================
// REUSABLE FIELD
// ==========================================

function Field({ label, id, icon: Icon, wide = false, children }) {
  return (
    <div className={`amm-field ${wide ? "amm-field--wide" : ""}`}>
      <label htmlFor={id}>{label}</label>

      <div className="amm-input-wrap">
        <Icon size={17} aria-hidden="true" />

        {children}
      </div>
    </div>
  );
}

// ==========================================
// REGISTRATION COMPONENT
// ==========================================

export default function Register() {
  const navigate = useNavigate();

  const redirectTimer = useRef(null);
  const phoneScrollRef = useRef(null);
  const formCardRef = useRef(null);
  const submittingRef = useRef(false);

  // ========================================
  // STATES
  // ========================================

  const [form, setForm] = useState(INITIAL);

  const [hostels, setHostels] = useState(LEGACY_HOSTELS);

  const [hostelLoading, setHostelLoading] = useState(false);

  const [hostelError, setHostelError] = useState("");

  const [loading, setLoading] = useState(false);

  const [registered, setRegistered] = useState(false);

  const [alert, setAlert] = useState(null);

  const [showPassword, setShowPassword] = useState(false);

  const [showConfirm, setShowConfirm] = useState(false);

  const [showScrollCue, setShowScrollCue] = useState(false);

  const [liveTime, setLiveTime] = useState(() => formatIndianTime(new Date()));

  // ========================================
  // LIVE CLOCK
  // ========================================

  useEffect(() => {
    const updateClock = () => {
      setLiveTime(formatIndianTime(new Date()));
    };

    updateClock();

    const interval = window.setInterval(updateClock, 15000);

    document.addEventListener("visibilitychange", updateClock);

    return () => {
      window.clearInterval(interval);

      document.removeEventListener("visibilitychange", updateClock);
    };
  }, []);

  // ========================================
  // TIMER CLEANUP
  // ========================================

  useEffect(() => {
    return () => {
      if (redirectTimer.current) {
        clearTimeout(redirectTimer.current);
      }
    };
  }, []);

  // ========================================
  // FETCH HOSTELS
  // ========================================

  useEffect(() => {
    const endpoint = import.meta.env.VITE_PUBLIC_HOSTELS_ENDPOINT;

    if (!endpoint) return;

    const controller = new AbortController();

    const loadHostels = async () => {
      setHostelLoading(true);
      setHostelError("");

      try {
        const { data } = await api.get(endpoint, {
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;

        const options = normalizeHostels(data);

        setHostels(options);

        if (!options.length) {
          setHostelError("No active hostels found. Contact Admin.");
        }
      } catch {
        if (controller.signal.aborted) return;

        setHostels([]);

        setHostelError("Unable to load hostels. Please try again later.");
      } finally {
        if (!controller.signal.aborted) {
          setHostelLoading(false);
        }
      }
    };

    loadHostels();

    return () => controller.abort();
  }, []);

  // ========================================
  // PHONE SCROLL DETECTION
  // ========================================

  useEffect(() => {
    const panel = phoneScrollRef.current;

    if (!panel) return;

    const updateScrollCue = () => {
      const desktop = window.matchMedia("(min-width: 1024px)").matches;

      const remaining =
        panel.scrollHeight - panel.scrollTop - panel.clientHeight;

      setShowScrollCue(desktop && remaining > 24);
    };

    updateScrollCue();

    panel.addEventListener("scroll", updateScrollCue, { passive: true });

    window.addEventListener("resize", updateScrollCue);

    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(updateScrollCue)
        : null;

    observer?.observe(panel);

    if (formCardRef.current) {
      observer?.observe(formCardRef.current);
    }

    return () => {
      panel.removeEventListener("scroll", updateScrollCue);

      window.removeEventListener("resize", updateScrollCue);

      observer?.disconnect();
    };
  }, [form.isHosteller, alert, loading]);

  // ========================================
  // SCROLL BUTTON
  // ========================================

  const scrollForMore = () => {
    const panel = phoneScrollRef.current;

    if (!panel) return;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    panel.scrollBy({
      top: Math.max(260, panel.clientHeight * 0.66),

      behavior: reducedMotion ? "auto" : "smooth",
    });
  };

  // ========================================
  // SHOW VALIDATION MESSAGE
  // ========================================

  useEffect(() => {
    if (!alert) return;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    const behavior = reducedMotion ? "auto" : "smooth";

    if (window.matchMedia("(min-width: 1024px)").matches) {
      phoneScrollRef.current?.scrollTo({
        top: 0,
        behavior,
      });
    } else {
      formCardRef.current?.scrollIntoView({
        behavior,
        block: "start",
      });
    }
  }, [alert]);

  // ========================================
  // HOSTEL FLOOR OPTIONS
  // ========================================

  const selectedHostel = useMemo(
    () => hostels.find((item) => item.value === form.hostel),
    [hostels, form.hostel],
  );

  const floors = useMemo(
    () => normalizeFloors(selectedHostel?.floors),
    [selectedHostel],
  );

  // ========================================
  // HANDLE FORM CHANGE
  // ========================================

  const handleChange = (event) => {
    const { name, type, checked, value } = event.target;

    setAlert(null);

    setForm((prev) => ({
      ...prev,

      [name]: type === "checkbox" ? checked : value,

      ...(name === "hostel"
        ? {
            floor: "",
            pocket: "",
            roomNumber: "",
          }
        : {}),

      ...(name === "isHosteller" && !checked
        ? {
            hostel: "",
            floor: "",
            pocket: "",
            roomNumber: "",
          }
        : {}),
    }));
  };

  // ========================================
  // REGISTRATION SUBMIT
  // ========================================

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (submittingRef.current || loading || registered) {
      return;
    }

    setAlert(null);

    if (!form.name.trim() || !form.amizoneId.trim() || !form.email.trim()) {
      setAlert({
        type: "error",
        text: "Please complete all required fields.",
      });

      return;
    }

    if (form.password.length < 8) {
      setAlert({
        type: "error",
        text: "Password must contain at least 8 characters.",
      });

      return;
    }

    if (form.password !== form.confirmPassword) {
      setAlert({
        type: "error",
        text: "Password and confirm password do not match.",
      });

      return;
    }

    if (form.isHosteller) {
      if (!hostels.some((item) => item.value === form.hostel)) {
        setAlert({
          type: "error",
          text: "Please select a valid hostel.",
        });

        return;
      }

      if (!form.floor || !form.pocket.trim() || !form.roomNumber.trim()) {
        setAlert({
          type: "error",
          text: "Please complete all hostel details.",
        });

        return;
      }
    }

    const payload = {
      name: form.name.trim(),

      amizoneId: form.amizoneId.trim(),

      email: form.email.trim().toLowerCase(),

      password: form.password,

      role: "STUDENT",

      isHosteller: form.isHosteller,

      ...(form.isHosteller
        ? {
            hostel: form.hostel,
            floor: form.floor,
            pocket: form.pocket.trim(),
            roomNumber: form.roomNumber.trim(),
          }
        : {}),
    };

    submittingRef.current = true;
    setLoading(true);

    try {
      const response = await api.post("/auth/register", payload);

      const registeredEmail = payload.email;

      setRegistered(true);

      setAlert({
        type: "success",

        text:
          response.data?.message ||
          "Registration successful. Continue to OTP verification.",
      });

      setForm(INITIAL);

      redirectTimer.current = setTimeout(() => {
        navigate("/verify-otp", {
          state: {
            email: registeredEmail,
          },
        });
      }, 1000);
    } catch (error) {
      setAlert({
        type: "error",

        text:
          error.response?.data?.message ||
          error.message ||
          "Registration failed. Please try again.",
      });
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  // ========================================
  // PAGE UI
  // ========================================

  return (
    <div className="amm-register-page">
      {/* ==================================
          ORIGINAL LEFT BACKGROUND
      ================================== */}

      <aside
        className="amm-visual"
        aria-label="AMIMAINT campus maintenance platform"
      >
        <div className="amm-mobile-hero">
          <Link to="/" className="amm-mobile-brand">
            <Building2 size={32} />

            <div>
              <strong>
                AMIMAINT<span>.</span>
              </strong>

              <small>Campus Maintenance System</small>
            </div>
          </Link>

          <span className="amm-mobile-kicker">CAMPUS MAINTENANCE PLATFORM</span>

          <h1>
            Build a Better Campus Experience <em>with AMIMAINT.</em>
          </h1>
        </div>
      </aside>

      {/* ==================================
          RIGHT REGISTRATION WORKSPACE
      ================================== */}

      <main className="amm-workspace">
        <Link to="/" className="amm-back">
          <ArrowLeft size={17} />
          Back to Home
        </Link>

        <div className="amm-phone">
          <div className="amm-phone-frame">
            <div className="amm-screen">
              {/* LIVE PHONE STATUS BAR */}

              <div
                className="amm-status"
                aria-label={`Current India time ${liveTime} IST`}
              >
                <span className="amm-live-clock">{liveTime}</span>

                <span className="amm-dynamic-island" aria-hidden="true" />

                <span className="amm-status-signals">IST</span>
              </div>

              {/* SCROLLABLE SCREEN */}

              <div
                className="amm-screen-scroll"
                ref={phoneScrollRef}
                tabIndex={0}
                aria-label="Student registration form"
              >
                {/* COMPACT BRANDING */}

                <div className="amm-screen-brand">
                  <span className="amm-screen-symbol">
                    <Building2 size={27} strokeWidth={1.8} />
                  </span>

                  <div className="amm-screen-brand-copy">
                    <strong>
                      AMIMAINT<span>.</span>
                    </strong>

                    <small>Campus Maintenance System</small>
                  </div>
                </div>

                {/* REGISTRATION CARD */}

                <section
                  className="amm-form-card"
                  ref={formCardRef}
                  aria-labelledby="amm-register-title"
                >
                  <div className="amm-kicker">
                    <GraduationCap size={15} />
                    CAMPUS ACCOUNT REGISTRATION
                  </div>

                  <h2 id="amm-register-title">
                    Create your
                    <br />
                    <strong>AMIMAINT.</strong> <em>account.</em>
                  </h2>

                  <p className="amm-intro">
                    Register to access the campus maintenance platform and
                    raise, track, and manage your requests.
                  </p>

                  {/* FORM */}

                  <form className="amm-form" onSubmit={handleSubmit}>
                    {/* ALERT MESSAGE */}

                    {alert && (
                      <div
                        className={`amm-alert amm-alert--${alert.type}`}
                        role="alert"
                      >
                        {alert.type === "success" ? (
                          <CheckCircle2 size={18} />
                        ) : (
                          <AlertCircle size={18} />
                        )}

                        <span>{alert.text}</span>
                      </div>
                    )}

                    <div className="amm-grid">
                      {/* FULL NAME */}

                      <Field
                        id="amm-name"
                        label="Full Name *"
                        icon={UserRound}
                        wide
                      >
                        <input
                          id="amm-name"
                          name="name"
                          value={form.name}
                          onChange={handleChange}
                          placeholder="Enter your full name"
                          autoComplete="name"
                          maxLength={100}
                          required
                        />
                      </Field>

                      {/* AMIZONE ID */}

                      <Field
                        id="amm-amizone"
                        label="Amizone ID *"
                        icon={BadgeCheck}
                        wide
                      >
                        <input
                          id="amm-amizone"
                          name="amizoneId"
                          value={form.amizoneId}
                          onChange={handleChange}
                          placeholder="Enter your Amizone ID"
                          autoComplete="off"
                          required
                        />
                      </Field>

                      {/* EMAIL */}

                      <Field
                        id="amm-email"
                        label="Amity Email *"
                        icon={Mail}
                        wide
                      >
                        <input
                          id="amm-email"
                          type="email"
                          name="email"
                          value={form.email}
                          onChange={handleChange}
                          placeholder="e.g. name@amity.edu"
                          autoComplete="email"
                          required
                        />
                      </Field>

                      {/* PASSWORD */}

                      <Field
                        id="amm-pass"
                        label="Password *"
                        icon={LockKeyhole}
                      >
                        <input
                          id="amm-pass"
                          type={showPassword ? "text" : "password"}
                          name="password"
                          value={form.password}
                          onChange={handleChange}
                          placeholder="Password"
                          autoComplete="new-password"
                          minLength={8}
                          className="amm-input-toggle"
                          required
                        />

                        <button
                          type="button"
                          className="amm-eye"
                          aria-label={
                            showPassword ? "Hide password" : "Show password"
                          }
                          onClick={() => setShowPassword((prev) => !prev)}
                        >
                          {showPassword ? (
                            <EyeOff size={16} />
                          ) : (
                            <Eye size={16} />
                          )}
                        </button>
                      </Field>

                      {/* CONFIRM PASSWORD */}

                      <Field
                        id="amm-confirm"
                        label="Confirm Password *"
                        icon={LockKeyhole}
                      >
                        <input
                          id="amm-confirm"
                          type={showConfirm ? "text" : "password"}
                          name="confirmPassword"
                          value={form.confirmPassword}
                          onChange={handleChange}
                          placeholder="Confirm password"
                          autoComplete="new-password"
                          minLength={8}
                          className="amm-input-toggle"
                          required
                        />

                        <button
                          type="button"
                          className="amm-eye"
                          aria-label={
                            showConfirm ? "Hide password" : "Show password"
                          }
                          onClick={() => setShowConfirm((prev) => !prev)}
                        >
                          {showConfirm ? (
                            <EyeOff size={16} />
                          ) : (
                            <Eye size={16} />
                          )}
                        </button>
                      </Field>
                    </div>

                    {/* PASSWORD NOTE */}

                    <p className="amm-password-note">
                      Password must contain at least 8 characters.
                    </p>

                    {/* HOSTELLER CHECKBOX */}

                    <label className="amm-hostel-checkbox">
                      <input
                        type="checkbox"
                        name="isHosteller"
                        checked={form.isHosteller}
                        onChange={handleChange}
                      />

                      <span>
                        <strong>I am a hosteller</strong>

                        <small>
                          Hostel accounts require Warden approval before access.
                        </small>
                      </span>
                    </label>

                    {/* HOSTEL INFORMATION */}

                    {form.isHosteller && (
                      <div className="amm-hostel-panel">
                        <div className="amm-hostel-title">
                          <Building2 size={17} />
                          Hostel Information
                        </div>

                        <div className="amm-grid">
                          <Field
                            id="amm-hostel"
                            label="Hostel *"
                            icon={Building2}
                          >
                            <select
                              id="amm-hostel"
                              name="hostel"
                              value={form.hostel}
                              onChange={handleChange}
                              disabled={hostelLoading || !hostels.length}
                              required
                            >
                              <option value="">
                                {hostelLoading ? "Loading..." : "Select hostel"}
                              </option>

                              {hostels.map((item) => (
                                <option key={item.value} value={item.value}>
                                  {item.label}
                                </option>
                              ))}
                            </select>
                          </Field>

                          <Field
                            id="amm-floor"
                            label="Floor *"
                            icon={Building2}
                          >
                            <select
                              id="amm-floor"
                              name="floor"
                              value={form.floor}
                              onChange={handleChange}
                              disabled={!form.hostel}
                              required
                            >
                              <option value="">Select floor</option>

                              {floors.map((item) => (
                                <option key={item.value} value={item.value}>
                                  {item.label}
                                </option>
                              ))}
                            </select>
                          </Field>

                          <Field
                            id="amm-pocket"
                            label="Pocket / Wing *"
                            icon={Building2}
                          >
                            <input
                              id="amm-pocket"
                              name="pocket"
                              value={form.pocket}
                              onChange={handleChange}
                              placeholder="e.g. G1"
                              required
                            />
                          </Field>

                          <Field
                            id="amm-room"
                            label="Room Number *"
                            icon={Building2}
                          >
                            <input
                              id="amm-room"
                              name="roomNumber"
                              value={form.roomNumber}
                              onChange={handleChange}
                              placeholder="Room number"
                              required
                            />
                          </Field>
                        </div>

                        {hostelError && (
                          <p className="amm-hostel-error">{hostelError}</p>
                        )}
                      </div>
                    )}

                    {/* CREATE ACCOUNT */}

                    <button
                      type="submit"
                      className="amm-submit"
                      disabled={
                        loading ||
                        registered ||
                        (form.isHosteller && (hostelLoading || !hostels.length))
                      }
                    >
                      {loading ? (
                        <>
                          <span className="amm-spinner" />
                          Creating Account...
                        </>
                      ) : registered ? (
                        <>
                          <CheckCircle2 size={18} />
                          Account Created
                        </>
                      ) : (
                        <>
                          Create Account
                          <ArrowRight size={18} />
                        </>
                      )}
                    </button>

                    {/* LOGIN LINK */}

                    <div className="amm-login-link">
                      <span>Already have an account?</span>

                      <Link to="/login">
                        Sign In
                        <ArrowRight size={15} />
                      </Link>
                    </div>

                    {/* SECURITY NOTE */}

                    <p className="amm-security-note">
                      <ShieldCheck size={14} />
                      Secure student registration · OTP verification
                    </p>
                  </form>
                </section>
              </div>

              {/* SCROLL INDICATOR */}

              {showScrollCue && (
                <button
                  type="button"
                  className="amm-scroll-cue"
                  onClick={scrollForMore}
                  aria-label="Scroll down to complete registration"
                >
                  Scroll to complete
                  <ChevronDown size={15} />
                </button>
              )}

              {/* PHONE HOME INDICATOR */}

              <div className="amm-home-indicator" aria-hidden="true" />
            </div>
          </div>
        </div>

        <p className="amm-page-note">
          Student registration only · Staff accounts are provided by authorized
          administrators.
        </p>
      </main>
    </div>
  );
}
