import { useMemo, useState } from "react";
import toast from "react-hot-toast";

import { CheckCircle2, Loader2, Search, Users, X } from "lucide-react";

import api from "../../services/api";

// ======================================================
// AMI MAINT. — ASSIGNED TEAM EDITOR
//
// Edit an existing complaint's team BEFORE Start Work.
// ======================================================

const upper = (value) =>
  String(value ?? "")
    .trim()
    .toUpperCase();

const idOf = (value) => String(value?._id || value || "");

const INPUT =
  "w-full rounded-xl border border-slate-200 bg-white " +
  "px-3 py-3 text-sm text-[#102B52] outline-none " +
  "focus:border-amber-400 focus:ring-2 focus:ring-amber-100";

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

function canAddTechnician(worker, category) {
  if (!worker) return false;

  const role = upper(worker.role);

  if (role !== "TECHNICIAN") {
    return false;
  }

  if (
    worker.isActive === false ||
    worker.isDeleted === true ||
    worker.canScheduleAssignment === false
  ) {
    return false;
  }

  if (["OFFLINE", "ON_LEAVE", "INACTIVE"].includes(upper(worker.status))) {
    return false;
  }

  return upper(worker.department || worker.category) === upper(category);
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

  const [editing, setEditing] = useState(false);

  const [selectedIds, setSelectedIds] = useState([]);

  const [teamLeadId, setTeamLeadId] = useState("");

  const [search, setSearch] = useState("");

  const [saving, setSaving] = useState(false);

  const editable = upper(complaint?.status) === "ASSIGNED";

  // ======================================================
  // OPEN EDIT MODE
  // ======================================================

  function beginEditing() {
    if (!editable) {
      toast.error("Team can be edited only before work starts");
      return;
    }

    const ids = existingTeam.map(idOf);

    setSelectedIds(ids);

    setTeamLeadId(idOf(complaint.assignedTo) || ids[0] || "");

    setSearch("");

    setEditing(true);
  }

  // ======================================================
  // CANCEL
  // ======================================================

  function cancelEditing() {
    if (saving) return;

    setEditing(false);
    setSelectedIds([]);
    setTeamLeadId("");
    setSearch("");
  }

  // ======================================================
  // TECHNICIAN LIST
  // Includes existing members even if they are unavailable.
  // ======================================================

  const candidates = useMemo(() => {
    const map = new Map();

    // Active category-matched Technicians.
    workers.forEach((worker) => {
      const id = idOf(worker);

      if (!id) return;

      if (canAddTechnician(worker, complaint?.category)) {
        map.set(id, worker);
      }
    });

    // Always include previously assigned team members,
    // so Manager can remove an unavailable Technician.
    existingTeam.forEach((member) => {
      const id = idOf(member);

      if (!id) return;

      const fromWorkers = workers.find((worker) => idOf(worker) === id);

      map.set(id, fromWorkers || member);
    });

    return [...map.values()]
      .filter((worker) => {
        const query = search.trim().toLowerCase();

        if (!query) return true;

        return [
          worker?.name,
          worker?.technicianId,
          worker?.employeeId,
          worker?.department,
        ]
          .join(" ")
          .toLowerCase()
          .includes(query);
      })
      .sort((a, b) =>
        String(a?.name || "").localeCompare(String(b?.name || "")),
      );
  }, [workers, complaint, existingTeam, search]);

  // ======================================================
  // TOGGLE MEMBER
  // ======================================================

  function toggleMember(id) {
    const checked = selectedIds.includes(id);

    const next = checked
      ? selectedIds.filter((value) => value !== id)
      : [...selectedIds, id];

    setSelectedIds(next);

    if (!next.includes(teamLeadId)) {
      setTeamLeadId(next[0] || "");
    }
  }

  // ======================================================
  // GET TECHNICIAN NAME
  // ======================================================

  function technicianName(id) {
    const worker =
      workers.find((item) => idOf(item) === id) ||
      existingTeam.find((item) => idOf(item) === id);

    return worker?.name || `Technician (${id.slice(-6)})`;
  }

  // ======================================================
  // SAVE TEAM
  // ======================================================

  async function saveTeam() {
    if (!complaint?._id || saving) return;

    if (!editable) {
      toast.error("Complaint status changed. Refresh and retry.");
      return;
    }

    if (selectedIds.length === 0) {
      toast.error("At least one Technician must remain assigned");
      return;
    }

    if (!teamLeadId || !selectedIds.includes(teamLeadId)) {
      toast.error("Select a Team Lead from selected Technicians");
      return;
    }

    // Validate any newly added members.
    const oldIds = new Set(existingTeam.map(idOf));

    for (const id of selectedIds) {
      if (oldIds.has(id)) continue;

      const worker = workers.find((item) => idOf(item) === id);

      if (!canAddTechnician(worker, complaint.category)) {
        toast.error(
          "A newly selected Technician is unavailable or category-mismatched",
        );
        return;
      }
    }

    setSaving(true);

    try {
      const { data } = await api.put(
        `/maintenance/worker/team/${complaint._id}`,
        {
          workerIds: selectedIds,
          teamLeadId,
        },
      );

      toast.success(data?.message || "Technician team updated successfully");

      setEditing(false);

      // Refresh Manager complaint data.
      if (typeof onSaved === "function") {
        await onSaved();
      }
    } catch (error) {
      toast.error(
        error?.response?.data?.message || "Unable to update Technician team",
      );
    } finally {
      setSaving(false);
    }
  }

  // ======================================================
  // LOCK EDITING AFTER START WORK
  // ======================================================

  if (!editable) {
    return null;
  }

  return (
    <section className="mt-4 rounded-2xl border border-amber-200 bg-amber-50/40 p-4">
      {/* HEADER */}

      <div className="flex items-center gap-2">
        <Users size={18} className="text-amber-700" />

        <h3 className="text-sm font-black text-[#102B52]">
          Manage Technician Team
        </h3>
      </div>

      <p className="mt-2 text-xs leading-5 text-slate-600">
        Add or remove Technicians and select the Team Lead. Changes are allowed
        only before Start Work.
      </p>

      {/* OPEN EDIT BUTTON */}

      {!editing && (
        <button
          type="button"
          onClick={beginEditing}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#102B52] px-4 py-3 text-xs font-bold text-white hover:bg-[#204779]"
        >
          <Users size={16} />
          Edit Assigned Team
        </button>
      )}

      {/* EDIT TEAM FORM */}

      {editing && (
        <div className="mt-4 space-y-4">
          {/* SEARCH */}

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

          {/* CHECKBOXES */}

          <div className="max-h-72 space-y-2 overflow-y-auto rounded-xl border border-slate-200 bg-white p-3">
            {candidates.map((worker) => {
              const id = idOf(worker);

              const checked = selectedIds.includes(id);

              const alreadyAssigned = existingTeam.some(
                (member) => idOf(member) === id,
              );

              const available = canAddTechnician(worker, complaint.category);

              const disabled = saving || (!alreadyAssigned && !available);

              const isLead = checked && teamLeadId === id;

              return (
                <label
                  key={id}
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 ${
                    checked
                      ? "border-amber-300 bg-amber-50"
                      : "border-slate-100 hover:bg-slate-50"
                  } ${disabled ? "opacity-60" : ""}`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={disabled}
                    onChange={() => toggleMember(id)}
                    className="h-4 w-4 accent-[#102B52]"
                  />

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-extrabold text-[#102B52]">
                      {worker?.name || "Technician"}
                    </p>

                    <p className="mt-1 text-[10px] text-slate-500">
                      {worker?.technicianId ||
                        worker?.employeeId ||
                        "Technician"}

                      {worker?.department ? ` · ${worker.department}` : ""}
                    </p>

                    {!available && (
                      <p className="mt-1 text-[10px] text-rose-600">
                        Unavailable for new assignment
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

            {candidates.length === 0 && (
              <p className="py-6 text-center text-xs text-slate-500">
                No matching Technicians available.
              </p>
            )}
          </div>

          {/* SELECTED COUNT */}

          <div className="flex items-center justify-between rounded-xl bg-white p-3">
            <span className="text-xs font-semibold">Selected Technicians</span>

            <span className="text-sm font-black">{selectedIds.length}</span>
          </div>

          {/* TEAM LEAD DROPDOWN */}

          <div className="space-y-2">
            <label htmlFor="edit-team-lead" className="block text-xs font-bold">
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
                <option key={id} value={id}>
                  {technicianName(id)}
                </option>
              ))}
            </select>
          </div>

          {/* ACTION BUTTONS */}

          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              disabled={saving || !selectedIds.length || !teamLeadId}
              onClick={saveTeam}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#102B52] px-4 py-3 text-xs font-bold text-white disabled:opacity-50"
            >
              {saving ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <CheckCircle2 size={16} />
              )}

              {saving ? "Saving Team..." : "Save Technician Team"}
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={cancelEditing}
              className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs font-bold disabled:opacity-50"
            >
              <X size={16} />
              Cancel
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
