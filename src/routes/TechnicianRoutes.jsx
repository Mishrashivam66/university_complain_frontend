import { Navigate, Route } from "react-router-dom";

// ==========================================
// TECHNICIAN PAGES
// ==========================================

import TechnicianDashboard from "../modules/technician/pages/TechnicianDashboard";

import MyMaterials from "../modules/technician/MyMaterials";

// ==========================================
// COMPLAINT REGISTRATION
// Shared component for authorized roles
// ==========================================

import StaffCreateComplaint from "../pages/maintenance/StaffCreateComplaint";

// ==========================================
// AMI MAINT. — TECHNICIAN ROUTES
// ==========================================

const TechnicianRoutes = (
  <>
    {/* =====================================
        TECHNICIAN DASHBOARD
    ===================================== */}

    <Route path="/technician/dashboard" element={<TechnicianDashboard />} />

    {/* =====================================
        CREATE COMPLAINT
    ===================================== */}

    <Route
      path="/technician/create-complaint"
      element={<StaffCreateComplaint />}
    />

    {/* =====================================
        TECHNICIAN MATERIAL RECEIVING
    ===================================== */}

    <Route path="/technician/my-materials" element={<MyMaterials />} />

    {/* =====================================
        LEGACY WORKER URL
    ===================================== */}

    <Route
      path="/worker/dashboard"
      element={<Navigate to="/technician/dashboard" replace />}
    />
  </>
);

export default TechnicianRoutes;
