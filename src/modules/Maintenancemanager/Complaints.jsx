import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock3,
  Layers3,
  Loader2,
  MapPin,
  Package,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  Wrench,
  X,
} from "lucide-react";
import api from "../../services/api";
import { useRealtime } from "../../context/RealtimeProvider";
import AssignedTeamEditor from "./AssignedTeamEditor";
// =====================================================
// AMI MAINT. — UNIFIED COMPLAINT OPERATIONS
// SINGLE AND MULTIPLE TECHNICIAN ASSIGNMENT
// =====================================================

const PAGE_SIZE = 12;
const CLOSED = ["RESOLVED", "CLOSED"];
const CATALOG_URL = "/maintenance/material-requests/catalog";

const INPUT =
  "w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-[#102B52] outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100 disabled:opacity-50";

const PRIMARY =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-[#102B52] px-4 py-3 text-xs font-bold text-white hover:bg-[#204779] disabled:cursor-not-allowed disabled:opacity-50";

const SECONDARY =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs font-bold text-[#102B52] hover:bg-slate-50 disabled:opacity-50";

const TABS = [
  ["ALL", "All Complaints"],
  ["PENDING", "Pending"],
  ["ASSIGNED", "Assigned"],
  ["IN_PROGRESS", "In Progress"],
  ["MATERIAL", "Materials"],
  ["AWAITING", "Awaiting Student"],
  ["REOPENED", "Reopened"],
  ["OVERDUE", "Overdue"],
  ["RESOLVED", "Resolved"],
];

const upper = (v) =>
  String(v ?? "")
    .trim()
    .toUpperCase();
const lower = (v) =>
  String(v ?? "")
    .trim()
    .toLowerCase();
const idOf = (v) => String(v?._id ?? v ?? "");
const readable = (v) => String(v || "—").replaceAll("_", " ");

const newMaterial = () => ({
  category: "",
  inventoryId: "",
  quantity: "",
});

const newMaterialWithCategory = (category) => ({
  ...newMaterial(),
  category,
});

const UNITS = new Set([
  "PIECE",
  "METER",
  "KG",
  "GRAM",
  "LITER",
  "ML",
  "BOX",
  "PACKET",
  "ROLL",
  "SET",
  "PAIR",
  "OTHER",
]);

function requestUnit(raw) {
  const key = upper(raw).replaceAll(".", "");

  const aliases = {
    NOS: "PIECE",
    NO: "PIECE",
    PCS: "PIECE",
    PC: "PIECE",
    PIECES: "PIECE",
    EACH: "PIECE",
    UNIT: "PIECE",
    UNITS: "PIECE",
    METRE: "METER",
    METERS: "METER",
    METRES: "METER",
    MTR: "METER",
    KGS: "KG",
    KILOGRAM: "KG",
    G: "GRAM",
    GRAMS: "GRAM",
    L: "LITER",
    LTR: "LITER",
    LITRE: "LITER",
    LITRES: "LITER",
    LITERS: "LITER",
    BOXES: "BOX",
    PACKETS: "PACKET",
    ROLLS: "ROLL",
    SETS: "SET",
    PAIRS: "PAIR",
  };

  const unit = aliases[key] || key;
  return UNITS.has(unit) ? unit : "OTHER";
}

function dateIST(value) {
  const date = new Date(value);

  if (!value || Number.isNaN(date.getTime())) {
    return "—";
  }

  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function preferredTime(value) {
  if (!/^\d{2}:\d{2}$/.test(value || "")) return "—";

  const [h, m] = value.split(":").map(Number);

  if (h > 23 || m > 59) return "—";

  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${
    h >= 12 ? "PM" : "AM"
  }`;
}

function locationOf(c) {
  return c?.hostel || c?.block || c?.complaintArea || "Other";
}

function locationDetails(c) {
  return [
    locationOf(c),
    c.issueLocation,
    c.floor ? `Floor ${c.floor}` : "",
    c.roomNumber ? `Room ${c.roomNumber}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

// =====================================================
// MULTI-TECHNICIAN HELPERS
// =====================================================

function assignedTeamOf(c) {
  if (!c) return [];

  const seen = new Set();

  return [
    c.assignedTo,
    ...(Array.isArray(c.assignedTechnicians) ? c.assignedTechnicians : []),
  ]
    .filter(Boolean)
    .filter((worker) => {
      const id = idOf(worker);

      if (!id || seen.has(id)) return false;

      seen.add(id);
      return true;
    });
}

function assignedNames(c, workers) {
  const team = assignedTeamOf(c);

  if (!team.length) {
    return c?.workerAssigned ? "Assigned" : "Not Assigned";
  }

  return team
    .map((member, index) => {
      const found = workers.find((w) => idOf(w) === idOf(member));

      return (
        member?.name ||
        found?.name ||
        (index === 0 ? "Lead Technician" : `Technician ${index + 1}`)
      );
    })
    .join(", ");
}

function isAssigned(c) {
  return Boolean(c && (c.workerAssigned || assignedTeamOf(c).length));
}

function isReopened(c) {
  return upper(c?.status) === "REOPENED";
}

function isAwaiting(c) {
  return (
    ["COMPLETED", "AWAITING_STUDENT_CONFIRMATION"].includes(upper(c?.status)) &&
    c?.studentVerified !== true
  );
}

function isOverdue(c, now) {
  if (!now || !c?.deadline || CLOSED.includes(upper(c.status))) {
    return false;
  }

  const time = new Date(c.deadline).getTime();
  return Number.isFinite(time) && time < now;
}

function technicianMatches(w, category = "") {
  return (
    upper(w.role) === "TECHNICIAN" &&
    w.isActive !== false &&
    w.isDeleted !== true &&
    w.canScheduleAssignment !== false &&
    !["INACTIVE", "DELETED", "ON_LEAVE", "OFFLINE"].includes(upper(w.status)) &&
    Boolean(String(w.department || w.category || "").trim()) &&
    (!category || upper(w.department || w.category) === upper(category))
  );
}

function requestsOf(requests, c) {
  if (!c) return [];

  const keys = [idOf(c._id), String(c.complaintId || "")];

  return requests.filter((r) =>
    [idOf(r.complaint), r.complaint?.complaintId, idOf(r.complaintId)].some(
      (id) => keys.includes(String(id || "")) && id,
    ),
  );
}

function reopenReason(record, c) {
  return (
    record?.reopenReason ||
    c?.studentConfirmation?.reason ||
    c?.studentFeedback?.reason ||
    c?.studentReopenReason ||
    c?.reopenReason ||
    c?.reopenNote ||
    ""
  );
}

// =====================================================
// REUSABLE UI COMPONENTS
// =====================================================

function StatusBadge({ status }) {
  const key = upper(status);

  const color = CLOSED.includes(key)
    ? "bg-emerald-50 text-emerald-700"
    : ["REOPENED", "REJECTED", "EMERGENCY"].includes(key)
      ? "bg-rose-50 text-rose-700"
      : ["ASSIGNED", "IN_PROGRESS"].includes(key)
        ? "bg-blue-50 text-blue-700"
        : "bg-amber-50 text-amber-800";

  return (
    <span
      className={`inline-flex rounded-full px-3 py-1.5 text-[10px] font-extrabold ${color}`}
    >
      {readable(status)}
    </span>
  );
}

function PreferredVisit({ complaint }) {
  const start = complaint?.preferredVisitTime?.startTime;
  const end = complaint?.preferredVisitTime?.endTime;

  return (
    <div className="col-span-2 rounded-2xl border border-amber-200 bg-amber-50 p-4">
      <div className="flex items-center gap-2 text-xs font-extrabold uppercase text-amber-800">
        <Clock3 size={16} />
        Preferred Maintenance Visit Time
      </div>

      {start && end ? (
        <>
          <p className="mt-3 font-black">
            {preferredTime(start)} – {preferredTime(end)}
          </p>

          <p className="mt-1 text-xs text-slate-500">
            Preferred availability only, not a guaranteed appointment (IST).
          </p>
        </>
      ) : (
        <p className="mt-2 text-xs text-slate-500">Not available</p>
      )}
    </div>
  );
}

function Info({ label, value }) {
  return (
    <div className="min-w-0 rounded-2xl border border-slate-100 bg-white p-4">
      <p className="text-[10px] font-bold uppercase text-slate-400">{label}</p>
      <p className="mt-2 break-words text-xs font-bold">{value || "—"}</p>
    </div>
  );
}

function Empty({ text }) {
  return (
    <div className="p-12 text-center text-sm font-semibold text-slate-500">
      <ClipboardList className="mx-auto mb-3" size={28} />
      {text}
    </div>
  );
}

// =====================================================
// MAIN COMPONENT
// =====================================================

function materialApprovalRows(items, values) {
  if (!items?.length) return null;
  const rows = [];
  for (const item of items) {
    const raw = String(values[item._id] ?? "").trim();
    const qty = Number(raw);
    if (
      !item._id ||
      !/^(?:[0-9]+(?:[.][0-9]{0,3})?|[.][0-9]{1,3})$/.test(raw) ||
      !(qty >= 0.01 && qty <= Math.min(Number(item.quantity), 1000000))
    )
      return null;
    rows.push({ materialId: item._id, approvedQuantity: qty });
  }
  return rows;
}

function MaterialDecision({ request, working, onDecision }) {
  const dialog = useRef(null);
  const [approve, setApprove] = useState(true);
  const [reason, setReason] = useState("");
  const [values, setValues] = useState({});
  const rows = materialApprovalRows(request.materials, values);
  function resetQuantities() {
    setValues(
      Object.fromEntries(
        request.materials.map((m) => [m._id, String(m.quantity)]),
      ),
    );
  }
  const titleId = "material-review-" + request._id;

  function openDecision(value) {
    if (working || dialog.current.open) return;
    resetQuantities();
    setApprove(value);
    setReason("");
    dialog.current.showModal();
  }

  const valid = approve
    ? Boolean(rows)
    : reason.trim().length >= 5 && reason.trim().length <= 1000;

  function submit(event) {
    event.preventDefault();
    if (working || !valid || !dialog.current.open) return;
    dialog.current.close();
    onDecision(
      request,
      approve,
      approve ? "" : reason.trim(),
      approve ? rows : null,
    );
  }

  return (
    <div className="mt-4 flex flex-wrap gap-3">
      <button
        type="button"
        disabled={working}
        onClick={() => openDecision(true)}
        className="rounded-xl bg-emerald-700 px-4 py-3 text-sm font-bold text-white disabled:opacity-50"
      >
        Review &amp; Approve
      </button>
      <button
        type="button"
        disabled={working}
        onClick={() => openDecision(false)}
        className="rounded-xl border border-red-200 px-4 py-3 text-sm font-bold text-red-700 disabled:opacity-50"
      >
        Reject
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        style={{
          position: "fixed",
          inset: 0,
          margin: "auto",
          width: "min(470px, 92vw)",
          maxHeight: "90dvh",
        }}
        className="overflow-y-auto rounded-2xl border-0 bg-white p-0 text-left text-slate-900 shadow-2xl backdrop:bg-slate-950/40 backdrop:backdrop-blur-sm"
        onKeyDown={(e) => {
          if (e.key === "Escape") e.stopPropagation();
        }}
      >
        <form onSubmit={submit} className="space-y-4 p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <span
              className={
                approve
                  ? "rounded-full bg-emerald-50 p-3 text-emerald-700"
                  : "rounded-full bg-red-50 p-3 text-red-700"
              }
            >
              {approve ? <Send size={20} /> : <AlertTriangle size={20} />}
            </span>
            <div className="min-w-0">
              <h2 id={titleId} className="text-lg font-bold text-[#001B54]">
                {approve ? "Review quantities" : "Reject request?"}
              </h2>
              <p className="break-all text-xs text-slate-500">
                {request.requestId}
              </p>
            </div>
          </div>
          <ul className="max-h-[42dvh] divide-y divide-slate-200 overflow-y-auto rounded-xl bg-slate-50 px-3">
            {request.materials.map((m, i) => (
              <li
                key={m._id || i}
                className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
              >
                <div className="min-w-0 flex-1">
                  <strong className="break-words">{m.itemName}</strong>
                  <p className="mt-1 text-xs text-slate-600">
                    Requested: {m.quantity} {m.unit}
                  </p>
                </div>
                {approve && (
                  <label className="block text-xs font-semibold text-[#001B54]">
                    Approve ({m.unit})
                    <input
                      type="number"
                      required
                      min="0.01"
                      step="0.001"
                      max={m.quantity}
                      inputMode="decimal"
                      aria-label={"Approve quantity for " + m.itemName}
                      className="mt-1 block w-28 rounded-lg border border-slate-300 bg-white px-3 py-2 text-base focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100 invalid:border-red-500"
                      value={values[m._id] ?? ""}
                      onChange={(e) => {
                        const next = e.target.value;
                        setValues((prev) => ({ ...prev, [m._id]: next }));
                      }}
                    />
                  </label>
                )}
              </li>
            ))}
          </ul>
          {approve ? (
            <div className="space-y-2 text-sm">
              <p className="text-slate-600">
                Only the approved quantities will be sent to Store. The original
                request stays in history.
              </p>
              {!valid && (
                <p role="alert" className="text-red-700">
                  Enter 0.01 up to the requested quantity, with at most 3
                  decimal places.
                </p>
              )}
              <button
                type="button"
                onClick={resetQuantities}
                className="font-semibold text-blue-800 underline"
              >
                Reset to requested quantities
              </button>
            </div>
          ) : (
            <label className="block text-sm font-semibold">
              Rejection reason
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required
                maxLength={1000}
                rows={3}
                placeholder="Enter at least 5 characters"
                className="mt-2 block w-full rounded-xl border border-slate-300 p-3 font-normal"
              />
            </label>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => dialog.current.close()}
              className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={working || !valid}
              className={
                "rounded-xl px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50 " +
                (approve
                  ? "bg-emerald-700 hover:bg-emerald-800"
                  : "bg-red-700 hover:bg-red-800")
              }
            >
              {approve ? "Approve & Send" : "Reject Request"}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}

export default function Complaints() {
  const navigate = useNavigate();
  const { refreshKey } = useRealtime();

  const lastRefresh = useRef(refreshKey);
  const loadingRef = useRef(false);
  const catalogSeq = useRef(0);

  // MAIN DATA
  const [complaints, setComplaints] = useState([]);
  const [workers, setWorkers] = useState([]);
  const [requests, setRequests] = useState([]);
  const [reopens, setReopens] = useState([]);
  const [overdueRecords, setOverdueRecords] = useState([]);
  const [jobCards, setJobCards] = useState([]);

  const [available, setAvailable] = useState({
    complaints: false,
    workers: false,
    requests: false,
    reopens: false,
    overdueRecords: false,
    jobCards: false,
  });

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [working, setWorking] = useState(false);
  const [bulkBusy, setBulkBusy] = useState("");

  // FILTERS
  const [tab, setTab] = useState("ALL");
  const [search, setSearch] = useState("");
  const [locationFilter, setLocationFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [page, setPage] = useState(1);
  const [now, setNow] = useState(null);

  // BULK ASSIGNMENT
  const [groupMode, setGroupMode] = useState(false);
  const [groupSelections, setGroupSelections] = useState({});
  const [groupWorkers, setGroupWorkers] = useState({});

  // COMPLAINT DRAWER
  const [selectedId, setSelectedId] = useState("");
  const [drawerTab, setDrawerTab] = useState("DETAILS");

  // MULTIPLE TECHNICIANS
  const [selectedWorkerIds, setSelectedWorkerIds] = useState([]);
  const [technicianSearch, setTechnicianSearch] = useState("");
  const [technicianDepartment, setTechnicianDepartment] = useState("");

  // REWORK
  const [reassignWorkerId, setReassignWorkerId] = useState("");

  // MATERIAL REQUESTS
  const [materials, setMaterials] = useState([newMaterial()]);
  const [reason, setReason] = useState("");

  const [catalog, setCatalog] = useState({
    categories: [],
    items: [],
  });

  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState("");

  // =====================================================
  // FETCH COMPLAINT DATA
  // =====================================================

  const fetchAll = useCallback(async (showToast = false, initial = false) => {
    if (loadingRef.current) return;

    loadingRef.current = true;

    if (!initial && showToast) {
      setRefreshing(true);
    }

    const endpoints = {
      complaints: "/maintenance/worker/complaints",
      workers: "/maintenance/worker/workers",
      requests: "/maintenance/material-requests",
      reopens: "/maintenance/reopen-complaints",
      overdueRecords: "/maintenance/overdue-complaints",
      jobCards: "/maintenance/job-cards",
    };

    const setters = {
      complaints: setComplaints,
      workers: setWorkers,
      requests: setRequests,
      reopens: setReopens,
      overdueRecords: setOverdueRecords,
      jobCards: setJobCards,
    };

    try {
      const entries = Object.entries(endpoints);

      const results = await Promise.allSettled(
        entries.map(([, endpoint]) => api.get(endpoint)),
      );

      const next = {};

      results.forEach((result, index) => {
        const key = entries[index][0];

        if (result.status === "rejected") {
          next[key] = false;

          console.error(`AMI MAINT. ${key}:`, result.reason);

          return;
        }

        const body = result.value?.data || {};

        const rows = {
          complaints: body.complaints,
          workers: body.workers,
          requests: body.requests || body.materialRequests,
          reopens: body.reopenComplaints,
          overdueRecords: body.complaints,
          jobCards: body.jobCards,
        }[key];

        next[key] = Array.isArray(rows);

        if (next[key]) {
          setters[key](rows);
        }
      });

      setAvailable(next);
      setNow(Date.now());

      if (showToast) {
        if (next.complaints) {
          toast.success("Complaints refreshed");
        } else {
          toast.error("Unable to refresh complaints");
        }
      }
    } catch (error) {
      console.error("COMPLAINT FETCH ERROR:", error);

      if (showToast || initial) {
        toast.error("Could not fetch complaints");
      }
    } finally {
      loadingRef.current = false;
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // =====================================================
  // FETCH STORE MATERIAL CATALOG
  // =====================================================

  const fetchCatalog = useCallback(async (silent = false) => {
    const seq = ++catalogSeq.current;

    if (!silent) {
      setCatalogLoading(true);
    }

    try {
      const { data } = await api.get(CATALOG_URL);

      if (
        data?.success !== true ||
        data?.source !== "CATEGORY_MASTER" ||
        !Array.isArray(data.categories) ||
        !Array.isArray(data.items)
      ) {
        throw new Error("Store Category Master catalog response unavailable");
      }

      const categories = [
        ...new Set(
          data.categories
            .map((c) =>
              typeof c === "string" ? c.trim() : String(c?.name || "").trim(),
            )
            .filter(Boolean),
        ),
      ].sort();

      const canonical = new Map(categories.map((name) => [lower(name), name]));

      const items = data.items.flatMap((item) => {
        const name = String(item?.itemName || "").trim();

        const categoryName = canonical.get(lower(item?.categoryName));

        if (!item?._id || !name || !categoryName || item.isActive === false) {
          return [];
        }

        return [
          {
            _id: String(item._id),
            itemName: name,
            itemCode: String(item.itemCode || ""),
            categoryName,
            unit: requestUnit(item.unit),
            currentStock: Number(item.currentStock || 0),
          },
        ];
      });

      if (seq === catalogSeq.current) {
        setCatalog({ categories, items });
        setCatalogError("");
      }
    } catch (error) {
      if (seq === catalogSeq.current) {
        setCatalog({
          categories: [],
          items: [],
        });

        setCatalogError(
          error?.response?.data?.message ||
            error.message ||
            "Catalog unavailable",
        );
      }
    } finally {
      if (seq === catalogSeq.current) {
        setCatalogLoading(false);
      }
    }
  }, []);

  // =====================================================
  // INITIAL AND REALTIME EFFECTS
  // =====================================================

  useEffect(() => {
    void fetchAll(false, true);

    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 30000);

    return () => window.clearInterval(timer);
  }, [fetchAll]);

  useEffect(() => {
    if (lastRefresh.current === refreshKey) return;

    lastRefresh.current = refreshKey;

    if (!working && !bulkBusy) {
      void fetchAll();
    }

    if (selectedId && drawerTab === "MATERIAL" && !working) {
      void fetchCatalog(true);
    }
  }, [
    refreshKey,
    fetchAll,
    fetchCatalog,
    working,
    bulkBusy,
    selectedId,
    drawerTab,
  ]);

  useEffect(() => {
    if (selectedId && drawerTab === "MATERIAL") {
      void fetchCatalog();
    }
  }, [selectedId, drawerTab, fetchCatalog]);

  useEffect(() => {
    if (!selectedId) return;

    const onKey = (event) => {
      if (event.key === "Escape") {
        setSelectedId("");
      }
    };

    window.addEventListener("keydown", onKey);

    return () => window.removeEventListener("keydown", onKey);
  }, [selectedId]);

  // =====================================================
  // CURRENT COMPLAINT
  // =====================================================

  const selected = complaints.find((c) => idOf(c._id) === selectedId) || null;

  const [review, setReview] = useState(null);
  const [retry, setRetry] = useState(0);
  const reviewLock = useRef(false);
  const reviewId = drawerTab === "MATERIAL" ? selectedId : "";

  useEffect(() => {
    if (!reviewId) {
      setReview(null);
      return;
    }
    if (working) return;
    let active = true;
    async function load() {
      try {
        const { data } = await api.get(
          "/maintenance/material-requests/complaint/" + reviewId,
        );
        if (!active) return;
        if (!Array.isArray(data?.requests) || data.success === false)
          throw new Error(data?.message || "Invalid material request response");
        setReview({ id: reviewId, rows: data.requests });
      } catch (err) {
        if (active)
          setReview({
            id: reviewId,
            error:
              err.response?.data?.message ||
              err.message ||
              "Unable to load material requests",
          });
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [reviewId, refreshKey, retry, working]);

  const currentReview = reviewId && review?.id === reviewId ? review : null;
  const reviewReady = Array.isArray(currentReview?.rows);
  const selectedRequests = currentReview?.rows || [];
  const hasActiveRequest = selectedRequests.some(
    (r) => r.managerApprovalStatus !== "REJECTED" && r.status !== "REJECTED",
  );

  async function decideMaterial(r, approve, remarks = "", materials = null) {
    if (
      working ||
      reviewLock.current ||
      !reviewReady ||
      r.requestSource !== "TECHNICIAN" ||
      r.managerApprovalStatus !== "PENDING"
    )
      return;
    if (
      approve &&
      (!materials?.length || materials.length !== r.materials.length)
    )
      return;
    if (!approve && (remarks.trim().length < 5 || remarks.length > 1000))
      return;
    reviewLock.current = true;
    setWorking(true);
    try {
      const action = approve ? "manager-approve" : "manager-reject";
      const { data } = await api.put(
        "/maintenance/material-requests/" + r._id + "/" + action,
        approve ? { materials, remarks } : { remarks },
      );
      if (!data?.success)
        throw new Error(data?.message || "Could not save decision");
      toast.success(
        approve ? "Approved and sent to Store" : "Request rejected",
      );
    } catch (err) {
      toast.error(err.response?.data?.message || err.message);
    } finally {
      setReview(null);
      reviewLock.current = false;
      setWorking(false);
      void fetchAll();
    }
  }

  const sortedReopens = useMemo(
    () =>
      [...reopens].sort(
        (a, b) =>
          new Date(b.reopenedAt || b.createdAt || 0) -
          new Date(a.reopenedAt || a.createdAt || 0),
      ),
    [reopens],
  );

  const selectedReopen = selected
    ? sortedReopens.find((r) => idOf(r.complaint) === idOf(selected._id))
    : null;

  const selectedOverdue = selected
    ? overdueRecords.find(
        (r) =>
          idOf(r._id) === idOf(selected._id) ||
          r.complaintId === selected.complaintId,
      )
    : null;

  const matchingWorkers = selected
    ? workers.filter((w) => technicianMatches(w, selected.category))
    : [];

  const eligibleWorkers = selected
    ? workers.filter((w) => technicianMatches(w))
    : [];
  const technicianDepartments = [
    ...new Set(eligibleWorkers.map((w) => upper(w.department || w.category))),
  ].sort();

  const selectedTeam = assignedTeamOf(selected);

  const teamWithDetails = selectedTeam.map(
    (member) => workers.find((w) => idOf(w) === idOf(member)) || member,
  );

  const cardFor = (c) =>
    jobCards.find(
      (j) =>
        idOf(j.complaint) === idOf(c._id) ||
        (j.complaints || []).some(
          (item) => idOf(item.complaint) === idOf(c._id),
        ),
    );

  const canMakeCard =
    selected &&
    isAssigned(selected) &&
    [
      "ASSIGNED",
      "IN_PROGRESS",
      "WAITING_MATERIAL",
      "WAITING_FOR_MATERIAL",
      "REOPENED",
    ].includes(upper(selected.status));

  // =====================================================
  // STATISTICS
  // =====================================================

  const stats = useMemo(() => {
    const count = (predicate) => complaints.filter(predicate).length;

    return {
      ALL: complaints.length,

      PENDING: count((c) => upper(c.status) === "PENDING" && !isAssigned(c)),

      ASSIGNED: count(
        (c) => isAssigned(c) && !CLOSED.includes(upper(c.status)),
      ),

      IN_PROGRESS: count((c) => upper(c.status) === "IN_PROGRESS"),

      MATERIAL: count(
        (c) => c.materialRequired || requestsOf(requests, c).length > 0,
      ),

      AWAITING: count(isAwaiting),

      REOPENED: count(isReopened),

      OVERDUE: count((c) => isOverdue(c, now)),

      RESOLVED: count((c) => CLOSED.includes(upper(c.status))),
    };
  }, [complaints, requests, now]);

  const locations = useMemo(
    () => [...new Set(complaints.map(locationOf))].sort(),
    [complaints],
  );

  const categories = useMemo(
    () =>
      [...new Set(complaints.map((c) => c.category).filter(Boolean))].sort(),
    [complaints],
  );

  // =====================================================
  // SEARCH, FILTER, PAGINATION
  // =====================================================

  const filtered = useMemo(
    () =>
      complaints
        .filter((c) => {
          const status = upper(c.status);

          const byTab =
            tab === "ALL" ||
            (tab === "PENDING" && status === "PENDING" && !isAssigned(c)) ||
            (tab === "ASSIGNED" && isAssigned(c) && !CLOSED.includes(status)) ||
            (tab === "IN_PROGRESS" && status === "IN_PROGRESS") ||
            (tab === "MATERIAL" &&
              (c.materialRequired || requestsOf(requests, c).length > 0)) ||
            (tab === "AWAITING" && isAwaiting(c)) ||
            (tab === "REOPENED" && isReopened(c)) ||
            (tab === "OVERDUE" && isOverdue(c, now)) ||
            (tab === "RESOLVED" && CLOSED.includes(status));

          const haystack = [
            c.complaintId,
            c.title,
            c.description,
            c.category,
            locationOf(c),
            c.roomNumber,
            c.createdBy?.name,
            assignedNames(c, workers),
          ]
            .map(lower)
            .join(" ");

          return (
            byTab &&
            (!search || haystack.includes(lower(search))) &&
            (!locationFilter || locationOf(c) === locationFilter) &&
            (!categoryFilter || c.category === categoryFilter)
          );
        })
        .sort(
          (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0),
        ),
    [
      complaints,
      requests,
      workers,
      tab,
      search,
      locationFilter,
      categoryFilter,
      now,
    ],
  );

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));

  const safePage = Math.min(page, pages);

  const visible = filtered.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  );

  // =====================================================
  // SMART BULK GROUPS
  // =====================================================

  const groups = useMemo(() => {
    const map = new Map();

    complaints
      .filter(
        (c) =>
          upper(c.status) === "PENDING" &&
          !isAssigned(c) &&
          (!locationFilter || locationOf(c) === locationFilter) &&
          (!categoryFilter || c.category === categoryFilter),
      )
      .forEach((c) => {
        const key = `${lower(locationOf(c))}::${lower(c.category)}`;

        if (!map.has(key)) {
          map.set(key, {
            key,
            location: locationOf(c),
            category: c.category,
            complaints: [],
          });
        }

        map.get(key).complaints.push(c);
      });

    return [...map.values()].sort(
      (a, b) => b.complaints.length - a.complaints.length,
    );
  }, [complaints, locationFilter, categoryFilter]);

  const groupIds = (g) => {
    const valid = new Set(g.complaints.map((c) => idOf(c._id)));

    return groupSelections[g.key] === undefined
      ? [...valid]
      : groupSelections[g.key].filter((id) => valid.has(id));
  };

  const toggleGroup = (g, id) => {
    const old = groupIds(g);

    setGroupSelections((prev) => ({
      ...prev,
      [g.key]: old.includes(id) ? old.filter((x) => x !== id) : [...old, id],
    }));
  };

  // =====================================================
  // DRAWER NAVIGATION
  // =====================================================

  function openComplaint(c, section = "DETAILS") {
    setSelectedId(idOf(c._id));
    setDrawerTab(section);

    setSelectedWorkerIds([]);
    setTechnicianSearch("");
    setTechnicianDepartment("");

    setReassignWorkerId("");
    setMaterials([newMaterial()]);
    setReason("");
  }

  function changeTab(key) {
    setTab(key);
    setPage(1);
    setGroupMode(false);
  }

  // =====================================================
  // MULTI-TECHNICIAN SELECTION
  // =====================================================

  function toggleTechnician(id) {
    setSelectedWorkerIds((old) =>
      old.includes(id) ? old.filter((x) => x !== id) : [...old, id],
    );
  }

  // =====================================================
  // ASSIGN ONE OR MULTIPLE TECHNICIANS
  // =====================================================

  async function assignSelectedTechnicians() {
    if (!selected || !selectedWorkerIds.length || working) {
      return;
    }

    if (
      !available.workers ||
      isAssigned(selected) ||
      upper(selected.status) !== "PENDING"
    ) {
      toast.error("Complaint cannot be assigned now");
      return;
    }

    const valid = new Set(eligibleWorkers.map((w) => idOf(w._id)));

    if (selectedWorkerIds.some((id) => !valid.has(id))) {
      toast.error(
        "One or more selected Technicians are unavailable for assignment",
      );
      return;
    }

    setWorking(true);

    try {
      const payload =
        selectedWorkerIds.length === 1
          ? {
              complaintId: selected._id,
              workerId: selectedWorkerIds[0],
            }
          : {
              complaintId: selected._id,
              workerIds: selectedWorkerIds,
            };

      await api.put("/maintenance/worker/assign-worker", payload);

      toast.success(`${selectedWorkerIds.length} Technician(s) assigned`);

      setSelectedWorkerIds([]);
      setTechnicianSearch("");

      await fetchAll();
    } catch (error) {
      toast.error(
        error?.response?.data?.message || "Technician assignment failed",
      );
    } finally {
      setWorking(false);
    }
  }

  // =====================================================
  // EXISTING BULK COMPLAINT ASSIGNMENT
  // =====================================================

  async function assignGroup(g) {
    const workerId = groupWorkers[g.key];
    const ids = groupIds(g);

    if (!workerId || !ids.length || bulkBusy) {
      return;
    }

    if (
      !workers.some(
        (w) => idOf(w._id) === workerId && technicianMatches(w, g.category),
      )
    ) {
      toast.error("Select matching Technician");
      return;
    }

    setBulkBusy(g.key);

    let success = 0;
    const errors = [];

    try {
      for (const complaintId of ids) {
        try {
          await api.put("/maintenance/worker/assign-worker", {
            complaintId,
            workerId,
          });

          success++;
        } catch (error) {
          errors.push(error?.response?.data?.message || complaintId);
        }
      }

      if (success) {
        toast.success(`${success} complaints assigned`);
      }

      if (errors.length) {
        toast.error(`${errors.length} failed: ${errors[0]}`);
      }

      setGroupSelections((old) => {
        const next = { ...old };
        delete next[g.key];
        return next;
      });

      await fetchAll();
    } finally {
      setBulkBusy("");
    }
  }

  // =====================================================
  // MATERIAL DECISION
  // =====================================================

  async function saveMaterialDecision(decision) {
    if (!selected || working) return;

    if (decision === "NOT_REQUIRED" && hasActiveRequest) {
      toast.error("Material request already exists");
      return;
    }

    setWorking(true);

    try {
      await api.put(
        `/maintenance/assign-worker/material-decision/${selected._id}`,
        { decision },
      );

      toast.success(
        decision === "REQUIRED" ? "Material required" : "No material required",
      );

      await fetchAll();
    } catch (error) {
      toast.error(error?.response?.data?.message || "Material decision failed");
    } finally {
      setWorking(false);
    }
  }

  function changeMaterial(index, field, value) {
    setMaterials((old) =>
      old.map((m, i) =>
        i !== index
          ? m
          : field === "category"
            ? newMaterialWithCategory(value)
            : { ...m, [field]: value },
      ),
    );
  }

  // =====================================================
  // CREATE MATERIAL REQUEST
  // =====================================================

  async function createMaterialRequest(event) {
    event.preventDefault();

    if (!selected || working || !reviewReady) {
      return;
    }

    if (hasActiveRequest) {
      toast.error("Existing material request found");
      return;
    }

    if (!reason.trim() || catalogLoading || catalogError) {
      toast.error("Reason and available Store Catalog required");
      return;
    }

    const entries = materials.map((m) => ({
      material: m,
      item: catalog.items.find(
        (i) => i._id === m.inventoryId && i.categoryName === m.category,
      ),
      qty: Number(m.quantity),
    }));

    if (
      entries.some(
        ({ item, qty }) =>
          !item ||
          !Number.isFinite(qty) ||
          qty <= 0 ||
          Math.abs(qty * 1000 - Math.round(qty * 1000)) > 1e-7,
      )
    ) {
      toast.error("Select valid Store materials and quantities");
      return;
    }

    setWorking(true);

    try {
      await api.post("/maintenance/material-requests/create", {
        complaintId: selected._id,

        materials: entries.map(({ item, qty }) => ({
          itemName: item.itemName,

          ...(item.itemCode ? { itemCode: item.itemCode } : {}),

          quantity: qty,
          unit: item.unit,
        })),

        reason: reason.trim(),
      });

      setReview(null);
      toast.success("Request sent to Store Manager");

      setMaterials([newMaterial()]);
      setReason("");

      await fetchAll();
    } catch (error) {
      toast.error(error?.response?.data?.message || "Material request failed");
    } finally {
      setWorking(false);
    }
  }

  // =====================================================
  // OPTIONAL JOB CARD
  // =====================================================

  async function createJobCard() {
    if (!selected || working || !canMakeCard || !available.jobCards) {
      return;
    }

    if (cardFor(selected)) {
      navigate("/maintenance/job-cards");
      return;
    }

    setWorking(true);

    try {
      await api.post("/maintenance/job-cards/create", {
        complaintIds: [selected._id],
      });

      toast.success("Job Card generated");

      await fetchAll();

      navigate("/maintenance/job-cards");
    } catch (error) {
      toast.error(error?.response?.data?.message || "Job Card creation failed");
    } finally {
      setWorking(false);
    }
  }

  // =====================================================
  // REOPEN REASSIGNMENT
  // =====================================================

  async function reassignReopened() {
    if (!selected || !selectedReopen || !reassignWorkerId || working) {
      return;
    }

    if (!matchingWorkers.some((w) => idOf(w._id) === reassignWorkerId)) {
      toast.error("Select matching Technician");
      return;
    }

    setWorking(true);

    try {
      await api.put(
        `/maintenance/reopen-complaints/reassign/${selectedReopen._id}`,
        {
          workerId: reassignWorkerId,
        },
      );

      toast.success("Complaint reassigned for rework");

      setReassignWorkerId("");

      await fetchAll();
    } catch (error) {
      toast.error(error?.response?.data?.message || "Reassignment failed");
    } finally {
      setWorking(false);
    }
  }

  // =====================================================
  // OVERDUE ESCALATION
  // =====================================================

  async function escalateComplaint() {
    if (!selected || !selectedOverdue || working) {
      return;
    }

    setWorking(true);

    try {
      await api.put(
        `/maintenance/overdue-complaints/escalate/${selectedOverdue._id}`,
        {},
      );

      toast.success("Complaint escalated");
      await fetchAll();
    } catch (error) {
      toast.error(error?.response?.data?.message || "Escalation failed");
    } finally {
      setWorking(false);
    }
  }

  // =====================================================
  // LOADING
  // =====================================================

  if (loading) {
    return (
      <div className="flex min-h-[55vh] items-center justify-center gap-3 text-[#102B52]">
        <Loader2 className="animate-spin" />
        Loading Complaint Operations...
      </div>
    );
  }

  const filteredTechnicians = eligibleWorkers.filter(
    (w) =>
      (!technicianDepartment ||
        upper(w.department || w.category) === technicianDepartment) &&
      [w.name, w.technicianId, w.employeeId, w.department, w.category]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(lower(technicianSearch)),
  );

  // =====================================================
  // MAIN UI
  // =====================================================

  return (
    <div className="min-w-0 space-y-6 pb-8 text-[#102B52]">
      {/* HEADER */}

      <header className="rounded-[26px] bg-gradient-to-br from-[#081B35] via-[#102E55] to-[#204779] p-6 text-white shadow-lg sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[#D6AD59]/30 bg-[#D6AD59]/10 px-3 py-1 text-[10px] font-extrabold uppercase tracking-widest text-[#E8C477]">
              <Wrench size={14} />
              AMI MAINT. · OPERATIONS CENTER
            </div>

            <h1 className="mt-4 text-2xl font-black sm:text-3xl">
              Complaint Management
            </h1>

            <p className="mt-2 max-w-xl text-xs leading-6 text-slate-300">
              Manage Technician teams, materials, optional Job Cards, reopened
              complaints and student confirmation in one place.
            </p>
          </div>

          <button
            className="rounded-xl border border-white/20 bg-white/10 px-5 py-3 text-xs font-bold hover:bg-white/20 disabled:opacity-50"
            disabled={refreshing || Boolean(bulkBusy)}
            onClick={() => fetchAll(true)}
          >
            <RefreshCw
              size={15}
              className={`mr-2 inline ${refreshing ? "animate-spin" : ""}`}
            />
            {refreshing ? "Refreshing..." : "Refresh"}
          </button>
        </div>
      </header>

      {/* API ERROR */}

      {!available.complaints && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"
        >
          Unable to load complaints.
          <button
            className="ml-2 font-bold underline"
            onClick={() => fetchAll(true)}
          >
            Retry
          </button>
        </div>
      )}

      {/* STATS */}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {[
          ["Total", stats.ALL, "ALL", ClipboardList],
          ["Pending", stats.PENDING, "PENDING", Clock3],
          ["In Progress", stats.IN_PROGRESS, "IN_PROGRESS", Wrench],
          ["Materials", stats.MATERIAL, "MATERIAL", Package],
          ["Awaiting Student", stats.AWAITING, "AWAITING", UserCheck],
        ].map(([label, count, key, Icon]) => (
          <button
            key={key}
            onClick={() => changeTab(key)}
            className={`rounded-2xl border bg-white p-5 text-left shadow-sm hover:shadow-md ${
              tab === key
                ? "border-amber-400 ring-2 ring-amber-100"
                : "border-slate-200"
            }`}
          >
            <Icon size={22} className="text-amber-600" />

            <p className="mt-3 text-3xl font-black">{count}</p>

            <p className="mt-1 text-xs text-slate-500">{label}</p>
          </button>
        ))}
      </div>

      {/* COMPLAINTS */}

      <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        <div className="space-y-4 border-b border-slate-100 p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-black">All Maintenance Complaints</h2>

              <p className="text-xs text-slate-500">
                Complaint-based workflow; Job Cards are optional.
              </p>
            </div>

            <button
              className={SECONDARY}
              onClick={() => setGroupMode((v) => !v)}
            >
              <Layers3 size={16} />
              {groupMode ? "View Complaints" : "Smart Bulk Assignment"}
            </button>
          </div>

          {/* TABS */}

          <div className="flex gap-2 overflow-x-auto pb-2">
            {TABS.map(([key, label]) => (
              <button
                key={key}
                onClick={() => changeTab(key)}
                className={`shrink-0 rounded-lg px-3 py-2 text-[11px] font-bold ${
                  tab === key
                    ? "bg-[#102B52] text-white"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {label} {stats[key]}
              </button>
            ))}
          </div>

          {/* FILTERS */}

          <div className="grid gap-3 md:grid-cols-3">
            <div className="relative">
              <Search
                size={16}
                className="absolute left-3 top-3.5 text-slate-400"
              />

              <input
                className={`${INPUT} pl-10`}
                placeholder="Search ID, issue, student, Technician..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <select
              className={INPUT}
              value={locationFilter}
              onChange={(e) => {
                setLocationFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Locations</option>

              {locations.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>

            <select
              className={INPUT}
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Categories</option>

              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
        </div>

        {/* SMART BULK ASSIGNMENT */}

        {groupMode ? (
          <div className="space-y-4 bg-slate-50 p-4 sm:p-6">
            {!groups.length && (
              <Empty text="No pending complaint groups found" />
            )}

            {groups.map((g) => {
              const chosen = groupIds(g);

              const techs = workers.filter((w) =>
                technicianMatches(w, g.category),
              );

              return (
                <div
                  key={g.key}
                  className="rounded-2xl border border-slate-200 bg-white p-4"
                >
                  <div className="flex items-center justify-between gap-3">
                    <b className="text-sm">
                      <MapPin className="mr-1 inline" size={16} />
                      {g.location} · {g.category}
                    </b>

                    <span className="text-xs text-slate-500">
                      {chosen.length} selected
                    </span>
                  </div>

                  <label className="mt-4 flex items-center gap-2 text-xs font-bold">
                    <input
                      type="checkbox"
                      checked={chosen.length === g.complaints.length}
                      onChange={() =>
                        setGroupSelections((old) => ({
                          ...old,
                          [g.key]:
                            chosen.length === g.complaints.length
                              ? []
                              : g.complaints.map((c) => idOf(c._id)),
                        }))
                      }
                    />
                    Select All Complaints
                  </label>

                  <div className="my-3 max-h-52 space-y-2 overflow-y-auto rounded-xl border p-3">
                    {g.complaints.map((c) => (
                      <label
                        key={idOf(c._id)}
                        className="flex items-start gap-2 text-xs"
                      >
                        <input
                          type="checkbox"
                          checked={chosen.includes(idOf(c._id))}
                          onChange={() => toggleGroup(g, idOf(c._id))}
                        />

                        <span>
                          <b>{c.complaintId}</b>
                          {" — "}
                          {c.title}

                          <small className="block text-slate-400">
                            {locationDetails(c)}
                          </small>
                        </span>
                      </label>
                    ))}
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row">
                    <select
                      className={INPUT}
                      value={groupWorkers[g.key] || ""}
                      disabled={!available.workers || !!bulkBusy}
                      onChange={(e) =>
                        setGroupWorkers((old) => ({
                          ...old,
                          [g.key]: e.target.value,
                        }))
                      }
                    >
                      <option value="">Select Matching Technician</option>

                      {techs.map((w) => (
                        <option key={idOf(w._id)} value={idOf(w._id)}>
                          {w.name} · {w.department}
                        </option>
                      ))}
                    </select>

                    <button
                      className={PRIMARY}
                      disabled={
                        !groupWorkers[g.key] ||
                        !chosen.length ||
                        !!bulkBusy ||
                        !available.workers
                      }
                      onClick={() => assignGroup(g)}
                    >
                      {bulkBusy === g.key ? (
                        <Loader2 className="animate-spin" size={16} />
                      ) : (
                        <Users size={16} />
                      )}
                      Assign {chosen.length}
                    </button>
                  </div>

                  {!techs.length && (
                    <p className="mt-2 text-xs text-amber-700">
                      No matching Technician available.
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <>
            {/* DESKTOP TABLE */}

            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full min-w-[900px] text-left text-xs">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    {[
                      "Complaint",
                      "Location / Category",
                      "Technician Team",
                      "Status",
                      "Materials",
                      "Action",
                    ].map((h) => (
                      <th key={h} className="p-4">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {visible.map((c) => {
                    const linked = requestsOf(requests, c);

                    return (
                      <tr key={idOf(c._id)} className="hover:bg-slate-50">
                        <td className="p-4">
                          <b>{c.complaintId}</b>

                          <p className="mt-1 text-slate-500">{c.title}</p>

                          <small className="text-slate-400">
                            {dateIST(c.createdAt)}
                          </small>
                        </td>

                        <td className="p-4">
                          {locationDetails(c)}
                          <p className="font-bold">{c.category}</p>
                        </td>

                        <td className="max-w-[190px] break-words p-4">
                          {assignedNames(c, workers)}
                        </td>

                        <td className="p-4">
                          <StatusBadge status={c.status} />
                        </td>

                        <td className="p-4">
                          {linked.length
                            ? readable(linked[0].status)
                            : c.materialRequired
                              ? "Required"
                              : "No Request"}
                        </td>

                        <td className="p-4">
                          <button
                            className={PRIMARY}
                            onClick={() =>
                              openComplaint(
                                c,
                                tab === "REOPENED" ? "FOLLOWUP" : "DETAILS",
                              )
                            }
                          >
                            Open
                            <ArrowRight size={14} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* MOBILE CARDS */}

            <div className="space-y-3 p-3 lg:hidden">
              {visible.map((c) => (
                <button
                  key={idOf(c._id)}
                  onClick={() =>
                    openComplaint(
                      c,
                      tab === "REOPENED" ? "FOLLOWUP" : "DETAILS",
                    )
                  }
                  className="w-full rounded-xl border p-4 text-left"
                >
                  <div className="flex justify-between gap-2">
                    <b>{c.complaintId}</b>

                    <StatusBadge status={c.status} />
                  </div>

                  <p className="mt-2 text-sm">{c.title}</p>

                  <p className="mt-2 text-xs text-slate-500">
                    {locationDetails(c)}
                  </p>

                  <p className="mt-2 text-xs">{assignedNames(c, workers)}</p>

                  <p className="mt-2 text-xs font-bold text-amber-700">
                    View Details →
                  </p>
                </button>
              ))}
            </div>

            {!filtered.length && <Empty text="No matching complaints found" />}

            {/* PAGINATION */}

            {pages > 1 && (
              <div className="flex items-center justify-between border-t p-4 text-xs">
                <span>
                  Page {safePage} of {pages}
                </span>

                <div className="flex gap-2">
                  <button
                    className={SECONDARY}
                    disabled={safePage === 1}
                    onClick={() => setPage(safePage - 1)}
                  >
                    <ChevronLeft size={16} />
                  </button>

                  <button
                    className={SECONDARY}
                    disabled={safePage === pages}
                    onClick={() => setPage(safePage + 1)}
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {/* ==========================================
          COMPLAINT DETAILS DRAWER
      ========================================== */}

      {selected && (
        <div
          className="fixed inset-0 z-[100]"
          role="dialog"
          aria-modal="true"
          aria-label={`Complaint ${selected.complaintId}`}
        >
          <button
            aria-label="Close complaint details"
            onClick={() => setSelectedId("")}
            className="absolute inset-0 h-full w-full bg-slate-950/65"
          />

          <aside className="absolute inset-y-0 right-0 flex w-full max-w-[680px] flex-col bg-[#F8FAFD] shadow-2xl">
            {/* DRAWER HEADER */}

            <div className="shrink-0 bg-gradient-to-br from-[#081B35] to-[#204779] p-5 text-white">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[10px] font-bold tracking-widest text-[#E8C477]">
                    AMI MAINT.
                  </p>

                  <h2 className="mt-2 text-xl font-black">
                    {selected.complaintId}
                  </h2>

                  <p className="mt-2 text-sm text-slate-300">
                    {selected.title}
                  </p>

                  <div className="mt-3">
                    <StatusBadge status={selected.status} />
                  </div>
                </div>

                <button
                  aria-label="Close"
                  className="rounded-lg bg-white/10 p-2"
                  onClick={() => setSelectedId("")}
                >
                  <X size={20} />
                </button>
              </div>

              {/* DRAWER TABS */}

              <nav className="mt-5 flex gap-2 overflow-x-auto pb-1">
                {[
                  ["DETAILS", "Details"],
                  ["TECHNICIAN", "Technicians"],
                  ["MATERIAL", "Materials"],
                  ["JOBCARD", "Job Card"],
                  ["FOLLOWUP", "Reopen / Overdue"],
                  ["STUDENT", "Student Status"],
                ].map(([key, label]) => (
                  <button
                    key={key}
                    onClick={() => setDrawerTab(key)}
                    className={`shrink-0 rounded-lg px-3 py-2 text-[11px] font-bold ${
                      drawerTab === key
                        ? "bg-[#D6AD59] text-[#102B52]"
                        : "bg-white/10 text-white"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </nav>
            </div>

            {/* DRAWER CONTENT */}

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
              {/* DETAILS TAB */}

              {drawerTab === "DETAILS" && (
                <>
                  <div className="rounded-2xl bg-white p-5">
                    <h3 className="text-sm font-black">
                      Complaint Description
                    </h3>

                    <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-600">
                      {selected.description || "No description"}
                    </p>

                    {(selected.titleHindi || selected.descriptionHindi) && (
                      <div className="mt-4 border-t pt-3 text-sm">
                        <b>Hindi Translation</b>
                        <p>{selected.titleHindi}</p>
                        <p>{selected.descriptionHindi}</p>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <Info label="Student" value={selected.createdBy?.name} />

                    <Info label="Location" value={locationDetails(selected)} />

                    <Info label="Category" value={selected.category} />

                    <Info label="Priority" value={selected.priority} />

                    <PreferredVisit complaint={selected} />

                    <Info
                      label="Technician Team"
                      value={assignedNames(selected, workers)}
                    />

                    <Info label="Status" value={readable(selected.status)} />

                    <Info
                      label="Registered"
                      value={dateIST(selected.createdAt)}
                    />

                    <Info label="Deadline" value={dateIST(selected.deadline)} />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      className={PRIMARY}
                      onClick={() => setDrawerTab("TECHNICIAN")}
                    >
                      <Users size={15} />
                      Technicians
                    </button>

                    <button
                      className={SECONDARY}
                      onClick={() => setDrawerTab("MATERIAL")}
                    >
                      <Package size={15} />
                      Materials
                    </button>

                    <button
                      className={SECONDARY}
                      onClick={() => setDrawerTab("JOBCARD")}
                    >
                      <Printer size={15} />
                      Job Card
                    </button>

                    <button
                      className={SECONDARY}
                      onClick={() => setDrawerTab("FOLLOWUP")}
                    >
                      <RotateCcw size={15} />
                      Follow-up
                    </button>
                  </div>
                </>
              )}

              {/* ======================================
                  TECHNICIAN ASSIGNMENT TAB
              ====================================== */}

              {drawerTab === "TECHNICIAN" && (
                <div className="rounded-2xl bg-white p-5">
                  <h3 className="flex items-center gap-2 text-sm font-black">
                    <Users size={18} />
                    Technician Team Assignment
                  </h3>

                  <div className="mt-4">
                    <PreferredVisit complaint={selected} />
                  </div>

                  {isAssigned(selected) ? (
                    <div className="mt-4 space-y-3">
                      <p className="text-xs font-bold">
                        Assigned Team · {teamWithDetails.length || 1}{" "}
                        Technician(s)
                      </p>
                      {/* MANAGE EXISTING ASSIGNED TECHNICIAN TEAM */}

                      {isAssigned(selected) &&
                        [
                          "ASSIGNED",
                          "IN_PROGRESS",
                          "WAITING_MATERIAL",
                          "REOPENED",
                        ].includes(upper(selected.status)) && (
                          <AssignedTeamEditor
                            key={selected._id}
                            complaint={selected}
                            workers={workers}
                            onSaved={() => fetchAll()}
                          />
                        )}
                      {teamWithDetails.map((w, index) => (
                        <div
                          key={idOf(w)}
                          className="flex items-center justify-between gap-3 rounded-xl border bg-slate-50 p-3"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-extrabold">
                              {w?.name || `Technician ${index + 1}`}
                            </p>

                            <p className="text-[10px] text-slate-500">
                              {w?.technicianId || w?.employeeId || ""}
                              {` · ${w?.department || w?.category || "General"}`}
                            </p>
                          </div>

                          {index === 0 && (
                            <span className="rounded-full bg-amber-100 px-2 py-1 text-[10px] font-bold text-amber-800">
                              Team Lead
                            </span>
                          )}
                        </div>
                      ))}

                      {!teamWithDetails.length && (
                        <p className="text-xs text-slate-500">
                          Assigned user details not returned by API.
                        </p>
                      )}

                      <p className="rounded-xl bg-blue-50 p-3 text-xs leading-5 text-blue-800">
                        All assigned Technicians work under the same complaint
                        ID. The Maintenance Manager can add, remove or replace
                        Technicians while the complaint is active. Existing work
                        progress remains preserved.
                      </p>
                    </div>
                  ) : upper(selected.status) === "PENDING" ? (
                    <div className="mt-4 space-y-3">
                      <p className="text-xs text-slate-600">
                        Category: <b>{selected.category}</b>
                        {" · "}
                        Choose Team Lead from selected Technicians
                      </p>

                      {/* SEARCH */}
                      <select
                        className={INPUT}
                        value={technicianDepartment}
                        disabled={!available.workers || working}
                        onChange={(e) =>
                          setTechnicianDepartment(e.target.value)
                        }
                      >
                        <option value="">All Departments</option>
                        {technicianDepartments.map((department) => (
                          <option key={department} value={department}>
                            {department}
                          </option>
                        ))}
                      </select>
                      <p className="text-xs text-slate-500">
                        Select Technicians from one or multiple departments.
                      </p>

                      <input
                        type="search"
                        className={INPUT}
                        placeholder="Search name or Technician ID..."
                        value={technicianSearch}
                        disabled={!available.workers || working}
                        onChange={(e) => setTechnicianSearch(e.target.value)}
                      />

                      {/* TECHNICIAN CHECKBOXES */}

                      <div className="max-h-72 space-y-2 overflow-y-auto rounded-xl border p-2">
                        {filteredTechnicians.map((w) => {
                          const id = idOf(w._id);

                          const checked = selectedWorkerIds.includes(id);

                          return (
                            <label
                              key={id}
                              className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 ${
                                checked
                                  ? "border-amber-300 bg-amber-50"
                                  : "border-slate-100 hover:bg-slate-50"
                              }`}
                            >
                              <input
                                type="checkbox"
                                className="h-4 w-4 accent-amber-600"
                                checked={checked}
                                disabled={working || !available.workers}
                                onChange={() => toggleTechnician(id)}
                              />

                              <div className="min-w-0 flex-1">
                                <p className="truncate text-xs font-extrabold">
                                  {w.name}
                                </p>

                                <p className="text-[10px] text-slate-500">
                                  {w.technicianId ||
                                    w.employeeId ||
                                    "Technician"}

                                  {` · ${w.department || w.category || "General"}`}
                                  {w.shift ? ` · ${w.shift} shift` : ""}
                                </p>
                              </div>

                              {selectedWorkerIds[0] === id && (
                                <span className="rounded-full bg-amber-200 px-2 py-1 text-[10px] font-bold">
                                  Team Lead
                                </span>
                              )}
                            </label>
                          );
                        })}

                        {!filteredTechnicians.length && (
                          <p className="p-3 text-center text-xs text-slate-500">
                            No matching available Technicians found.
                          </p>
                        )}
                      </div>

                      {/* SELECTED SUMMARY */}

                      {!!selectedWorkerIds.length && (
                        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs">
                          <div className="flex justify-between gap-2">
                            <b>
                              {selectedWorkerIds.length} Technician(s) selected
                            </b>

                            <button
                              className="font-bold text-amber-800 underline"
                              disabled={working}
                              onClick={() => setSelectedWorkerIds([])}
                            >
                              Clear
                            </button>
                          </div>

                          <p className="mt-1">
                            Team Lead:{" "}
                            {eligibleWorkers.find(
                              (w) => idOf(w._id) === selectedWorkerIds[0],
                            )?.name || "—"}
                          </p>
                          <select
                            className={`${INPUT} mt-2`}
                            aria-label="Team Lead"
                            value={selectedWorkerIds[0]}
                            disabled={working}
                            onChange={(e) =>
                              setSelectedWorkerIds((old) => [
                                e.target.value,
                                ...old.filter((id) => id !== e.target.value),
                              ])
                            }
                          >
                            {selectedWorkerIds.map((id) => {
                              const w = workers.find(
                                (item) => idOf(item._id) === id,
                              );
                              return (
                                <option key={id} value={id}>
                                  {w?.name || id} ·{" "}
                                  {w?.department || w?.category || "General"}
                                </option>
                              );
                            })}
                          </select>
                        </div>
                      )}

                      {/* ASSIGN BUTTON */}

                      <button
                        className={`${PRIMARY} w-full`}
                        disabled={
                          !selectedWorkerIds.length ||
                          working ||
                          !available.workers
                        }
                        onClick={assignSelectedTechnicians}
                      >
                        <Users size={15} />

                        {working
                          ? "Assigning..."
                          : `Assign ${selectedWorkerIds.length} Technician(s)`}
                      </button>
                    </div>
                  ) : (
                    <p className="mt-4 text-xs text-slate-500">
                      This complaint is not eligible for initial assignment.
                    </p>
                  )}

                  {isReopened(selected) && (
                    <button
                      className={`${SECONDARY} mt-4 w-full`}
                      onClick={() => setDrawerTab("FOLLOWUP")}
                    >
                      <RotateCcw size={15} />
                      Open Rework Assignment
                    </button>
                  )}
                </div>
              )}

              {/* ======================================
                  MATERIALS TAB
              ====================================== */}

              {drawerTab === "MATERIAL" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between rounded-xl bg-white p-4">
                    <h3 className="text-sm font-black">Material Requests</h3>
                    <button
                      type="button"
                      disabled={working}
                      className="text-sm font-bold text-blue-800"
                      onClick={() => {
                        setReview(null);
                        setRetry((v) => v + 1);
                      }}
                    >
                      {currentReview?.error ? "Retry" : "Refresh Requests"}
                    </button>
                  </div>
                  {!currentReview && (
                    <p role="status">Loading material requests…</p>
                  )}
                  {currentReview?.error && (
                    <p role="alert" className="text-red-700">
                      {currentReview.error}
                    </p>
                  )}
                  {reviewReady && selectedRequests.length === 0 && (
                    <p>No requests found for this complaint.</p>
                  )}
                  {/* EXISTING MATERIAL REQUESTS */}

                  {selectedRequests.map((r, index) => (
                    <div
                      key={r._id || index}
                      className="rounded-2xl bg-white p-5"
                    >
                      <div className="flex justify-between gap-2">
                        <b className="text-sm">
                          {r.requestId || "Material Request"}
                        </b>

                        <span className="text-xs font-bold text-[#001B54]">
                          {r.managerApprovalStatus === "PENDING"
                            ? "Awaiting Maintenance approval"
                            : r.managerApprovalStatus === "REJECTED"
                              ? "Rejected by Maintenance"
                              : r.status === "PENDING" &&
                                  r.managerApprovalStatus === "APPROVED"
                                ? "Pending at Store"
                                : readable(r.status)}
                        </span>
                      </div>

                      <p className="mt-1 text-xs text-slate-400">
                        {r.requestedBy?.name || r.requestSource} ·{" "}
                        {dateIST(r.createdAt)}
                      </p>

                      {(r.materials || []).map((m, i) => (
                        <div
                          key={m._id || i}
                          className="mt-2 rounded-xl bg-slate-50 p-3 text-xs"
                        >
                          <b>{m.itemName}</b>

                          <p>
                            Requested: {m.quantity} {m.unit}
                          </p>

                          {r.requestSource === "TECHNICIAN" &&
                            r.managerApprovalStatus === "APPROVED" && (
                              <p className="font-semibold text-emerald-800">
                                Maintenance approved:{" "}
                                {m.managerApprovedQuantity} {m.unit}
                              </p>
                            )}
                          {r.managerApprovalStatus === "APPROVED" && (
                            <p>Store status: {readable(m.status)}</p>
                          )}
                        </div>
                      ))}

                      {r.reason && (
                        <p className="mt-3 text-xs">Reason: {r.reason}</p>
                      )}
                      {r.managerRemarks && (
                        <p className="mt-2 text-sm">{r.managerRemarks}</p>
                      )}
                      {r.requestSource === "TECHNICIAN" &&
                        r.managerApprovalStatus === "PENDING" && (
                          <MaterialDecision
                            request={r}
                            working={working}
                            onDecision={decideMaterial}
                          />
                        )}
                    </div>
                  ))}

                  {/* MATERIAL DECISION */}

                  <div className="rounded-2xl bg-white p-5">
                    <h3 className="text-sm font-black">Material Requirement</h3>

                    <p className="mt-2 text-xs text-slate-500">
                      Manager can decide before assigning Technicians.
                    </p>

                    <div className="mt-4 grid grid-cols-2 gap-2">
                      <button
                        className={PRIMARY}
                        disabled={working || !reviewReady}
                        onClick={() => saveMaterialDecision("REQUIRED")}
                      >
                        <CheckCircle2 size={15} />
                        YES
                      </button>

                      <button
                        className={SECONDARY}
                        disabled={working || !reviewReady || hasActiveRequest}
                        onClick={() => saveMaterialDecision("NOT_REQUIRED")}
                      >
                        NO
                      </button>
                    </div>

                    <p className="mt-3 text-xs">
                      Current:{" "}
                      <b>{readable(selected.materialDecision || "NOT_SET")}</b>
                    </p>
                  </div>

                  {/* CREATE NEW MATERIAL REQUEST */}

                  {!hasActiveRequest &&
                    reviewReady &&
                    !CLOSED.includes(upper(selected.status)) && (
                      <form
                        onSubmit={createMaterialRequest}
                        className="space-y-4 rounded-2xl bg-white p-5"
                      >
                        <h3 className="text-sm font-black">
                          Request Materials from Store Manager
                        </h3>

                        <p className="text-xs text-slate-500">
                          Choose a category and inventory material.
                        </p>

                        <button
                          type="button"
                          className={SECONDARY}
                          disabled={catalogLoading}
                          onClick={() => fetchCatalog()}
                        >
                          <RefreshCw size={15} />
                          Refresh Store Items
                        </button>

                        {catalogError && (
                          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                            Catalog unavailable: {catalogError}. Verify GET{" "}
                            {CATALOG_URL}.
                          </div>
                        )}

                        {!catalogLoading &&
                          !catalogError &&
                          !catalog.categories.length && (
                            <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-700">
                              No categories created yet. Create them through
                              Store Manager → Add Inventory.
                            </p>
                          )}

                        {materials.map((m, index) => (
                          <div
                            key={index}
                            className="space-y-3 rounded-xl border p-3"
                          >
                            <div className="flex justify-between text-xs font-bold">
                              <span>Material {index + 1}</span>

                              {materials.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setMaterials((old) =>
                                      old.filter((_, i) => i !== index),
                                    )
                                  }
                                  aria-label="Remove material"
                                >
                                  <Trash2 size={16} className="text-rose-600" />
                                </button>
                              )}
                            </div>

                            <label className="block text-xs font-bold">
                              Store Category *
                            </label>

                            <select
                              required
                              className={INPUT}
                              disabled={catalogLoading || !!catalogError}
                              value={m.category}
                              onChange={(e) =>
                                changeMaterial(
                                  index,
                                  "category",
                                  e.target.value,
                                )
                              }
                            >
                              <option value="">Select Category</option>

                              {catalog.categories.map((name) => (
                                <option key={name} value={name}>
                                  {name}
                                </option>
                              ))}
                            </select>

                            <label className="block text-xs font-bold">
                              Material Name *
                            </label>

                            <select
                              required
                              className={INPUT}
                              disabled={
                                !m.category || catalogLoading || !!catalogError
                              }
                              value={m.inventoryId}
                              onChange={(e) =>
                                changeMaterial(
                                  index,
                                  "inventoryId",
                                  e.target.value,
                                )
                              }
                            >
                              <option value="">Select Material</option>

                              {catalog.items
                                .filter(
                                  (item) => item.categoryName === m.category,
                                )
                                .map((item) => (
                                  <option key={item._id} value={item._id}>
                                    {item.itemName} ·{" "}
                                    {item.itemCode || "No Code"} · Stock{" "}
                                    {item.currentStock}
                                  </option>
                                ))}
                            </select>

                            {m.category &&
                              !catalog.items.some(
                                (i) => i.categoryName === m.category,
                              ) && (
                                <p className="text-xs text-amber-700">
                                  No inventory items in this category.
                                </p>
                              )}

                            <div className="grid grid-cols-2 gap-2">
                              <input
                                required
                                type="number"
                                min="0.01"
                                step="0.01"
                                className={INPUT}
                                placeholder="Quantity"
                                value={m.quantity}
                                onChange={(e) =>
                                  changeMaterial(
                                    index,
                                    "quantity",
                                    e.target.value,
                                  )
                                }
                              />

                              <input
                                className={INPUT}
                                readOnly
                                value={
                                  catalog.items.find(
                                    (i) => i._id === m.inventoryId,
                                  )?.unit || ""
                                }
                                placeholder="Unit (auto)"
                              />
                            </div>
                          </div>
                        ))}

                        <button
                          type="button"
                          className={SECONDARY}
                          onClick={() =>
                            setMaterials((old) => [...old, newMaterial()])
                          }
                        >
                          <Plus size={15} />
                          Add Material
                        </button>

                        <textarea
                          required
                          rows={3}
                          className={INPUT}
                          value={reason}
                          placeholder="Reason for materials..."
                          onChange={(e) => setReason(e.target.value)}
                        />

                        <button
                          className={`${PRIMARY} w-full`}
                          type="submit"
                          disabled={
                            working ||
                            catalogLoading ||
                            !!catalogError ||
                            !catalog.items.length
                          }
                        >
                          <Send size={15} />
                          {working ? "Sending..." : "Send to Store Manager"}
                        </button>
                      </form>
                    )}
                </div>
              )}

              {/* ======================================
                  OPTIONAL JOB CARD
              ====================================== */}

              {drawerTab === "JOBCARD" && (
                <div className="rounded-2xl bg-white p-5">
                  <h3 className="flex items-center gap-2 text-sm font-black">
                    <Printer size={20} />
                    Optional Job Card
                  </h3>

                  <p className="mt-3 rounded-xl bg-emerald-50 p-3 text-xs text-emerald-700">
                    Emergency / offline use. Normal complaints do not require a
                    Job Card.
                  </p>

                  <p className="mt-3 text-xs">
                    Complaint: <b>{selected.complaintId}</b>
                  </p>

                  <p className="mt-2 text-xs">
                    Technicians: <b>{assignedNames(selected, workers)}</b>
                  </p>

                  {cardFor(selected) ? (
                    <div className="mt-4">
                      <p className="text-xs">
                        Job Card: {cardFor(selected).jobCardId}
                      </p>

                      <button
                        className={`${PRIMARY} mt-3 w-full`}
                        onClick={() => navigate("/maintenance/job-cards")}
                      >
                        Open Job Cards
                      </button>
                    </div>
                  ) : (
                    <button
                      className={`${PRIMARY} mt-4 w-full`}
                      disabled={!canMakeCard || working || !available.jobCards}
                      onClick={createJobCard}
                    >
                      <Printer size={15} />
                      {canMakeCard
                        ? "Generate Manual Job Card"
                        : "Job Card Generation Disabled"}
                    </button>
                  )}
                </div>
              )}

              {/* ======================================
                  REOPEN / OVERDUE
              ====================================== */}

              {drawerTab === "FOLLOWUP" && (
                <div className="space-y-4">
                  <div className="rounded-2xl bg-white p-5">
                    <h3 className="flex items-center gap-2 text-sm font-black">
                      <RotateCcw size={18} className="text-rose-600" />
                      Reopened Complaint
                    </h3>

                    {isReopened(selected) ? (
                      <>
                        <p className="mt-3 text-xs">
                          Student's Not Satisfied Reason
                        </p>

                        <p className="mt-2 rounded-xl bg-rose-50 p-3 text-sm text-rose-800">
                          {reopenReason(selectedReopen, selected) ||
                            "Reason unavailable"}
                        </p>

                        {selectedReopen && (
                          <div className="mt-3 space-y-1 text-xs">
                            <p>Reopen Case: {selectedReopen.reopenId || "—"}</p>

                            <p>
                              Reopened At:{" "}
                              {dateIST(
                                selectedReopen.reopenedAt ||
                                  selectedReopen.createdAt,
                              )}
                            </p>

                            <p>
                              Previous Technician:{" "}
                              {selectedReopen.previousWorker?.name || "—"}
                            </p>
                          </div>
                        )}

                        {selectedReopen && !selectedReopen.reassignedWorker && (
                          <div className="mt-4 space-y-3 border-t pt-4">
                            <p className="text-xs font-bold">
                              Reassign for Rework
                            </p>

                            <select
                              className={INPUT}
                              value={reassignWorkerId}
                              disabled={!available.workers}
                              onChange={(e) =>
                                setReassignWorkerId(e.target.value)
                              }
                            >
                              <option value="">Select Technician</option>

                              {matchingWorkers.map((w) => (
                                <option key={idOf(w._id)} value={idOf(w._id)}>
                                  {w.name}
                                </option>
                              ))}
                            </select>

                            <button
                              className={`${PRIMARY} w-full`}
                              disabled={
                                !reassignWorkerId ||
                                working ||
                                !available.workers
                              }
                              onClick={reassignReopened}
                            >
                              <UserCheck size={15} />
                              Reassign Technician
                            </button>
                          </div>
                        )}

                        {selectedReopen?.reassignedWorker && (
                          <p className="mt-4 rounded-xl bg-emerald-50 p-3 text-xs">
                            Reassigned to:{" "}
                            {selectedReopen.reassignedWorker.name ||
                              "Technician"}
                          </p>
                        )}
                      </>
                    ) : (
                      <p className="mt-3 text-xs text-slate-500">
                        This complaint is not reopened.
                      </p>
                    )}
                  </div>

                  {/* OVERDUE */}

                  <div className="rounded-2xl bg-white p-5">
                    <h3 className="flex items-center gap-2 text-sm font-black">
                      <AlertTriangle size={18} className="text-rose-600" />
                      Overdue Monitoring
                    </h3>

                    {isOverdue(selected, now) ? (
                      <>
                        <p className="mt-3 text-xs text-rose-700">
                          Complaint deadline exceeded:{" "}
                          {dateIST(selected.deadline)}
                        </p>

                        {selectedOverdue && (
                          <>
                            <p className="mt-2 text-xs">
                              Escalation Level:{" "}
                              {selectedOverdue.escalationLevel || "—"}
                            </p>

                            <button
                              className={`${PRIMARY} mt-3 w-full`}
                              disabled={working}
                              onClick={escalateComplaint}
                            >
                              Escalate Complaint
                            </button>
                          </>
                        )}
                      </>
                    ) : (
                      <p className="mt-3 text-xs text-slate-500">
                        No active overdue condition.
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* ======================================
                  STUDENT CONFIRMATION
              ====================================== */}

              {drawerTab === "STUDENT" && (
                <div className="rounded-2xl bg-white p-5">
                  <h3 className="flex items-center gap-2 text-sm font-black">
                    <ShieldCheck size={18} />
                    Student Confirmation
                  </h3>

                  <p className="mt-3 rounded-xl bg-slate-50 p-4 text-xs leading-6">
                    {selected.studentVerified === true
                      ? "Student confirmed that complaint is resolved."
                      : isAwaiting(selected)
                        ? "Work Done. Awaiting Student YES/NO confirmation."
                        : isReopened(selected)
                          ? "Student selected Not Satisfied; complaint reopened."
                          : `Current status: ${readable(selected.status)}`}
                  </p>

                  {isReopened(selected) && (
                    <p className="mt-3 rounded-xl bg-rose-50 p-3 text-xs">
                      Student reason:{" "}
                      {reopenReason(selectedReopen, selected) || "Unavailable"}
                    </p>
                  )}

                  <p className="mt-4 text-xs text-slate-500">
                    Only Student can submit final YES/NO confirmation.
                    Maintenance Manager is read-only here.
                  </p>
                </div>
              )}
            </div>

            {/* DRAWER FOOTER */}

            <div className="shrink-0 border-t bg-white p-3 text-right">
              <button className={SECONDARY} onClick={() => setSelectedId("")}>
                Close Details
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* FOOTER */}

      <footer className="flex items-center gap-2 border-t pt-4 text-xs text-slate-400">
        <ShieldCheck size={14} />
        AMI MAINT. · Unified Complaint Operations
      </footer>
    </div>
  );
}
