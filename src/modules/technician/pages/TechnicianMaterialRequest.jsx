import { useCallback, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import {
  AlertCircle,
  CheckCircle2,
  Clock3,
  ClipboardList,
  Loader2,
  Package,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  XCircle,
} from "lucide-react";

import api from "../../../services/api";

// =====================================================
// AMI MAINT. — TECHNICIAN MATERIAL REQUEST
// Store Manager Inventory Category Master integration
// =====================================================

const REQUEST_API = "/maintenance/material-requests";
const CATALOG_API = `${REQUEST_API}/catalog`;

const UNITS = [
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
];

const ACTIVE = new Set([
  "PENDING",
  "APPROVED_BY_STORE",
  "PARTIALLY_APPROVED",
  "PARTIALLY_ISSUED",
]);

const CAN_REQUEST = new Set([
  "ASSIGNED",
  "IN_PROGRESS",
  "REOPENED",
  "WAITING_MATERIAL",
  "WAITING_FOR_MATERIAL",
]);

const CLOSED = new Set([
  "WORK_DONE",
  "COMPLETED",
  "AWAITING_STUDENT_CONFIRMATION",
  "RESOLVED",
  "CLOSED",
  "REJECTED",
  "CANCELLED",
]);

const inputClass =
  "w-full min-w-0 rounded-xl border border-slate-200 " +
  "bg-white px-3.5 py-3 text-sm text-[#102B52] " +
  "outline-none focus:border-[#D6AD59] " +
  "focus:ring-2 focus:ring-amber-100 " +
  "disabled:bg-slate-100 disabled:opacity-60";

const buttonClass =
  "inline-flex w-full items-center justify-center gap-2 " +
  "rounded-xl bg-[#102B52] px-4 py-3 text-sm font-bold " +
  "text-white hover:bg-[#204779] " +
  "disabled:cursor-not-allowed disabled:opacity-50";

const upper = (value) =>
  String(value ?? "")
    .trim()
    .toUpperCase();

const readable = (value) => String(value || "—").replaceAll("_", " ");

const formatQty = (value) =>
  Number(value || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 3,
  });

const formatDate = (value) =>
  value && !Number.isNaN(new Date(value).getTime())
    ? new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(value))
    : "—";

const emptyItem = () => ({
  category: "",
  inventoryId: "",
  quantity: "1",
});

// =====================================================
// NORMALIZE STORE INVENTORY UNITS
// =====================================================

function requestUnit(unit) {
  const key = upper(unit).replaceAll(".", "");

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
    KILOGRAMS: "KG",
    G: "GRAM",
    GRAMS: "GRAM",
    L: "LITER",
    LTR: "LITER",
    LITRE: "LITER",
    LITRES: "LITER",
    LITERS: "LITER",
    MILLILITER: "ML",
    MILLILITRE: "ML",
    MILLILITERS: "ML",
    BOXES: "BOX",
    PACKETS: "PACKET",
    ROLLS: "ROLL",
    SETS: "SET",
    PAIRS: "PAIR",
  };

  const normalized = aliases[key] || key;

  return UNITS.includes(normalized) ? normalized : "OTHER";
}

// =====================================================
// STORE CATEGORY MASTER NORMALIZATION
// No default/hardcoded categories
// =====================================================

function parseCatalog(data) {
  if (
    data?.success !== true ||
    data?.source !== "CATEGORY_MASTER" ||
    !Array.isArray(data?.categories) ||
    !Array.isArray(data?.items)
  ) {
    throw new Error("Invalid Store Inventory Category Master response");
  }

  const categories = [
    ...new Map(
      data.categories
        .map((c) =>
          typeof c === "string" ? c.trim() : String(c?.name || "").trim(),
        )
        .filter(Boolean)
        .map((name) => [name.toLowerCase(), name]),
    ).values(),
  ].sort((a, b) => a.localeCompare(b));

  const categoryNames = new Map(
    categories.map((name) => [name.toLowerCase(), name]),
  );

  const items = data.items
    .flatMap((row) => {
      const _id = String(row?._id || "").trim();
      const itemName = String(row?.itemName || "").trim();

      const categoryName = categoryNames.get(
        String(row?.categoryName || "")
          .trim()
          .toLowerCase(),
      );

      if (!_id || !itemName || !categoryName || row?.isActive === false) {
        return [];
      }

      return [
        {
          _id,
          itemName,
          itemCode: String(row?.itemCode || "").trim(),
          categoryName,
          unit: requestUnit(row?.unit),
          currentStock: Number(row?.currentStock || 0),
        },
      ];
    })
    .sort(
      (a, b) =>
        a.categoryName.localeCompare(b.categoryName) ||
        a.itemName.localeCompare(b.itemName),
    );

  return { categories, items };
}

// =====================================================
// APPROVAL HELPERS
// =====================================================

function managerStatus(request) {
  const status = upper(request.managerApprovalStatus);

  return ["APPROVED", "REJECTED", "PENDING"].includes(status)
    ? status
    : "UNKNOWN";
}

function isActiveRequest(request) {
  return (
    managerStatus(request) !== "REJECTED" && ACTIVE.has(upper(request.status))
  );
}

function requestStage(request) {
  const manager = managerStatus(request);
  const store = upper(request.status);

  if (manager === "REJECTED")
    return ["Rejected by Maintenance Manager", "rose"];

  if (manager === "PENDING")
    return ["Pending Maintenance Manager Approval", "amber"];

  if (store === "ISSUED") return ["Material Issued by Store", "emerald"];

  if (store === "PARTIALLY_ISSUED")
    return ["Partially Issued by Store", "blue"];

  if (store === "REJECTED") return ["Rejected by Store Manager", "rose"];

  if (store === "OUT_OF_STOCK") return ["Out of Stock", "amber"];

  if (manager === "APPROVED") return ["Approved — Store Processing", "emerald"];

  return ["Request Under Review", "slate"];
}

const tone = {
  rose: "border-rose-200 bg-rose-50 text-rose-800",
  amber: "border-amber-200 bg-amber-50 text-amber-900",
  emerald: "border-emerald-200 bg-emerald-50 text-emerald-800",
  blue: "border-blue-200 bg-blue-50 text-blue-800",
  slate: "border-slate-200 bg-slate-50 text-slate-700",
};

function StatusPill({ status }) {
  const value = upper(status);

  const color = ["ISSUED", "APPROVED", "CONFIRMED"].includes(value)
    ? "emerald"
    : ["REJECTED", "CANCELLED"].includes(value)
      ? "rose"
      : ["PARTIALLY_ISSUED", "APPROVED_BY_STORE"].includes(value)
        ? "blue"
        : value === "UNKNOWN"
          ? "slate"
          : "amber";

  return (
    <span
      className={`inline-flex rounded-lg border px-2.5 py-1.5 text-[10px] font-extrabold ${tone[color]}`}
    >
      {readable(status)}
    </span>
  );
}

// =====================================================
// REQUEST HISTORY CARD
// =====================================================

function RequestCard({ request }) {
  const [stage, color] = requestStage(request);
  const manager = managerStatus(request);

  return (
    <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 p-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-widest text-[#B48632]">
            Material Request
          </p>

          <h4 className="mt-1 break-all text-sm font-black text-[#102B52]">
            {request.requestId || request._id}
          </h4>

          <p className="mt-1 text-xs text-slate-400">
            {formatDate(request.createdAt)}
          </p>
        </div>

        <StatusPill status={request.status} />
      </div>

      <div className="space-y-4 p-4">
        <div
          className={`rounded-xl border p-3 text-xs font-bold ${tone[color]}`}
        >
          {stage}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-[#F8FAFD] p-3">
            <p className="mb-2 flex items-center gap-2 text-xs font-bold">
              <ShieldCheck size={15} />
              Maintenance Manager
            </p>

            <StatusPill status={manager} />

            {request.managerRemarks && (
              <p className="mt-2 text-xs text-slate-600">
                {request.managerRemarks}
              </p>
            )}

            {(request.managerApprovedAt || request.managerRejectedAt) && (
              <p className="mt-2 text-[11px] text-slate-500">
                {formatDate(
                  request.managerApprovedAt || request.managerRejectedAt,
                )}
              </p>
            )}
          </div>

          <div className="rounded-xl bg-[#F8FAFD] p-3">
            <p className="mb-2 flex items-center gap-2 text-xs font-bold">
              <Package size={15} />
              Store Manager
            </p>

            <StatusPill
              status={
                ["PENDING", "REJECTED"].includes(manager)
                  ? "NOT_SENT"
                  : request.status
              }
            />

            {request.storeSlipNo && (
              <p className="mt-2 break-all text-[11px] text-slate-500">
                Slip: {request.storeSlipNo}
              </p>
            )}

            {request.storeRemarks && (
              <p className="mt-2 text-xs text-slate-600">
                {request.storeRemarks}
              </p>
            )}
          </div>
        </div>

        <div className="space-y-2">
          <h5 className="text-xs font-extrabold text-[#102B52]">
            Requested Materials
          </h5>

          {(request.materials || []).map((item, index) => (
            <div
              key={item._id || index}
              className="rounded-xl border border-slate-100 bg-[#F8FAFD] p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-bold text-[#102B52]">
                  {item.itemName}
                </p>

                <StatusPill status={item.status || "PENDING"} />
              </div>

              <div className="mt-3 grid grid-cols-2 gap-3 text-[11px] text-slate-600 sm:grid-cols-4">
                <p>
                  Requested
                  <br />
                  <strong>
                    {formatQty(item.quantity)} {item.unit}
                  </strong>
                </p>

                <p>
                  Manager Approved
                  <br />
                  <strong>
                    {manager === "APPROVED" &&
                    request.requestSource === "TECHNICIAN"
                      ? formatQty(item.managerApprovedQuantity)
                      : "—"}
                  </strong>
                </p>

                <p>
                  Store Approved
                  <br />
                  <strong>{formatQty(item.approvedQuantity)}</strong>
                </p>

                <p>
                  Issued
                  <br />
                  <strong>{formatQty(item.issuedQuantity)}</strong>
                </p>
              </div>

              {item.storeRemarks && (
                <p className="mt-2 text-xs text-slate-500">
                  Store Remarks: {item.storeRemarks}
                </p>
              )}
            </div>
          ))}
        </div>

        {request.reason && (
          <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
            <strong>Technician Reason:</strong> {request.reason}
          </p>
        )}
      </div>
    </article>
  );
}

// =====================================================
// MAIN COMPONENT
// =====================================================

export default function TechnicianMaterialRequest({ complaint }) {
  const complaintId = complaint?._id;
  const status = upper(complaint?.status);
  const closed = CLOSED.has(status);
  const allowed = CAN_REQUEST.has(status);

  const [requests, setRequests] = useState([]);
  const [materials, setMaterials] = useState([emptyItem()]);
  const [reason, setReason] = useState("");

  const [loading, setLoading] = useState(Boolean(complaintId));
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const [catalog, setCatalog] = useState({
    categories: [],
    items: [],
  });

  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState("");

  // =====================================================
  // FETCH MATERIAL REQUESTS
  // =====================================================

  const load = useCallback(
    async (silent = false) => {
      if (!complaintId) {
        setRequests([]);
        setLoading(false);
        return;
      }

      if (silent) setRefreshing(true);
      else setLoading(true);

      try {
        const { data } = await api.get(
          `${REQUEST_API}/complaint/${complaintId}`,
        );

        const items = data?.requests || data?.materialRequests || [];

        if (!Array.isArray(items)) {
          throw new Error("Invalid material request response");
        }

        setRequests(items);
        setError("");

        if (silent) {
          toast.success("Material requests refreshed");
        }
      } catch (err) {
        setError(
          err?.response?.data?.message ||
            err?.message ||
            "Unable to load material requests",
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [complaintId],
  );

  // =====================================================
  // FETCH STORE INVENTORY CATALOG
  // =====================================================

  const loadCatalog = useCallback(async () => {
    setCatalogLoading(true);
    setCatalogError("");

    try {
      const { data } = await api.get(CATALOG_API);

      setCatalog(parseCatalog(data));
    } catch (err) {
      setCatalog({ categories: [], items: [] });

      setCatalogError(
        err?.response?.status === 403
          ? "Technician does not have access to the Store Inventory catalog. Update the backend read permission."
          : err?.response?.data?.message ||
              err?.message ||
              "Cannot load Store Inventory catalog",
      );
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  // =====================================================
  // DERIVED DATA
  // =====================================================

  const sortedRequests = useMemo(
    () =>
      [...requests].sort(
        (a, b) =>
          new Date(b.createdAt || 0).getTime() -
          new Date(a.createdAt || 0).getTime(),
      ),
    [requests],
  );

  const activeRequest = sortedRequests.find(isActiveRequest);

  const pending = requests.filter((r) => managerStatus(r) === "PENDING").length;

  const approved = requests.filter(
    (r) => managerStatus(r) === "APPROVED",
  ).length;

  const rejected = requests.filter(
    (r) => managerStatus(r) === "REJECTED",
  ).length;

  const canSubmit =
    allowed &&
    !activeRequest &&
    !loading &&
    !refreshing &&
    !submitting &&
    !error &&
    !catalogLoading &&
    !catalogError &&
    catalog.items.length > 0;

  const itemsForCategory = (name) =>
    catalog.items.filter((i) => i.categoryName === name);

  // =====================================================
  // MATERIAL FORM ACTIONS
  // =====================================================

  const changeItem = (index, field, value) => {
    setMaterials((current) =>
      current.map((row, i) =>
        i !== index
          ? row
          : field === "category"
            ? {
                ...row,
                category: value,
                inventoryId: "",
              }
            : {
                ...row,
                [field]: value,
              },
      ),
    );
  };

  const addItem = () => {
    if (materials.length >= 30) {
      toast.error("Maximum 30 materials allowed");
      return;
    }

    setMaterials((current) => [...current, emptyItem()]);
  };

  const removeItem = (index) => {
    setMaterials((current) =>
      current.length === 1 ? current : current.filter((_, i) => i !== index),
    );
  };

  // =====================================================
  // SUBMIT REQUEST
  // =====================================================

  const submit = async (event) => {
    event.preventDefault();

    if (!complaintId || submitting) return;

    if (!allowed || closed) {
      toast.error("Materials cannot be requested for this complaint status");
      return;
    }

    if (
      loading ||
      refreshing ||
      error ||
      catalogLoading ||
      catalogError ||
      !catalog.items.length
    ) {
      toast.error(
        "Refresh material requests and Store catalog before submitting",
      );
      return;
    }

    if (activeRequest) {
      toast.error("An active material request already exists");
      return;
    }

    const records = materials.map((row) =>
      catalog.items.find(
        (item) =>
          item._id === row.inventoryId && item.categoryName === row.category,
      ),
    );

    const invalid = materials.some((row, index) => {
      const qty = Number(row.quantity);

      return (
        !records[index] ||
        !Number.isFinite(qty) ||
        qty <= 0 ||
        Math.abs(qty * 1000 - Math.round(qty * 1000)) > 1e-7
      );
    });

    if (invalid) {
      toast.error("Select Store category, material and valid quantity");
      return;
    }

    if (
      new Set(materials.map((row) => row.inventoryId)).size !== materials.length
    ) {
      toast.error("The same item cannot be requested twice in one request");
      return;
    }

    if (reason.trim().length < 5 || reason.trim().length > 1000) {
      toast.error("Enter a reason between 5 and 1000 characters");
      return;
    }

    const payload = records.map((item, index) => ({
      itemName: item.itemName,
      ...(item.itemCode ? { itemCode: item.itemCode } : {}),
      quantity: Number(materials[index].quantity),
      unit: item.unit,
    }));

    setSubmitting(true);

    try {
      await api.post(`${REQUEST_API}/create`, {
        complaintId,
        materials: payload,
        reason: reason.trim(),
      });

      toast.success("Request sent to Maintenance Manager for approval");

      setMaterials([emptyItem()]);
      setReason("");

      await load();
    } catch (err) {
      toast.error(
        err?.response?.data?.message || "Unable to submit material request",
      );

      await load();
    } finally {
      setSubmitting(false);
    }
  };

  // =====================================================
  // UI
  // =====================================================

  return (
    <section className="min-w-0 space-y-5">
      {/* HEADER */}

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-[#B48632]">
              AMI MAINT. · TECHNICIAN
            </p>

            <h3 className="mt-2 flex items-center gap-2 text-lg font-black text-[#102B52]">
              <Package size={21} />
              Request Additional Material
            </h3>

            <p className="mt-2 text-xs leading-5 text-slate-500">
              Select materials from Store inventory. Maintenance Manager
              approval is required before Store Manager can issue materials.
            </p>
          </div>

          <button
            type="button"
            onClick={() => load(true)}
            disabled={loading || refreshing || submitting}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-bold disabled:opacity-50"
          >
            <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} />
            Refresh Requests
          </button>
        </div>

        {/* REQUEST COUNTS */}

        <div className="mt-4 grid grid-cols-3 gap-2">
          {[
            ["Pending", pending, Clock3],
            ["Approved", approved, CheckCircle2],
            ["Rejected", rejected, XCircle],
          ].map(([label, count, Icon]) => (
            <div
              key={label}
              className="rounded-xl border border-slate-100 bg-[#F8FAFD] p-3"
            >
              <Icon size={17} className="text-[#B48632]" />

              <p className="mt-2 text-xl font-black text-[#102B52]">{count}</p>

              <p className="text-[10px] text-slate-500">{label}</p>
            </div>
          ))}
        </div>

        <p className="mt-4 rounded-xl bg-slate-50 p-3 text-xs">
          <strong>Complaint:</strong> {complaint?.complaintId || "—"}
          {" · "}
          <strong>Status:</strong> {readable(status)}
        </p>

        {closed && (
          <p className="mt-3 rounded-xl bg-slate-100 p-3 text-xs text-slate-600">
            This complaint is closed for new material requests. History remains
            accessible below.
          </p>
        )}

        {!closed && !allowed && (
          <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
            Material requests are unavailable for this complaint status.
          </p>
        )}
      </div>

      {/* STORE INVENTORY STATUS */}

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-black text-[#102B52]">
              Store Inventory Catalog
            </p>

            <p className="mt-1 text-xs text-slate-500">
              {catalogLoading
                ? "Loading Store categories..."
                : `${catalog.categories.length} categories · ${catalog.items.length} inventory materials`}
            </p>
          </div>

          <button
            type="button"
            onClick={loadCatalog}
            disabled={catalogLoading || submitting}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold disabled:opacity-50"
          >
            <RefreshCw
              size={15}
              className={catalogLoading ? "animate-spin" : ""}
            />
            Refresh Catalog
          </button>
        </div>

        {catalogError && (
          <p
            role="alert"
            className="mt-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-bold text-rose-700"
          >
            {catalogError}
          </p>
        )}

        {!catalogLoading && !catalogError && catalog.items.length === 0 && (
          <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
            No Store inventory materials are assigned to active categories yet.
          </p>
        )}
      </div>

      {/* ERROR */}

      {error && (
        <p
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700"
        >
          <AlertCircle size={17} />
          {error}
        </p>
      )}

      {/* ACTIVE REQUEST */}

      {activeRequest && (
        <p className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          <Clock3 size={17} />
          An active material request already exists. Complete or resolve it
          before requesting more.
        </p>
      )}

      {/* NEW MATERIAL REQUEST */}

      {canSubmit && (
        <form
          onSubmit={submit}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
        >
          <h4 className="flex items-center gap-2 text-sm font-black text-[#102B52]">
            <ClipboardList size={18} />
            New Material Request
          </h4>

          {materials.map((row, index) => {
            const selected = catalog.items.find(
              (item) =>
                item._id === row.inventoryId &&
                item.categoryName === row.category,
            );

            return (
              <div
                key={index}
                className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4"
              >
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold">Material {index + 1}</p>

                  {materials.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeItem(index)}
                      aria-label={`Remove material ${index + 1}`}
                      className="rounded-lg p-2 text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>

                {/* CATEGORY */}

                <label className="block text-xs font-bold">
                  Store Category *
                  <select
                    required
                    value={row.category}
                    onChange={(e) =>
                      changeItem(index, "category", e.target.value)
                    }
                    className={`mt-2 ${inputClass}`}
                  >
                    <option value="">Select Category</option>

                    {catalog.categories.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>

                {/* STORE INVENTORY ITEM */}

                <label className="block text-xs font-bold">
                  Material Name *
                  <select
                    required
                    value={row.inventoryId}
                    disabled={!row.category}
                    onChange={(e) =>
                      changeItem(index, "inventoryId", e.target.value)
                    }
                    className={`mt-2 ${inputClass}`}
                  >
                    <option value="">Select Material</option>

                    {itemsForCategory(row.category).map((item) => (
                      <option key={item._id} value={item._id}>
                        {item.itemName} · {item.itemCode || "No Code"} · Stock{" "}
                        {formatQty(item.currentStock)}
                      </option>
                    ))}
                  </select>
                </label>

                {row.category &&
                  itemsForCategory(row.category).length === 0 && (
                    <p className="text-xs font-semibold text-amber-700">
                      Store Manager has not assigned any inventory material to
                      this category.
                    </p>
                  )}

                {/* QUANTITY + UNIT */}

                <div className="grid grid-cols-2 gap-3">
                  <label className="block text-xs font-bold">
                    Quantity *
                    <input
                      type="number"
                      min="0.001"
                      step="0.001"
                      required
                      value={row.quantity}
                      onChange={(e) =>
                        changeItem(index, "quantity", e.target.value)
                      }
                      className={`mt-2 ${inputClass}`}
                    />
                  </label>

                  <label className="block text-xs font-bold">
                    Unit (Auto)
                    <input
                      readOnly
                      value={selected?.unit || ""}
                      placeholder="Select material"
                      className={`mt-2 ${inputClass} bg-slate-100`}
                    />
                  </label>
                </div>
              </div>
            );
          })}

          {/* ADD ANOTHER MATERIAL */}

          <button
            type="button"
            onClick={addItem}
            disabled={materials.length >= 30}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold disabled:opacity-50"
          >
            <Plus size={16} />
            Add Another Material
          </button>

          {/* REASON */}

          <label className="block text-xs font-bold">
            Reason for Additional Materials *
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={4}
              minLength={5}
              maxLength={1000}
              required
              placeholder="Explain why these additional materials are needed..."
              className={`mt-2 ${inputClass}`}
            />
          </label>

          <p className="rounded-xl border border-blue-100 bg-blue-50 p-3 text-xs leading-5 text-blue-900">
            Submitting a request does not deduct stock. Inventory is deducted
            only when Store Manager physically issues approved materials.
          </p>

          <button type="submit" disabled={submitting} className={buttonClass}>
            {submitting ? (
              <Loader2 size={17} className="animate-spin" />
            ) : (
              <Package size={17} />
            )}

            {submitting
              ? "Submitting Request..."
              : "Send Request to Maintenance Manager"}
          </button>
        </form>
      )}

      {/* MATERIAL REQUEST HISTORY */}

      <section className="rounded-2xl border border-slate-200 bg-[#F8FAFD] p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h4 className="text-sm font-black text-[#102B52]">
              Material Request History
            </h4>

            <p className="mt-1 text-xs text-slate-500">
              Manager approval, Store decision and issued quantity.
            </p>
          </div>

          <span className="rounded-lg bg-white px-3 py-2 text-xs font-bold">
            {requests.length} Requests
          </span>
        </div>

        {loading ? (
          <div className="flex justify-center py-12">
            <Loader2 size={25} className="animate-spin" />
          </div>
        ) : sortedRequests.length === 0 ? (
          <p className="py-12 text-center text-xs text-slate-500">
            No material requests found for this complaint.
          </p>
        ) : (
          <div className="mt-4 space-y-3">
            {sortedRequests.map((request) => (
              <RequestCard key={request._id} request={request} />
            ))}
          </div>
        )}
      </section>
    </section>
  );
}
