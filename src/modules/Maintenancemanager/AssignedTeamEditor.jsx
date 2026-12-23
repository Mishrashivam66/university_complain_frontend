import { useMemo, useState } from "react";
import toast from "react-hot-toast";

import {
  CheckCircle2,
  Loader2,
  Search,
  Users,
  X,
  UserPlus,
  UserMinus,
  ShieldCheck,
  RefreshCw,
} from "lucide-react";

import api from "../../services/api";

// ======================================================
// AMI MAINT. — ASSIGNED TEAM EDITOR
// ======================================================

const EDITABLE_STATUSES = [
  "ASSIGNED",
  "IN_PROGRESS",
  "WAITING_MATERIAL",
  "REOPENED",
];

const upper = (value) =>
  String(value ?? "")
    .trim()
    .toUpperCase();

const idOf = (value) => String(value?._id || value || "");

const INPUT =
  "w-full rounded-xl border border-slate-200 bg-white " +
  "px-3 py-3 text-sm text-[#102B52] outline-none " +
  "focus:border-amber-400 focus:ring-2 focus:ring-amber-100 " +
  "disabled:cursor-not-allowed disabled:opacity-50";

// ======================================================
// GET UNIQUE ASSIGNED TECHNICIANS
// ======================================================

function teamOf(complaint) {
  const lead = complaint?.assignedTo;

  const members = Array.isArray(complaint?.assignedTechnicians)
    ? complaint.assignedTechnicians
    : [];

  const seen = new Set();

  return [lead, ...members].filter(Boolean).filter((member) => {
    const id = idOf(member);

    if (!id || seen.has(id)) {
      return false;
    }

    seen.add(id);

    return true;
  });
}

// ======================================================
// VALIDATE TECHNICIAN FOR NEW ASSIGNMENT
// ======================================================

function canAddTechnician(worker) {
  if (!worker) return false;

  if (upper(worker.role) !== "TECHNICIAN") {
    return false;
  }

  if (
    worker.isActive === false ||
    worker.isDeleted === true ||
    worker.canScheduleAssignment === false
  ) {
    return false;
  }

  if (
    ["OFFLINE", "ON_LEAVE", "INACTIVE", "DELETED"].includes(
      upper(worker.status),
    )
  ) {
    return false;
  }

  return Boolean(upper(worker.department || worker.category));
}

// ======================================================
// MAIN COMPONENT
// ======================================================

export default function AssignedTeamEditor({
  complaint,
  workers = [],
  onSaved,
}) {
  const existingTeam = useMemo(() => teamOf(complaint), [complaint]);

  const existingIds = useMemo(() => existingTeam.map(idOf), [existingTeam]);

  const existingLeadId = idOf(complaint?.assignedTo);

  // ====================================================
  // STATES
  // ====================================================

  const [editing, setEditing] = useState(false);

  const [selectedIds, setSelectedIds] = useState([]);

  const [teamLeadId, setTeamLeadId] = useState("");

  const [search, setSearch] = useState("");
  const [department, setDepartment] = useState("");

  const [saving, setSaving] = useState(false);

  const [originalAssignment, setOriginalAssignment] = useState("");

  // ====================================================
  // ALLOW EDITING FOR ACTIVE COMPLAINTS
  // ====================================================

  const currentStatus = upper(complaint?.status);

  const editable =
    EDITABLE_STATUSES.includes(currentStatus) && existingIds.length > 0;

  const assignmentSnapshot = JSON.stringify({
    lead: existingLeadId,
    members: [...existingIds].sort(),
  });

  const assignmentChanged =
    editing && originalAssignment !== assignmentSnapshot;

  // ====================================================
  // GET TECHNICIAN DETAILS
  // ====================================================

  function getTechnician(id) {
    return (
      workers.find((worker) => idOf(worker) === id) ||
      existingTeam.find((member) => idOf(member) === id)
    );
  }

  function technicianName(id) {
    const worker = getTechnician(id);

    return worker?.name || `Technician (${id.slice(-6)})`;
  }

  // ====================================================
  // CHECK TEAM LEAD ELIGIBILITY
  // ====================================================

  function canBeLead(id) {
    if (!id) return false;

    // Existing lead can remain unchanged.

    if (id === existingLeadId && existingIds.includes(id)) {
      return true;
    }

    const worker = getTechnician(id);

    // New members must satisfy normal assignment rules.

    if (!existingIds.includes(id)) {
      return canAddTechnician(worker);
    }

    // Existing members may become lead if available.
    // Capacity is not checked again for existing members.

    return Boolean(
      worker &&
      upper(worker.role) === "TECHNICIAN" &&
      worker.isActive !== false &&
      worker.isDeleted !== true &&
      !["OFFLINE", "ON_LEAVE", "INACTIVE", "DELETED"].includes(
        upper(worker.status),
      ) &&
      Boolean(upper(worker.department || worker.category)),
    );
  }

  // ====================================================
  // OPEN EDIT MODE
  // ====================================================

  function beginEditing() {
    if (!editable) {
      toast.error("Assignment cannot be changed for this complaint status");

      return;
    }

    setSelectedIds([...existingIds]);

    setTeamLeadId(existingLeadId || existingIds[0] || "");

    setOriginalAssignment(assignmentSnapshot);

    setSearch("");
    setDepartment("");

    setEditing(true);
  }

  // ====================================================
  // CANCEL EDITING
  // ====================================================

  function cancelEditing() {
    if (saving) return;

    setEditing(false);

    setSelectedIds([]);

    setTeamLeadId("");

    setSearch("");
    setDepartment("");

    setOriginalAssignment("");
  }

  // ====================================================
  // RESET FORM TO CURRENT ASSIGNMENT
  // ====================================================

  function resetSelection() {
    if (saving) return;

    setSelectedIds([...existingIds]);

    setTeamLeadId(existingLeadId || existingIds[0] || "");

    setOriginalAssignment(assignmentSnapshot);

    setSearch("");
    setDepartment("");
  }

  // ====================================================
  // TECHNICIAN CANDIDATES
  // ====================================================

  const departments = [
    ...new Set(
      [...workers, ...existingTeam]
        .map((worker) => upper(worker?.department || worker?.category))
        .filter(Boolean),
    ),
  ].sort();

  const candidates = useMemo(() => {
    const map = new Map();

    // Available Technicians from all departments.

    workers.forEach((worker) => {
      const id = idOf(worker);

      if (!id) return;

      if (canAddTechnician(worker) || selectedIds.includes(id)) {
        map.set(id, worker);
      }
    });

    // Existing members remain visible even if unavailable.
    // Manager must be able to remove them.

    existingTeam.forEach((member) => {
      const id = idOf(member);

      if (!id) return;

      const fromWorkers = workers.find((worker) => idOf(worker) === id);

      map.set(id, fromWorkers || member);
    });

    const query = search.trim().toLowerCase();

    return [...map.values()]
      .filter((worker) => {
        if (
          department &&
          upper(worker?.department || worker?.category) !== department
        )
          return false;
        if (!query) return true;

        return [
          worker?.name,
          worker?.technicianId,
          worker?.employeeId,
          worker?.department,
          worker?.status,
        ]
          .join(" ")
          .toLowerCase()
          .includes(query);
      })
      .sort((a, b) => {
        const aAssigned = existingIds.includes(idOf(a));

        const bAssigned = existingIds.includes(idOf(b));

        // Existing assigned members appear first.

        if (aAssigned !== bAssigned) {
          return aAssigned ? -1 : 1;
        }

        return String(a?.name || "").localeCompare(String(b?.name || ""));
      });
  }, [workers, existingTeam, existingIds, search, department, selectedIds]);

  // ====================================================
  // ADD / REMOVE TECHNICIAN
  // ====================================================

  function toggleMember(id) {
    if (saving || !editable) return;

    const checked = selectedIds.includes(id);

    const alreadyAssigned = existingIds.includes(id);

    const worker = getTechnician(id);

    if (!checked && !alreadyAssigned && !canAddTechnician(worker)) {
      toast.error("This Technician is currently unavailable");

      return;
    }

    const next = checked
      ? selectedIds.filter((value) => value !== id)
      : [...selectedIds, id];

    setSelectedIds(next);

    // Automatically select an eligible Team Lead
    // if the current Team Lead is removed.

    if (!next.includes(teamLeadId)) {
      const nextLead = next.find(canBeLead);

      setTeamLeadId(nextLead || "");
    }
  }

  // ====================================================
  // ASSIGNMENT CHANGE SUMMARY
  // ====================================================

  const addedIds = selectedIds.filter((id) => !existingIds.includes(id));

  const removedIds = existingIds.filter((id) => !selectedIds.includes(id));

  const leadChanged = Boolean(teamLeadId) && teamLeadId !== existingLeadId;

  const hasChanges =
    addedIds.length > 0 || removedIds.length > 0 || leadChanged;

  // ====================================================
  // SAVE UPDATED TEAM
  // ====================================================

  async function saveTeam() {
    if (!complaint?._id || saving) {
      return;
    }

    if (!editable) {
      toast.error("Complaint status changed. Refresh and retry.");

      return;
    }

    if (assignmentChanged) {
      toast.error("Assignment was updated. Reset selection and retry.");

      return;
    }

    if (!selectedIds.length) {
      toast.error("At least one Technician must remain assigned");

      return;
    }

    if (!teamLeadId || !selectedIds.includes(teamLeadId)) {
      toast.error("Select a Team Lead from selected Technicians");

      return;
    }

    if (!hasChanges) {
      toast.error("No assignment changes found");

      return;
    }

    // Validate newly selected Technicians.

    for (const id of selectedIds) {
      if (existingIds.includes(id)) {
        continue;
      }

      const worker = getTechnician(id);

      if (!canAddTechnician(worker)) {
        toast.error(`${technicianName(id)} is unavailable for assignment`);

        return;
      }
    }

    // Validate selected Team Lead.

    if (!canBeLead(teamLeadId)) {
      toast.error("Selected Team Lead is currently unavailable");

      return;
    }

    // Store Team Lead first.

    const orderedIds = [
      teamLeadId,
      ...selectedIds.filter((id) => id !== teamLeadId),
    ];

    setSaving(true);

    try {
      const { data } = await api.put(
        `/maintenance/worker/team/${complaint._id}`,
        {
          workerIds: orderedIds,
          teamLeadId,
        },
      );

      if (data?.success !== true) {
        throw new Error(
          data?.message || "Unable to update Technician assignment",
        );
      }

      toast.success(
        data?.message || "Technician assignment updated successfully",
      );

      setEditing(false);

      setSelectedIds([]);

      setTeamLeadId("");

      setSearch("");
      setDepartment("");

      setOriginalAssignment("");

      // Refresh complaint information.

      if (typeof onSaved === "function") {
        try {
          await onSaved();
        } catch (refreshError) {
          console.error("ASSIGNMENT REFRESH ERROR:", refreshError);

          toast.error("Assignment saved. Please refresh complaints.");
        }
      }
    } catch (error) {
      console.error("UPDATE ASSIGNMENT ERROR:", error);

      toast.error(
        error?.response?.data?.message ||
          error.message ||
          "Unable to update Technician team",
      );
    } finally {
      setSaving(false);
    }
  }

  // ====================================================
  // HIDE EDITOR FOR COMPLETED / CLOSED COMPLAINTS
  // ====================================================

  if (!editable) {
    return null;
  }

  // ====================================================
  // MAIN UI
  // ====================================================

  return (
    <section className="mt-4 overflow-hidden rounded-2xl border border-amber-200 bg-amber-50/40">
      {/* HEADER */}

      <div className="border-b border-amber-100 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
              <Users size={20} />
            </div>

            <div>
              <h3 className="text-sm font-black text-[#102B52]">
                Manage Technician Team
              </h3>

              <p className="mt-1 text-[10px] text-slate-500">
                AMI MAINT. · Assignment Management
              </p>
            </div>
          </div>

          <span className="rounded-full bg-blue-100 px-3 py-1.5 text-[10px] font-bold text-blue-800">
            {currentStatus.replaceAll("_", " ")}
          </span>
        </div>

        <p className="mt-3 text-xs leading-5 text-slate-600">
          Add, remove or replace Technicians and change the Team Lead while the
          complaint is active.
        </p>
      </div>

      <div className="p-4">
        {/* CURRENT ASSIGNMENT */}

        {!editing && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-slate-100 bg-white p-3">
                <p className="text-[10px] font-bold uppercase text-slate-400">
                  Assigned Technicians
                </p>

                <p className="mt-2 text-xl font-black text-[#102B52]">
                  {existingIds.length}
                </p>
              </div>

              <div className="rounded-xl border border-slate-100 bg-white p-3">
                <p className="text-[10px] font-bold uppercase text-slate-400">
                  Team Lead
                </p>

                <p className="mt-2 break-words text-xs font-black text-[#102B52]">
                  {existingLeadId
                    ? technicianName(existingLeadId)
                    : "Not Available"}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={beginEditing}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#102B52] px-4 py-3 text-xs font-bold text-white transition hover:bg-[#204779]"
            >
              <Users size={16} />
              Edit Assignment
            </button>
          </div>
        )}

        {/* EDIT ASSIGNMENT FORM */}

        {editing && (
          <div className="space-y-4">
            {/* CONCURRENT ASSIGNMENT WARNING */}

            {assignmentChanged && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3">
                <p className="text-xs font-bold text-rose-700">
                  Assignment has changed since you opened this editor.
                </p>

                <button
                  type="button"
                  disabled={saving}
                  onClick={resetSelection}
                  className="mt-2 text-xs font-bold text-rose-800 underline"
                >
                  Load Current Assignment
                </button>
              </div>
            )}

            {/* DEPARTMENT FILTER */}
            <select
              className={INPUT}
              value={department}
              disabled={saving}
              onChange={(event) => setDepartment(event.target.value)}
            >
              <option value="">All Departments</option>
              {departments.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
            <p className="text-xs text-slate-500">
              Select Technicians across departments. Changing filters preserves
              your selection.
            </p>
            {/* SEARCH TECHNICIANS */}

            <div className="relative">
              <Search
                size={17}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />

              <input
                type="search"
                value={search}
                disabled={saving}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search Technician name or ID..."
                className={`${INPUT} pl-10`}
              />
            </div>

            {/* TECHNICIAN LIST */}

            <div className="max-h-80 space-y-2 overflow-y-auto rounded-xl border border-slate-200 bg-white p-3">
              {candidates.map((worker) => {
                const id = idOf(worker);

                const checked = selectedIds.includes(id);

                const alreadyAssigned = existingIds.includes(id);

                const available = canAddTechnician(worker);

                const disabled =
                  saving || (!checked && !alreadyAssigned && !available);

                const isLead = checked && teamLeadId === id;

                const isAdded = checked && !alreadyAssigned;

                const isRemoved = !checked && alreadyAssigned;

                return (
                  <label
                    key={id}
                    className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition ${
                      checked
                        ? "border-amber-300 bg-amber-50"
                        : isRemoved
                          ? "border-rose-200 bg-rose-50"
                          : "border-slate-100 hover:bg-slate-50"
                    } ${disabled ? "opacity-60" : ""}`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={disabled}
                      onChange={() => toggleMember(id)}
                      className="h-4 w-4 shrink-0 accent-[#102B52]"
                    />

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-extrabold text-[#102B52]">
                        {technicianName(id)}
                      </p>

                      <p className="mt-1 text-[10px] text-slate-500">
                        {worker?.technicianId ||
                          worker?.employeeId ||
                          "Technician"}

                        {worker?.department ? ` · ${worker.department}` : ""}
                      </p>

                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {alreadyAssigned && (
                          <span className="rounded-md bg-blue-100 px-2 py-1 text-[9px] font-bold text-blue-700">
                            Existing Member
                          </span>
                        )}

                        {isAdded && (
                          <span className="rounded-md bg-emerald-100 px-2 py-1 text-[9px] font-bold text-emerald-700">
                            New Member
                          </span>
                        )}

                        {isRemoved && (
                          <span className="rounded-md bg-rose-100 px-2 py-1 text-[9px] font-bold text-rose-700">
                            To Be Removed
                          </span>
                        )}

                        {worker?.status && (
                          <span
                            className={`rounded-md px-2 py-1 text-[9px] font-bold ${
                              [
                                "OFFLINE",
                                "ON_LEAVE",
                                "INACTIVE",
                                "DELETED",
                              ].includes(upper(worker.status))
                                ? "bg-rose-100 text-rose-700"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {upper(worker.status).replaceAll("_", " ")}
                          </span>
                        )}
                      </div>

                      {!available && !alreadyAssigned && (
                        <p className="mt-1 text-[10px] text-rose-600">
                          Unavailable for assignment
                        </p>
                      )}
                    </div>

                    {isLead && (
                      <span className="shrink-0 rounded-full bg-[#102B52] px-2 py-1 text-[10px] font-bold text-white">
                        Team Lead
                      </span>
                    )}
                  </label>
                );
              })}

              {!candidates.length && (
                <p className="py-6 text-center text-xs text-slate-500">
                  No matching Technicians found.
                </p>
              )}
            </div>

            {/* SELECTED COUNT */}

            <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-white p-3">
              <span className="text-xs font-semibold text-slate-600">
                Selected Technicians
              </span>

              <span className="text-lg font-black text-[#102B52]">
                {selectedIds.length}
              </span>
            </div>

            {/* TEAM LEAD SELECTION */}

            <div className="space-y-2">
              <label
                htmlFor="edit-team-lead"
                className="block text-xs font-bold text-[#102B52]"
              >
                Select Team Lead *
              </label>

              <select
                id="edit-team-lead"
                className={INPUT}
                value={teamLeadId}
                disabled={saving || !selectedIds.length}
                onChange={(event) => setTeamLeadId(event.target.value)}
              >
                <option value="">Select Team Lead</option>

                {selectedIds.map((id) => (
                  <option key={id} value={id} disabled={!canBeLead(id)}>
                    {technicianName(id)} —{" "}
                    {getTechnician(id)?.department ||
                      getTechnician(id)?.category ||
                      "Department unavailable"}
                    {!canBeLead(id) ? " — Unavailable" : ""}
                  </option>
                ))}
              </select>

              <p className="text-[10px] leading-5 text-slate-500">
                Team Lead must be selected from the assigned Technicians.
              </p>
            </div>

            {/* CHANGE SUMMARY */}

            {hasChanges && (
              <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
                <h4 className="text-xs font-black text-[#102B52]">
                  Assignment Changes
                </h4>

                {addedIds.length > 0 && (
                  <div className="flex items-start gap-2 rounded-lg bg-emerald-50 p-3">
                    <UserPlus size={16} className="shrink-0 text-emerald-700" />

                    <div>
                      <p className="text-[10px] font-bold uppercase text-emerald-700">
                        Adding {addedIds.length} Technician(s)
                      </p>

                      <p className="mt-1 text-xs text-emerald-800">
                        {addedIds.map(technicianName).join(", ")}
                      </p>
                    </div>
                  </div>
                )}

                {removedIds.length > 0 && (
                  <div className="flex items-start gap-2 rounded-lg bg-rose-50 p-3">
                    <UserMinus size={16} className="shrink-0 text-rose-700" />

                    <div>
                      <p className="text-[10px] font-bold uppercase text-rose-700">
                        Removing {removedIds.length} Technician(s)
                      </p>

                      <p className="mt-1 text-xs text-rose-800">
                        {removedIds.map(technicianName).join(", ")}
                      </p>
                    </div>
                  </div>
                )}

                {leadChanged && (
                  <div className="flex items-start gap-2 rounded-lg bg-amber-50 p-3">
                    <ShieldCheck
                      size={16}
                      className="shrink-0 text-amber-700"
                    />

                    <div>
                      <p className="text-[10px] font-bold uppercase text-amber-700">
                        New Team Lead
                      </p>

                      <p className="mt-1 text-xs text-amber-800">
                        {technicianName(teamLeadId)}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* NO TECHNICIAN SELECTED */}

            {!selectedIds.length && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                At least one Technician must remain assigned to this complaint.
              </div>
            )}

            {/* ACTION BUTTONS */}

            <div className="flex flex-col gap-2">
              <button
                type="button"
                disabled={
                  saving ||
                  !selectedIds.length ||
                  !teamLeadId ||
                  !canBeLead(teamLeadId) ||
                  !hasChanges ||
                  assignmentChanged
                }
                onClick={saveTeam}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#102B52] px-4 py-3 text-xs font-bold text-white transition hover:bg-[#204779] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <CheckCircle2 size={16} />
                )}

                {saving ? "Updating Assignment..." : "Save Updated Assignment"}
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={resetSelection}
                  className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs font-bold text-[#102B52] hover:bg-slate-50 disabled:opacity-50"
                >
                  <RefreshCw size={15} />
                  Reset
                </button>

                <button
                  type="button"
                  disabled={saving}
                  onClick={cancelEditing}
                  className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs font-bold text-[#102B52] hover:bg-slate-50 disabled:opacity-50"
                >
                  <X size={16} />
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
