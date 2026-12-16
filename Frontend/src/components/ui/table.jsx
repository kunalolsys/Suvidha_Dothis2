import * as React from "react";
import { createPortal } from "react-dom";
import {
  GripVertical,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Pin,
  PinOff,
  Settings2,
  Check,
  RotateCcw,
  Loader2,
  Inbox,
} from "lucide-react";
import { cn } from "../../lib/utils";

const TableDragContext = React.createContext(null);

// Helper to extract readable column label from TableHead props/children
function extractHeadLabel(cell, fallbackIdx) {
  if (!cell || !cell.props) return `Column ${fallbackIdx + 1}`;
  if (cell.props.columnLabel) return String(cell.props.columnLabel).trim();

  const extractText = (node) => {
    if (typeof node === "string" || typeof node === "number") {
      return String(node);
    }
    if (Array.isArray(node)) {
      return node.map(extractText).join(" ").trim();
    }
    if (React.isValidElement(node) && node.props?.children) {
      return extractText(node.props.children);
    }
    return "";
  };

  const text = extractText(cell.props.children).trim();
  return text || `Column ${fallbackIdx + 1}`;
}

function Table({
  className,
  storageKey,
  movable = true,
  stickyActions = true,
  allowPinning = true,
  showColumnSettings = true,
  isLoading = false,
  loadingText = "Loading records...",
  emptyMessage = "No records found",
  defaultRows = 10, // Default 10 rows height
  fixedHeight = true, // By default locked height so 50/100 rows scroll inside table
  sortConfig,
  onSort,
  ...props
}) {
  const containerRef = React.useRef(null);
  const settingsBtnRef = React.useRef(null);
  const settingsMenuRef = React.useRef(null);
  const headerRefs = React.useRef({});
  const [colWidths, setColWidths] = React.useState({});
  const [actionColIdx, setActionColIdx] = React.useState(null);
  const [colMeta, setColMeta] = React.useState({});
  const [totalColumnCount, setTotalColumnCount] = React.useState(0);
  const [settingsOpen, setSettingsOpen] = React.useState(false);
  const [menuCoords, setMenuCoords] = React.useState({ top: 0, left: 0 });
  const [menuDragOrigIdx, setMenuDragOrigIdx] = React.useState(null);
  const [menuDragOverOrigIdx, setMenuDragOverOrigIdx] = React.useState(null);
  const [scrollState, setScrollState] = React.useState({
    canScrollLeft: false,
    canScrollRight: false,
  });

  // 40px sticky header + 38px per row (10 rows = 420px consistent height)
  const computedHeightPx = 40 + defaultRows * 38;

  // Saved column order
  const [columnOrder, setColumnOrder] = React.useState(() => {
    if (!storageKey) return null;
    try {
      const saved = localStorage.getItem(`table_col_order_${storageKey}`);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  // Saved user pins: { [originalColIdx]: "left" | "right" | null }
  const [pinnedCols, setPinnedCols] = React.useState(() => {
    if (!storageKey) return {};
    try {
      const saved = localStorage.getItem(`table_col_pins_${storageKey}`);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  // Saved hidden columns: { [originalColIdx]: true }
  const [hiddenCols, setHiddenCols] = React.useState(() => {
    if (!storageKey) return {};
    try {
      const saved = localStorage.getItem(`table_col_hidden_${storageKey}`);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  // Prop-level default pins reported by TableHead: { [originalColIdx]: "left" | "right" }
  const [defaultPins, setDefaultPins] = React.useState({});

  // Register ALL columns (both visible & hidden) from header row
  const syncAllHeaderColumns = React.useCallback((allLabelsMap) => {
    setColMeta((prev) => {
      const prevKeys = Object.keys(prev);
      const nextKeys = Object.keys(allLabelsMap);
      if (
        prevKeys.length === nextKeys.length &&
        nextKeys.every((k) => prev[k] === allLabelsMap[k])
      ) {
        return prev;
      }
      return allLabelsMap;
    });
  }, []);

  const registerDefaultPin = React.useCallback((origIdx, side) => {
    setDefaultPins((prev) => {
      if (prev[origIdx] === side) return prev;
      const next = { ...prev };
      if (side) next[origIdx] = side;
      else delete next[origIdx];
      return next;
    });
  }, []);

  const registerActionColumn = React.useCallback((origIdx) => {
    setActionColIdx((prev) => (prev === origIdx ? prev : origIdx));
  }, []);

  const toggleColumnVisibility = React.useCallback(
    (origIdx) => {
      setHiddenCols((prev) => {
        const totalRegistered = Object.keys(colMeta).length;
        const currentlyHiddenCount = Object.values(prev).filter(Boolean).length;
        const isCurrentlyHidden = Boolean(prev[origIdx]);

        // Prevent hiding the last remaining visible column
        if (
          !isCurrentlyHidden &&
          totalRegistered > 0 &&
          totalRegistered - currentlyHiddenCount <= 1
        ) {
          return prev;
        }

        const next = { ...prev };
        if (isCurrentlyHidden) {
          delete next[origIdx];
        } else {
          next[origIdx] = true;
        }

        if (storageKey) {
          try {
            localStorage.setItem(
              `table_col_hidden_${storageKey}`,
              JSON.stringify(next),
            );
          } catch {
            // ignore storage errors
          }
        }
        return next;
      });
    },
    [storageKey, colMeta],
  );

  const showAllColumns = React.useCallback(() => {
    setHiddenCols({});
    if (storageKey) {
      try {
        localStorage.removeItem(`table_col_hidden_${storageKey}`);
      } catch {
        // ignore storage errors
      }
    }
  }, [storageKey]);

  const resetTableLayout = React.useCallback(() => {
    setHiddenCols({});
    setPinnedCols({});
    setColumnOrder(null);
    if (storageKey) {
      try {
        localStorage.removeItem(`table_col_hidden_${storageKey}`);
        localStorage.removeItem(`table_col_pins_${storageKey}`);
        localStorage.removeItem(`table_col_order_${storageKey}`);
      } catch {
        // ignore storage errors
      }
    }
  }, [storageKey]);

  const togglePinColumn = React.useCallback(
    (origIdx, side) => {
      setPinnedCols((prev) => {
        const current = prev[origIdx] ?? defaultPins[origIdx] ?? null;
        const next = { ...prev };
        if (current === side || side === null) {
          next[origIdx] = null;
        } else {
          next[origIdx] = side;
        }
        if (storageKey) {
          try {
            localStorage.setItem(
              `table_col_pins_${storageKey}`,
              JSON.stringify(next),
            );
          } catch {
            // ignore storage errors
          }
        }
        return next;
      });
    },
    [storageKey, defaultPins],
  );

  // Effective pin state per original column index
  const getEffectivePin = React.useCallback(
    (origIdx, totalCols, isActionsCol = false) => {
      if (Object.prototype.hasOwnProperty.call(pinnedCols, origIdx)) {
        return pinnedCols[origIdx];
      }
      if (defaultPins[origIdx]) {
        return defaultPins[origIdx];
      }
      if (
        stickyActions &&
        (isActionsCol || origIdx === actionColIdx) &&
        origIdx === totalCols - 1 &&
        totalCols > 2
      ) {
        return "right";
      }
      return null;
    },
    [pinnedCols, defaultPins, stickyActions, actionColIdx],
  );

  const [draggedIndex, setDraggedIndex] = React.useState(null);
  const [dragOverIndex, setDragOverIndex] = React.useState(null);

  const updateScrollAndWidths = React.useCallback(() => {
    const el = containerRef.current;
    if (el) {
      setScrollState({
        canScrollLeft: el.scrollLeft > 1,
        canScrollRight: el.scrollWidth - el.clientWidth - el.scrollLeft > 1,
      });
    }

    const nextWidths = {};
    Object.entries(headerRefs.current).forEach(([idx, node]) => {
      if (node) nextWidths[idx] = node.getBoundingClientRect().width;
    });
    setColWidths((prev) => {
      const same =
        Object.keys(nextWidths).length === Object.keys(prev).length &&
        Object.keys(nextWidths).every(
          (k) => Math.abs((prev[k] || 0) - nextWidths[k]) < 0.5,
        );
      return same ? prev : nextWidths;
    });
  }, []);

  React.useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    updateScrollAndWidths();
    el.addEventListener("scroll", updateScrollAndWidths, { passive: true });
    window.addEventListener("resize", updateScrollAndWidths);

    let observer;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(updateScrollAndWidths);
      observer.observe(el);
      if (el.firstElementChild) observer.observe(el.firstElementChild);
    }

    return () => {
      el.removeEventListener("scroll", updateScrollAndWidths);
      window.removeEventListener("resize", updateScrollAndWidths);
      if (observer) observer.disconnect();
    };
  }, [updateScrollAndWidths, hiddenCols]);

  const updateMenuPosition = React.useCallback(() => {
    if (!settingsBtnRef.current) return;
    const rect = settingsBtnRef.current.getBoundingClientRect();
    const menuWidth = 256;
    const left = Math.min(
      Math.max(12, rect.right - menuWidth),
      window.innerWidth - menuWidth - 12,
    );
    const top = rect.bottom + 6;
    setMenuCoords({ top, left });
  }, []);

  React.useEffect(() => {
    if (!settingsOpen) return;
    updateMenuPosition();

    const handleClickOutside = (e) => {
      if (
        settingsMenuRef.current?.contains(e.target) ||
        settingsBtnRef.current?.contains(e.target)
      ) {
        return;
      }
      setSettingsOpen(false);
    };
    const handleEsc = (e) => {
      if (e.key === "Escape") setSettingsOpen(false);
    };

    window.addEventListener("resize", updateMenuPosition);
    window.addEventListener("scroll", updateMenuPosition, true);
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      window.removeEventListener("resize", updateMenuPosition);
      window.removeEventListener("scroll", updateMenuPosition, true);
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [settingsOpen, updateMenuPosition]);

  // Reorder by original column indices (Settings Popover drag-and-drop)
  const reorderByOrigIndex = React.useCallback(
    (fromOrigIdx, toOrigIdx, totalCols) => {
      if (
        fromOrigIdx === null ||
        toOrigIdx === null ||
        fromOrigIdx === toOrigIdx ||
        fromOrigIdx < 0 ||
        toOrigIdx < 0
      ) {
        return;
      }

      setColumnOrder((prev) => {
        const currentOrder =
          prev && prev.length === totalCols
            ? [...prev]
            : Array.from({ length: totalCols }, (_, i) => i);

        const fromPos = currentOrder.indexOf(fromOrigIdx);
        const toPos = currentOrder.indexOf(toOrigIdx);
        if (fromPos === -1 || toPos === -1) return currentOrder;

        const [moved] = currentOrder.splice(fromPos, 1);
        currentOrder.splice(toPos, 0, moved);

        if (storageKey) {
          try {
            localStorage.setItem(
              `table_col_order_${storageKey}`,
              JSON.stringify(currentOrder),
            );
          } catch {
            // ignore storage errors
          }
        }
        return currentOrder;
      });
    },
    [storageKey],
  );

  // Reorder by visible visual indices (TableHead direct drag-and-drop)
  const reorderColumns = React.useCallback(
    (fromVisualIdx, toVisualIdx, totalCols) => {
      if (
        fromVisualIdx === null ||
        toVisualIdx === null ||
        fromVisualIdx === toVisualIdx ||
        fromVisualIdx < 0 ||
        toVisualIdx < 0
      ) {
        return;
      }

      setColumnOrder((prev) => {
        const currentOrder =
          prev && prev.length === totalCols
            ? [...prev]
            : Array.from({ length: totalCols }, (_, i) => i);

        const visibleOrder = currentOrder.filter((idx) => !hiddenCols[idx]);
        const fromOrig = visibleOrder[fromVisualIdx];
        const toOrig = visibleOrder[toVisualIdx];

        const fromPos = currentOrder.indexOf(fromOrig);
        const toPos = currentOrder.indexOf(toOrig);
        if (fromPos === -1 || toPos === -1) return currentOrder;

        const [moved] = currentOrder.splice(fromPos, 1);
        currentOrder.splice(toPos, 0, moved);

        if (storageKey) {
          try {
            localStorage.setItem(
              `table_col_order_${storageKey}`,
              JSON.stringify(currentOrder),
            );
          } catch {
            // ignore storage errors
          }
        }
        return currentOrder;
      });
    },
    [storageKey, hiddenCols],
  );

  const registeredEntries = React.useMemo(() => {
    const entries = Object.entries(colMeta).map(([idx, label]) => ({
      origIdx: Number(idx),
      label,
    }));

    if (columnOrder && columnOrder.length === entries.length) {
      const orderMap = new Map(columnOrder.map((orig, pos) => [orig, pos]));
      return entries.sort(
        (a, b) =>
          (orderMap.get(a.origIdx) ?? a.origIdx) -
          (orderMap.get(b.origIdx) ?? b.origIdx),
      );
    }

    return entries.sort((a, b) => a.origIdx - b.origIdx);
  }, [colMeta, columnOrder]);

  const hiddenCount = React.useMemo(
    () => registeredEntries.filter((c) => hiddenCols[c.origIdx]).length,
    [registeredEntries, hiddenCols],
  );

  const visibleColSpan = Math.max(
    1,
    (totalColumnCount || registeredEntries.length || 1) - hiddenCount,
  );

  return (
    <TableDragContext.Provider
      value={{
        movable,
        allowPinning,
        stickyActions,
        showColumnSettings,
        isLoading,
        loadingText,
        emptyMessage,
        visibleColSpan,
        setTotalColumnCount,
        settingsOpen,
        setSettingsOpen,
        settingsBtnRef,
        hiddenCount,
        headerRefs,
        colWidths,
        scrollState,
        columnOrder,
        hiddenCols,
        syncAllHeaderColumns,
        getEffectivePin,
        registerDefaultPin,
        registerActionColumn,
        togglePinColumn,
        draggedIndex,
        setDraggedIndex,
        dragOverIndex,
        setDragOverIndex,
        reorderColumns,
        sortConfig,
        onSort,
      }}
    >
      {/* Scoped Thin Scrollbar Styling */}
      <style>{`
        .table-thin-scrollbar {
          scrollbar-width: thin;
          scrollbar-color: #cbd5e1 #f8fafc;
        }
        .table-thin-scrollbar::-webkit-scrollbar {
          width: 6px;
          height: 6px;
        }
        .table-thin-scrollbar::-webkit-scrollbar-track {
          background: #f8fafc;
          border-radius: 9999px;
        }
        .table-thin-scrollbar::-webkit-scrollbar-thumb {
          background-color: #cbd5e1;
          border-radius: 9999px;
          border: 1px solid #f8fafc;
        }
        .table-thin-scrollbar::-webkit-scrollbar-thumb:hover {
          background-color: #94a3b8;
        }
        .table-thin-scrollbar::-webkit-scrollbar-thumb:active {
          background-color: #64748b;
        }
        .table-thin-scrollbar::-webkit-scrollbar-corner {
          background: transparent;
        }
      `}</style>

      <div
        ref={containerRef}
        data-slot="table-container"
        style={{
          minHeight: `${computedHeightPx}px`,
          ...(fixedHeight
            ? {
                height: `${computedHeightPx}px`,
                maxHeight: `${computedHeightPx}px`,
              }
            : {}),
        }}
        className="table-thin-scrollbar relative w-full overflow-auto rounded-xl border border-slate-200/90 bg-white shadow-2xs"
      >
        <table
          data-slot="table"
          className={cn(
            "w-full caption-bottom text-xs border-separate border-spacing-0",
            className,
          )}
          {...props}
        />
      </div>

      {/* Portal Column Visibility + Drag Reorder Menu */}
      {showColumnSettings &&
        settingsOpen &&
        registeredEntries.length > 0 &&
        createPortal(
          <div
            ref={settingsMenuRef}
            style={{
              position: "fixed",
              top: `${menuCoords.top}px`,
              left: `${menuCoords.left}px`,
              width: "256px",
              zIndex: 1200,
            }}
            className="rounded-xl border border-slate-200 bg-white shadow-2xl ring-1 ring-slate-900/10 overflow-hidden"
          >
            <div className="flex items-center justify-between px-3 py-2 bg-slate-900 text-slate-100">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider block leading-tight">
                  Columns ({registeredEntries.length - hiddenCount}/
                  {registeredEntries.length})
                </span>
                {movable && (
                  <span className="text-[10px] text-slate-400">
                    Drag to reorder • Check to show
                  </span>
                )}
              </div>
              {hiddenCount > 0 && (
                <button
                  type="button"
                  onClick={showAllColumns}
                  className="text-[11px] font-semibold text-indigo-300 hover:text-white cursor-pointer"
                >
                  Show all
                </button>
              )}
            </div>

            <div className="table-thin-scrollbar max-h-64 overflow-y-auto p-1.5 space-y-0.5">
              {registeredEntries.map(({ origIdx, label }) => {
                const isHidden = Boolean(hiddenCols[origIdx]);
                const isChecked = !isHidden;
                const isLastVisible =
                  isChecked && registeredEntries.length - hiddenCount <= 1;
                const isDraggingItem = menuDragOrigIdx === origIdx;
                const isDragOverItem =
                  menuDragOverOrigIdx === origIdx &&
                  menuDragOrigIdx !== null &&
                  menuDragOrigIdx !== origIdx;

                return (
                  <div
                    key={origIdx}
                    draggable={movable}
                    onDragStart={(e) => {
                      if (!movable) return;
                      setMenuDragOrigIdx(origIdx);
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData("text/plain", String(origIdx));
                    }}
                    onDragOver={(e) => {
                      if (!movable) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "move";
                      if (menuDragOverOrigIdx !== origIdx) {
                        setMenuDragOverOrigIdx(origIdx);
                      }
                    }}
                    onDrop={(e) => {
                      if (!movable) return;
                      e.preventDefault();
                      reorderByOrigIndex(
                        menuDragOrigIdx,
                        origIdx,
                        registeredEntries.length,
                      );
                      setMenuDragOrigIdx(null);
                      setMenuDragOverOrigIdx(null);
                    }}
                    onDragEnd={() => {
                      setMenuDragOrigIdx(null);
                      setMenuDragOverOrigIdx(null);
                    }}
                    className={cn(
                      "w-full flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-xs transition-all select-none",
                      isDraggingItem && "opacity-40 bg-indigo-50",
                      isDragOverItem &&
                        "border-t-2 border-t-indigo-600 bg-indigo-50/70",
                      !isDraggingItem && "hover:bg-slate-100",
                    )}
                  >
                    {movable && (
                      <span
                        title="Drag to reorder column"
                        className="text-slate-400 hover:text-slate-700 cursor-grab active:cursor-grabbing shrink-0"
                      >
                        <GripVertical className="h-3.5 w-3.5" />
                      </span>
                    )}

                    <label
                      className={cn(
                        "flex-1 min-w-0 flex items-center gap-2",
                        isLastVisible
                          ? "opacity-45 cursor-not-allowed"
                          : "cursor-pointer",
                        isChecked
                          ? "text-slate-800 font-medium"
                          : "text-slate-400",
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        disabled={isLastVisible}
                        onChange={() => toggleColumnVisibility(origIdx)}
                        className="sr-only"
                      />
                      <span
                        className={cn(
                          "h-4 w-4 rounded flex items-center justify-center border transition-colors shrink-0",
                          isChecked
                            ? "bg-indigo-600 border-indigo-600 text-white"
                            : "bg-white border-slate-300 text-transparent",
                        )}
                      >
                        <Check className="h-3 w-3 stroke-[3]" />
                      </span>
                      <span className="truncate">{label}</span>
                    </label>
                  </div>
                );
              })}
            </div>

            <div className="px-3 py-2 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
              <button
                type="button"
                onClick={resetTableLayout}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                Reset layout
              </button>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-700 cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>,
          document.body,
        )}
    </TableDragContext.Provider>
  );
}

function TableHeader({ className, ...props }) {
  return (
    <thead
      data-slot="table-header"
      className={cn(
        "sticky top-0 z-30 bg-slate-900 text-slate-100 [&_tr]:border-b-0",
        className,
      )}
      {...props}
    />
  );
}

function TableBody({
  className,
  children,
  isLoading: bodyIsLoading,
  loadingText: bodyLoadingText,
  emptyMessage: bodyEmptyMessage,
  ...props
}) {
  const ctx = React.useContext(TableDragContext);
  const loading = bodyIsLoading ?? ctx?.isLoading ?? false;
  const loaderLabel =
    bodyLoadingText ?? ctx?.loadingText ?? "Loading records...";
  const emptyText = bodyEmptyMessage ?? ctx?.emptyMessage ?? "No records found";
  const colSpan = ctx?.visibleColSpan || 1;

  const hasRows = React.useMemo(() => {
    let count = 0;
    const walk = (node) => {
      React.Children.forEach(node, (child) => {
        if (!child) return;
        if (child.type === React.Fragment || Array.isArray(child)) {
          walk(child.props?.children ?? child);
        } else if (React.isValidElement(child)) {
          count += 1;
        }
      });
    };
    walk(children);
    return count > 0;
  }, [children]);

  return (
    <tbody
      data-slot="table-body"
      className={cn("[&_tr:last-child>td]:border-b-0", className)}
      {...props}
    >
      {loading ? (
        <tr>
          <td
            colSpan={colSpan}
            className="px-4 py-16 text-center text-xs text-slate-500 bg-white"
          >
            <div className="inline-flex items-center justify-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
              <span className="font-medium text-slate-600">{loaderLabel}</span>
            </div>
          </td>
        </tr>
      ) : hasRows ? (
        children
      ) : (
        <tr>
          <td
            colSpan={colSpan}
            className="px-4 py-16 text-center text-xs text-slate-500 bg-white"
          >
            <div className="inline-flex flex-col items-center justify-center gap-1.5">
              <Inbox className="h-5 w-5 text-slate-300" />
              <span className="font-medium text-slate-500">{emptyText}</span>
            </div>
          </td>
        </tr>
      )}
    </tbody>
  );
}

function TableFooter({ className, ...props }) {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn(
        "sticky bottom-0 z-20 bg-slate-50 border-t border-slate-200 font-medium text-slate-700 [&>tr]:last:border-b-0",
        className,
      )}
      {...props}
    />
  );
}

function TableRow({ className, children, ...props }) {
  const ctx = React.useContext(TableDragContext);

  const cells = React.useMemo(() => {
    const flat = [];
    const collect = (node) => {
      React.Children.forEach(node, (child) => {
        if (!child) return;
        if (child.type === React.Fragment) {
          collect(child.props.children);
        } else if (Array.isArray(child)) {
          collect(child);
        } else if (React.isValidElement(child)) {
          flat.push(child);
        }
      });
    };
    collect(children);
    return flat;
  }, [children]);

  const totalCols = cells.length;

  // Detect if this row is the header row & register ALL columns even if hidden
  const isHeaderRow = React.useMemo(
    () =>
      cells.some(
        (c) => c?.type === TableHead || c?.props?.sortKey !== undefined,
      ),
    [cells],
  );

  React.useEffect(() => {
    if (totalCols > 1 && ctx?.setTotalColumnCount) {
      ctx.setTotalColumnCount((prev) =>
        prev === totalCols ? prev : totalCols,
      );
    }
    if (isHeaderRow && totalCols > 0 && ctx?.syncAllHeaderColumns) {
      const labelsMap = {};
      cells.forEach((cell, idx) => {
        labelsMap[idx] = extractHeadLabel(cell, idx);
      });
      ctx.syncAllHeaderColumns(labelsMap);
    }
  }, [
    totalCols,
    isHeaderRow,
    cells,
    ctx?.setTotalColumnCount,
    ctx?.syncAllHeaderColumns,
  ]);

  const orderedCells = React.useMemo(() => {
    // 1. Base user drag order or natural order
    const baseIndices =
      ctx?.movable && ctx?.columnOrder && ctx.columnOrder.length === totalCols
        ? [...ctx.columnOrder]
        : Array.from({ length: totalCols }, (_, i) => i);

    // Filter out user-hidden columns
    const visibleIndices =
      totalCols > 1
        ? baseIndices.filter((origIdx) => !ctx?.hiddenCols?.[origIdx])
        : baseIndices;

    // 2. Partition into Left-Pinned -> Normal -> Right-Pinned
    const leftIndices = [];
    const middleIndices = [];
    const rightIndices = [];

    visibleIndices.forEach((origIdx) => {
      const cell = cells[origIdx];
      const isActionsHeader =
        typeof cell?.props?.children === "string" &&
        cell.props.children.trim().toLowerCase() === "actions";
      const pinSide = ctx?.getEffectivePin
        ? ctx.getEffectivePin(origIdx, totalCols, isActionsHeader)
        : null;

      if (pinSide === "left") leftIndices.push(origIdx);
      else if (pinSide === "right") rightIndices.push(origIdx);
      else middleIndices.push(origIdx);
    });

    const finalIndices = [...leftIndices, ...middleIndices, ...rightIndices];

    // 3. Calculate cumulative left & right pixel offsets
    const leftOffsets = {};
    let accLeft = 0;
    leftIndices.forEach((origIdx) => {
      leftOffsets[origIdx] = accLeft;
      accLeft += ctx?.colWidths?.[origIdx] || 0;
    });

    const rightOffsets = {};
    let accRight = 0;
    [...rightIndices].reverse().forEach((origIdx) => {
      rightOffsets[origIdx] = accRight;
      accRight += ctx?.colWidths?.[origIdx] || 0;
    });

    const lastLeftOrigIdx = leftIndices[leftIndices.length - 1];
    const firstRightOrigIdx = rightIndices[0];
    const lastVisibleOrigIdx = finalIndices[finalIndices.length - 1];

    return finalIndices.map((originalIdx, visualIdx) => {
      const pinSide = leftIndices.includes(originalIdx)
        ? "left"
        : rightIndices.includes(originalIdx)
          ? "right"
          : null;

      return React.cloneElement(cells[originalIdx], {
        "data-col-idx": visualIdx,
        "data-orig-idx": originalIdx,
        "data-total-cols": totalCols,
        "data-is-last-visible":
          totalCols > 1 && originalIdx === lastVisibleOrigIdx,
        "data-pin-side": pinSide,
        "data-pin-offset":
          pinSide === "left"
            ? leftOffsets[originalIdx]
            : pinSide === "right"
              ? rightOffsets[originalIdx]
              : undefined,
        "data-is-pin-boundary":
          (pinSide === "left" && originalIdx === lastLeftOrigIdx) ||
          (pinSide === "right" && originalIdx === firstRightOrigIdx),
      });
    });
  }, [cells, ctx, totalCols]);

  return (
    <tr
      data-slot="table-row"
      className={cn(
        "group/row bg-white even:bg-slate-50 hover:bg-slate-100 data-[state=selected]:bg-indigo-50 transition-colors",
        className,
      )}
      {...props}
    >
      {orderedCells}
    </tr>
  );
}

function TableHead({
  className,
  children,
  sortKey,
  pin,
  columnLabel,
  style,
  "data-col-idx": colIdx,
  "data-orig-idx": origIdx,
  "data-total-cols": totalCols,
  "data-is-last-visible": isLastVisible,
  "data-pin-side": pinSide,
  "data-pin-offset": pinOffset,
  "data-is-pin-boundary": isPinBoundary,
  ...props
}) {
  const ctx = React.useContext(TableDragContext);

  const extractedLabel = React.useMemo(() => {
    if (columnLabel) return columnLabel;
    if (typeof children === "string" || typeof children === "number") {
      return String(children);
    }
    return null;
  }, [columnLabel, children]);

  const isActionHeader =
    typeof extractedLabel === "string" &&
    extractedLabel.trim().toLowerCase() === "actions";

  React.useEffect(() => {
    if (typeof origIdx === "number" && ctx?.registerDefaultPin) {
      ctx.registerDefaultPin(origIdx, pin || null);
    }
    if (
      typeof origIdx === "number" &&
      isActionHeader &&
      ctx?.registerActionColumn
    ) {
      ctx.registerActionColumn(origIdx);
    }
  }, [
    origIdx,
    pin,
    isActionHeader,
    ctx?.registerDefaultPin,
    ctx?.registerActionColumn,
  ]);

  const isPinned = pinSide === "left" || pinSide === "right";
  const isMovable = ctx?.movable && typeof colIdx === "number" && !isPinned;
  const isSortable = Boolean(sortKey && ctx?.onSort);
  const isDragging = ctx?.draggedIndex === colIdx;
  const isDragOver =
    ctx?.dragOverIndex === colIdx &&
    ctx?.draggedIndex !== null &&
    ctx?.draggedIndex !== colIdx;

  const showLeftBoundaryShadow =
    pinSide === "left" && isPinBoundary && ctx?.scrollState?.canScrollLeft;
  const showRightBoundaryShadow =
    pinSide === "right" && isPinBoundary && ctx?.scrollState?.canScrollRight;

  const activeDirection =
    isSortable && ctx?.sortConfig?.key === sortKey
      ? ctx.sortConfig.direction
      : null;

  const handleHeaderClick = () => {
    if (!isSortable) return;
    let nextDirection = "asc";
    if (activeDirection === "asc") nextDirection = "desc";
    else if (activeDirection === "desc") nextDirection = null;

    ctx.onSort(
      nextDirection ? { key: sortKey, direction: nextDirection } : null,
    );
  };

  const handleDragStart = (e) => {
    if (!isMovable) return;
    ctx.setDraggedIndex(colIdx);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", String(colIdx));
  };

  const handleDragOver = (e) => {
    if (!isMovable) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (ctx.dragOverIndex !== colIdx) {
      ctx.setDragOverIndex(colIdx);
    }
  };

  const handleDrop = (e) => {
    if (!isMovable) return;
    e.preventDefault();
    ctx.reorderColumns(ctx.draggedIndex, colIdx, totalCols);
    ctx.setDraggedIndex(null);
    ctx.setDragOverIndex(null);
  };

  const handleDragEnd = () => {
    if (!isMovable) return;
    ctx.setDraggedIndex(null);
    ctx.setDragOverIndex(null);
  };

  const stickyStyle = {
    ...style,
    ...(pinSide === "left" ? { left: `${pinOffset || 0}px` } : {}),
    ...(pinSide === "right" ? { right: `${pinOffset || 0}px` } : {}),
  };

  return (
    <th
      ref={(node) => {
        if (typeof origIdx === "number" && ctx?.headerRefs) {
          ctx.headerRefs.current[origIdx] = node;
        }
      }}
      data-slot="table-head"
      draggable={isMovable}
      onClick={handleHeaderClick}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      onDragEnd={handleDragEnd}
      style={stickyStyle}
      className={cn(
        "relative bg-slate-900 text-slate-100 h-10 px-3 py-2 text-left align-middle text-[11px] font-semibold uppercase tracking-wider whitespace-nowrap select-none border-b border-slate-800 transition-colors duration-150 group [&:has([role=checkbox])]:pr-0 [&>[role=checkbox]]:translate-y-[2px]",
        (isMovable || isSortable) &&
          "cursor-pointer hover:bg-slate-800 hover:text-white",
        activeDirection && "bg-indigo-950 text-indigo-300",
        isDragging && "opacity-50 bg-indigo-900",
        isDragOver && "border-l-2 border-l-indigo-400 bg-slate-800",
        // Pinned headers get z-40 so they stay above both regular headers (z-30) and body cells (z-10)
        isPinned && "sticky z-40 bg-slate-800",
        pinSide === "left" && isPinBoundary && "border-r border-slate-700",
        pinSide === "right" && isPinBoundary && "border-l border-slate-700",
        showLeftBoundaryShadow &&
          "shadow-[10px_0_18px_-4px_rgba(15,23,42,0.35)] after:content-[''] after:absolute after:top-0 after:-right-4 after:w-4 after:h-full after:bg-gradient-to-l after:from-transparent after:to-slate-950/25 after:pointer-events-none",
        showRightBoundaryShadow &&
          "shadow-[-10px_0_18px_-4px_rgba(15,23,42,0.35)] before:content-[''] before:absolute before:top-0 before:-left-4 before:w-4 before:h-full before:bg-gradient-to-r before:from-transparent before:to-slate-950/25 before:pointer-events-none",
        className,
      )}
      {...props}
    >
      {isMovable && (
        <GripVertical className="absolute left-0.5 top-1/2 -translate-y-1/2 h-3 w-3 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />
      )}

      <div className="inline-flex items-center justify-start gap-1.5 w-full">
        <span>{children}</span>

        {isSortable && (
          <span className="inline-flex items-center text-slate-400 group-hover:text-indigo-300">
            {activeDirection === "asc" ? (
              <ArrowUp className="h-3 w-3 text-indigo-300" />
            ) : activeDirection === "desc" ? (
              <ArrowDown className="h-3 w-3 text-indigo-300" />
            ) : (
              <ArrowUpDown className="h-3 w-3 opacity-60" />
            )}
          </span>
        )}

        {/* Right-side Header Controls: Pin Buttons + Column Settings Button in Last Header */}
        <span
          onClick={(e) => e.stopPropagation()}
          className="ml-auto inline-flex items-center gap-1"
        >
          {ctx?.allowPinning && typeof origIdx === "number" && (
            <span
              className={cn(
                "inline-flex items-center gap-0.5 transition-opacity",
                isPinned ? "opacity-100" : "opacity-0 group-hover:opacity-100",
              )}
            >
              {isPinned ? (
                <>
                  {pinSide === "right" && (
                    <button
                      type="button"
                      title="Move pin to left"
                      onClick={() => ctx.togglePinColumn(origIdx, "left")}
                      className="p-0.5 rounded hover:bg-slate-700 text-slate-300 hover:text-indigo-300"
                    >
                      <Pin className="h-3 w-3 -rotate-45" />
                    </button>
                  )}
                  {pinSide === "left" && (
                    <button
                      type="button"
                      title="Move pin to right"
                      onClick={() => ctx.togglePinColumn(origIdx, "right")}
                      className="p-0.5 rounded hover:bg-slate-700 text-slate-300 hover:text-indigo-300"
                    >
                      <Pin className="h-3 w-3 rotate-45" />
                    </button>
                  )}
                  <button
                    type="button"
                    title="Unpin column"
                    onClick={() => ctx.togglePinColumn(origIdx, null)}
                    className="p-0.5 rounded hover:bg-slate-700 text-indigo-300"
                  >
                    <PinOff className="h-3 w-3" />
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    title="Pin to left"
                    onClick={() => ctx.togglePinColumn(origIdx, "left")}
                    className="px-1 py-0.5 rounded hover:bg-slate-700 text-slate-300 hover:text-indigo-300 text-[10px] font-medium flex items-center"
                  >
                    <Pin className="h-3 w-3 -rotate-45" />
                  </button>
                  <button
                    type="button"
                    title="Pin to right"
                    onClick={() => ctx.togglePinColumn(origIdx, "right")}
                    className="px-1 py-0.5 rounded hover:bg-slate-700 text-slate-300 hover:text-indigo-300 text-[10px] font-medium flex items-center"
                  >
                    <Pin className="h-3 w-3 rotate-45" />
                  </button>
                </>
              )}
            </span>
          )}

          {/* Column Visibility & Reorder Settings Trigger inside Last Header Cell */}
          {ctx?.showColumnSettings && isLastVisible && (
            <button
              ref={ctx.settingsBtnRef}
              type="button"
              title="Show / Hide & Reorder columns"
              onClick={() => ctx.setSettingsOpen((prev) => !prev)}
              className={cn(
                "relative ml-1 p-1 rounded-md border transition-colors cursor-pointer",
                ctx.settingsOpen || ctx.hiddenCount > 0
                  ? "bg-indigo-600 border-indigo-500 text-white"
                  : "bg-slate-800/90 border-slate-700 text-slate-300 hover:bg-slate-700 hover:text-white",
              )}
            >
              <Settings2 className="h-3.5 w-3.5" />
              {ctx.hiddenCount > 0 && (
                <span className="absolute -top-1 -right-1 h-2 w-2 rounded-full bg-amber-400 ring-1 ring-slate-900" />
              )}
            </button>
          )}
        </span>
      </div>
    </th>
  );
}

function TableCell({
  className,
  style,
  "data-col-idx": _colIdx,
  "data-orig-idx": _origIdx,
  "data-total-cols": _totalCols,
  "data-is-last-visible": _isLastVisible,
  "data-pin-side": pinSide,
  "data-pin-offset": pinOffset,
  "data-is-pin-boundary": isPinBoundary,
  ...props
}) {
  const ctx = React.useContext(TableDragContext);
  const isPinned = pinSide === "left" || pinSide === "right";

  const showLeftBoundaryShadow =
    pinSide === "left" && isPinBoundary && ctx?.scrollState?.canScrollLeft;
  const showRightBoundaryShadow =
    pinSide === "right" && isPinBoundary && ctx?.scrollState?.canScrollRight;

  const stickyStyle = {
    ...style,
    ...(pinSide === "left" ? { left: `${pinOffset || 0}px` } : {}),
    ...(pinSide === "right" ? { right: `${pinOffset || 0}px` } : {}),
  };

  return (
    <td
      data-slot="table-cell"
      style={stickyStyle}
      className={cn(
        "px-2.5 py-2 text-left align-middle text-xs leading-tight text-slate-700 whitespace-nowrap border-b border-slate-100 transition-colors duration-150 [&:has([role=checkbox])]:pr-0 [&>[role=checkbox]]:translate-y-[2px]",
        isPinned &&
          "sticky z-10 bg-white group-even/row:bg-slate-50 group-hover/row:bg-slate-100",
        pinSide === "left" && isPinBoundary && "border-r border-slate-200",
        pinSide === "right" && isPinBoundary && "border-l border-slate-200",
        showLeftBoundaryShadow &&
          "shadow-[10px_0_18px_-4px_rgba(15,23,42,0.1)] after:content-[''] after:absolute after:top-0 after:-right-4 after:w-4 after:h-full after:bg-gradient-to-l after:from-transparent after:to-slate-900/[0.06] after:pointer-events-none",
        showRightBoundaryShadow &&
          "shadow-[-10px_0_18px_-4px_rgba(15,23,42,0.1)] before:content-[''] before:absolute before:top-0 before:-left-4 before:w-4 before:h-full before:bg-gradient-to-r before:from-transparent before:to-slate-900/[0.06] before:pointer-events-none",
        className,
      )}
      {...props}
    />
  );
}

function TableCaption({ className, ...props }) {
  return (
    <caption
      data-slot="table-caption"
      className={cn("text-muted-foreground mt-3 text-xs", className)}
      {...props}
    />
  );
}

export {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  TableRow,
  TableCell,
  TableCaption,
};
