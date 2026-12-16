import React, { useState, useEffect, useRef } from "react";
import {
  BookOpen,
  Download,
  X,
  FileText,
  Eye,
  ChevronLeft,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import DocxViewer from "./DocPreview";

const FloatingManualButton = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [previewFile, setPreviewFile] = useState(null);
  const containerRef = useRef(null);

  const downloadFile = (filename) => {
    const link = document.createElement("a");
    link.href = `/doc/${filename}`;
    link.download = filename;
    link.click();
    setIsOpen(false);
  };

  const viewFile = (filename) => {
    setPreviewFile(`/doc/${filename}`);
    setIsOpen(false);
  };

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        setIsOpen(false);
        setPreviewFile(null);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  return (
    <>
      {/* ── RIGHT-EDGE DOCKED BOOKMARK TRIGGER ──────────────────────── */}
      <div
        ref={containerRef}
        className="fixed right-0 bottom-6 z-50 flex items-end"
      >
        {/* Popover Card (Opens to the left of the bookmark) */}
        <AnimatePresence>
          {isOpen && (
            <motion.div
              initial={{ opacity: 0, x: 16, scale: 0.97 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 16, scale: 0.97 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="mr-3 w-72 rounded-2xl border border-slate-200/90 bg-white shadow-[0_20px_45px_-12px_rgba(15,23,42,0.18)] overflow-hidden"
            >
              {/* Soft Patterned Header */}
              <div className="relative bg-gradient-to-r from-indigo-50 via-blue-50/80 to-slate-50 border-b border-slate-200/80 px-4 py-3.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs shrink-0">
                      <BookOpen className="h-4 w-4" />
                    </div>
                    <div>
                      <h3 className="text-xs font-bold text-slate-900 leading-tight">
                        Workspace Manual
                      </h3>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Complete user &amp; admin guide
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    aria-label="Close menu"
                    className="h-6 w-6 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-white/80 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Clean Two-Option Grid */}
              <div className="p-2.5 grid grid-cols-2 gap-2 bg-white">
                <button
                  type="button"
                  onClick={() => viewFile("DoThis2_User_Manual.docx")}
                  className="group flex flex-col items-start gap-2 rounded-xl border border-slate-200/80 bg-slate-50/60 hover:bg-indigo-50/70 hover:border-indigo-300 p-3 text-left transition-all cursor-pointer"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white border border-slate-200/80 text-indigo-600 group-hover:bg-indigo-600 group-hover:text-white group-hover:border-indigo-600 shadow-2xs transition-colors">
                    <Eye className="h-4 w-4" />
                  </span>
                  <div>
                    <div className="text-xs font-semibold text-slate-900 group-hover:text-indigo-700">
                      Read Guide
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5">
                      Open side reader
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => downloadFile("DoThis2_User_Manual.docx")}
                  className="group flex flex-col items-start gap-2 rounded-xl border border-slate-200/80 bg-slate-50/60 hover:bg-emerald-50/70 hover:border-emerald-300 p-3 text-left transition-all cursor-pointer"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white border border-slate-200/80 text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white group-hover:border-emerald-600 shadow-2xs transition-colors">
                    <Download className="h-4 w-4" />
                  </span>
                  <div>
                    <div className="text-xs font-semibold text-slate-900 group-hover:text-emerald-700">
                      Download
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5">
                      Save DOCX file
                    </div>
                  </div>
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Edge Bookmark Tab */}
        <motion.button
          type="button"
          aria-label="Open User Manual"
          onClick={() => setIsOpen((prev) => !prev)}
          whileTap={{ scale: 0.96 }}
          className={`group flex flex-col items-center gap-1.5 rounded-l-2xl border border-r-0 py-3 px-2.5 shadow-lg transition-all duration-200 cursor-pointer ${
            isOpen
              ? "bg-indigo-600 border-indigo-600 text-white shadow-indigo-600/25"
              : "bg-white/95 hover:bg-indigo-600 border-slate-200/90 hover:border-indigo-600 text-slate-700 hover:text-white backdrop-blur-md"
          }`}
        >
          <span
            className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
              isOpen
                ? "bg-white/15 text-white"
                : "bg-indigo-50 text-indigo-600 group-hover:bg-white/15 group-hover:text-white"
            }`}
          >
            {isOpen ? (
              <X className="h-3.5 w-3.5" />
            ) : (
              <BookOpen className="h-3.5 w-3.5" />
            )}
          </span>

          <span className="text-[10px] font-bold uppercase tracking-widest [writing-mode:vertical-rl] rotate-180">
            Manual
          </span>

          <ChevronLeft
            className={`h-3 w-3 transition-transform duration-200 ${
              isOpen
                ? "rotate-180 text-white/80"
                : "text-slate-400 group-hover:text-white/90 group-hover:-translate-x-0.5"
            }`}
          />
        </motion.button>
      </div>

      {/* ── SLIDE-OVER SIDE READER DRAWER ───────────────────────────── */}
      <AnimatePresence>
        {previewFile && (
          <motion.div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex justify-end z-[100]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setPreviewFile(null)}
          >
            <motion.div
              className="bg-white w-full max-w-3xl h-full border-l border-slate-200 shadow-2xl flex flex-col"
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 30, stiffness: 320 }}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Drawer Header */}
              <div className="flex items-center justify-between gap-3 border-b border-slate-200/80 bg-slate-50/80 px-5 py-3.5 shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-600 shrink-0">
                    <FileText className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-slate-900 leading-tight">
                        User Manual
                      </h3>
                      <span className="rounded-md bg-indigo-50 border border-indigo-200/70 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                        DOCX
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                      DoThis2_User_Manual.docx
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => downloadFile("DoThis2_User_Manual.docx")}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 text-xs font-semibold text-white shadow-2xs transition-colors cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPreviewFile(null)}
                    aria-label="Close reader"
                    className="h-8 w-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Document Content */}
              <div className="flex-1 overflow-auto bg-slate-50/50 p-5">
                <DocxViewer fileUrl={previewFile} />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};

export default FloatingManualButton;