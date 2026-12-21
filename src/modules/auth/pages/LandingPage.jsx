import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Blocks,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  GraduationCap,
  Layers3,
  LockKeyhole,
  Menu,
  Package,
  ShieldCheck,
  UserRoundCog,
  UsersRound,
  Warehouse,
  Wrench,
  X,
  Zap,
  MapPin,
  Building2,
  Headset,
  Code2,
  Monitor,
  Phone,
  Mail,
} from "lucide-react";

import api from "../../../services/api";
import "../styles/landing.css";

// ==========================================
// INITIAL STATISTICS
// ==========================================

const initialStats = {
  totalStudents: null,
  activeStudents: null,
  activeWardens: null,
  openComplaints: null,
  resolvedToday: null,
  totalResolved: null,
};

const formatValue = (value, loading) =>
  loading
    ? "···"
    : value == null || !Number.isFinite(Number(value))
      ? "—"
      : Number(value).toLocaleString("en-IN");

// ==========================================
// PLATFORM FEATURES
// ==========================================

const features = [
  {
    icon: ClipboardCheck,
    title: "Complaint Management",
    category: "operations",
    desc: "Register, categorize and monitor maintenance complaints from request to resolution.",
  },
  {
    icon: ShieldCheck,
    title: "Role-Based Access",
    category: "management",
    desc: "Dedicated and permission-controlled workspaces for every authorized role.",
  },
  {
    icon: Package,
    title: "Material Management",
    category: "operations",
    desc: "Request, issue, return and audit maintenance inventory from one platform.",
  },
  {
    icon: Wrench,
    title: "Technician Portal",
    category: "operations",
    desc: "Manage assigned tasks, field updates and completion evidence digitally.",
  },
  {
    icon: BarChart3,
    title: "Reports & Analytics",
    category: "management",
    desc: "Reliable operational insights from complaint and service records.",
  },
  {
    icon: MapPin,
    title: "Multi-Location Support",
    category: "management",
    desc: "Manage hostels, academic blocks, sports facilities and other campus areas.",
  },
];

// ==========================================
// SYSTEM ROLES
// ==========================================

const roles = [
  {
    icon: GraduationCap,
    name: "Student",
    detail: "Raise and track complaints",
  },
  {
    icon: ShieldCheck,
    name: "Warden",
    detail: "Manage hostel requests",
  },
  {
    icon: UserRoundCog,
    name: "Maintenance Manager",
    detail: "Coordinate maintenance operations",
  },
  {
    icon: Warehouse,
    name: "Store Manager",
    detail: "Materials and inventory",
  },
  {
    icon: Wrench,
    name: "Technician",
    detail: "Complete assigned work",
  },
  {
    icon: UsersRound,
    name: "Admin",
    detail: "Configure and manage",
  },
  {
    icon: Building2,
    name: "Hostel Director",
    detail: "Hostel monitoring",
  },
  {
    icon: Blocks,
    name: "Block Admin",
    detail: "Academic block monitoring",
  },
];

// ==========================================
// MAINTENANCE WORKFLOW
// ==========================================

const steps = [
  {
    icon: ClipboardCheck,
    label: "Register Complaint",
    desc: "Submit a maintenance request through an authorized account.",
  },
  {
    icon: UserRoundCog,
    label: "Assign Technician",
    desc: "Maintenance Manager reviews and assigns the work.",
  },
  {
    icon: Package,
    label: "Coordinate Materials",
    desc: "Store processes the required material requests.",
  },
  {
    icon: Wrench,
    label: "Complete Work",
    desc: "Technician completes the task and updates the progress.",
  },
  {
    icon: CheckCircle2,
    label: "Verify & Resolve",
    desc: "Confirm the resolution or reopen the complaint if required.",
  },
];

// ==========================================
// FAQ DATA
// ==========================================

const faqs = [
  {
    q: "Who can raise a maintenance complaint?",
    a: "Students, wardens and other authorized users can submit maintenance complaints according to their assigned roles and location permissions.",
  },
  {
    q: "How can I track my maintenance request?",
    a: "Sign in to your authorized dashboard to view complaint status, technician assignment and resolution updates.",
  },
  {
    q: "Can technicians register their own accounts?",
    a: "Technician accounts are created by the Maintenance Manager. Technicians must use their assigned email and password.",
  },
  {
    q: "What if my complaint is not resolved?",
    a: "Students can report dissatisfaction after work completion. The complaint can be reopened for further maintenance work.",
  },
  {
    q: "Do I need a separate account for each portal?",
    a: "Access depends on your assigned role and permissions. Contact your university administrator for account-related assistance.",
  },
];

const navigation = [
  { label: "Home", id: "top" },
  { label: "Features", id: "features" },
  { label: "Modules", id: "modules" },
  { label: "How It Works", id: "workflow" },
  { label: "About", id: "about" },
];

// ==========================================
// BRAND COMPONENT
// ==========================================

function Brand() {
  return (
    <Link to="/" className="amlp-brand" aria-label="AMI MAINT. Home">
      <svg
        viewBox="0 0 80 80"
        className="amlp-brand-logo"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M10 67V35L40 12L70 35V67"
          stroke="currentColor"
          strokeWidth="6"
          strokeLinejoin="round"
        />

        <path
          d="M24 67V43L40 30V67M53 67V42L40 30"
          stroke="currentColor"
          strokeWidth="6"
          strokeLinejoin="round"
        />

        <path d="M10 48L24 37" stroke="#fff1cf" strokeWidth="5" />
      </svg>

      <div>
        <strong>
          AMI MAINT<span>.</span>
        </strong>

        <small>Amity Maintenance Management System</small>
      </div>
    </Link>
  );
}

// ==========================================
// ANIMATED MARQUEE
// ==========================================

function MarqueeRow({ variant }) {
  return (
    <div className={`amlp-marquee amlp-marquee--${variant}`}>
      <div className="amlp-marquee-track">
        {[0, 1].map((group) => (
          <div className="amlp-marquee-group" key={group}>
            {[0, 1, 2].map((item) => (
              <span key={item}>AMI MAINT.</span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

// ==========================================
// ARCHITECTURAL LINE ART
// ==========================================

function Architecture() {
  return (
    <svg
      className="amlp-architecture"
      viewBox="0 0 650 470"
      fill="none"
      aria-hidden="true"
    >
      <g stroke="currentColor" strokeWidth="1.1" strokeLinejoin="round">
        {/* Ground lines */}

        <path d="M15 425H635" />
        <path d="M40 440H610" opacity=".35" />
        <path d="M75 455H570" opacity=".2" />

        {/* Left building */}

        <path d="M65 425V205L185 135L305 205V425" />
        <path d="M185 135V425" />

        <path d="M65 205L185 235L305 205" />
        <path d="M65 285L185 315L305 285" />
        <path d="M65 365L185 395L305 365" />

        {/* Right tower */}

        <path d="M305 425V135L435 45L565 135V425" />
        <path d="M435 45V425" />

        <path d="M305 135L435 180L565 135" />
        <path d="M305 215L435 260L565 215" />
        <path d="M305 295L435 340L565 295" />
        <path d="M305 375L435 420L565 375" />

        {/* Windows */}

        {[0, 1, 2].map((i) => (
          <g key={i}>
            <path
              d={`M85 ${220 + i * 80}
                  L165 ${245 + i * 80}
                  V${275 + i * 80}
                  L85 ${250 + i * 80}Z`}
            />

            <path
              d={`M205 ${245 + i * 80}
                  L285 ${220 + i * 80}
                  V${250 + i * 80}
                  L205 ${275 + i * 80}Z`}
            />

            <path
              d={`M325 ${160 + i * 80}
                  L415 ${190 + i * 80}
                  V${230 + i * 80}
                  L325 ${200 + i * 80}Z`}
            />

            <path
              d={`M455 ${190 + i * 80}
                  L545 ${160 + i * 80}
                  V${200 + i * 80}
                  L455 ${230 + i * 80}Z`}
            />
          </g>
        ))}

        {/* Additional structures */}

        <path d="M565 425V270L610 240L640 260V425" />
        <path d="M610 240V425" />

        {/* Architectural guide lines */}

        <path d="M185 105V445M435 15V445" strokeDasharray="5 8" opacity=".35" />

        <path d="M35 135H620M35 205H620" strokeDasharray="4 9" opacity=".2" />

        <circle cx="435" cy="45" r="4" />
        <circle cx="185" cy="135" r="3" />
      </g>
    </svg>
  );
}

// ==========================================
// HERO ARTWORK
// ==========================================

function HeroArtwork() {
  return (
    <div className="amlp-artwork" aria-hidden="true">
      <div className="amlp-art-grid" />

      <div className="amlp-art-orbit amlp-art-orbit--one" />

      <div className="amlp-art-orbit amlp-art-orbit--two" />

      <MarqueeRow variant="one" />
      <MarqueeRow variant="two" />
      <MarqueeRow variant="three" />

      <Architecture />

      <div className="amlp-art-caption">
        <span />
        DESIGNED FOR A BETTER CAMPUS
      </div>
    </div>
  );
}

// ==========================================
// GOLDEN BACKGROUND WAVE
// ==========================================

function GoldWave() {
  return (
    <svg
      className="amlp-wave"
      viewBox="0 0 1440 140"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="amlp-wave-gold">
          <stop stopColor="#95621e" />
          <stop offset=".3" stopColor="#d6ab59" />
          <stop offset=".55" stopColor="#fff0bd" />
          <stop offset=".8" stopColor="#b88636" />
          <stop offset="1" stopColor="#e9c985" />
        </linearGradient>
      </defs>

      <path
        d="M0 85C430 160 950 -25 1440 35V140H0Z"
        fill="url(#amlp-wave-gold)"
      />

      <path d="M0 93C430 168 950 -17 1440 43V140H0Z" fill="#e9ddc8" />

      <path d="M0 112C430 165 950 10 1440 65V140H0Z" fill="#faf7f0" />
    </svg>
  );
}

// ==========================================
// REUSABLE METRIC
// ==========================================

function Metric({ icon: Icon, value, label }) {
  return (
    <article className="amlp-metric">
      <span className="amlp-metric-icon">
        <Icon size={23} strokeWidth={1.6} />
      </span>

      <div>
        <strong>{value}</strong>
        <small>{label}</small>
      </div>
    </article>
  );
}

// ==========================================
// SECTION HEADING
// ==========================================

function SectionHeading({ tag, title, accent, description }) {
  return (
    <div className="amlp-section-heading">
      <span className="amlp-kicker">
        <i />
        {tag}
      </span>

      <h2>
        {title} <em>{accent}</em>
      </h2>

      <p>{description}</p>
    </div>
  );
}

// ==========================================
// LANDING PAGE
// ==========================================

// ==========================================
// ABOUT PROJECT
// ==========================================

function ProjectProfile({
  image,
  name,
  role,
  designation,
  affiliation,
  description,
  icon: Icon,
  mentor = false,
}) {
  const [imageFailed, setImageFailed] = useState(false);
  const initials = name
    .replace(/^Dr\.\s*/, "")
    .split(" ")
    .slice(0, 2)
    .map((word) => word[0])
    .join("");

  return (
    <article
      className={`amlp-project-card${mentor ? " amlp-project-card--mentor" : ""}`}
    >
      <div className="amlp-project-card-top">
        <div className="amlp-profile-photo">
          {imageFailed ? (
            <span className="amlp-profile-initials" aria-hidden="true">
              {initials}
            </span>
          ) : (
            <img
              src={image}
              alt={name}
              loading="lazy"
              decoding="async"
              onError={() => setImageFailed(true)}
            />
          )}
        </div>
        <div className="amlp-profile-info">
          <div className="amlp-profile-role">
            <Icon size={19} strokeWidth={1.7} /> <span>{role}</span>
          </div>
          <h3>{name}</h3>
          <p className="amlp-profile-designation">{designation}</p>
          {affiliation && (
            <p className="amlp-profile-university">{affiliation}</p>
          )}
        </div>
      </div>
      {description && <p className="amlp-profile-description">{description}</p>}
    </article>
  );
}

function AboutProject() {
  return (
    <section
      className="amlp-section amlp-project"
      id="about"
      aria-labelledby="amlp-project-title"
    >
      <div
        className="amlp-project-architecture amlp-project-architecture--left"
        aria-hidden="true"
      >
        <Architecture />
      </div>
      <div
        className="amlp-project-architecture amlp-project-architecture--right"
        aria-hidden="true"
      >
        <Architecture />
      </div>
      <div className="amlp-project-watermark" aria-hidden="true">
        AMI MAINT.
      </div>
      <div className="amlp-container amlp-project-inner">
        <header className="amlp-project-heading">
          <span className="amlp-project-kicker">
            <i /> ABOUT THE PROJECT <i />
          </span>
          <h2 id="amlp-project-title">
            Behind <em>AMI MAINT.</em>
          </h2>
          <p>
            AMI MAINT. is a centralized maintenance management system designed
            to streamline campus maintenance operations at Amity University
            Madhya Pradesh, Gwalior.
          </p>
        </header>

        <div className="amlp-mentor-wrapper">
          <ProjectProfile
            image="/dineshsir.jpeg"
            name="Dr. Dinesh Sharma"
            role="MENTORED BY"
            designation="Associate Professor"
            affiliation="Amity University Madhya Pradesh"
            icon={GraduationCap}
            mentor
          />
        </div>

        <h3 className="amlp-team-heading">
          <span /> PROJECT TEAM <span />
        </h3>
        <div className="amlp-project-team">
          <ProjectProfile
            image="/shivam.jpeg"
            name="Shivam Kumar"
            role="LEAD DEVELOPER"
            designation="Full Stack Developer & System Architect"
            affiliation="B.Tech CSE · Amity University"
            description="System architecture, frontend and backend development, database management, API integration and deployment."
            icon={Code2}
          />
          <ProjectProfile
            image="/dheeraj.jpeg"
            name="Dheeraj Kumar"
            role="PROJECT SUPPORT"
            designation="Project Team Member"
            icon={Monitor}
          />
        </div>

        <div className="amlp-project-contact">
          <div className="amlp-contact-intro">
            <span className="amlp-contact-main-icon">
              <Headset size={28} strokeWidth={1.5} />
            </span>
            <div>
              <h3>Developer Contact</h3>
              <p>
                For technical assistance, feedback and system-related queries.
              </p>
            </div>
          </div>
          <a
            href="tel:+919341308920"
            className="amlp-contact-link"
            aria-label="Call Shivam Kumar"
          >
            <span className="amlp-contact-icon">
              <Phone size={20} />
            </span>
            <div>
              <small>CALL DEVELOPER</small>
              <strong>+91 9341308920</strong>
            </div>
            <ArrowUpRight size={16} className="amlp-contact-arrow" />
          </a>
          <a
            href="mailto:shivammgrmishra@gmail.com?subject=AMI%20MAINT.%20Technical%20Support"
            className="amlp-contact-link"
            aria-label="Email Shivam Kumar"
          >
            <span className="amlp-contact-icon">
              <Mail size={20} />
            </span>
            <div>
              <small>EMAIL DEVELOPER</small>
              <strong>shivammgrmishra@gmail.com</strong>
            </div>
            <ArrowUpRight size={16} className="amlp-contact-arrow" />
          </a>
        </div>
        <div className="amlp-project-affiliation">
          <span className="amlp-affiliation-line" />
          <Building2 size={32} strokeWidth={1.4} />
          <div>
            <h3>Amity University Madhya Pradesh</h3>
            <p>Gwalior, India</p>
          </div>
          <span className="amlp-affiliation-line" />
        </div>
      </div>
    </section>
  );
}

export default function LandingPage() {
  const [stats, setStats] = useState(initialStats);
  const [statsLoading, setStatsLoading] = useState(true);
  const [connected, setConnected] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeFaq, setActiveFaq] = useState(-1);
  const [featureFilter, setFeatureFilter] = useState("all");

  // ========================================
  // LIVE CAMPUS STATISTICS
  // ========================================

  useEffect(() => {
    const controller = new AbortController();

    const fetchStats = async () => {
      try {
        const response = await api.get("/common/landing-stats", {
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;

        const result = response.data;

        if (result?.success && result?.stats) {
          setStats({
            ...initialStats,
            ...result.stats,
          });

          setConnected(true);
        } else {
          setConnected(false);
        }
      } catch {
        if (!controller.signal.aborted) {
          setConnected(false);
        }
      } finally {
        if (!controller.signal.aborted) {
          setStatsLoading(false);
        }
      }
    };

    fetchStats();

    return () => controller.abort();
  }, []);

  // ========================================
  // COMPLETION PERCENTAGE
  // ========================================

  const completion = useMemo(() => {
    if (stats.totalResolved == null || stats.openComplaints == null) {
      return null;
    }

    const done = Number(stats.totalResolved);
    const open = Number(stats.openComplaints);

    if (
      !Number.isFinite(done) ||
      !Number.isFinite(open) ||
      done < 0 ||
      open < 0 ||
      done + open <= 0
    ) {
      return null;
    }

    return Math.round((done / (done + open)) * 100);
  }, [stats.totalResolved, stats.openComplaints]);

  const visibleFeatures = features.filter(
    (feature) => featureFilter === "all" || feature.category === featureFilter,
  );

  // ========================================
  // CLOSE MOBILE MENU ON ESCAPE
  // ========================================

  useEffect(() => {
    if (!menuOpen) return;

    const handleKey = (event) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    };

    window.addEventListener("keydown", handleKey);

    return () => window.removeEventListener("keydown", handleKey);
  }, [menuOpen]);

  return (
    <div className="amlp-site" id="top">
      {/* ==================================
          NAVBAR
      ================================== */}

      <header className="amlp-header">
        <div className="amlp-container amlp-header-inner">
          <Brand />

          <nav
            id="amlp-navigation"
            className={`amlp-nav ${menuOpen ? "amlp-nav--open" : ""}`}
            aria-label="Main navigation"
          >
            {navigation.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={() => setMenuOpen(false)}
              >
                {item.label}
              </a>
            ))}

            <div className="amlp-mobile-actions">
              <Link
                to="/login"
                className="amlp-button amlp-button--outline"
                onClick={() => setMenuOpen(false)}
              >
                Sign In
              </Link>

              <Link
                to="/register"
                className="amlp-button amlp-button--gold"
                onClick={() => setMenuOpen(false)}
              >
                Register <ArrowRight size={16} />
              </Link>
            </div>
          </nav>

          <div className="amlp-header-actions">
            <Link to="/login" className="amlp-button amlp-button--outline">
              Sign In
            </Link>

            <Link to="/register" className="amlp-button amlp-button--gold">
              Register <ArrowRight size={16} />
            </Link>
          </div>

          <button
            type="button"
            className="amlp-menu-toggle"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            aria-controls="amlp-navigation"
            onClick={() => setMenuOpen((current) => !current)}
          >
            {menuOpen ? <X size={25} /> : <Menu size={25} />}
          </button>
        </div>
      </header>

      <main>
        {/* ==================================
            PREMIUM HERO SECTION
        ================================== */}

        <section className="amlp-hero" aria-labelledby="amlp-hero-title">
          <HeroArtwork />

          <div className="amlp-container amlp-hero-inner">
            <div className="amlp-hero-copy">
              <div className="amlp-eyebrow">
                <span />
                SMART CAMPUS MAINTENANCE ERP
              </div>

              <div className="amlp-hero-line" />

              <h1 id="amlp-hero-title">
                Campus
                <br />
                Maintenance.
                <br />
                <em>Simplified.</em>
              </h1>

              <p>
                A unified digital platform for efficient complaint resolution,
                technician coordination and campus maintenance operations.
              </p>

              <div className="amlp-hero-actions">
                <Link
                  to="/register"
                  className="amlp-button amlp-button--gold amlp-button--large"
                >
                  Get Started
                  <ArrowRight size={19} />
                </Link>

                <a
                  href="#features"
                  className="amlp-button amlp-button--outline amlp-button--large"
                >
                  Explore Platform
                  <ArrowUpRight size={18} />
                </a>
              </div>

              <div className="amlp-trust">
                <span>
                  <ShieldCheck size={17} />
                  Secure Access
                </span>

                <span>
                  <Zap size={17} />
                  Status Tracking
                </span>

                <span>
                  <Layers3 size={17} />
                  Digital Workflows
                </span>
              </div>

              <div className="amlp-connection" role="status">
                <span className={connected ? "is-connected" : ""} />

                {statsLoading
                  ? "Connecting to campus ERP"
                  : connected
                    ? "Connected to campus data"
                    : "Campus statistics currently unavailable"}
              </div>
            </div>
          </div>

          <GoldWave />
        </section>

        {/* ==================================
            LIVE STATISTICS
        ================================== */}

        <section
          className="amlp-statistics"
          aria-label="Campus maintenance statistics"
        >
          <div className="amlp-container amlp-metric-grid">
            <Metric
              icon={GraduationCap}
              label="Registered Students"
              value={formatValue(stats.totalStudents, statsLoading)}
            />

            <Metric
              icon={ClipboardCheck}
              label="Open Complaints"
              value={formatValue(stats.openComplaints, statsLoading)}
            />

            <Metric
              icon={CheckCircle2}
              label="Resolved Today"
              value={formatValue(stats.resolvedToday, statsLoading)}
            />

            <Metric
              icon={ShieldCheck}
              label="Active Wardens"
              value={formatValue(stats.activeWardens, statsLoading)}
            />
          </div>
        </section>

        {/* ==================================
            FEATURES
        ================================== */}

        <section className="amlp-section amlp-features" id="features">
          <div className="amlp-container">
            <SectionHeading
              tag="PLATFORM CAPABILITIES"
              title="Everything maintenance"
              accent="needs."
              description="Purpose-built tools that connect people, resources and maintenance operations."
            />

            <div
              className="amlp-feature-tabs"
              role="group"
              aria-label="Filter platform features"
            >
              {[
                { value: "all", label: "All Features" },
                { value: "operations", label: "Operations" },
                { value: "management", label: "Management" },
              ].map((item) => (
                <button
                  key={item.value}
                  type="button"
                  aria-pressed={featureFilter === item.value}
                  className={featureFilter === item.value ? "is-active" : ""}
                  onClick={() => setFeatureFilter(item.value)}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="amlp-feature-grid">
              {visibleFeatures.map(({ icon: Icon, title, desc }) => (
                <article className="amlp-feature-card" key={title}>
                  <span className="amlp-feature-icon">
                    <Icon size={26} strokeWidth={1.5} />
                  </span>

                  <h3>{title}</h3>

                  <p>{desc}</p>

                  <span className="amlp-card-line" />
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ==================================
            ROLE BASED MODULES
        ================================== */}

        <section className="amlp-section amlp-modules" id="modules">
          <div className="amlp-module-watermark" aria-hidden="true">
            AMI MAINT.
          </div>

          <div className="amlp-container">
            <SectionHeading
              tag="AUTHORIZED WORKSPACES"
              title="One platform."
              accent="Every maintenance role."
              description="A connected ecosystem with dedicated access for each authorized user."
            />

            <div className="amlp-role-grid">
              {roles.map(({ icon: Icon, name, detail }) => (
                <article className="amlp-role-card" key={name}>
                  <Icon size={28} strokeWidth={1.5} />

                  <h3>{name}</h3>

                  <p>{detail}</p>
                </article>
              ))}
            </div>

            <div className="amlp-module-note">
              <LockKeyhole size={16} />
              Workspace access depends on permissions assigned by the
              administrator.
            </div>
          </div>
        </section>

        {/* ==================================
            WORKFLOW
        ================================== */}

        <section className="amlp-section amlp-workflow" id="workflow">
          <div className="amlp-container">
            <SectionHeading
              tag="DIGITAL WORKFLOW"
              title="From request to"
              accent="resolution."
              description="A transparent and organized maintenance lifecycle."
            />

            <div className="amlp-step-grid">
              {steps.map(({ icon: Icon, label, desc }, index) => (
                <article className="amlp-step" key={label}>
                  <div className="amlp-step-top">
                    <span className="amlp-step-icon">
                      <Icon size={25} strokeWidth={1.5} />
                    </span>

                    <span className="amlp-step-number">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                  </div>

                  <h3>{label}</h3>

                  <p>{desc}</p>
                </article>
              ))}
            </div>

            <div className="amlp-workflow-note">
              <ShieldCheck size={21} />

              <p>
                Emergency maintenance cases can use a separate, auditable job
                card workflow. Regular complaints remain digitally tracked.
              </p>
            </div>
          </div>
        </section>

        {/* ==================================
            ABOUT & DATA INSIGHTS
        ================================== */}

        <section className="amlp-section amlp-about" id="insights">
          <div className="amlp-container amlp-about-grid">
            <div className="amlp-about-copy">
              <span className="amlp-kicker">
                <i />
                DATA-DRIVEN MAINTENANCE
              </span>

              <h2>
                Better decisions.
                <br />
                <em>Better campus.</em>
              </h2>

              <p>
                Monitor maintenance workload, track unresolved complaints and
                maintain clear records of materials and technician activity.
              </p>

              <div className="amlp-insight-points">
                <span>
                  <Check size={17} />
                  Transparent complaint status
                </span>

                <span>
                  <Check size={17} />
                  Permission-aware reporting
                </span>

                <span>
                  <Check size={17} />
                  Location-based monitoring
                </span>
              </div>

              <Link to="/login" className="amlp-button amlp-button--navy">
                Open Your Portal
                <ArrowRight size={18} />
              </Link>
            </div>

            <article className="amlp-insight-card">
              <div className="amlp-insight-header">
                <span>
                  <BarChart3 size={19} />
                  Maintenance Overview
                </span>

                <small>
                  {statsLoading
                    ? "Loading"
                    : connected
                      ? "Connected"
                      : "Unavailable"}
                </small>
              </div>

              <div className="amlp-insight-main">
                <small>Recorded completion ratio</small>

                <strong>
                  {statsLoading
                    ? "···"
                    : completion == null
                      ? "—"
                      : `${completion}%`}
                </strong>

                <div
                  className="amlp-meter"
                  role="progressbar"
                  aria-label="Recorded completion ratio"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={completion ?? undefined}
                >
                  <span
                    style={{
                      width: `${completion ?? 0}%`,
                    }}
                  />
                </div>

                <p>
                  Calculated from available resolved and open complaint totals.
                </p>
              </div>

              <div className="amlp-insight-bottom">
                <div>
                  <CheckCircle2 size={21} />

                  <strong>
                    {formatValue(stats.totalResolved, statsLoading)}
                  </strong>

                  <small>Total Resolved</small>
                </div>

                <div>
                  <ClipboardCheck size={21} />

                  <strong>
                    {formatValue(stats.openComplaints, statsLoading)}
                  </strong>

                  <small>Open Cases</small>
                </div>
              </div>
            </article>
          </div>
        </section>

        <AboutProject />

        {/* ==================================
            FAQ
        ================================== */}

        <section className="amlp-section amlp-faq" id="faq">
          <div className="amlp-container amlp-faq-grid">
            <div>
              <span className="amlp-kicker">
                <Headset size={16} />
                HELP CENTER
              </span>

              <h2>
                Your questions.
                <br />
                <em>Answered.</em>
              </h2>

              <p>Everything you need to get started with AMI MAINT.</p>

              <Link to="/login" className="amlp-text-link">
                Go to Login <ArrowRight size={17} />
              </Link>
            </div>

            <div className="amlp-faq-list">
              {faqs.map((item, index) => (
                <article className="amlp-faq-item" key={item.q}>
                  <button
                    type="button"
                    aria-expanded={activeFaq === index}
                    aria-controls={`amlp-faq-${index}`}
                    onClick={() =>
                      setActiveFaq(activeFaq === index ? -1 : index)
                    }
                  >
                    {item.q}

                    <ChevronDown
                      size={19}
                      className={activeFaq === index ? "is-open" : ""}
                    />
                  </button>

                  <div id={`amlp-faq-${index}`} hidden={activeFaq !== index}>
                    <p>{item.a}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ==================================
            CALL TO ACTION
        ================================== */}

        <section className="amlp-cta">
          <div className="amlp-container amlp-cta-inner">
            <div>
              <span className="amlp-kicker">
                <i />
                CONNECTED CAMPUS OPERATIONS
              </span>

              <h2>A better campus starts here.</h2>

              <p>
                Register as a student or sign in to your authorized workspace.
              </p>
            </div>

            <div className="amlp-cta-actions">
              <Link
                to="/register"
                className="amlp-button amlp-button--gold amlp-button--large"
              >
                Create Account
                <ArrowRight size={18} />
              </Link>

              <Link
                to="/login"
                className="amlp-button amlp-button--outline amlp-button--large"
              >
                Sign In
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* ==================================
          FOOTER
      ================================== */}

      <footer className="amlp-footer">
        <div className="amlp-container amlp-footer-grid">
          <div className="amlp-footer-brand">
            <Brand />

            <p>
              Building a better campus through organized, efficient and
              transparent maintenance operations.
            </p>
          </div>

          <div>
            <h3>Explore</h3>

            <a href="#features">Features</a>
            <a href="#modules">Workspaces</a>
            <a href="#workflow">How It Works</a>
            <a href="#about">About Project</a>
          </div>

          <div>
            <h3>Access</h3>

            <Link to="/login">Sign In</Link>
            <Link to="/register">Student Registration</Link>
            <a href="#faq">Help & FAQs</a>
          </div>

          <div>
            <h3>Campus Operations</h3>

            <p>Amity University Madhya Pradesh, Gwalior</p>

            <p>
              For assistance, contact your campus maintenance administrator.
            </p>
          </div>
        </div>

        <div className="amlp-container amlp-footer-end">
          <span>
            © {new Date().getFullYear()} AMI MAINT. All rights reserved.
          </span>

          <span>SMART CAMPUS · BETTER MAINTENANCE</span>
        </div>
      </footer>
    </div>
  );
}
