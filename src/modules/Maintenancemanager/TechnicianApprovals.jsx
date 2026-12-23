import { useCallback, useEffect, useRef, useState } from "react";
import api from "../../services/api";

const base = "/maintenance/material-requests";

export default function TechnicianApprovals() {
  const [requests, setRequests] = useState([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loaded, setLoaded] = useState(false);
  const sequence = useRef(0);
  const lock = useRef(false);

  const refresh = useCallback(async () => {
    const id = ++sequence.current;
    try {
      const { data } = await api.get(base);
      if (id !== sequence.current) return;
      if (!Array.isArray(data?.requests))
        throw new Error("Cannot load requests.");
      setRequests(
        data.requests.filter(
          (r) =>
            r.requestSource === "TECHNICIAN" &&
            r.managerApprovalStatus === "PENDING",
        ),
      );
      setError("");
      setLoaded(true);
    } catch (err) {
      if (id === sequence.current) {
        setError(err.response?.data?.message || err.message);
      }
    }
  }, []);

  useEffect(() => {
    refresh();
    const timer = setInterval(() => {
      if (!document.hidden && !lock.current) refresh();
    }, 20000);
    return () => {
      clearInterval(timer);
      sequence.current++;
    };
  }, [refresh]);

  async function decide(request, approve) {
    if (lock.current) return;
    let remarks = "";
    if (approve) {
      if (!window.confirm("Approve all listed quantities and send to Store?"))
        return;
    } else {
      const reason = window.prompt("Reason for rejection (5–1000 characters)");
      if (reason === null) return;
      remarks = reason.trim();
      if (remarks.length < 5 || remarks.length > 1000) {
        setNotice("Rejection reason must contain 5–1000 characters.");
        return;
      }
    }
    lock.current = true;
    sequence.current++;
    setBusy(request._id);
    setNotice("");
    try {
      const action = approve ? "manager-approve" : "manager-reject";
      const { data } = await api.put(base + "/" + request._id + "/" + action, {
        remarks,
      });
      if (!data?.success)
        throw new Error(data?.message || "Unable to save decision.");
      setRequests((prev) => prev.filter((r) => r._id !== request._id));
      setNotice(approve ? "Approved and sent to Store." : "Request rejected.");
    } catch (err) {
      setNotice(err.response?.data?.message || err.message);
    } finally {
      await refresh();
      lock.current = false;
      setBusy("");
    }
  }

  return (
    <section className="mb-5 rounded-2xl border bg-white p-5 text-slate-800 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold text-[#001B54]">
          Technician requests awaiting approval{" "}
          {loaded && "(" + requests.length + ")"}
        </h2>
        <button
          type="button"
          disabled={!!busy}
          onClick={refresh}
          className="rounded-lg border px-3 py-2 text-sm"
        >
          Refresh
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-red-700">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="mt-3">
          {notice}
        </p>
      )}
      {!error && !loaded && <p>Loading requests…</p>}
      {!error && loaded && !requests.length && (
        <p className="mt-3">No pending approvals.</p>
      )}
      {requests.map((r) => (
        <article key={r._id} className="mt-4 rounded-xl border p-4">
          <h3 className="font-semibold">
            {r.complaint?.complaintId} · {r.complaint?.title || r.requestId}
          </h3>
          <p className="text-sm text-slate-600">
            {r.requestId} · {r.requestedBy?.name || "Technician"}
          </p>
          <p className="my-3 break-words">{r.reason}</p>
          <ul className="divide-y rounded-lg bg-slate-50 p-3">
            {r.materials.map((m) => (
              <li key={m._id} className="flex justify-between gap-3 py-2">
                <span>{m.itemName}</span>
                <strong>
                  {m.quantity} {m.unit}
                </strong>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!!busy}
              onClick={() => decide(r, true)}
              className="rounded-lg bg-[#001B54] px-4 py-2 text-white disabled:opacity-50"
            >
              {busy === r._id ? "Saving…" : "Approve & Send to Store"}
            </button>
            <button
              type="button"
              disabled={!!busy}
              onClick={() => decide(r, false)}
              className="rounded-lg border border-red-200 px-4 py-2 text-red-700 disabled:opacity-50"
            >
              Reject
            </button>
          </div>
        </article>
      ))}
    </section>
  );
}
