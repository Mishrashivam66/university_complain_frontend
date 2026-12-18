import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  ClipboardPlus,
  Clock3,
  Loader2,
  MapPin,
  RefreshCw,
  Send,
  ShieldCheck,
  Wrench,
} from "lucide-react";

import api from "../../services/api";

// ==========================================
// AMI MAINT. — STAFF CREATE COMPLAINT
// Manager / Warden / Technician
// ==========================================

const CONFIG_API = "/complaints/staff/form-config";
const CREATE_API = "/complaints/staff/create";

const INPUT =
  "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 " +
  "text-sm text-[#102B52] outline-none transition " +
  "focus:border-amber-400 focus:ring-2 focus:ring-amber-100 " +
  "disabled:cursor-not-allowed disabled:bg-slate-100";

const LABEL = "mb-2 block text-sm font-semibold text-slate-700";

const initialForm = {
  locationType: "",
  locationId: "",
  category: "",
  subCategory: "",
  title: "",
  description: "",
  issueLocation: "",
  roomNumber: "",
  floor: "",
  useVisitTime: false,
  startTime: "10:00",
  endTime: "12:00",
};

const clean = (value) => String(value ?? "").trim();

const TYPE_NAMES = {
  HOSTEL: "Hostel",
  BLOCK: "Academic Block",
  OTHER: "Other Location",
};

const ROLE_NAMES = {
  MAINTENANCE_MANAGER: "Maintenance Manager",
  WARDEN: "Warden",
  TECHNICIAN: "Technician",
  WORKER: "Technician",
};

function Field({ label, required, hint, children }) {
  return (
    <div className="min-w-0">
      <label className={LABEL}>
        {label}
        {required && <span className="ml-1 text-red-500">*</span>}
      </label>
      {children}
      {hint && (
        <p className="mt-1.5 text-xs leading-5 text-slate-500">{hint}</p>
      )}
    </div>
  );
}

export default function StaffCreateComplaint() {
  const navigate = useNavigate();

  const [config, setConfig] = useState(null);
  const [form, setForm] = useState(initialForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [createdComplaint, setCreatedComplaint] = useState(null);

  // ========================================
  // LOAD ROLE-BASED FORM CONFIG
  // ========================================

  const loadConfig = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const { data } = await api.get(CONFIG_API);

      if (!data?.success) {
        throw new Error(data?.message || "Unable to load form");
      }

      setConfig(data);

      const types = data.allowedLocationTypes || ["HOSTEL", "BLOCK", "OTHER"];

      const firstType = types[0] || "";

      const defaultHostel =
        data.role === "WARDEN" && data.hostels?.length === 1
          ? data.hostels[0].id
          : "";

      setForm((previous) => ({
        ...previous,
        locationType: firstType,
        locationId: defaultHostel,
      }));
    } catch (err) {
      const message =
        err.response?.data?.message ||
        err.message ||
        "Unable to load complaint form";

      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  // ========================================
  // LOCATION OPTIONS
  // ========================================

  const allowedTypes = config?.allowedLocationTypes || [];

  const locations = useMemo(() => {
    if (!config) return [];

    switch (form.locationType) {
      case "HOSTEL":
        return config.hostels || [];

      case "BLOCK":
        return config.academicBlocks || [];

      case "OTHER":
        return config.otherLocations || [];

      default:
        return [];
    }
  }, [config, form.locationType]);

  const selectedLocation = useMemo(
    () => locations.find((item) => clean(item.id) === form.locationId),
    [locations, form.locationId],
  );

  const selectedCategory = useMemo(
    () =>
      (config?.categories || []).find((item) => item.name === form.category),
    [config, form.category],
  );

  const locationAreas =
    form.locationType === "OTHER" && Array.isArray(selectedLocation?.areas)
      ? selectedLocation.areas
      : [];

  const roleName = ROLE_NAMES[config?.role] || "Staff";

  // ========================================
  // FORM HELPERS
  // ========================================

  const update = (field, value) => {
    setCreatedComplaint(null);

    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  const changeLocationType = (type) => {
    setCreatedComplaint(null);

    setForm((previous) => ({
      ...previous,
      locationType: type,
      locationId: "",
      issueLocation: "",
      roomNumber: "",
      floor: "",
    }));
  };

  const changeLocation = (id) => {
    setCreatedComplaint(null);

    setForm((previous) => ({
      ...previous,
      locationId: id,
      issueLocation: "",
      roomNumber: "",
      floor: "",
    }));
  };

  const changeCategory = (category) => {
    setCreatedComplaint(null);

    setForm((previous) => ({
      ...previous,
      category,
      subCategory: "",
    }));
  };

  // ========================================
  // CREATE COMPLAINT
  // ========================================

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (saving) return;

    if (!form.locationType || !selectedLocation) {
      toast.error("Select a valid complaint location");
      return;
    }

    if (!form.category) {
      toast.error("Select a maintenance category");
      return;
    }

    if (!clean(form.title)) {
      toast.error("Enter complaint title");
      return;
    }

    if (
      clean(form.description).length < 10 ||
      clean(form.description).length > 1500
    ) {
      toast.error("Description must contain 10–1500 characters");
      return;
    }

    if (!clean(form.issueLocation)) {
      toast.error("Enter the exact issue location");
      return;
    }

    setSaving(true);
    setError("");

    try {
      const payload = {
        locationKey: `${form.locationType}:${selectedLocation.id}`,

        category: form.category,

        subCategory: form.subCategory || form.title,

        title: clean(form.title),
        description: clean(form.description),

        issueLocation: clean(form.issueLocation),
        roomNumber: clean(form.roomNumber),
        floor: clean(form.floor),
      };

      if (form.useVisitTime) {
        payload.preferredVisitTime = {
          startTime: form.startTime,
          endTime: form.endTime,
        };
      }

      const { data } = await api.post(CREATE_API, payload);

      if (!data?.success) {
        throw new Error(data?.message || "Complaint creation failed");
      }

      setCreatedComplaint(data.complaint);

      toast.success(
        `Complaint ${data.complaint?.complaintId || ""} created successfully`,
      );

      setForm((previous) => ({
        ...previous,
        title: "",
        description: "",
        subCategory: "",
        issueLocation: "",
        roomNumber: "",
        floor: "",
      }));
    } catch (err) {
      const message =
        err.response?.data?.message ||
        err.message ||
        "Unable to create complaint";

      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  // ========================================
  // RENDER
  // ========================================

  return (
    <div className="min-h-screen bg-[#F4F7FB] px-4 py-5 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-5">
        {/* HEADER */}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-[#102B52] hover:bg-slate-50"
          >
            <ArrowLeft size={17} />
            Back
          </button>

          <button
            type="button"
            onClick={loadConfig}
            disabled={loading || saving}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-[#102B52] disabled:opacity-50"
          >
            <RefreshCw size={16} />
            Refresh Options
          </button>
        </div>

        {/* HERO */}

        <section className="rounded-3xl bg-[#082759] p-6 text-white shadow-lg sm:p-8">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold tracking-wide text-amber-300">
            <ShieldCheck size={15} />
            AMI MAINT. · STAFF OPERATIONS
          </div>

          <div className="flex items-start gap-4">
            <div className="rounded-2xl bg-white/10 p-3">
              <ClipboardPlus size={27} className="text-amber-300" />
            </div>

            <div>
              <h1 className="text-2xl font-black tracking-tight sm:text-3xl">
                Create Complaint
              </h1>

              <p className="mt-2 text-sm leading-6 text-slate-200">
                Register campus maintenance problems for Manager review,
                Technician assignment and material requests.
              </p>

              {config && (
                <p className="mt-3 text-xs font-semibold text-amber-300">
                  Logged-in Role: {roleName}
                </p>
              )}
            </div>
          </div>
        </section>

        {/* LOADING */}

        {loading && (
          <div className="flex items-center justify-center gap-3 rounded-2xl bg-white p-10 text-slate-600 shadow-sm">
            <Loader2 size={22} className="animate-spin" />
            Loading complaint options...
          </div>
        )}

        {/* ERROR */}

        {!loading && error && (
          <div
            role="alert"
            className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        {/* SUCCESS */}

        {createdComplaint && (
          <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
            <CheckCircle2 size={23} className="shrink-0 text-emerald-600" />

            <div>
              <p className="font-bold text-emerald-800">
                Complaint registered successfully
              </p>

              <p className="mt-1 text-sm text-emerald-700">
                Complaint ID: <strong>{createdComplaint.complaintId}</strong>
              </p>

              <p className="mt-1 text-xs text-emerald-700">
                Complaint is now available for Maintenance Manager review.
              </p>
            </div>
          </div>
        )}

        {/* MAIN FORM */}

        {!loading && config && (
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* SECTION 1 */}

            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-100 px-5 py-4 sm:px-6">
                <h2 className="flex items-center gap-2 text-lg font-bold text-[#102B52]">
                  <MapPin size={20} className="text-amber-600" />
                  Complaint Location
                </h2>

                <p className="mt-1 text-xs text-slate-500">
                  Select a location maintained by Campus Admin.
                </p>
              </div>

              <div className="grid gap-5 p-5 sm:grid-cols-2 sm:p-6">
                <Field label="Location Type" required>
                  <select
                    className={INPUT}
                    value={form.locationType}
                    onChange={(e) => changeLocationType(e.target.value)}
                    required
                  >
                    <option value="">Select location type</option>

                    {allowedTypes.map((type) => (
                      <option key={type} value={type}>
                        {TYPE_NAMES[type] || type}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field label="Select Location" required>
                  <select
                    className={INPUT}
                    value={form.locationId}
                    onChange={(e) => changeLocation(e.target.value)}
                    required
                  >
                    <option value="">Select location</option>

                    {locations.map((place) => (
                      <option key={place.id} value={place.id}>
                        {place.code
                          ? `${place.code} - ${place.name}`
                          : place.name}
                      </option>
                    ))}
                  </select>
                </Field>

                <div className="sm:col-span-2">
                  <Field
                    label={
                      locationAreas.length
                        ? "Specific Area"
                        : "Exact Issue Location"
                    }
                    required
                    hint={
                      locationAreas.length
                        ? "Select an area configured by Admin. Add cabin or equipment details in the complaint description."
                        : "Example: Manager Cabin, Warden Office, Room 105, Corridor or Power House Control Room."
                    }
                  >
                    {locationAreas.length ? (
                      <select
                        className={INPUT}
                        value={form.issueLocation}
                        onChange={(e) =>
                          update("issueLocation", e.target.value)
                        }
                        required
                      >
                        <option value="">Select specific area</option>

                        {locationAreas.map((area) => (
                          <option key={area} value={area}>
                            {area}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        className={INPUT}
                        value={form.issueLocation}
                        onChange={(e) =>
                          update("issueLocation", e.target.value)
                        }
                        placeholder="e.g. Maintenance Manager Cabin"
                        maxLength={200}
                        required
                      />
                    )}
                  </Field>
                </div>

                <Field label="Room Number (Optional)">
                  <input
                    className={INPUT}
                    value={form.roomNumber}
                    onChange={(e) => update("roomNumber", e.target.value)}
                    placeholder="e.g. 105 / Office-2"
                    maxLength={100}
                  />
                </Field>

                <Field label="Floor (Optional)">
                  <input
                    className={INPUT}
                    value={form.floor}
                    onChange={(e) => update("floor", e.target.value)}
                    placeholder="e.g. Ground Floor"
                    maxLength={100}
                  />
                </Field>

                {selectedLocation && (
                  <div className="sm:col-span-2">
                    <div className="flex items-start gap-3 rounded-xl bg-blue-50 px-4 py-3 text-sm text-blue-800">
                      <Building2 size={18} className="mt-0.5 shrink-0" />

                      <span>
                        Selected: <strong>{selectedLocation.name}</strong>
                        {selectedLocation.code && ` (${selectedLocation.code})`}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* SECTION 2 */}

            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-100 px-5 py-4 sm:px-6">
                <h2 className="flex items-center gap-2 text-lg font-bold text-[#102B52]">
                  <Wrench size={20} className="text-amber-600" />
                  Maintenance Issue
                </h2>
              </div>

              <div className="grid gap-5 p-5 sm:grid-cols-2 sm:p-6">
                <Field label="Maintenance Category" required>
                  <select
                    className={INPUT}
                    value={form.category}
                    onChange={(e) => changeCategory(e.target.value)}
                    required
                  >
                    <option value="">Select category</option>

                    {(config.categories || []).map((category) => (
                      <option key={category.id} value={category.name}>
                        {category.name}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field label="Subcategory (Optional)">
                  {selectedCategory?.subCategories?.length ? (
                    <select
                      className={INPUT}
                      value={form.subCategory}
                      onChange={(e) => update("subCategory", e.target.value)}
                    >
                      <option value="">Select subcategory</option>

                      {selectedCategory.subCategories.map((subcategory) => (
                        <option key={subcategory} value={subcategory}>
                          {subcategory}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      className={INPUT}
                      value={form.subCategory}
                      onChange={(e) => update("subCategory", e.target.value)}
                      maxLength={150}
                      placeholder="e.g. LED Tube Light"
                    />
                  )}
                </Field>

                <div className="sm:col-span-2">
                  <Field label="Complaint Title" required>
                    <input
                      className={INPUT}
                      value={form.title}
                      onChange={(e) => update("title", e.target.value)}
                      placeholder="e.g. LED Tube Light Not Working"
                      maxLength={150}
                      required
                    />
                  </Field>
                </div>

                <div className="sm:col-span-2">
                  <Field
                    label="Complaint Description"
                    required
                    hint="Describe the issue clearly. Minimum 10 characters."
                  >
                    <textarea
                      className={`${INPUT} min-h-32 resize-y`}
                      value={form.description}
                      onChange={(e) => update("description", e.target.value)}
                      maxLength={1500}
                      placeholder="Example: The LED tube light in the Maintenance Manager cabin is not working and needs inspection or replacement."
                      required
                    />

                    <div className="mt-1 text-right text-xs text-slate-400">
                      {form.description.length}/1500
                    </div>
                  </Field>
                </div>

                {selectedCategory && (
                  <div className="sm:col-span-2">
                    <p className="rounded-xl bg-amber-50 px-4 py-3 text-xs text-amber-900">
                      Priority is automatically determined by Admin's category
                      configuration:{" "}
                      <strong>{selectedCategory.priority}</strong>
                    </p>
                  </div>
                )}
              </div>
            </section>

            {/* SECTION 3 */}

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex items-center gap-3">
                <Clock3 size={21} className="text-amber-600" />

                <div>
                  <h2 className="text-lg font-bold text-[#102B52]">
                    Preferred Maintenance Visit
                  </h2>

                  <p className="mt-1 text-xs text-slate-500">
                    Optional for staff-created complaints.
                  </p>
                </div>
              </div>

              <label className="mt-5 flex cursor-pointer items-center gap-3 text-sm font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={form.useVisitTime}
                  onChange={(e) => update("useVisitTime", e.target.checked)}
                  className="h-4 w-4 accent-[#102B52]"
                />
                Specify preferred visit window
              </label>

              {form.useVisitTime && (
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <Field label="Start Time">
                    <input
                      type="time"
                      className={INPUT}
                      value={form.startTime}
                      onChange={(e) => update("startTime", e.target.value)}
                      min="10:00"
                      max="15:00"
                      required
                    />
                  </Field>

                  <Field label="End Time">
                    <input
                      type="time"
                      className={INPUT}
                      value={form.endTime}
                      onChange={(e) => update("endTime", e.target.value)}
                      min="12:00"
                      max="17:00"
                      required
                    />
                  </Field>

                  <p className="text-xs text-slate-500 sm:col-span-2">
                    Timing must be between 10:00 AM and 5:00 PM, with at least 2
                    hours of availability.
                  </p>
                </div>
              )}
            </section>

            {/* SUBMIT */}

            <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs leading-5 text-slate-500">
                Complaint will be submitted as PENDING. Material issuance
                requires the existing Maintenance Manager and Store workflow.
              </p>

              <button
                type="submit"
                disabled={saving || !selectedLocation}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#102B52] px-6 py-3.5 text-sm font-bold text-white transition hover:bg-[#204779] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? (
                  <Loader2 size={18} className="animate-spin" />
                ) : (
                  <Send size={18} />
                )}

                {saving ? "Submitting..." : "Submit Complaint"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
