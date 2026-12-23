import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useRealtime } from "../../context/RealtimeProvider";

import axios from "axios";
import api from "../../services/api";

import toast from "react-hot-toast";
import { useLocation, useNavigate } from "react-router-dom";

import {
  Package,
  Loader2,
  PlusCircle,
  Trash2,
  MapPin,
  UserCheck,
  ClipboardList,
  Send,
  ArrowLeft,
  RefreshCw,
  AlertTriangle,
  Wrench,
  Building2,
} from "lucide-react";

const CATALOG_API = "/maintenance/material-requests/catalog";

function needsReview(request) {
  return (
    request.requestSource === "TECHNICIAN" &&
    request.managerApprovalStatus === "PENDING"
  );
}

function requestLabel(request) {
  if (needsReview(request)) return "Awaiting Maintenance approval";
  if (request.managerApprovalStatus === "REJECTED")
    return "Rejected by Maintenance";
  if (
    request.managerApprovalStatus === "APPROVED" &&
    request.status === "PENDING"
  )
    return "Pending at Store";
  return request.status;
}

const MaterialRequest = () => {
  // ======================================
  // NAVIGATION
  // ======================================
  const location = useLocation();

  const navigate = useNavigate();

  // ======================================
  // COMPLAINT FROM ASSIGNED JOBS
  // ======================================
  const selectedComplaint = location.state?.complaint || null;

  const selectedComplaintId =
    location.state?.complaintId || selectedComplaint?._id || "";

  // ======================================
  // API
  // ======================================
  const MATERIAL_API =
    "https://complaine-backend.vercel.app/api/maintenance/material-requests";

  // Assumes storeRoutes.js mounts:
  // router.use("/requests", requestRoutes)
  const GENERAL_REQUEST_API =
    "https://complaine-backend.vercel.app/api/store/requests";

  // ======================================
  // TAB
  // ======================================
  const [activeTab, setActiveTab] = useState(
    selectedComplaint ? "COMPLAINT" : "GENERAL",
  );

  // ======================================
  // STATES
  // ======================================
  const [requests, setRequests] = useState([]);
  const [catalog, setCatalog] = useState({ categories: [], items: [] });
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState("");

  const loadCatalog = useCallback(async (silent = false) => {
    if (!silent) setCatalogLoading(true);
    try {
      const { data } = await api.get(CATALOG_API);
      if (
        data?.success !== true ||
        data?.source !== "CATEGORY_MASTER" ||
        !Array.isArray(data.categories) ||
        !Array.isArray(data.items)
      )
        throw new Error("Invalid Material Catalog response");
      setCatalog({ categories: data.categories, items: data.items });
      setCatalogError("");
    } catch (error) {
      console.error("MATERIAL CATALOG ERROR:", error);
      if (!silent) {
        setCatalogError(
          error.response?.data?.message ||
            error.message ||
            "Unable to load Store inventory",
        );
      }
    } finally {
      if (!silent) setCatalogLoading(false);
    }
  }, []);

  const itemsForCategory = (categoryName) =>
    catalog.items.filter((item) => item.categoryName === categoryName);

  const [generalRequests, setGeneralRequests] = useState([]);

  const [loading, setLoading] = useState(true);

  const [submitting, setSubmitting] = useState(false);

  const { refreshKey } = useRealtime();

  const [reviewing, setReviewing] = useState("");
  const [loadError, setLoadError] = useState(false);
  const reviewLock = useRef(false);
  const pendingReviews = requests.filter(needsReview);

  const fetchSequenceRef = useRef(0);

  const lastRefreshKeyRef = useRef(refreshKey);

  const submittingRef = useRef(false);

  // ======================================
  // COMPLAINT MATERIAL FORM
  // ======================================
  const [materials, setMaterials] = useState([
    {
      category: "",
      itemId: "",
      itemName: "",
      quantity: "",
      unit: "",
    },
  ]);

  const [reason, setReason] = useState("");

  // ======================================
  // GENERAL STORE REQUEST FORM
  // ======================================
  const [generalHostel, setGeneralHostel] = useState("");

  const [generalItem, setGeneralItem] = useState("");
  const [generalCategory, setGeneralCategory] = useState("");
  const [generalItemId, setGeneralItemId] = useState("");

  const [generalQuantity, setGeneralQuantity] = useState("");

  // ======================================
  // UNITS
  // ======================================

  // ======================================
  // TOKEN
  // ======================================
  const getHeaders = () => {
    const token = localStorage.getItem("token");

    return {
      Authorization: `Bearer ${token}`,
    };
  };

  // ======================================
  // FETCH COMPLAINT MATERIAL REQUESTS
  // ======================================
  // Load both request lists together; silent mode never resets the page.
  const fetchAllData = useCallback(async (mode = "silent") => {
    const sequence = ++fetchSequenceRef.current;

    if (mode === "initial") setLoading(true);

    const headers = {
      Authorization: `Bearer ${localStorage.getItem("token")}`,
    };

    const [materialResult, generalResult] = await Promise.allSettled([
      axios.get(MATERIAL_API, { headers }),

      axios.get(`${GENERAL_REQUEST_API}/all`, { headers }),
    ]);

    if (sequence !== fetchSequenceRef.current) return;

    setLoadError(materialResult.status !== "fulfilled");
    if (materialResult.status === "fulfilled") {
      setRequests(materialResult.value?.data?.requests || []);
    } else {
      console.error("MATERIAL REQUEST ERROR:", materialResult.reason);

      if (mode === "initial") setRequests([]);
    }

    if (generalResult.status === "fulfilled") {
      setGeneralRequests(generalResult.value?.data?.requests || []);
    } else {
      console.error("GENERAL REQUEST ERROR:", generalResult.reason);

      if (mode === "initial") setGeneralRequests([]);
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    fetchAllData("initial");

    return () => {
      fetchSequenceRef.current += 1;
    };
  }, [fetchAllData]);

  useEffect(() => {
    if (lastRefreshKeyRef.current === refreshKey) return;

    lastRefreshKeyRef.current = refreshKey;

    if (document.visibilityState !== "visible" || submittingRef.current) return;

    fetchAllData("silent");
    void loadCatalog(true);
  }, [refreshKey, fetchAllData, loadCatalog]);

  const reviewRequest = async (request, approve) => {
    if (reviewLock.current || !needsReview(request)) return;
    let remarks = "";
    if (approve) {
      if (
        !window.confirm(
          "Approve all requested quantities for " +
            request.requestId +
            " and send to Store?",
        )
      )
        return;
    } else {
      const input = window.prompt(
        "Enter a rejection reason (5–1000 characters)",
      );
      if (input === null) return;
      remarks = input.trim();
      if (remarks.length < 5 || remarks.length > 1000) {
        toast.error("Rejection reason must contain 5–1000 characters.");
        return;
      }
    }

    reviewLock.current = true;
    setReviewing(request._id);
    try {
      const action = approve ? "manager-approve" : "manager-reject";
      const { data } = await axios.put(
        MATERIAL_API + "/" + request._id + "/" + action,
        { remarks },
        { headers: getHeaders() },
      );
      if (!data?.success) throw new Error(data?.message || "Decision failed");
      fetchSequenceRef.current++;
      setRequests((prev) =>
        prev.map((r) =>
          r._id !== request._id
            ? r
            : {
                ...r,
                managerApprovalStatus: approve ? "APPROVED" : "REJECTED",
                status: approve ? r.status : "REJECTED",
                managerRemarks: remarks,
                ...data.request,
              },
        ),
      );
      toast.success(
        approve ? "Approved and sent to Store" : "Request rejected",
      );
    } catch (err) {
      toast.error(
        err.response?.data?.message || err.message || "Unable to save decision",
      );
    } finally {
      await fetchAllData("silent");
      reviewLock.current = false;
      setReviewing("");
    }
  };

  const fetchMaterialRequests = async () => fetchAllData("silent");

  const fetchGeneralRequests = async () => fetchAllData("silent");

  // ======================================
  // EXISTING REQUEST FOR COMPLAINT
  // ======================================
  const existingRequest = useMemo(() => {
    if (!selectedComplaintId) {
      return null;
    }

    return (
      requests.find((request) => {
        if (request.managerApprovalStatus === "REJECTED") return false;
        const complaintId =
          typeof request?.complaint === "object"
            ? request?.complaint?._id
            : request?.complaint;

        return complaintId?.toString() === selectedComplaintId.toString();
      }) || null
    );
  }, [requests, selectedComplaintId]);

  // ======================================
  // ADD MATERIAL
  // ======================================
  const addMaterial = () => {
    setMaterials((prev) => [
      ...prev,

      {
        category: "",
        itemId: "",
        itemName: "",
        quantity: "",
        unit: "",
      },
    ]);
  };

  // ======================================
  // REMOVE MATERIAL
  // ======================================
  const removeMaterial = (index) => {
    if (materials.length === 1) {
      return toast.error("At least one material is required");
    }

    setMaterials((prev) =>
      prev.filter((_, currentIndex) => currentIndex !== index),
    );
  };

  // ======================================
  // UPDATE MATERIAL
  // ======================================
  const updateMaterial = (index, field, value) => {
    setMaterials((prev) =>
      prev.map((material, currentIndex) => {
        if (currentIndex !== index) return material;

        if (field === "category") {
          return {
            ...material,
            category: value,
            itemId: "",
            itemName: "",
            unit: "",
          };
        }

        if (field === "itemId") {
          const found = catalog.items.find(
            (item) =>
              item._id === value && item.categoryName === material.category,
          );
          return {
            ...material,
            itemId: found?._id || "",
            itemName: found?.itemName || "",
            unit: found?.unit || "",
          };
        }

        return { ...material, [field]: value };
      }),
    );
  };

  // ======================================
  // CREATE COMPLAINT MATERIAL REQUEST
  // ======================================
  const handleComplaintRequest = async (e) => {
    e.preventDefault();

    if (!selectedComplaintId) {
      return toast.error("Please open this page from Assigned Jobs");
    }

    if (existingRequest) {
      return toast.error("Material request already exists for this complaint");
    }

    if (!reason.trim()) {
      return toast.error("Please enter reason");
    }

    const invalidMaterial = materials.some((material) => {
      const selected = catalog.items.find(
        (item) =>
          item._id === material.itemId &&
          item.categoryName === material.category,
      );
      return (
        !selected ||
        !Number.isFinite(Number(material.quantity)) ||
        Number(material.quantity) <= 0
      );
    });

    if (invalidMaterial) {
      return toast.error("Please fill all material details");
    }

    try {
      submittingRef.current = true;

      setSubmitting(true);

      const payload = {
        complaintId: selectedComplaintId,

        materials: materials.map((material) => ({
          itemName: material.itemName.trim(),

          quantity: Number(material.quantity),

          unit: material.unit,
        })),

        reason: reason.trim(),
      };

      console.log("COMPLAINT MATERIAL PAYLOAD:", payload);

      const response = await axios.post(
        `${MATERIAL_API}/create`,

        payload,

        {
          headers: getHeaders(),
        },
      );

      toast.success(
        response?.data?.message || "Material request sent to store",
      );

      setMaterials([
        { category: "", itemId: "", itemName: "", quantity: "", unit: "" },
      ]);

      setReason("");

      await fetchMaterialRequests();
    } catch (error) {
      console.log(error);

      toast.error(
        error?.response?.data?.message || "Failed to create material request",
      );
    } finally {
      submittingRef.current = false;

      setSubmitting(false);
    }
  };

  // ======================================
  // CREATE GENERAL STORE REQUEST
  // ======================================
  const handleGeneralRequest = async (e) => {
    e.preventDefault();

    if (
      !generalHostel.trim() ||
      !generalCategory.trim() ||
      !generalItemId ||
      !catalog.items.some(
        (item) =>
          item._id === generalItemId && item.categoryName === generalCategory,
      ) ||
      !generalQuantity ||
      Number(generalQuantity) <= 0
    ) {
      return toast.error("Please fill all general request fields");
    }

    try {
      submittingRef.current = true;

      setSubmitting(true);

      const payload = {
        hostel: generalHostel.trim(),

        item: generalItem.trim(),

        quantity: Number(generalQuantity),
      };

      console.log("GENERAL REQUEST PAYLOAD:", payload);

      const response = await axios.post(
        `${GENERAL_REQUEST_API}/add`,

        payload,

        {
          headers: getHeaders(),
        },
      );

      toast.success(response?.data?.message || "General store request created");

      setGeneralHostel("");

      setGeneralItem("");
      setGeneralCategory("");
      setGeneralItemId("");

      setGeneralQuantity("");

      await fetchGeneralRequests();
    } catch (error) {
      console.log("GENERAL REQUEST ERROR:", error);

      toast.error(
        error?.response?.data?.message || "Failed to create general request",
      );
    } finally {
      submittingRef.current = false;

      setSubmitting(false);
    }
  };

  // ======================================
  // STATUS COLOR
  // ======================================
  const getStatusColor = (status) => {
    switch (status) {
      case "PENDING":
        return "bg-yellow-100 text-yellow-700";

      case "Pending":
        return "bg-yellow-100 text-yellow-700";

      case "APPROVED_BY_STORE":
        return "bg-green-100 text-green-700";

      case "APPROVED":
        return "bg-green-100 text-green-700";

      case "Approved":
        return "bg-green-100 text-green-700";

      case "PARTIALLY_APPROVED":
        return "bg-purple-100 text-purple-700";

      case "PARTIALLY_ISSUED":
        return "bg-orange-100 text-orange-700";

      case "ISSUED":
        return "bg-blue-100 text-blue-700";

      case "REJECTED":
        return "bg-red-100 text-red-700";

      case "Rejected":
        return "bg-red-100 text-red-700";

      case "OUT_OF_STOCK":
        return "bg-orange-100 text-orange-700";

      default:
        return "bg-gray-100 text-gray-700";
    }
  };

  // ======================================
  // ITEM STATUS
  // ======================================
  const getItemStatusColor = (status) => {
    switch (status) {
      case "APPROVED":
        return "bg-green-100 text-green-700";

      case "ISSUED":
        return "bg-blue-100 text-blue-700";

      case "REJECTED":
        return "bg-red-100 text-red-700";

      case "OUT_OF_STOCK":
        return "bg-orange-100 text-orange-700";

      default:
        return "bg-yellow-100 text-yellow-700";
    }
  };

  // ======================================
  // DATE
  // ======================================
  const formatDate = (date) => {
    if (!date) return "--";

    return new Date(date).toLocaleString();
  };

  // ======================================
  // LOADING
  // ======================================
  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 size={55} className="animate-spin text-[#001B54]" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div
        className="



          bg-gradient-to-r



          from-[#001B54]



          via-[#002B7F]



          to-[#7A0019]



          text-white



          rounded-3xl



          shadow-2xl



          p-6



          md:p-8



        "
      >
        <div
          className="



            flex



            flex-col



            lg:flex-row



            lg:items-center



            lg:justify-between



            gap-5



          "
        >
          <div className="flex items-center gap-5">
            <Package size={50} />

            <div>
              <h1 className="text-3xl md:text-5xl font-extrabold">
                Material Requests
              </h1>

              <p className="mt-2 text-blue-100">
                Complaint materials and general store requirements.
              </p>
            </div>
          </div>

          <div className="flex gap-3">
            <button
              onClick={() => navigate(-1)}
              className="



                bg-white/20



                px-5



                py-3



                rounded-2xl



                font-bold



                flex



                items-center



                gap-2



              "
            >
              <ArrowLeft size={18} />
              Back
            </button>

            <button
              onClick={() => fetchAllData("silent")}
              className="



                bg-white



                text-[#001B54]



                px-5



                py-3



                rounded-2xl



                font-bold



                flex



                items-center



                gap-2



              "
            >
              <RefreshCw size={18} />
              Refresh
            </button>
          </div>
        </div>
      </div>

      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-[#001B54]">
            Technician material approvals
          </h2>
          <span className="rounded-full bg-amber-100 px-3 py-1 text-sm font-bold text-amber-900">
            {pendingReviews.length} pending
          </span>
        </div>
        {loadError && (
          <p role="alert" className="mt-3 text-red-700">
            Unable to refresh requests. Use Refresh to try again.
          </p>
        )}
        {!loadError && !pendingReviews.length && (
          <p className="mt-2 text-sm text-slate-500">
            No technician requests awaiting approval.
          </p>
        )}
        {pendingReviews.map((r) => (
          <article
            key={r._id}
            className="mt-4 rounded-2xl border border-slate-200 p-4"
          >
            <p className="text-sm font-semibold text-slate-600">
              {r.requestId} · {formatDate(r.createdAt)}
            </p>
            <h3 className="mt-1 font-bold text-[#001B54]">
              {r.complaint?.complaintId || "Complaint"} ·{" "}
              {r.complaint?.title ||
                r.complaint?.category ||
                "Material request"}
            </h3>
            <p className="mt-2 text-sm">
              Requested by{" "}
              {r.requestedBy?.name || r.assignedWorker?.name || "Technician"}
            </p>
            <p className="my-3 break-words rounded-lg bg-blue-50 p-3">
              {r.reason}
            </p>
            <ul className="divide-y">
              {r.materials?.map((m) => (
                <li key={m._id} className="flex justify-between gap-4 py-2">
                  <span>{m.itemName}</span>
                  <strong>
                    {m.quantity} {m.unit}
                  </strong>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex flex-wrap gap-3">
              <button
                type="button"
                disabled={!!reviewing || loadError}
                onClick={() => reviewRequest(r, true)}
                className="rounded-xl bg-emerald-700 px-4 py-3 font-semibold text-white disabled:opacity-50"
              >
                Approve &amp; Send to Store
              </button>
              <button
                type="button"
                disabled={!!reviewing || loadError}
                onClick={() => reviewRequest(r, false)}
                className="rounded-xl border border-red-200 px-4 py-3 font-semibold text-red-700 disabled:opacity-50"
              >
                Reject
              </button>
              {reviewing === r._id && (
                <span role="status" className="self-center">
                  Saving…
                </span>
              )}
            </div>
          </article>
        ))}
      </section>

      <div
        className="



          bg-white



          rounded-3xl



          shadow-xl



          p-3



          grid



          grid-cols-1



          sm:grid-cols-2



          gap-3



        "
      >
        <button
          onClick={() => setActiveTab("COMPLAINT")}
          className={`



            px-5



            py-4



            rounded-2xl



            font-bold



            flex



            items-center



            justify-center



            gap-2



            transition



            ${
              activeTab === "COMPLAINT"
                ? `



                  bg-gradient-to-r



                  from-[#001B54]



                  to-[#7A0019]



                  text-white



                `
                : `



                  bg-gray-100



                  text-gray-600



                `
            }



          `}
        >
          <ClipboardList size={20} />
          Complaint Material Request
        </button>

        <button
          onClick={() => setActiveTab("GENERAL")}
          className={`



            px-5



            py-4



            rounded-2xl



            font-bold



            flex



            items-center



            justify-center



            gap-2



            transition



            ${
              activeTab === "GENERAL"
                ? `



                  bg-gradient-to-r



                  from-[#001B54]



                  to-[#7A0019]



                  text-white



                `
                : `



                  bg-gray-100



                  text-gray-600



                `
            }



          `}
        >
          <Building2 size={20} />
          General Store Request
        </button>
      </div>

      {catalogError && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-800">
          Store inventory catalog could not be loaded: {catalogError}
          <button
            type="button"
            onClick={() => void loadCatalog()}
            className="ml-3 underline"
          >
            Retry
          </button>
        </div>
      )}

      {activeTab === "COMPLAINT" && (
        <>
          {selectedComplaint ? (
            <div
              className="



                bg-white



                rounded-3xl



                shadow-xl



                border



                border-gray-100



                overflow-hidden



              "
            >
              <div className="bg-blue-50 px-6 py-5 border-b">
                <div className="flex items-center gap-3">
                  <ClipboardList size={25} className="text-[#001B54]" />

                  <div>
                    <p className="text-xs text-gray-500">Selected Complaint</p>

                    <h2 className="text-2xl font-extrabold text-[#001B54]">
                      {selectedComplaint.complaintId}
                    </h2>
                  </div>
                </div>
              </div>

              <div
                className="



                  grid



                  grid-cols-1



                  md:grid-cols-2



                  xl:grid-cols-4



                  gap-5



                  p-6



                "
              >
                <div className="bg-gray-50 rounded-2xl p-4">
                  <p className="text-xs text-gray-500">Complaint</p>

                  <p className="font-bold mt-1">
                    {selectedComplaint.title || "--"}
                  </p>
                </div>

                <div className="bg-blue-50 rounded-2xl p-4">
                  <div className="flex gap-2">
                    <MapPin size={18} className="text-blue-700" />

                    <div>
                      <p className="text-xs text-gray-500">Location</p>

                      <p className="font-bold text-blue-700">
                        {selectedComplaint.hostel ||
                          selectedComplaint.block ||
                          "--"}
                      </p>

                      <p className="text-xs text-gray-500 mt-1">
                        Floor: {selectedComplaint.floor || "-"} | Room:{" "}
                        {selectedComplaint.roomNumber || "-"}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="bg-purple-50 rounded-2xl p-4">
                  <div className="flex gap-2">
                    <Wrench size={18} className="text-purple-700" />

                    <div>
                      <p className="text-xs text-gray-500">Category</p>

                      <p className="font-bold text-purple-700">
                        {selectedComplaint.category}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="bg-green-50 rounded-2xl p-4">
                  <div className="flex gap-2">
                    <UserCheck size={18} className="text-green-700" />

                    <div>
                      <p className="text-xs text-gray-500">Worker</p>

                      <p className="font-bold text-green-700">
                        {selectedComplaint?.assignedTo?.name || "--"}
                      </p>

                      <p className="text-xs text-gray-500">
                        {selectedComplaint?.assignedTo?.department || ""}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div
              className="



                bg-yellow-50



                border



                border-yellow-200



                rounded-3xl



                p-6



                flex



                gap-4



              "
            >
              <AlertTriangle size={25} className="text-yellow-700" />

              <div>
                <h2 className="font-bold text-yellow-800">
                  No Complaint Selected
                </h2>

                <p className="text-yellow-700 mt-1">
                  Assigned Jobs page par Material YES click karke yahan aao.
                </p>
              </div>
            </div>
          )}

          {selectedComplaint && existingRequest && (
            <div className="bg-white rounded-3xl shadow-xl overflow-hidden">
              <div
                className="



                    bg-gradient-to-r



                    from-[#001B54]



                    to-[#7A0019]



                    text-white



                    p-6



                  "
              >
                <div className="flex justify-between gap-4">
                  <div>
                    <p className="text-blue-100 text-sm">Existing Request</p>

                    <h2 className="text-2xl font-bold">
                      {existingRequest.requestId}
                    </h2>
                  </div>

                  <span
                    className={`



                        bg-white



                        h-fit



                        px-4



                        py-2



                        rounded-full



                        text-sm



                        font-bold



                        ${getStatusColor(existingRequest.status)}



                      `}
                  >
                    {requestLabel(existingRequest)}
                  </span>
                </div>
              </div>

              <div className="p-6 space-y-3">
                {existingRequest.materials?.map((material, index) => (
                  <div
                    key={material._id || index}
                    className="



                          bg-gray-50



                          rounded-2xl



                          p-4



                          flex



                          flex-col



                          sm:flex-row



                          sm:items-center



                          sm:justify-between



                          gap-3



                        "
                  >
                    <div>
                      <p className="font-bold">{material.itemName}</p>

                      <p className="text-sm text-gray-500">
                        Requested: {material.quantity} {material.unit}
                      </p>
                    </div>

                    <span
                      className={`



                            px-3



                            py-1.5



                            rounded-full



                            text-xs



                            font-bold



                            ${getItemStatusColor(existingRequest.managerApprovalStatus === "REJECTED" ? "REJECTED" : material.status)}



                          `}
                    >
                      {existingRequest.managerApprovalStatus === "REJECTED"
                        ? "REJECTED"
                        : material.status}
                    </span>
                  </div>
                ))}

                <div className="bg-blue-50 rounded-2xl p-4 mt-4">
                  <p className="text-xs text-gray-500">Reason</p>

                  <p className="font-semibold mt-1">{existingRequest.reason}</p>
                </div>
              </div>
            </div>
          )}

          {selectedComplaint && !existingRequest && (
            <form
              onSubmit={handleComplaintRequest}
              className="



                  bg-white



                  rounded-3xl



                  shadow-2xl



                  p-6



                  md:p-8



                  space-y-6



                "
            >
              <div className="flex items-center gap-3">
                <PlusCircle size={32} className="text-[#001B54]" />

                <div>
                  <h2 className="text-2xl font-bold text-[#001B54]">
                    Required Materials
                  </h2>

                  <p className="text-gray-500 text-sm">
                    Select Store Category, then its inventory material name.
                  </p>
                </div>
              </div>

              {materials.map((material, index) => (
                <div
                  key={index}
                  className="



                        bg-gray-50



                        border



                        rounded-2xl



                        p-5



                      "
                >
                  <div className="flex justify-between mb-4">
                    <h3 className="font-bold text-[#001B54]">
                      Material {index + 1}
                    </h3>

                    {materials.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeMaterial(index)}
                        className="



                              bg-red-100



                              text-red-700



                              p-2



                              rounded-xl



                            "
                      >
                        <Trash2 size={18} />
                      </button>
                    )}
                  </div>

                  <div
                    className="



                          grid



                          grid-cols-1



                          md:grid-cols-12



                          gap-4



                        "
                  >
                    <div className="md:col-span-4">
                      <label className="font-semibold">Store Category</label>
                      <select
                        className="mt-2 w-full rounded-2xl border bg-white px-4 py-4"
                        value={material.category}
                        disabled={catalogLoading || !!catalogError}
                        onChange={(e) =>
                          updateMaterial(index, "category", e.target.value)
                        }
                      >
                        <option value="">Select Category</option>
                        {catalog.categories.map((name) => (
                          <option key={name} value={name}>
                            {name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="md:col-span-4">
                      <label className="font-semibold">Material Name</label>
                      <select
                        className="mt-2 w-full rounded-2xl border bg-white px-4 py-4"
                        value={material.itemId}
                        disabled={!material.category || catalogLoading}
                        onChange={(e) =>
                          updateMaterial(index, "itemId", e.target.value)
                        }
                      >
                        <option value="">Select Material</option>
                        {itemsForCategory(material.category).map((item) => (
                          <option key={item._id} value={item._id}>
                            {item.itemName} ({item.itemCode || "No code"}) ·
                            Stock {item.currentStock}
                          </option>
                        ))}
                      </select>
                      {material.category &&
                        itemsForCategory(material.category).length === 0 && (
                          <p className="mt-1 text-xs text-amber-700">
                            No assigned inventory materials in this category.
                          </p>
                        )}
                    </div>

                    <div className="md:col-span-2">
                      <label className="font-semibold">Quantity</label>

                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={material.quantity}
                        onChange={(e) =>
                          updateMaterial(index, "quantity", e.target.value)
                        }
                        placeholder="10"
                        className="



                              w-full



                              mt-2



                              border



                              rounded-2xl



                              px-4



                              py-4



                            "
                      />
                    </div>

                    <div className="md:col-span-3">
                      <label className="font-semibold">Unit</label>

                      <input
                        value={material.unit}
                        readOnly
                        placeholder="Auto from inventory"
                        className="mt-2 w-full rounded-2xl border bg-slate-100 px-4 py-4 text-slate-700"
                      />
                    </div>
                  </div>
                </div>
              ))}

              <button
                type="button"
                onClick={addMaterial}
                className="



                    w-full



                    border-2



                    border-dashed



                    border-[#001B54]



                    text-[#001B54]



                    py-4



                    rounded-2xl



                    font-bold



                  "
              >
                + Add More Material
              </button>

              <div>
                <label className="font-semibold">Reason</label>

                <textarea
                  rows="4"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Why are these materials required?"
                  className="



                      w-full



                      mt-2



                      border



                      rounded-2xl



                      px-4



                      py-4



                      resize-none



                    "
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="



                    w-full



                    bg-gradient-to-r



                    from-[#001B54]



                    to-[#7A0019]



                    text-white



                    py-4



                    rounded-2xl



                    font-bold



                    flex



                    items-center



                    justify-center



                    gap-2



                    disabled:opacity-50



                  "
              >
                {submitting ? (
                  <>
                    <Loader2 size={20} className="animate-spin" />
                    Sending...
                  </>
                ) : (
                  <>
                    <Send size={20} />
                    Send To Store
                  </>
                )}
              </button>
            </form>
          )}
        </>
      )}

      {activeTab === "GENERAL" && (
        <>
          <form
            onSubmit={handleGeneralRequest}
            className="



              bg-white



              rounded-3xl



              shadow-2xl



              p-6



              md:p-8



              space-y-6



            "
          >
            <div className="flex gap-3 items-center">
              <Building2 size={32} className="text-[#001B54]" />

              <div>
                <h2 className="text-2xl font-bold text-[#001B54]">
                  General Store Request
                </h2>

                <p className="text-gray-500 text-sm">
                  Complaint ke bina normal departmental requirement.
                </p>
              </div>
            </div>

            <div
              className="



                grid



                grid-cols-1



                md:grid-cols-4



                gap-5



              "
            >
              <div>
                <label className="font-semibold">Hostel / Location</label>

                <input
                  type="text"
                  value={generalHostel}
                  onChange={(e) => setGeneralHostel(e.target.value)}
                  placeholder="Example: H1"
                  className="



                    w-full



                    mt-2



                    border



                    rounded-2xl



                    px-4



                    py-4



                  "
                />
              </div>

              <div>
                <label className="font-semibold">Store Category</label>
                <select
                  className="mt-2 w-full rounded-2xl border bg-white px-4 py-4"
                  value={generalCategory}
                  onChange={(e) => {
                    setGeneralCategory(e.target.value);
                    setGeneralItemId("");
                    setGeneralItem("");
                  }}
                  disabled={catalogLoading || !!catalogError}
                >
                  <option value="">Select Category</option>
                  {catalog.categories.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-semibold">Material Name</label>
                <select
                  className="mt-2 w-full rounded-2xl border bg-white px-4 py-4"
                  value={generalItemId}
                  disabled={!generalCategory}
                  onChange={(e) => {
                    const matched = catalog.items.find(
                      (item) =>
                        item._id === e.target.value &&
                        item.categoryName === generalCategory,
                    );
                    setGeneralItemId(matched?._id || "");
                    setGeneralItem(matched?.itemName || "");
                  }}
                >
                  <option value="">Select Material</option>
                  {itemsForCategory(generalCategory).map((item) => (
                    <option key={item._id} value={item._id}>
                      {item.itemName} ({item.itemCode || "No code"}) · Stock{" "}
                      {item.currentStock}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-semibold">Quantity</label>

                <input
                  type="number"
                  min="1"
                  value={generalQuantity}
                  onChange={(e) => setGeneralQuantity(e.target.value)}
                  placeholder="20"
                  className="



                    w-full



                    mt-2



                    border



                    rounded-2xl



                    px-4



                    py-4



                  "
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="



                w-full



                bg-gradient-to-r



                from-[#001B54]



                to-[#7A0019]



                text-white



                py-4



                rounded-2xl



                font-bold



                flex



                justify-center



                items-center



                gap-2



                disabled:opacity-50



              "
            >
              {submitting ? (
                <>
                  <Loader2 size={20} className="animate-spin" />
                  Sending...
                </>
              ) : (
                <>
                  <Send size={20} />
                  Send General Request
                </>
              )}
            </button>
          </form>

          <div
            className="



              bg-white



              rounded-3xl



              shadow-xl



              p-6



            "
          >
            <div className="flex justify-between items-center mb-6">
              <div>
                <h2 className="text-2xl font-bold text-[#001B54]">
                  General Request History
                </h2>

                <p className="text-sm text-gray-500">Normal store requests.</p>
              </div>

              <span
                className="



                  bg-blue-100



                  text-blue-700



                  px-4



                  py-2



                  rounded-full



                  font-bold



                "
              >
                {generalRequests.length}
              </span>
            </div>

            {generalRequests.length === 0 ? (
              <div className="py-10 text-center">
                <Package size={50} className="mx-auto text-gray-300" />

                <p className="text-gray-500 mt-4">No general requests.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {generalRequests.map((request) => (
                  <div
                    key={request._id}
                    className="



                        border



                        rounded-2xl



                        p-5



                        grid



                        grid-cols-1



                        md:grid-cols-5



                        gap-4



                        items-center



                      "
                  >
                    <div>
                      <p className="text-xs text-gray-500">Hostel</p>

                      <p className="font-bold">{request.hostel}</p>
                    </div>

                    <div>
                      <p className="text-xs text-gray-500">Item</p>

                      <p className="font-bold">{request.item}</p>
                    </div>

                    <div>
                      <p className="text-xs text-gray-500">Quantity</p>

                      <p className="font-bold">{request.quantity}</p>
                    </div>

                    <div>
                      <p className="text-xs text-gray-500">Requested By</p>

                      <p className="font-semibold">{request.requestedBy}</p>
                    </div>

                    <div>
                      <span
                        className={`



                            inline-block



                            px-3



                            py-1.5



                            rounded-full



                            text-xs



                            font-bold



                            ${getStatusColor(request.status)}



                          `}
                      >
                        {requestLabel(request)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {activeTab === "COMPLAINT" && (
        <div
          className="



            bg-white



            rounded-3xl



            shadow-xl



            p-6



          "
        >
          <div className="flex justify-between items-center mb-6">
            <div>
              <h2 className="text-2xl font-bold text-[#001B54]">
                Material Request History
              </h2>

              <p className="text-sm text-gray-500">
                Complaint linked requests sent to Store Manager.
              </p>
            </div>

            <span
              className="



                bg-blue-100



                text-blue-700



                px-4



                py-2



                rounded-full



                font-bold



              "
            >
              {requests.length}
            </span>
          </div>

          {requests.length === 0 ? (
            <div className="py-10 text-center">
              <Package size={50} className="mx-auto text-gray-300" />

              <p className="text-gray-500 mt-4">No material requests.</p>
            </div>
          ) : (
            <div className="space-y-5">
              {requests.map((request) => (
                <div
                  key={request._id}
                  className="



                    border



                    rounded-2xl



                    overflow-hidden



                  "
                >
                  <div
                    className="



                      bg-gray-50



                      p-5



                      flex



                      flex-col



                      md:flex-row



                      md:items-center



                      md:justify-between



                      gap-4



                    "
                  >
                    <div>
                      <h3 className="font-bold text-xl text-[#001B54]">
                        {request.requestId}
                      </h3>

                      <p className="text-sm text-gray-500">
                        Complaint: {request?.complaint?.complaintId || "--"}
                      </p>
                    </div>

                    <span
                      className={`



                        h-fit



                        px-4



                        py-2



                        rounded-full



                        text-sm



                        font-bold



                        ${getStatusColor(request.status)}



                      `}
                    >
                      {requestLabel(request)}
                    </span>
                  </div>

                  <div className="p-5">
                    <div
                      className="



                        grid



                        grid-cols-1



                        md:grid-cols-2



                        gap-3



                      "
                    >
                      {request.materials?.map((material, index) => (
                        <div
                          key={material._id || index}
                          className="



                              bg-blue-50



                              rounded-xl



                              p-4



                            "
                        >
                          <div className="flex justify-between gap-4">
                            <div>
                              <p className="font-bold text-[#001B54]">
                                {material.itemName}
                              </p>

                              <p className="text-sm text-gray-500">
                                {material.quantity} {material.unit}
                              </p>
                            </div>

                            <span
                              className={`



                                  h-fit



                                  px-3



                                  py-1



                                  rounded-full



                                  text-xs



                                  font-bold



                                  ${getItemStatusColor(request.managerApprovalStatus === "REJECTED" ? "REJECTED" : material.status)}



                                `}
                            >
                              {request.managerApprovalStatus === "REJECTED"
                                ? "REJECTED"
                                : material.status}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="mt-4 text-sm text-gray-500">
                      {request.managerApprovalStatus === "REJECTED" && (
                        <p className="mb-2 text-red-700">
                          {request.managerRemarks}
                        </p>
                      )}
                      Created: {formatDate(request.createdAt)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default MaterialRequest;
