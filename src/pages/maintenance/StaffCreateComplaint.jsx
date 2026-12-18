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
  Wrench,
} from "lucide-react";

import api from "../../services/api";

// ==========================================
// AMI MAINT. — COMPLAINT REGISTRATION
// ==========================================

// Keep these endpoints aligned with backend routing.
const CONFIG_API = "/complaint-registration/staff/form-config";
const CREATE_API = "/complaint-registration/staff/create";
const INPUT =
  "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 " +
  "text-sm text-[#102B52] outline-none transition " +
  "focus:border-[#D6AD59] focus:ring-2 focus:ring-amber-100 " +
  "disabled:cursor-not-allowed disabled:bg-slate-100";

const LABEL = "mb-2 block text-sm font-semibold text-slate-700";

const INITIAL_FORM = {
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

const TYPE_NAMES = {
  HOSTEL: "Hostel",
  BLOCK: "Academic Block",
  OTHER: "Other Location",
};

const clean = (value) => String(value ?? "").trim();

function errorMessage(error, fallback) {
  if (error?.response?.status === 404) {
    return "Complaint registration service not found (404). Please check the backend API route.";
  }

  return error?.response?.data?.message || error?.message || fallback;
}

function toMinutes(value) {
  if (!/^\d{2}:\d{2}$/.test(value || "")) {
    return null;
  }

  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

function Field({ label, required = false, hint, children }) {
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
  const [form, setForm] = useState(INITIAL_FORM);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [createdComplaint, setCreatedComplaint] = useState(null);

  // ========================================
  // LOAD FORM CONFIGURATION
  // ========================================

  const loadConfig = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const { data } = await api.get(CONFIG_API);

      if (!data?.success) {
        throw new Error(data?.message || "Unable to load complaint form");
      }

      setConfig(data);

      const types = Array.isArray(data.allowedLocationTypes)
        ? data.allowedLocationTypes
        : ["HOSTEL", "BLOCK", "OTHER"];

      const firstType = types[0] || "";

      const assignedHostel =
        data.role === "WARDEN" && data.hostels?.length === 1
          ? String(data.hostels[0].id)
          : "";

      setForm((previous) => ({
        ...previous,
        locationType: firstType,
        locationId: assignedHostel,
        issueLocation: "",
        roomNumber: "",
        floor: "",
      }));
    } catch (err) {
      setConfig(null);
      setError(errorMessage(err, "Unable to load complaint options"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  // ========================================
  // FORM OPTIONS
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

  // ========================================
  // FORM UPDATES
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
  // SUBMIT COMPLAINT
  // ========================================

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (saving) return;

    if (!selectedLocation || !form.locationType) {
      toast.error("Please select a valid location");
      return;
    }

    if (!form.category || !selectedCategory) {
      toast.error("Please select a maintenance category");
      return;
    }

    if (!clean(form.title)) {
      toast.error("Please enter a complaint title");
      return;
    }

    const description = clean(form.description);

    if (description.length < 10 || description.length > 1500) {
      toast.error("Description must contain 10 to 1500 characters");
      return;
    }

    if (!clean(form.issueLocation)) {
      toast.error("Please specify the issue location");
      return;
    }

    if (form.useVisitTime) {
      const start = toMinutes(form.startTime);
      const end = toMinutes(form.endTime);

      if (
        start === null ||
        end === null ||
        start < 600 ||
        start > 900 ||
        end > 1020 ||
        end - start < 120
      ) {
        toast.error("Select a minimum 2-hour window between 10 AM and 5 PM");
        return;
      }
    }

    setSaving(true);
    setError("");
    setCreatedComplaint(null);

    try {
      const payload = {
        locationKey: `${form.locationType}:${selectedLocation.id}`,

        category: form.category,
        subCategory: clean(form.subCategory) || clean(form.title),

        title: clean(form.title),
        description,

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
        throw new Error(data?.message || "Complaint submission failed");
      }

      setCreatedComplaint(data.complaint);

      toast.success("Complaint submitted successfully");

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
      const message = errorMessage(err, "Unable to submit complaint");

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
    <div className="w-full min-w-0 pb-8">
      <div className="mx-auto max-w-5xl space-y-5">
        {/* TOP ACTIONS */}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-[#102B52] transition hover:bg-slate-50"
          >
            <ArrowLeft size={17} />
            Back
          </button>

          <button
            type="button"
            onClick={loadConfig}
            disabled={loading || saving}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-[#102B52] transition hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
            Refresh Options
          </button>
        </div>

        {/* PROFESSIONAL HEADER */}

        <section className="relative overflow-hidden rounded-[26px] bg-gradient-to-br from-[#081B35] via-[#102E55] to-[#204779] p-6 text-white shadow-lg sm:p-8">
          <div className="pointer-events-none absolute -right-12 -top-20 h-52 w-52 rounded-full border-[35px] border-white/[0.04]" />

          <div className="relative z-10">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#D6AD59]/30 bg-[#D6AD59]/10 px-3 py-1.5">
              <ClipboardPlus size={14} className="text-[#E8C477]" />

              <span className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#E8C477]">
                AMI MAINT. · COMPLAINT REGISTRATION
              </span>
            </div>

            <h1 className="mt-5 text-2xl font-black tracking-tight sm:text-3xl">
              Create Complaint
            </h1>

            <p className="mt-3 max-w-2xl text-[13px] leading-6 text-slate-300">
              Register maintenance issues across university facilities. Track
              requests through assignment, material approval and resolution.
            </p>
          </div>
        </section>

        {/* LOADING */}

        {loading && (
          <div className="flex items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white p-10 text-slate-600">
            <Loader2 size={22} className="animate-spin" />
            Loading complaint options...
          </div>
        )}

        {/* ERROR */}

        {!loading && error && (
          <div
            role="alert"
            className="rounded-2xl border border-red-200 bg-red-50 p-4"
          >
            <p className="text-sm font-semibold text-red-700">{error}</p>

            {!config && (
              <button
                type="button"
                onClick={loadConfig}
                className="mt-3 inline-flex items-center gap-2 text-xs font-bold text-red-700 underline"
              >
                <RefreshCw size={14} />
                Retry Loading
              </button>
            )}
          </div>
        )}

        {/* SUCCESS */}

        {createdComplaint && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
            <div className="flex items-start gap-3">
              <CheckCircle2 size={24} className="shrink-0 text-emerald-600" />

              <div>
                <h3 className="font-bold text-emerald-900">
                  Complaint Registered Successfully
                </h3>

                <p className="mt-1 text-sm text-emerald-800">
                  Complaint ID: <strong>{createdComplaint.complaintId}</strong>
                </p>

                <p className="mt-2 text-xs leading-5 text-emerald-700">
                  Your request has been recorded and submitted for maintenance
                  processing.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* COMPLAINT FORM */}

        {!loading && config && (
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* LOCATION */}

            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-100 px-5 py-4 sm:px-6">
                <h2 className="flex items-center gap-2 text-base font-black text-[#102B52]">
                  <MapPin size={19} className="text-[#B88A36]" />
                  Complaint Location
                </h2>

                <p className="mt-1 text-xs text-slate-500">
                  Select the campus location where maintenance is required.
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
                        ? "Select an available area. Include additional equipment details in the description."
                        : "Example: Manager Cabin, Warden Office, Corridor or Room 105."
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
                        placeholder="Enter exact issue location"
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
                    placeholder="Room / Office Number"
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
                    <div className="flex items-start gap-3 rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm text-blue-800">
                      <Building2 size={18} className="shrink-0" />

                      <span>
                        Selected Location:{" "}
                        <strong>{selectedLocation.name}</strong>
                        {selectedLocation.code && ` (${selectedLocation.code})`}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* MAINTENANCE ISSUE */}

            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-100 px-5 py-4 sm:px-6">
                <h2 className="flex items-center gap-2 text-base font-black text-[#102B52]">
                  <Wrench size={19} className="text-[#B88A36]" />
                  Maintenance Issue Details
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
                      placeholder="Specify issue type"
                    />
                  )}
                </Field>

                <div className="sm:col-span-2">
                  <Field label="Complaint Title" required>
                    <input
                      className={INPUT}
                      value={form.title}
                      onChange={(e) => update("title", e.target.value)}
                      placeholder="Briefly describe the issue"
                      maxLength={150}
                      required
                    />
                  </Field>
                </div>

                <div className="sm:col-span-2">
                  <Field
                    label="Complaint Description"
                    required
                    hint="Provide details about the problem. Minimum 10 characters."
                  >
                    <textarea
                      className={`${INPUT} min-h-32 resize-y`}
                      value={form.description}
                      onChange={(e) => update("description", e.target.value)}
                      maxLength={1500}
                      placeholder="Describe the maintenance issue and any relevant details..."
                      required
                    />

                    <p className="mt-1 text-right text-xs text-slate-400">
                      {form.description.length}/1500
                    </p>
                  </Field>
                </div>

                {selectedCategory && (
                  <div className="sm:col-span-2">
                    <div className="rounded-xl border border-amber-100 bg-amber-50 p-4 text-xs text-amber-900">
                      Priority:{" "}
                      <strong>{selectedCategory.priority || "MEDIUM"}</strong>
                      <span className="ml-1">
                        — determined automatically from the configured category.
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* PREFERRED VISIT */}

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex items-center gap-3">
                <Clock3 size={21} className="text-[#B88A36]" />

                <div>
                  <h2 className="text-base font-black text-[#102B52]">
                    Preferred Maintenance Visit
                  </h2>

                  <p className="mt-1 text-xs text-slate-500">
                    Optional availability preference.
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
                Specify a preferred visit window
              </label>

              {form.useVisitTime && (
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <Field label="Start Time" required>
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

                  <Field label="End Time" required>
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

                  <p className="text-xs leading-5 text-slate-500 sm:col-span-2">
                    Available hours: 10:00 AM–5:00 PM. Select one continuous
                    window of at least 2 hours. This is a preference, not a
                    confirmed appointment.
                  </p>
                </div>
              )}
            </section>

            {/* SUBMIT */}

            <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
              <p className="max-w-xl text-xs leading-5 text-slate-500">
                New complaints are registered with Pending status and processed
                through the existing maintenance workflow.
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
