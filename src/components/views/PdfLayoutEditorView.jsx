import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  FileSliders,
  Save,
  RotateCcw,
  Eye,
  Crosshair,
  Download,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Search,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  PDF_PAGE_SIZE,
  PDF_LAYOUT_DEFAULTS,
  getPdfLayouts,
  savePdfLayoutsToLocal,
  generateSamplePdfBytes,
} from '../../utils/exportPdf';
import { api } from '../../services/api';
import { useLeave } from '../../context/LeaveContext';

const FORM_TABS = [
  {
    id: 'vacation',
    label: 'ใบลาพักผ่อน',
    bgImage: '/pdf-bg-vacation.png',
    description: 'แบบใบลาพักผ่อน (วันลาสะสม, วันลา, ผู้ปฏิบัติหน้าที่แทน)',
  },
  {
    id: 'sick',
    label: 'ใบลาป่วย / กิจ / คลอด',
    bgImage: '/pdf-bg-sick.png',
    description: 'แบบใบลาป่วย ลาคลอดบุตร ลากิจส่วนตัว และตารางสถิติ',
  },
  {
    id: 'cancel',
    label: 'ใบขอยกเลิกวันลา',
    bgImage: '/pdf-bg-cancel.png',
    description: 'แบบใบขอยกเลิกวันลา เหตุผล และคำสั่งผู้อนุมัติ',
  },
  {
    id: 'ordination',
    label: 'ใบลาอุปสมบท',
    bgImage: '/pdf-bg-ordination.png',
    description: 'แบบใบลาอุปสมบท (วัด, วันที่อุปสมบท, ระยะเวลาลา)',
  },
  {
    id: 'hajj',
    label: 'ใบลาไปประกอบพิธีฮัจย์',
    bgImage: '/pdf-bg-hajj.png',
    description: 'แบบใบลาไปประกอบพิธีฮัจย์ ณ เมืองเมกกะ ประเทศซาอุดิอาระเบีย',
  },
  {
    id: 'paternity',
    label: 'ใบลาช่วยเหลือภริยาฯ',
    bgImage: '/pdf-bg-paternity.png',
    description: 'แบบใบลาไปช่วยเหลือภริยาที่คลอดบุตร',
  },
];

export default function PdfLayoutEditorView() {
  const { showToast } = useLeave();
  const [activeForm, setActiveForm] = useState('vacation');
  const [layouts, setLayouts] = useState(() => getPdfLayouts());
  const [selectedKey, setSelectedKey] = useState(() => Object.keys(PDF_LAYOUT_DEFAULTS.vacation)[0]);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState('editor'); // 'editor' | 'preview'
  const [clickToPlace, setClickToPlace] = useState(true);
  const [nudgeStep, setNudgeStep] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [isSaving, setIsSaving] = useState(false);
  const [isLoadingServer, setIsLoadingServer] = useState(true);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [isGeneratingPreview, setIsGeneratingPreview] = useState(false);
  const [draggingKey, setDraggingKey] = useState(null);

  const stageRef = useRef(null);

  // โหลดค่าพิกัดล่าสุดจาก Cloudflare D1 เมื่อเปิดหน้า
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await api.getPdfLayouts();
        if (!cancelled && res?.success && res.layouts) {
          savePdfLayoutsToLocal(res.layouts);
          setLayouts(getPdfLayouts(res.layouts));
        }
      } catch (e) {
        // fallback to local cache / defaults
      } finally {
        if (!cancelled) setIsLoadingServer(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // เมื่อเปลี่ยนแท็บแบบฟอร์ม ให้เลือกฟิลด์แรกของฟอร์มนั้น
  useEffect(() => {
    const keys = Object.keys(PDF_LAYOUT_DEFAULTS[activeForm] || {});
    if (keys.length > 0) {
      setSelectedKey(keys[0]);
    }
    setSearchQuery('');
  }, [activeForm]);

  // สร้างพรีวิว PDF จริงเมื่อเข้าโหมด preview หรือเปลี่ยนฟอร์มในโหมด preview
  useEffect(() => {
    if (viewMode !== 'preview') return;
    let revoked = false;
    let objectUrl = null;
    (async () => {
      setIsGeneratingPreview(true);
      try {
        const bytes = await generateSamplePdfBytes(activeForm, layouts);
        if (revoked) return;
        const blob = new Blob([bytes], { type: 'application/pdf' });
        objectUrl = URL.createObjectURL(blob);
        setPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return objectUrl;
        });
      } catch (err) {
        showToast?.('ไม่สามารถสร้างพรีวิว PDF ได้: ' + (err?.message || 'Unknown error'), 'error');
      } finally {
        if (!revoked) setIsGeneratingPreview(false);
      }
    })();
    return () => {
      revoked = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [viewMode, activeForm, layouts]);

  const currentFormMeta = FORM_TABS.find((t) => t.id === activeForm) || FORM_TABS[0];
  const currentFields = layouts[activeForm] || {};
  const selectedField = currentFields[selectedKey] || null;

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return Object.entries(currentFields).filter(([key, field]) => {
      if (!q) return true;
      return key.toLowerCase().includes(q) || (field.label || '').toLowerCase().includes(q);
    });
  }, [currentFields, searchQuery]);

  const updateFieldCoord = (key, nextX, nextY) => {
    const clampedX = Math.max(0, Math.min(PDF_PAGE_SIZE.width, Math.round(nextX * 10) / 10));
    const clampedY = Math.max(0, Math.min(PDF_PAGE_SIZE.height, Math.round(nextY * 10) / 10));
    setLayouts((prev) => ({
      ...prev,
      [activeForm]: {
        ...prev[activeForm],
        [key]: {
          ...prev[activeForm][key],
          x: clampedX,
          y: clampedY,
        },
      },
    }));
  };

  const nudgeSelected = (dx, dy) => {
    if (!selectedKey || !selectedField) return;
    updateFieldCoord(selectedKey, selectedField.x + dx, selectedField.y + dy);
  };

  const clientToPdfCoords = (clientX, clientY) => {
    const el = stageRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const relX = (clientX - rect.left) / rect.width;
    const relY = (clientY - rect.top) / rect.height;
    const pdfX = relX * PDF_PAGE_SIZE.width;
    const pdfY = (1 - relY) * PDF_PAGE_SIZE.height;
    return { pdfX, pdfY };
  };

  // Dragging handlers
  useEffect(() => {
    if (!draggingKey) return;
    const handlePointerMove = (e) => {
      const coords = clientToPdfCoords(e.clientX, e.clientY);
      if (coords) {
        updateFieldCoord(draggingKey, coords.pdfX, coords.pdfY);
      }
    };
    const handlePointerUp = () => {
      setDraggingKey(null);
    };
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [draggingKey, activeForm]);

  const handleStageClick = (e) => {
    if (!clickToPlace || !selectedKey || draggingKey) return;
    if (e.target.closest('[data-pin="true"]')) return;
    const coords = clientToPdfCoords(e.clientX, e.clientY);
    if (coords) {
      updateFieldCoord(selectedKey, coords.pdfX, coords.pdfY);
    }
  };

  const handleResetField = () => {
    const def = PDF_LAYOUT_DEFAULTS[activeForm]?.[selectedKey];
    if (!def) return;
    updateFieldCoord(selectedKey, def.x, def.y);
    showToast?.(`รีเซ็ต "${def.label}" กลับเป็นค่าเริ่มต้นแล้ว`, 'success');
  };

  const handleResetForm = () => {
    if (!window.confirm(`ต้องการรีเซ็ตตำแหน่งทั้งหมดของ "${currentFormMeta.label}" กลับเป็นค่าเริ่มต้นหรือไม่?`)) {
      return;
    }
    setLayouts((prev) => ({
      ...prev,
      [activeForm]: Object.fromEntries(
        Object.entries(PDF_LAYOUT_DEFAULTS[activeForm]).map(([k, v]) => [k, { ...v }])
      ),
    }));
    showToast?.(`รีเซ็ต "${currentFormMeta.label}" เรียบร้อยแล้ว (กดบันทึกเพื่ออัปเดตฐานข้อมูล)`, 'info');
  };

  const handleSaveToDatabase = async () => {
    setIsSaving(true);
    try {
      // บันทึกเฉพาะพิกัด x, y ของแต่ละฟิลด์ให้กะทัดรัด
      const compactPayload = {};
      Object.keys(PDF_LAYOUT_DEFAULTS).forEach((form) => {
        compactPayload[form] = {};
        Object.entries(layouts[form] || {}).forEach(([key, val]) => {
          compactPayload[form][key] = {
            x: Number(val.x),
            y: Number(val.y),
          };
        });
      });

      savePdfLayoutsToLocal(compactPayload);
      const res = await api.savePdfLayouts(compactPayload);
      if (res?.success) {
        showToast?.('บันทึกตำแหน่งกรอก PDF ลงฐานข้อมูลเรียบร้อยแล้ว (มีผลกับผู้ใช้ทุกคน)', 'success');
      } else {
        showToast?.('บันทึกลงเครื่องแล้ว แต่ไม่สามารถซิงค์ฐานข้อมูลได้', 'warning');
      }
    } catch (err) {
      savePdfLayoutsToLocal(layouts);
      showToast?.('บันทึกชั่วคราวในเครื่องแล้ว (ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์: ' + err.message + ')', 'warning');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDownloadSamplePdf = async () => {
    try {
      const bytes = await generateSamplePdfBytes(activeForm, layouts);
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ตัวอย่าง_${activeForm}_${Date.now()}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (err) {
      showToast?.('ดาวน์โหลดตัวอย่างไม่สำเร็จ: ' + err.message, 'error');
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
            <FileSliders className="w-6 h-6 text-emerald-700" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-800">ตั้งค่าตำแหน่งกรอกฟอร์ม PDF อัตโนมัติ</h1>
            <p className="text-sm text-slate-500 mt-0.5">
              ลากจุดหรือคลิกบนแบบฟอร์มเพื่อปรับพิกัดข้อความให้ตรงช่อง และบันทึกให้มีผลกับผู้ใช้ทุกคนในระบบ
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleDownloadSamplePdf}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium transition-colors"
          >
            <Download className="w-4 h-4" />
            <span>โหลดตัวอย่าง PDF</span>
          </button>

          <button
            type="button"
            onClick={handleResetForm}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 text-sm font-medium transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            <span>รีเซ็ตฟอร์มนี้</span>
          </button>

          <button
            type="button"
            onClick={handleSaveToDatabase}
            disabled={isSaving}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-semibold shadow-sm transition-colors"
          >
            <Save className="w-4 h-4" />
            <span>{isSaving ? 'กำลังบันทึก...' : 'บันทึกให้ทุกคนใช้งาน'}</span>
          </button>
        </div>
      </div>

      {/* Form Selector Tabs + Mode Switcher */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-3 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {FORM_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveForm(tab.id)}
              className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all ${
                activeForm === tab.id
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setViewMode('editor')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                viewMode === 'editor' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600'
              }`}
            >
              <Crosshair className="w-3.5 h-3.5" />
              <span>โหมดลากปรับตำแหน่ง</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('preview')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                viewMode === 'preview' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>พรีวิว PDF จริง</span>
            </button>
          </div>

          {viewMode === 'editor' && (
            <div className="inline-flex items-center gap-1 bg-slate-100 rounded-xl p-1">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.7, Math.round((z - 0.15) * 100) / 100))}
                className="p-1.5 rounded-lg hover:bg-white text-slate-600"
                title="ย่อ"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <span className="text-xs font-semibold text-slate-700 px-1.5 min-w-[44px] text-center">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(1.6, Math.round((z + 0.15) * 100) / 100))}
                className="p-1.5 rounded-lg hover:bg-white text-slate-600"
                title="ขยาย"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left: Visual A4 Canvas or Live PDF Preview */}
        <div className="xl:col-span-8 bg-slate-100 rounded-2xl border border-slate-200 p-4 overflow-auto max-h-[82vh]">
          {viewMode === 'preview' ? (
            <div className="w-full h-[76vh] bg-white rounded-xl overflow-hidden border border-slate-200 flex items-center justify-center">
              {isGeneratingPreview || !previewUrl ? (
                <div className="text-sm text-slate-500">กำลังสร้างพรีวิว PDF จริง...</div>
              ) : (
                <iframe
                  title="Live PDF Preview"
                  src={previewUrl}
                  className="w-full h-full border-0"
                />
              )}
            </div>
          ) : (
            <div className="flex justify-center">
              <div
                ref={stageRef}
                onClick={handleStageClick}
                style={{
                  width: `${Math.round(620 * zoom)}px`,
                  aspectRatio: `${PDF_PAGE_SIZE.width} / ${PDF_PAGE_SIZE.height}`,
                }}
                className={`relative bg-white shadow-lg border border-slate-300 select-none shrink-0 ${
                  clickToPlace ? 'cursor-crosshair' : ''
                }`}
              >
                <img
                  src={currentFormMeta.bgImage}
                  alt={currentFormMeta.label}
                  draggable={false}
                  className="absolute inset-0 w-full h-full object-fill pointer-events-none"
                />

                {/* Crosshair guide lines for selected field */}
                {selectedField && (
                  <>
                    <div
                      style={{ left: `${(selectedField.x / PDF_PAGE_SIZE.width) * 100}%` }}
                      className="absolute inset-y-0 w-px bg-emerald-500/40 pointer-events-none"
                    />
                    <div
                      style={{ bottom: `${(selectedField.y / PDF_PAGE_SIZE.height) * 100}%` }}
                      className="absolute inset-x-0 h-px bg-emerald-500/40 pointer-events-none"
                    />
                  </>
                )}

                {/* Draggable Pins */}
                {Object.entries(currentFields).map(([key, field]) => {
                  const isSelected = key === selectedKey;
                  const leftPct = (field.x / PDF_PAGE_SIZE.width) * 100;
                  const bottomPct = (field.y / PDF_PAGE_SIZE.height) * 100;
                  const isLeftAlign = field.align === 'left';

                  return (
                    <div
                      key={key}
                      data-pin="true"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setSelectedKey(key);
                        setDraggingKey(key);
                      }}
                      style={{
                        left: `${leftPct}%`,
                        bottom: `${bottomPct}%`,
                        transform: isLeftAlign ? 'translate(0%, 50%)' : 'translate(-50%, 50%)',
                      }}
                      title={`${field.label} (X: ${field.x}, Y: ${field.y})`}
                      className={`absolute z-10 cursor-grab active:cursor-grabbing group ${
                        isSelected ? 'z-30' : 'hover:z-20'
                      }`}
                    >
                      {/* Origin dot */}
                      <div
                        className={`w-2.5 h-2.5 rounded-full border shadow-sm transition-transform ${
                          isSelected
                            ? 'bg-emerald-600 border-white scale-125 ring-2 ring-emerald-400'
                            : 'bg-blue-600/80 border-white group-hover:scale-125'
                        }`}
                      />
                      {/* Floating label */}
                      <div
                        className={`absolute left-3 -top-2.5 whitespace-nowrap px-1.5 py-0.5 rounded text-[10px] font-semibold shadow-sm pointer-events-none transition-opacity ${
                          isSelected
                            ? 'bg-emerald-700 text-white opacity-100'
                            : 'bg-slate-800/85 text-white opacity-0 group-hover:opacity-100'
                        }`}
                      >
                        {field.label}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right: Field Inspector & List */}
        <div className="xl:col-span-4 space-y-4">
          {/* Selected Field Fine-Tuning Card */}
          {selectedField && (
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 space-y-3.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
                    ช่องที่เลือก
                  </span>
                  <h2 className="text-base font-bold text-slate-800 mt-1">{selectedField.label}</h2>
                  <p className="text-xs text-slate-400 font-mono">{selectedKey}</p>
                </div>
                <button
                  type="button"
                  onClick={handleResetField}
                  className="text-xs text-amber-700 hover:text-amber-800 font-medium px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100"
                >
                  รีเซ็ตช่องนี้
                </button>
              </div>

              {/* X / Y Numeric Inputs */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    แกน X (ซ้าย-ขวา)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    value={selectedField.x}
                    onChange={(e) =>
                      updateFieldCoord(selectedKey, parseFloat(e.target.value) || 0, selectedField.y)
                    }
                    className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-sm font-mono focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    แกน Y (ล่าง-บน)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    value={selectedField.y}
                    onChange={(e) =>
                      updateFieldCoord(selectedKey, selectedField.x, parseFloat(e.target.value) || 0)
                    }
                    className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-sm font-mono focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
                  />
                </div>
              </div>

              {/* Directional Nudge Controls */}
              <div className="pt-1 border-t border-slate-100 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-slate-500">ขยับทีละ:</span>
                  {[0.5, 1, 3].map((step) => (
                    <button
                      key={step}
                      type="button"
                      onClick={() => setNudgeStep(step)}
                      className={`px-2 py-0.5 rounded-md text-xs font-semibold ${
                        nudgeStep === step
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {step}pt
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => nudgeSelected(-nudgeStep, 0)}
                    className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                    title="เลื่อนซ้าย"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => nudgeSelected(0, nudgeStep)}
                    className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                    title="เลื่อนขึ้น"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => nudgeSelected(0, -nudgeStep)}
                    className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                    title="เลื่อนลง"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => nudgeSelected(nudgeStep, 0)}
                    className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                    title="เลื่อนขวา"
                  >
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-600 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={clickToPlace}
                  onChange={(e) => setClickToPlace(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                <span>คลิกบนรูปเพื่อย้ายตำแหน่งช่องที่เลือกทันที</span>
              </label>
            </div>
          )}

          {/* Field List */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-800">
                รายการช่องข้อมูล ({Object.keys(currentFields).length})
              </h3>
              {isLoadingServer && <span className="text-[11px] text-slate-400">กำลังซิงค์...</span>}
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ค้นหาชื่อช่อง..."
                className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
              />
            </div>

            <div className="max-h-[42vh] overflow-y-auto divide-y divide-slate-100 pr-1">
              {filteredEntries.map(([key, field]) => {
                const isSelected = key === selectedKey;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelectedKey(key)}
                    className={`w-full text-left px-3 py-2 rounded-xl flex items-center justify-between gap-2 transition-colors ${
                      isSelected ? 'bg-emerald-50 text-emerald-900' : 'hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{field.label}</div>
                      <div className="text-[11px] text-slate-400 font-mono truncate">
                        X: {field.x} , Y: {field.y}
                      </div>
                    </div>
                    {isSelected && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
