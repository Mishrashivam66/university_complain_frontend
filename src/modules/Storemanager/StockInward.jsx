import { useCallback, useEffect, useRef, useState } from "react";

import * as XLSX from "xlsx";

import {
  AlertCircle,
  ArrowDownToLine,
  ArrowLeft,
  CheckCircle2,
  Clock3,
  FileSpreadsheet,
  History,
  Loader2,
  PackagePlus,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";

import api from "../../services/api";
import { useRealtime } from "../../context/RealtimeProvider";

// ==========================================
// CONFIGURATION
// ==========================================

const API = "/store/stock-inward";
const INVENTORY_API = "/store/inventory/all";
const CATEGORY_API = "/store/inventory/categories";

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_ROWS = 1000;

const fieldClass =
  "w-full rounded-xl border border-slate-200 bg-white px-3 py-3 " +
  "text-sm text-slate-800 outline-none transition " +
  "focus:border-[#C5A45D] focus:ring-2 focus:ring-[#C5A45D]/15 " +
  "disabled:cursor-not-allowed disabled:bg-slate-100";

const labelClass =
  "mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-500";

const quantityOptions = [
  { value: "Incoming", label: "Incoming (Recommended)" },
  { value: "Closing Qty", label: "Closing Qty" },
  { value: "Opening Qty", label: "Opening Qty" },
  { value: "Quantity", label: "Quantity" },
  { value: "QTY", label: "QTY" },
];

let rowSequence = 0;

const blankRow = (itemType = "existing") => ({
  rowId: ++rowSequence,
  itemType,
  itemCode: "",
  itemName: "",
  category: "",
  unit: "",
  quantity: "",
  search: "",
  searchOpen: false,
});

const initialDetails = () => ({
  billNo: "",
  grnNo: "",
  vendorName: "",
  receiptDate: new Date().toLocaleDateString("en-CA", {
    timeZone: "Asia/Kolkata",
  }),
  remarks: "",
});

// ==========================================
// HELPERS
// ==========================================

const clean = (value) => String(value ?? "").trim();

const normalize = (value) =>
  clean(value)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

const round = (value) =>
  Math.round((Number(value) + Number.EPSILON) * 1000) / 1000;

const formatQty = (value) =>
  Number(value || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 3,
  });

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("en-IN");
}

function validQuantity(value, allowZero = false) {
  if (clean(value) === "") return false;

  const amount = Number(value);

  return (
    Number.isFinite(amount) &&
    (allowZero ? amount >= 0 : amount > 0) &&
    Math.abs(amount * 1000 - Math.round(amount * 1000)) < 1e-7
  );
}

function getCategory(item) {
  const category = clean(item?.category);

  if (/^(other|others)$/i.test(category)) {
    return clean(item?.otherCategory) || "Others";
  }

  return category || "Uncategorized";
}

function getStockStatus(stock, minimum = 5) {
  if (stock <= 0) return "Out Of Stock";
  if (stock <= minimum) return "Low Stock";
  return "Available";
}

function statusClass(status) {
  if (status === "Out Of Stock") {
    return "bg-red-50 text-red-700";
  }

  if (status === "Low Stock") {
    return "bg-amber-50 text-amber-700";
  }

  return "bg-emerald-50 text-emerald-700";
}

// ==========================================
// EXCEL PARSER
// ==========================================

async function previewWorkbook(file, quantityColumn) {
  if (!file) {
    throw new Error("Please select an Excel file.");
  }

  const buffer = await file.arrayBuffer();

  let workbook;

  try {
    workbook = XLSX.read(buffer, {
      type: "array",
      cellDates: true,
      cellFormula: false,
    });
  } catch {
    throw new Error("Unable to read the Excel workbook.");
  }

  if (!workbook.SheetNames?.length) {
    throw new Error("No worksheet found.");
  }

  const sheet = workbook.Sheets[workbook.SheetNames[0]];

  if (!sheet) {
    throw new Error("The worksheet is empty.");
  }

  const data = XLSX.utils.sheet_to_json(sheet, {
    header: 1,
    defval: "",
    blankrows: false,
    raw: false,
  });

  if (!data.length) {
    throw new Error("The Excel file contains no data.");
  }

  const aliases = {
    itemCode: ["itemcode", "itemid"],
    itemName: ["itemdescription", "itemname", "description"],
    unit: ["uom", "unit"],
    category: ["categoryname", "category"],
  };

  let headerIndex = -1;
  let columns = null;

  // Search headers within the first 20 rows.

  for (let index = 0; index < Math.min(data.length, 20); index++) {
    const headings = {};

    (data[index] || []).forEach((value, column) => {
      const heading = normalize(value);

      if (heading) {
        headings[heading] = column;
      }
    });

    const selected = {};

    Object.entries(aliases).forEach(([key, names]) => {
      const match = names.find((name) => headings[name] !== undefined);

      selected[key] = match === undefined ? undefined : headings[match];
    });

    selected.quantity = headings[normalize(quantityColumn)];

    const validHeaders = ["itemCode", "itemName", "unit", "quantity"].every(
      (key) => selected[key] !== undefined,
    );

    if (validHeaders) {
      headerIndex = index;
      columns = selected;
      break;
    }
  }

  if (!columns || headerIndex === -1) {
    throw new Error(
      `Required Excel columns: Item Code, Item Description, UOM and "${quantityColumn}". Category is optional.`,
    );
  }

  const records = [];
  const codes = new Set();

  for (let index = headerIndex + 1; index < data.length; index++) {
    const row = data[index] || [];

    const itemCode = clean(row[columns.itemCode]).toUpperCase();

    const itemName = clean(row[columns.itemName]);

    const unit = clean(row[columns.unit]);

    const category =
      columns.category === undefined ? "" : clean(row[columns.category]);

    const rawQuantity = clean(row[columns.quantity]);

    if (!itemCode && !itemName) {
      continue;
    }

    const quantity =
      rawQuantity === "" ? 0 : Number(rawQuantity.replace(/,/g, ""));

    if (!itemCode || !itemName || !unit) {
      throw new Error(
        `Excel row ${index + 1}: Item Code, Description and UOM are required.`,
      );
    }

    if (!validQuantity(quantity, true)) {
      throw new Error(
        `Invalid quantity for ${itemCode}. Use 0 or more, up to 3 decimals.`,
      );
    }

    if (codes.has(itemCode)) {
      throw new Error(`Duplicate Item Code found: ${itemCode}`);
    }

    codes.add(itemCode);

    records.push({
      rowNumber: index + 1,
      itemCode,
      itemName,
      unit,
      category,
      quantity,
    });
  }

  if (!records.length) {
    throw new Error("No inventory rows found.");
  }

  if (records.length > MAX_ROWS) {
    throw new Error(`Maximum ${MAX_ROWS} items allowed per import.`);
  }

  return records;
}

// ==========================================
// NOTIFICATION
// ==========================================

function Notice({ notice, onClose }) {
  if (!notice) return null;

  return (
    <div
      role="status"
      className={`fixed right-4 top-4 z-[100] flex max-w-md items-start gap-3 rounded-2xl border bg-white p-4 shadow-2xl ${
        notice.type === "error" ? "border-red-200" : "border-emerald-200"
      }`}
    >
      {notice.type === "error" ? (
        <AlertCircle size={20} className="shrink-0 text-red-600" />
      ) : (
        <CheckCircle2 size={20} className="shrink-0 text-emerald-600" />
      )}

      <p className="text-sm font-medium text-slate-700">{notice.message}</p>

      <button
        type="button"
        onClick={onClose}
        aria-label="Close notification"
        className="ml-auto text-slate-400"
      >
        <X size={17} />
      </button>
    </div>
  );
}

// ==========================================
// STOCK SUMMARY COMPONENT
// ==========================================

function StockSummary({
  currentStock = 0,
  quantity = 0,
  unit = "",
  minimumStock = 5,
}) {
  const incoming = validQuantity(quantity, true) ? Number(quantity) : 0;

  const closing = round(currentStock + incoming);

  const status = getStockStatus(currentStock, minimumStock);

  return (
    <div className="mt-4 grid gap-3 sm:grid-cols-3">
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <p className="text-xs font-semibold text-slate-500">Current Stock</p>

        <p className="mt-1 text-xl font-bold text-[#001B54]">
          {formatQty(currentStock)}
          <span className="ml-1 text-xs">{unit}</span>
        </p>

        <span
          className={`mt-2 inline-block rounded-full px-2 py-1 text-[10px] font-bold ${statusClass(
            status,
          )}`}
        >
          {status}
        </span>
      </div>

      <div className="rounded-xl border border-blue-100 bg-blue-50 p-4">
        <p className="text-xs font-semibold text-blue-700">Incoming Quantity</p>

        <p className="mt-1 text-xl font-bold text-blue-800">
          +{formatQty(incoming)}
          <span className="ml-1 text-xs">{unit}</span>
        </p>
      </div>

      <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-4">
        <p className="text-xs font-semibold text-emerald-700">
          Expected Closing Stock
        </p>

        <p className="mt-1 text-xl font-bold text-emerald-800">
          {formatQty(closing)}
          <span className="ml-1 text-xs">{unit}</span>
        </p>
      </div>
    </div>
  );
}

// ==========================================
// MAIN COMPONENT
// ==========================================

export default function StockInward({ onBack }) {
  const realtime = useRealtime();

  const refreshKey = realtime?.refreshKey ?? 0;

  const previousRefreshKeyRef = useRef(refreshKey);
  const submittingRef = useRef(false);
  const historyRequestRef = useRef(0);
  const inventoryRequestRef = useRef(0);
  const fileInputRef = useRef(null);

  // ========================================
  // STATE
  // ========================================

  const [mode, setMode] = useState("excel");

  const [details, setDetails] = useState(initialDetails);

  const [rows, setRows] = useState(() => [blankRow()]);

  const [inventory, setInventory] = useState([]);

  const [inventoryLoading, setInventoryLoading] = useState(false);

  const [inventoryError, setInventoryError] = useState("");

  const [categories, setCategories] = useState([]);

  const [categoryError, setCategoryError] = useState("");

  const [file, setFile] = useState(null);

  const [quantityColumn, setQuantityColumn] = useState("Incoming");

  const [preview, setPreview] = useState([]);

  const [previewLoading, setPreviewLoading] = useState(false);

  const [previewError, setPreviewError] = useState("");

  const [history, setHistory] = useState([]);

  const [historyLoading, setHistoryLoading] = useState(false);

  const [historySearch, setHistorySearch] = useState("");

  const [submitting, setSubmitting] = useState(false);

  const [notice, setNotice] = useState(null);

  const [result, setResult] = useState(null);

  // ========================================
  // NOTIFICATIONS
  // ========================================

  const notify = useCallback((message, type = "success") => {
    setNotice({ message, type });
  }, []);

  useEffect(() => {
    if (!notice) return;

    const timer = window.setTimeout(
      () => setNotice(null),
      notice.type === "error" ? 5000 : 2200,
    );

    return () => window.clearTimeout(timer);
  }, [notice]);

  // ========================================
  // FETCH INVENTORY
  // ========================================

  const loadInventory = useCallback(async (silent = false) => {
    const requestId = ++inventoryRequestRef.current;

    if (!silent) {
      setInventoryLoading(true);
    }

    try {
      const response = await api.get(INVENTORY_API);

      if (requestId !== inventoryRequestRef.current) {
        return;
      }

      if (response.data?.success === false) {
        throw new Error(response.data?.message || "Inventory loading failed.");
      }

      const items = response.data?.inventory ?? response.data?.items;

      if (!Array.isArray(items)) {
        throw new Error("Invalid inventory response.");
      }

      // Keep zero-stock items.
      // Exclude inactive items and missing codes.

      const activeItems = items
        .filter((item) => item.isActive !== false && clean(item.itemCode))
        .map((item) => ({
          ...item,
          itemCode: clean(item.itemCode).toUpperCase(),
          currentStock: Number(item.currentStock ?? 0),
          minimumStock: Number(item.minimumStock ?? 5),
        }));

      setInventory(activeItems);
      setInventoryError("");
    } catch (error) {
      if (requestId !== inventoryRequestRef.current) {
        return;
      }

      console.error("INVENTORY LOAD ERROR:", error);

      setInventoryError(
        error?.response?.data?.message ||
          error.message ||
          "Unable to load inventory.",
      );
    } finally {
      if (requestId === inventoryRequestRef.current) {
        setInventoryLoading(false);
      }
    }
  }, []);

  // ========================================
  // FETCH CATEGORY MASTER
  // ========================================

  const loadCategories = useCallback(async () => {
    try {
      const response = await api.get(CATEGORY_API);

      if (response.data?.success === false) {
        throw new Error(response.data?.message || "Unable to load categories.");
      }

      const source = Array.isArray(response.data)
        ? response.data
        : (response.data?.categories ??
          response.data?.data?.categories ??
          response.data?.data);

      if (!Array.isArray(source)) {
        throw new Error("Invalid category response.");
      }

      const names = source
        .filter(
          (category) =>
            typeof category === "string" || category?.isActive !== false,
        )
        .map((category) =>
          typeof category === "string"
            ? clean(category)
            : clean(
                category.name || category.categoryName || category.category,
              ),
        )
        .filter(
          (name) => name && !/^(uncategorized|other|others)$/i.test(name),
        );

      setCategories([...new Set(names)].sort((a, b) => a.localeCompare(b)));

      setCategoryError("");
    } catch (error) {
      console.error("CATEGORY LOAD ERROR:", error);

      setCategories([]);

      setCategoryError(
        "Unable to load categories. Refresh or create a category in Add Inventory.",
      );
    }
  }, []);

  // ========================================
  // STOCK INWARD HISTORY
  // ========================================

  const loadHistory = useCallback(
    async (silent = false) => {
      const requestId = ++historyRequestRef.current;

      if (!silent) {
        setHistoryLoading(true);
      }

      try {
        const response = await api.get(`${API}/history`);

        if (requestId !== historyRequestRef.current) {
          return;
        }

        if (response.data?.success === false) {
          throw new Error(response.data?.message || "Unable to load history.");
        }

        setHistory(
          Array.isArray(response.data?.inward) ? response.data.inward : [],
        );
      } catch (error) {
        if (requestId !== historyRequestRef.current) {
          return;
        }

        console.error("HISTORY ERROR:", error);

        if (!silent) {
          notify(
            error?.response?.data?.message ||
              error.message ||
              "Unable to load inward history.",
            "error",
          );
        }
      } finally {
        if (requestId === historyRequestRef.current) {
          setHistoryLoading(false);
        }
      }
    },
    [notify],
  );

  // ========================================
  // INITIAL LOAD
  // ========================================

  useEffect(() => {
    void loadInventory();
    void loadCategories();
    void loadHistory();

    return () => {
      inventoryRequestRef.current += 1;
      historyRequestRef.current += 1;
    };
  }, [loadInventory, loadCategories, loadHistory]);

  // ========================================
  // SILENT REALTIME REFRESH
  // ========================================

  useEffect(() => {
    if (previousRefreshKeyRef.current === refreshKey) {
      return;
    }

    previousRefreshKeyRef.current = refreshKey;

    if (document.visibilityState !== "visible" || submittingRef.current) {
      return;
    }

    void loadHistory(true);
    void loadInventory(true);
  }, [refreshKey, loadHistory, loadInventory]);

  // ========================================
  // EXCEL PREVIEW
  // ========================================

  useEffect(() => {
    if (!file) {
      setPreview([]);
      setPreviewError("");
      setPreviewLoading(false);
      return;
    }

    let cancelled = false;

    const loadPreview = async () => {
      setPreviewLoading(true);
      setPreview([]);
      setPreviewError("");

      try {
        const records = await previewWorkbook(file, quantityColumn);

        if (!cancelled) {
          setPreview(records);
        }
      } catch (error) {
        if (!cancelled) {
          setPreview([]);
          setPreviewError(error.message || "Unable to preview Excel file.");
        }
      } finally {
        if (!cancelled) {
          setPreviewLoading(false);
        }
      }
    };

    void loadPreview();

    return () => {
      cancelled = true;
    };
  }, [file, quantityColumn]);

  // ========================================
  // FORM HELPERS
  // ========================================

  const updateDetails = (key, value) => {
    setDetails((old) => ({
      ...old,
      [key]: value,
    }));
  };

  const updateRow = (rowId, key, value) => {
    setRows((old) =>
      old.map((row) => (row.rowId === rowId ? { ...row, [key]: value } : row)),
    );
  };

  const changeItemType = (rowId, itemType) => {
    setRows((old) =>
      old.map((row) =>
        row.rowId === rowId
          ? {
              ...blankRow(itemType),
              rowId,
            }
          : row,
      ),
    );
  };

  const addRow = () => {
    if (rows.length >= MAX_ROWS) {
      notify(`Maximum ${MAX_ROWS} items allowed.`, "error");
      return;
    }

    setRows((old) => [...old, blankRow()]);
  };

  const removeRow = (rowId) => {
    setRows((old) =>
      old.length > 1 ? old.filter((row) => row.rowId !== rowId) : old,
    );
  };

  // ========================================
  // EXISTING ITEM SEARCH
  // ========================================

  const getSelectedItem = (row) =>
    inventory.find(
      (item) => item.itemCode === clean(row.itemCode).toUpperCase(),
    );

  const searchInventory = (row) => {
    const query = clean(row.search).toLowerCase();

    const usedCodes = new Set(
      rows
        .filter((entry) => entry.rowId !== row.rowId)
        .map((entry) => clean(entry.itemCode).toUpperCase())
        .filter(Boolean),
    );

    return inventory
      .filter((item) => {
        if (usedCodes.has(item.itemCode)) {
          return false;
        }

        const text = [
          item.itemCode,
          item.itemName,
          item.itemDescription,
          getCategory(item),
        ]
          .join(" ")
          .toLowerCase();

        return !query || text.includes(query);
      })
      .slice(0, 30);
  };

  const updateSearch = (rowId, value) => {
    setRows((old) =>
      old.map((row) =>
        row.rowId === rowId
          ? {
              ...row,
              search: value,
              searchOpen: true,
              itemCode: "",
              itemName: "",
              category: "",
              unit: "",
            }
          : {
              ...row,
              searchOpen: false,
            },
      ),
    );
  };

  const selectInventoryItem = (rowId, item) => {
    setRows((old) =>
      old.map((row) =>
        row.rowId === rowId
          ? {
              ...row,
              itemType: "existing",
              itemCode: item.itemCode,
              itemName: item.itemName,
              category: getCategory(item),
              unit: clean(item.unit),
              search: `${item.itemCode} — ${item.itemName}`,
              searchOpen: false,
            }
          : row,
      ),
    );
  };

  const clearSelectedItem = (rowId) => {
    setRows((old) =>
      old.map((row) =>
        row.rowId === rowId
          ? {
              ...blankRow(),
              rowId,
            }
          : row,
      ),
    );
  };

  // ========================================
  // RESET FORM
  // ========================================

  const resetForm = () => {
    setDetails(initialDetails());
    setRows([blankRow()]);
    setFile(null);
    setPreview([]);
    setPreviewError("");
    setPreviewLoading(false);
    setResult(null);
    setQuantityColumn("Incoming");

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  // ========================================
  // FILE SELECTION
  // ========================================

  const handleFileChange = (event) => {
    const selected = event.target.files?.[0];

    if (!selected) return;

    if (
      !selected.name.toLowerCase().endsWith(".xlsx") ||
      selected.size > MAX_FILE_SIZE
    ) {
      setFile(null);
      setPreview([]);
      setPreviewError("");

      notify("Please upload a valid .xlsx file smaller than 5 MB.", "error");

      event.target.value = "";
      return;
    }

    setPreview([]);
    setPreviewLoading(true);
    setFile(selected);
    setResult(null);
    setPreviewError("");
  };

  // ========================================
  // MANUAL VALIDATION
  // ========================================

  const validateManual = () => {
    if (inventoryLoading || inventoryError) {
      throw new Error("Refresh inventory before confirming stock inward.");
    }

    const codes = new Set();

    for (let index = 0; index < rows.length; index++) {
      const row = rows[index];

      const code = clean(row.itemCode).toUpperCase();

      if (!code) {
        throw new Error(`Item ${index + 1}: Select or enter an Item Code.`);
      }

      if (codes.has(code)) {
        throw new Error(`Duplicate Item Code: ${code}`);
      }

      codes.add(code);

      if (!validQuantity(row.quantity)) {
        throw new Error(
          `Item ${index + 1}: Enter a positive incoming quantity with up to 3 decimals.`,
        );
      }

      if (row.itemType === "existing") {
        const item = getSelectedItem(row);

        if (!item) {
          throw new Error(
            `Existing item ${code} is unavailable. Select it again.`,
          );
        }

        if (!clean(item.unit) || clean(item.unit) === "0") {
          throw new Error(
            `${code}: Correct the invalid UOM in Inventory Management first.`,
          );
        }
      } else {
        if (
          !clean(row.itemName) ||
          !clean(row.category) ||
          !clean(row.unit) ||
          clean(row.unit) === "0"
        ) {
          throw new Error(
            `New item ${code}: Description, Category and valid UOM are required.`,
          );
        }

        if (!categories.includes(row.category)) {
          throw new Error(`Select a valid Store Manager category for ${code}.`);
        }

        if (inventory.some((item) => item.itemCode === code)) {
          throw new Error(`${code} already exists. Use Existing Item instead.`);
        }

        if (
          inventory.some(
            (item) =>
              clean(item.itemName).toLowerCase() ===
              clean(row.itemName).toLowerCase(),
          )
        ) {
          throw new Error(
            `${row.itemName} already exists. Select the existing item.`,
          );
        }
      }
    }
  };

  // ========================================
  // SUBMIT STOCK INWARD
  // ========================================

  const grnOptional =
    mode === "manual" &&
    rows.length > 0 &&
    rows.every((row) => row.itemType === "existing");

  const submit = async (event) => {
    event.preventDefault();

    if (submittingRef.current) {
      return;
    }

    if (
      !clean(details.billNo) ||
      !clean(details.vendorName) ||
      !details.receiptDate
    ) {
      notify("Enter Bill Number, Vendor Name and Receipt Date.", "error");

      return;
    }

    if (!grnOptional && !clean(details.grnNo)) {
      notify(
        "GRN Number is required for new items and Excel imports.",
        "error",
      );
      return;
    }

    try {
      if (mode === "excel") {
        if (!file || !preview.length || previewLoading || previewError) {
          throw new Error(
            previewError || "Select a valid Excel file and verify the preview.",
          );
        }
      } else {
        validateManual();
      }
    } catch (error) {
      notify(error.message, "error");
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setResult(null);

    try {
      let response;

      // ====================================
      // EXCEL IMPORT
      // ====================================

      if (mode === "excel") {
        const formData = new FormData();

        Object.entries(details).forEach(([key, value]) => {
          formData.append(key, value);
        });

        formData.append("quantityColumn", quantityColumn);

        formData.append("file", file);

        response = await api.post(`${API}/excel-import`, formData);
      } else {
        // ==================================
        // MANUAL STOCK INWARD
        // ==================================

        const items = rows.map((row) => {
          const itemCode = clean(row.itemCode).toUpperCase();

          const quantity = Number(row.quantity);

          // Existing items need only code + quantity.
          // Backend fetches authoritative details.

          if (row.itemType === "existing") {
            return {
              itemCode,
              quantity,
              existingOnly: true,
            };
          }

          // New items need complete details.

          return {
            itemCode,
            itemName: clean(row.itemName),
            category: clean(row.category),
            unit: clean(row.unit),
            quantity,
            existingOnly: false,
          };
        });

        response = await api.post(`${API}/manual`, {
          ...details,
          items,
        });
      }

      if (response.data?.success === false) {
        throw new Error(response.data?.message || "Stock inward failed.");
      }

      setResult(response.data);

      notify("Stock inward completed successfully.");

      // Clear receipt after successful submission.

      setDetails(initialDetails());
      setRows([blankRow()]);
      setFile(null);
      setPreview([]);
      setPreviewError("");

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }

      await Promise.all([loadInventory(), loadHistory()]);
    } catch (error) {
      console.error("STOCK INWARD SAVE ERROR:", error);

      notify(
        error?.response?.data?.message ||
          error.message ||
          "Failed to save stock inward.",
        "error",
      );
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  // ========================================
  // FILTERS & SUMMARY
  // ========================================

  const filteredHistory = history.filter((entry) =>
    [entry.inwardNo, entry.billNo, entry.grnNo, entry.vendorName]
      .join(" ")
      .toLowerCase()
      .includes(historySearch.toLowerCase()),
  );

  const previewQuantity = preview.reduce(
    (sum, row) => sum + Number(row.quantity || 0),
    0,
  );

  const zeroQuantityItems = preview.filter(
    (row) => Number(row.quantity) === 0,
  ).length;

  const outOfStockCount = inventory.filter(
    (item) => item.currentStock <= 0,
  ).length;

  const lowStockCount = inventory.filter(
    (item) => item.currentStock > 0 && item.currentStock <= item.minimumStock,
  ).length;

  // ========================================
  // RENDER
  // ========================================

  return (
    <div className="min-h-screen min-w-0 space-y-6 pb-10">
      <Notice notice={notice} onClose={() => setNotice(null)} />

      {/* ==================================
          HEADER
      ================================== */}

      <div className="rounded-3xl bg-gradient-to-br from-[#001A49] via-[#002A68] to-[#06214D] p-5 text-white shadow-xl md:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                disabled={submitting}
                className="mt-1 rounded-xl bg-white/10 p-2 hover:bg-white/20"
              >
                <ArrowLeft size={20} />
              </button>
            )}

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#E6C777]">
                AMI MAINT. · STORE MANAGER
              </p>

              <h1 className="text-2xl font-bold md:text-3xl">
                Stock Inward & Excel Import
              </h1>

              <p className="mt-2 max-w-2xl text-sm text-blue-100">
                Receive new materials, replenish existing inventory and maintain
                stock receipt records.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-3 text-sm">
            <PackagePlus size={18} className="text-[#E6C777]" />
            Stock Receipt
          </div>
        </div>
      </div>

      {/* ==================================
          INVENTORY OVERVIEW
      ================================== */}

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          ["Registered Materials", inventory.length, "text-[#001B54]"],
          ["Out of Stock", outOfStockCount, "text-red-600"],
          ["Low Stock", lowStockCount, "text-amber-600"],
        ].map(([label, value, color]) => (
          <div
            key={label}
            className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm"
          >
            <p className="text-xs font-semibold uppercase text-slate-500">
              {label}
            </p>

            <p className={`mt-2 text-3xl font-bold ${color}`}>
              {inventoryLoading ? "—" : value}
            </p>
          </div>
        ))}
      </div>

      {/* ==================================
          IMPORT MODE
      ================================== */}

      <div className="grid gap-3 sm:grid-cols-2">
        {[
          {
            value: "excel",
            title: "Excel Import",
            description: "Upload a university inventory sheet",
            Icon: FileSpreadsheet,
          },
          {
            value: "manual",
            title: "Manual Stock Inward",
            description: "Receive stock for existing or new items",
            Icon: PackagePlus,
          },
        ].map(({ value, title, description, Icon }) => (
          <button
            key={value}
            type="button"
            disabled={submitting}
            onClick={() => {
              setMode(value);
              setResult(null);
            }}
            className={`flex items-center gap-3 rounded-2xl border p-5 text-left transition ${
              mode === value
                ? "border-[#C5A45D] bg-[#FFFBF0] shadow-md"
                : "border-slate-200 bg-white"
            }`}
          >
            <div className="rounded-xl bg-[#001B54]/10 p-3">
              <Icon className="text-[#001B54]" />
            </div>

            <div>
              <p className="font-bold text-[#001B54]">{title}</p>

              <p className="text-xs text-slate-500">{description}</p>
            </div>
          </button>
        ))}
      </div>

      <form onSubmit={submit} noValidate className="space-y-5">
        <fieldset disabled={submitting} className="min-w-0 space-y-5">
          {/* ==============================
              BILL & RECEIPT DETAILS
          ============================== */}

          <section className="rounded-3xl border border-slate-100 bg-white p-5 shadow-sm md:p-6">
            <div className="mb-5 flex items-center gap-3">
              <div className="rounded-xl bg-amber-50 p-3">
                <History className="text-[#A17C2C]" size={21} />
              </div>

              <div>
                <h2 className="text-lg font-bold text-[#001B54]">
                  Bill & Receipt Details
                </h2>

                <p className="text-xs text-slate-500">
                  Enter once for all materials in this receipt.
                </p>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              {[
                {
                  key: "billNo",
                  label: "Bill Number",
                  placeholder: "BILL-001",
                },
                {
                  key: "grnNo",
                  label: "GRN / Receipt Note Number",
                  placeholder: grnOptional
                    ? "Leave blank for an automatic reference"
                    : "GRN-001",
                },
                {
                  key: "vendorName",
                  label: "Vendor Name",
                  placeholder: "Supplier Name",
                },
              ].map((field) => (
                <label key={field.key}>
                  <span className={labelClass}>
                    {field.label}
                    {field.key === "grnNo" && grnOptional
                      ? " (Optional)"
                      : " *"}
                  </span>

                  <input
                    type="text"
                    className={fieldClass}
                    value={details[field.key]}
                    placeholder={field.placeholder}
                    onChange={(event) =>
                      updateDetails(field.key, event.target.value)
                    }
                  />
                </label>
              ))}

              <label>
                <span className={labelClass}>Receipt Date *</span>

                <input
                  type="date"
                  className={fieldClass}
                  value={details.receiptDate}
                  onChange={(event) =>
                    updateDetails("receiptDate", event.target.value)
                  }
                />
              </label>

              <label className="md:col-span-2">
                <span className={labelClass}>Remarks</span>

                <textarea
                  rows={2}
                  className={fieldClass}
                  placeholder="Optional receipt remarks"
                  value={details.remarks}
                  onChange={(event) =>
                    updateDetails("remarks", event.target.value)
                  }
                />
              </label>
            </div>
          </section>

          {/* ==============================
              EXCEL IMPORT
          ============================== */}

          {mode === "excel" ? (
            <section className="rounded-3xl border border-slate-100 bg-white p-5 shadow-sm md:p-6">
              <h2 className="mb-1 flex items-center gap-2 text-lg font-bold text-[#001B54]">
                <UploadCloud size={21} />
                Upload Inventory Excel
              </h2>

              <p className="mb-5 text-sm text-slate-500">
                Item Code, Item Description, UOM and the selected quantity
                column are required. Category is optional.
              </p>

              <div className="grid gap-5 lg:grid-cols-2">
                <label className="flex min-h-44 cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#C5A45D]/60 bg-[#FFFCF4] p-5 text-center hover:bg-amber-50">
                  <UploadCloud size={35} className="mb-3 text-[#A17C2C]" />

                  <span className="max-w-full break-all font-semibold text-[#001B54]">
                    {file ? file.name : "Choose Excel File"}
                  </span>

                  <span className="mt-2 text-xs text-slate-500">
                    .xlsx file · Maximum 5 MB
                  </span>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx"
                    className="hidden"
                    onChange={handleFileChange}
                  />
                </label>

                <div className="rounded-2xl bg-slate-50 p-5">
                  <label className={labelClass}>
                    Quantity to ADD from Excel
                  </label>

                  <select
                    className={fieldClass}
                    value={quantityColumn}
                    onChange={(event) => {
                      setPreview([]);
                      setPreviewLoading(Boolean(file));
                      setQuantityColumn(event.target.value);
                    }}
                  >
                    {quantityOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>

                  <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">
                    <strong>Important:</strong> Quantities are added to existing
                    stock, not replaced. Zero quantities can register new
                    material masters. Do not import old stock balances as a new
                    receipt.
                  </div>
                </div>
              </div>

              {previewLoading && (
                <div className="mt-5 flex items-center gap-2 text-sm text-slate-500">
                  <Loader2 size={18} className="animate-spin" />
                  Reading Excel file...
                </div>
              )}

              {previewError && (
                <div className="mt-5 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                  <AlertCircle size={20} className="shrink-0" />

                  <div>
                    <p className="font-bold">Excel Preview Failed</p>

                    <p className="mt-1">{previewError}</p>
                  </div>
                </div>
              )}

              {preview.length > 0 && (
                <div className="mt-6">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-bold text-[#001B54]">
                        Import Preview
                      </h3>

                      <p className="text-xs text-slate-500">
                        Verify materials before confirming.
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <span className="rounded-full bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700">
                        {preview.length} Items
                      </span>

                      <span className="rounded-full bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-700">
                        {zeroQuantityItems} Zero Qty
                      </span>

                      <span className="rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700">
                        +{formatQty(previewQuantity)} Total Qty
                      </span>
                    </div>
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full min-w-[750px] text-left text-sm">
                      <thead className="bg-[#001B54] text-white">
                        <tr>
                          {[
                            "Item Code",
                            "Description",
                            "Category Handling",
                            "UOM",
                            "Add Qty",
                          ].map((heading) => (
                            <th key={heading} className="px-4 py-3">
                              {heading}
                            </th>
                          ))}
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-slate-100">
                        {preview.slice(0, 25).map((row) => {
                          const existing = inventory.find(
                            (item) => item.itemCode === row.itemCode,
                          );

                          return (
                            <tr key={row.rowNumber}>
                              <td className="px-4 py-3 font-semibold text-[#001B54]">
                                {row.itemCode}
                              </td>

                              <td className="px-4 py-3">{row.itemName}</td>

                              <td className="px-4 py-3">
                                {existing ? (
                                  <span className="text-xs font-semibold text-blue-700">
                                    {getCategory(existing)}
                                  </span>
                                ) : (
                                  <span className="text-xs text-amber-700">
                                    New: Uncategorized
                                  </span>
                                )}
                              </td>

                              <td className="px-4 py-3">{row.unit}</td>

                              <td className="px-4 py-3 font-bold text-emerald-700">
                                +{formatQty(row.quantity)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {preview.length > 25 && (
                    <p className="mt-2 text-xs text-slate-500">
                      Showing first 25 items. All validated rows will be
                      imported.
                    </p>
                  )}
                </div>
              )}
            </section>
          ) : (
            /* ============================
               MANUAL STOCK INWARD
            ============================ */

            <section className="rounded-3xl border border-slate-100 bg-white p-5 shadow-sm md:p-6">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-[#001B54]">
                    Manual Stock Inward
                  </h2>

                  <p className="text-xs text-slate-500">
                    Add multiple existing or new materials under one receipt.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void loadInventory();
                      void loadCategories();
                    }}
                    disabled={inventoryLoading}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-semibold text-slate-600"
                  >
                    <RefreshCw
                      size={16}
                      className={inventoryLoading ? "animate-spin" : ""}
                    />
                    Refresh
                  </button>

                  <button
                    type="button"
                    onClick={addRow}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#001B54] px-4 py-2.5 text-sm font-semibold text-white"
                  >
                    <Plus size={17} />
                    Add Item
                  </button>
                </div>
              </div>

              {inventoryError && (
                <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  {inventoryError}
                </div>
              )}

              <div className="mb-5 rounded-xl border border-blue-100 bg-blue-50 p-4 text-xs leading-5 text-blue-800">
                <strong>Existing Item:</strong> Search and select any registered
                material, including out-of-stock items. Enter only the incoming
                quantity.
                <br />
                <strong>New Item:</strong> Register a new material with complete
                details.
              </div>

              <div className="space-y-5">
                {rows.map((row, index) => {
                  const selectedItem =
                    row.itemType === "existing" ? getSelectedItem(row) : null;

                  const matches =
                    row.itemType === "existing" ? searchInventory(row) : [];

                  return (
                    <div
                      key={row.rowId}
                      className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 md:p-5"
                    >
                      {/* ITEM HEADER */}

                      <div className="mb-4 flex items-center justify-between">
                        <span className="text-sm font-bold text-[#001B54]">
                          Item {index + 1}
                        </span>

                        {rows.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeRow(row.rowId)}
                            className="rounded-lg p-2 text-red-600 hover:bg-red-50"
                            aria-label="Remove item"
                          >
                            <Trash2 size={18} />
                          </button>
                        )}
                      </div>

                      {/* EXISTING / NEW TOGGLE */}

                      <div className="mb-5 grid gap-2 sm:grid-cols-2">
                        {[
                          [
                            "existing",
                            "Existing Item",
                            "Replenish registered material",
                          ],
                          ["new", "New Item", "Register a new material"],
                        ].map(([type, title, description]) => (
                          <button
                            key={type}
                            type="button"
                            onClick={() => changeItemType(row.rowId, type)}
                            className={`rounded-xl border p-3 text-left transition ${
                              row.itemType === type
                                ? "border-[#C5A45D] bg-[#FFF9EA]"
                                : "border-slate-200 bg-white"
                            }`}
                          >
                            <p className="text-sm font-bold text-[#001B54]">
                              {title}
                            </p>

                            <p className="mt-1 text-xs text-slate-500">
                              {description}
                            </p>
                          </button>
                        ))}
                      </div>

                      {row.itemType === "existing" ? (
                        <>
                          {/* INVENTORY SEARCH */}

                          <div className="relative mb-4">
                            <label className={labelClass}>
                              Search Item Code / Name *
                            </label>

                            <div className="relative">
                              <Search
                                size={18}
                                className="absolute left-3 top-3.5 text-slate-400"
                              />

                              <input
                                type="text"
                                className={`${fieldClass} pl-10 pr-10`}
                                placeholder="Search e.g. CAR-001 or Door Handle"
                                value={row.search}
                                onFocus={() =>
                                  setRows((old) =>
                                    old.map((entry) => ({
                                      ...entry,
                                      searchOpen:
                                        entry.rowId === row.rowId &&
                                        !entry.itemCode,
                                    })),
                                  )
                                }
                                onBlur={() =>
                                  updateRow(row.rowId, "searchOpen", false)
                                }
                                onChange={(event) =>
                                  updateSearch(row.rowId, event.target.value)
                                }
                                onKeyDown={(event) => {
                                  if (event.key === "Escape") {
                                    updateRow(row.rowId, "searchOpen", false);
                                  }

                                  if (event.key === "Enter") {
                                    event.preventDefault();

                                    if (
                                      row.searchOpen &&
                                      matches.length === 1
                                    ) {
                                      selectInventoryItem(
                                        row.rowId,
                                        matches[0],
                                      );
                                    }
                                  }
                                }}
                              />

                              {row.search && (
                                <button
                                  type="button"
                                  onClick={() => clearSelectedItem(row.rowId)}
                                  className="absolute right-3 top-3.5 text-slate-400"
                                >
                                  <X size={18} />
                                </button>
                              )}
                            </div>

                            {/* SEARCH RESULTS */}

                            {row.searchOpen && (
                              <div className="absolute z-30 mt-2 max-h-80 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
                                {inventoryLoading ? (
                                  <div className="flex items-center gap-2 p-4 text-sm text-slate-500">
                                    <Loader2
                                      size={16}
                                      className="animate-spin"
                                    />
                                    Loading inventory...
                                  </div>
                                ) : matches.length ? (
                                  matches.map((item) => {
                                    const status = getStockStatus(
                                      item.currentStock,
                                      item.minimumStock,
                                    );

                                    return (
                                      <button
                                        key={item._id}
                                        type="button"
                                        onMouseDown={(event) =>
                                          event.preventDefault()
                                        }
                                        onClick={() =>
                                          selectInventoryItem(row.rowId, item)
                                        }
                                        className="flex w-full items-center justify-between gap-3 border-b border-slate-100 p-3 text-left hover:bg-blue-50"
                                      >
                                        <div>
                                          <p className="text-sm font-bold text-[#001B54]">
                                            {item.itemCode}
                                          </p>

                                          <p className="text-sm text-slate-700">
                                            {item.itemName}
                                          </p>

                                          <p className="text-xs text-slate-500">
                                            {getCategory(item)}
                                          </p>
                                        </div>

                                        <div className="shrink-0 text-right">
                                          <p className="text-sm font-bold text-slate-700">
                                            {formatQty(item.currentStock)}{" "}
                                            {item.unit}
                                          </p>

                                          <span
                                            className={`rounded-full px-2 py-1 text-[10px] font-bold ${statusClass(
                                              status,
                                            )}`}
                                          >
                                            {status}
                                          </span>
                                        </div>
                                      </button>
                                    );
                                  })
                                ) : (
                                  <p className="p-4 text-center text-sm text-slate-500">
                                    No matching inventory items found.
                                  </p>
                                )}
                              </div>
                            )}
                          </div>

                          {/* SELECTED ITEM DETAILS */}

                          {selectedItem && (
                            <>
                              <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50 p-3 text-sm font-semibold text-emerald-700">
                                <CheckCircle2 size={17} />
                                Existing inventory item selected
                              </div>

                              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                                {[
                                  ["Item Code", selectedItem.itemCode],
                                  [
                                    "Description",
                                    selectedItem.itemDescription ||
                                      selectedItem.itemName,
                                  ],
                                  ["Category", getCategory(selectedItem)],
                                  ["UOM", selectedItem.unit],
                                ].map(([label, value]) => (
                                  <label key={label}>
                                    <span className={labelClass}>{label}</span>

                                    <input
                                      className={`${fieldClass} !bg-slate-100`}
                                      value={value || "—"}
                                      readOnly
                                    />
                                  </label>
                                ))}
                              </div>

                              {getCategory(selectedItem) ===
                                "Uncategorized" && (
                                <p className="mt-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
                                  This item has no assigned category. Stock
                                  inward is allowed. Assign a category later in
                                  Inventory Management.
                                </p>
                              )}

                              <div className="mt-4 max-w-sm">
                                <label className={labelClass}>
                                  Incoming Quantity *
                                </label>

                                <input
                                  type="number"
                                  min="0.001"
                                  step="0.001"
                                  className={fieldClass}
                                  placeholder="Enter received quantity"
                                  value={row.quantity}
                                  onChange={(event) =>
                                    updateRow(
                                      row.rowId,
                                      "quantity",
                                      event.target.value,
                                    )
                                  }
                                />
                              </div>

                              <StockSummary
                                currentStock={selectedItem.currentStock}
                                quantity={row.quantity}
                                unit={selectedItem.unit}
                                minimumStock={selectedItem.minimumStock}
                              />
                            </>
                          )}

                          {row.itemCode && !selectedItem && (
                            <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">
                              Selected item is unavailable. Refresh and select
                              again.
                            </p>
                          )}
                        </>
                      ) : (
                        /* ==================
                           NEW ITEM FORM
                        ================== */

                        <>
                          <div className="grid gap-4 md:grid-cols-2">
                            <label>
                              <span className={labelClass}>Item Code *</span>

                              <input
                                className={fieldClass}
                                placeholder="e.g. ELE-005"
                                value={row.itemCode}
                                onChange={(event) =>
                                  updateRow(
                                    row.rowId,
                                    "itemCode",
                                    event.target.value.toUpperCase(),
                                  )
                                }
                              />
                            </label>

                            <label>
                              <span className={labelClass}>
                                Item Description *
                              </span>

                              <input
                                className={fieldClass}
                                placeholder="e.g. LED Tube Light"
                                value={row.itemName}
                                onChange={(event) =>
                                  updateRow(
                                    row.rowId,
                                    "itemName",
                                    event.target.value,
                                  )
                                }
                              />
                            </label>

                            <label>
                              <span className={labelClass}>Category *</span>

                              <select
                                className={fieldClass}
                                value={row.category}
                                onChange={(event) =>
                                  updateRow(
                                    row.rowId,
                                    "category",
                                    event.target.value,
                                  )
                                }
                              >
                                <option value="">
                                  Select Store Manager Category
                                </option>

                                {categories.map((category) => (
                                  <option key={category} value={category}>
                                    {category}
                                  </option>
                                ))}
                              </select>

                              <p className="mt-1 text-xs text-slate-500">
                                Create new categories in Add Inventory.
                              </p>
                            </label>

                            <label>
                              <span className={labelClass}>UOM *</span>

                              <input
                                className={fieldClass}
                                placeholder="e.g. PCS, Nos, KG, METER"
                                value={row.unit}
                                onChange={(event) =>
                                  updateRow(
                                    row.rowId,
                                    "unit",
                                    event.target.value,
                                  )
                                }
                              />
                            </label>

                            <label>
                              <span className={labelClass}>
                                Incoming Quantity *
                              </span>

                              <input
                                type="number"
                                min="0.001"
                                step="0.001"
                                className={fieldClass}
                                placeholder="Enter quantity"
                                value={row.quantity}
                                onChange={(event) =>
                                  updateRow(
                                    row.rowId,
                                    "quantity",
                                    event.target.value,
                                  )
                                }
                              />
                            </label>
                          </div>

                          {categoryError && (
                            <p className="mt-3 rounded-xl bg-red-50 p-3 text-xs text-red-700">
                              {categoryError}
                            </p>
                          )}

                          {!categoryError && !categories.length && (
                            <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
                              No categories available. Create a category in Add
                              Inventory first.
                            </p>
                          )}

                          <StockSummary
                            currentStock={0}
                            quantity={row.quantity}
                            unit={row.unit}
                            minimumStock={5}
                          />
                        </>
                      )}
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={addRow}
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 p-4 text-sm font-semibold text-[#001B54] hover:border-[#C5A45D] hover:bg-amber-50"
              >
                <Plus size={18} />
                Add Another Material
              </button>
            </section>
          )}
        </fieldset>

        {/* ==================================
            CONFIRM STOCK INWARD
        ================================== */}

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E7D8B7] bg-[#FFF9EA] p-4">
          <div>
            <p className="font-bold text-[#001B54]">Additive Stock Update</p>

            <p className="mt-1 text-xs text-slate-600">
              Existing stock + received quantity = updated stock balance.
            </p>

            {mode === "manual" && (
              <p className="mt-1 text-xs font-semibold text-slate-700">
                {rows.length} material row(s) under one receipt.
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={resetForm}
              disabled={submitting}
              className="rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700 disabled:opacity-50"
            >
              Reset
            </button>

            <button
              type="submit"
              disabled={
                submitting ||
                (mode === "excel" &&
                  (previewLoading ||
                    !file ||
                    !preview.length ||
                    Boolean(previewError))) ||
                (mode === "manual" &&
                  (inventoryLoading || Boolean(inventoryError)))
              }
              className="inline-flex items-center gap-2 rounded-xl bg-[#001B54] px-5 py-3 text-sm font-bold text-white shadow-lg disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 size={18} className="animate-spin" />
              ) : (
                <ArrowDownToLine size={18} />
              )}

              {submitting ? "Saving Stock..." : "Confirm Stock Inward"}
            </button>
          </div>
        </div>
      </form>

      {/* ==================================
          SUCCESS RESPONSE
      ================================== */}

      {result && (
        <div className="rounded-3xl border border-emerald-200 bg-emerald-50 p-5">
          <div className="flex items-center gap-2 font-bold text-emerald-800">
            <CheckCircle2 size={20} />
            Stock Inward Successful
          </div>

          <p className="mt-2 text-sm text-emerald-900">
            Inward No: <strong>{result.inwardNo}</strong>
          </p>

          <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
            {[
              ["Items", result.totalRows],
              ["New Items", result.newItems],
              ["Updated Items", result.updatedItems],
              ["Added Qty", result.totalQuantity],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl bg-white p-3">
                <p className="text-xs text-slate-500">{label}</p>

                <p className="mt-1 text-xl font-bold text-[#001B54]">
                  {formatQty(value)}
                </p>
              </div>
            ))}
          </div>

          {Number(result.zeroStockMasters || 0) > 0 && (
            <p className="mt-3 text-xs font-semibold text-emerald-800">
              {result.zeroStockMasters} new zero-stock material(s) registered.
            </p>
          )}

          {/* UPDATED STOCK DETAILS */}

          {Array.isArray(result.items) && result.items.length > 0 && (
            <div className="mt-5 overflow-x-auto rounded-xl border border-emerald-200 bg-white">
              <table className="w-full min-w-[650px] text-left text-sm">
                <thead className="bg-emerald-100 text-emerald-900">
                  <tr>
                    {[
                      "Item Code",
                      "Description",
                      "Before",
                      "Added",
                      "After",
                    ].map((heading) => (
                      <th key={heading} className="px-4 py-3">
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {result.items.map((item, index) => (
                    <tr key={`${item.itemCode}-${index}`}>
                      <td className="px-4 py-3 font-semibold">
                        {item.itemCode}
                      </td>

                      <td className="px-4 py-3">{item.itemName}</td>

                      <td className="px-4 py-3">
                        {formatQty(item.stockBefore)} {item.unit}
                      </td>

                      <td className="px-4 py-3 font-semibold text-blue-700">
                        +{formatQty(item.quantity)}
                      </td>

                      <td className="px-4 py-3 font-bold text-emerald-700">
                        {formatQty(item.stockAfter)} {item.unit}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ==================================
          STOCK INWARD HISTORY
      ================================== */}

      <section className="rounded-3xl border border-slate-100 bg-white p-5 shadow-sm md:p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-[#001B54]">
              <History size={21} />
              Stock Inward History
            </h2>

            <p className="mt-1 text-xs text-slate-500">
              Bill numbers, vendors, receipts and imported quantities.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadHistory()}
            disabled={historyLoading}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700"
          >
            <RefreshCw
              size={16}
              className={historyLoading ? "animate-spin" : ""}
            />
            Refresh
          </button>
        </div>

        <div className="relative mb-5 max-w-sm">
          <Search
            size={17}
            className="absolute left-3 top-3.5 text-slate-400"
          />

          <input
            className={`${fieldClass} pl-10`}
            placeholder="Search bill, GRN or vendor"
            value={historySearch}
            onChange={(event) => setHistorySearch(event.target.value)}
          />
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full min-w-[850px] text-left text-sm">
            <thead className="bg-slate-100 text-slate-700">
              <tr>
                {[
                  "Inward No.",
                  "Receipt Date",
                  "Bill No.",
                  "GRN No.",
                  "Vendor",
                  "Source",
                  "Items",
                  "Quantity",
                ].map((title) => (
                  <th key={title} className="px-4 py-3 font-semibold">
                    {title}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {filteredHistory.map((entry) => (
                <tr key={entry._id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-semibold text-[#001B54]">
                    {entry.inwardNo}
                  </td>

                  <td className="px-4 py-3">{formatDate(entry.receiptDate)}</td>

                  <td className="px-4 py-3">{entry.billNo}</td>

                  <td className="px-4 py-3">{entry.grnNo}</td>

                  <td className="px-4 py-3">{entry.vendorName}</td>

                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                        entry.source === "EXCEL"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-blue-50 text-blue-700"
                      }`}
                    >
                      {entry.source}
                    </span>
                  </td>

                  <td className="px-4 py-3">{entry.totalItems}</td>

                  <td className="px-4 py-3 font-bold">
                    {formatQty(entry.totalQuantity)}
                  </td>
                </tr>
              ))}

              {!filteredHistory.length && (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-10 text-center text-slate-500"
                  >
                    {historyLoading
                      ? "Loading inward history..."
                      : "No stock inward history found."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <p className="mt-3 flex items-center gap-2 text-xs text-slate-400">
          <Clock3 size={14} />
          Latest inward transactions are shown first.
        </p>
      </section>
    </div>
  );
}
