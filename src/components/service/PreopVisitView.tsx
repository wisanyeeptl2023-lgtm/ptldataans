import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  ClipboardList,
  Search,
  Edit2,
  Trash2,
  CheckCircle2,
  RefreshCw,
  Calendar,
  UserCheck,
  ChevronDown,
  X
} from 'lucide-react';
import { PreopVisitRecord, MasterTypeNoVisit, UserLogin } from '../../types';
import {
  getVisits,
  addVisit,
  updateVisit,
  deleteVisit,
  getMasterTypeNoVisits
} from '../../services/db';
import { BEDatePicker } from '../common/BEDatePicker';
import { getTodayBEDate, generateIdVisit } from '../../utils/dateUtils';
import {
  showSuccessAlert,
  showErrorAlert,
  showConfirmDialog,
  showLoadingAlert,
  closeAlert
} from '../../utils/sweetalert';

interface PreopVisitViewProps {
  currentUser: UserLogin;
}

const DEPT_TYPE_OPTIONS = ['OPD', 'IPD'] as const;
const PREOP_PCT_OPTIONS = [
  'CVT',
  'Dental',
  'ENT',
  'Eye',
  'Gen',
  'Neuro',
  'Obs-Gyn',
  'Ortho',
  'ped',
  'plastic',
  'uro'
] as const;
const VISIT_OPTIONS = ['ทำ', 'ไม่ทำ'] as const;
const TYPE_VISIT_OPTIONS = ['งดเลื่อน', 'ไม่งดเลื่อน'] as const;

export const PreopVisitView: React.FC<PreopVisitViewProps> = ({ currentUser }) => {
  const [visits, setVisits] = useState<PreopVisitRecord[]>([]);
  const [reasonOptions, setReasonOptions] = useState<MasterTypeNoVisit[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Form states
  const [editingIdVisit, setEditingIdVisit] = useState<string | null>(null);
  const [idvisitPreview, setIdvisitPreview] = useState<string>(generateIdVisit());
  const [hn, setHn] = useState<string>('');
  const [depttype, setDepttype] = useState<string>('OPD');
  const [pct, setPct] = useState<string>('Gen');
  const [visit, setVisit] = useState<string>('ทำ');
  const [typevisit, setTypevisit] = useState<string>('ไม่งดเลื่อน');
  const [typenovisit, setTypenovisit] = useState<string>('');
  const [notedate, setNotedate] = useState<string>(getTodayBEDate());
  const [fullname, setFullname] = useState<string>(currentUser?.AN || '');

  // Searchable dropdown states for typenovisit
  const [reasonQuery, setReasonQuery] = useState<string>('');
  const [reasonDropdownOpen, setReasonDropdownOpen] = useState<boolean>(false);
  const reasonBoxRef = useRef<HTMLDivElement>(null);

  // Table search & filter states
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterNotedate, setFilterNotedate] = useState<string>('');

  const loadData = async () => {
    setLoading(true);
    try {
      const [visitList, reasons] = await Promise.all([
        getVisits(),
        getMasterTypeNoVisits()
      ]);
      setVisits(visitList);
      setReasonOptions(reasons);
    } catch (err) {
      console.error('Error loading pre-op visit data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (!editingIdVisit && currentUser?.AN) {
      setFullname(currentUser.AN);
    }
  }, [currentUser?.AN, editingIdVisit]);

  // Close searchable dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (reasonBoxRef.current && !reasonBoxRef.current.contains(e.target as Node)) {
        setReasonDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Refresh live preview ID when not editing
  useEffect(() => {
    if (editingIdVisit) return;
    const timer = setInterval(() => {
      setIdvisitPreview(generateIdVisit());
    }, 1000);
    return () => clearInterval(timer);
  }, [editingIdVisit]);

  const filteredReasons = useMemo(() => {
    const q = reasonQuery.trim().toLowerCase();
    if (!q) return reasonOptions;
    return reasonOptions.filter(r => r.typenovisit.toLowerCase().includes(q));
  }, [reasonOptions, reasonQuery]);

  const resetForm = () => {
    setEditingIdVisit(null);
    setIdvisitPreview(generateIdVisit());
    setHn('');
    setDepttype('OPD');
    setPct('Gen');
    setVisit('ทำ');
    setTypevisit('ไม่งดเลื่อน');
    setTypenovisit('');
    setReasonQuery('');
    setReasonDropdownOpen(false);
    setNotedate(getTodayBEDate());
    setFullname(currentUser?.AN || '');
  };

  const handleStartEdit = (item: PreopVisitRecord) => {
    setEditingIdVisit(item.idvisit);
    setIdvisitPreview(item.idvisit);
    setHn(item.hn || '');
    setDepttype(item.depttype || 'OPD');
    setPct(item.pct || 'Gen');
    setVisit(item.visit || 'ทำ');
    setTypevisit(item.typevisit || 'ไม่งดเลื่อน');
    setTypenovisit(item.typenovisit || '');
    setReasonQuery(item.typenovisit || '');
    setNotedate(item.notedate || getTodayBEDate());
    setFullname(item.fullname || currentUser?.AN || '');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleTypevisitChange = (val: string) => {
    setTypevisit(val);
    if (val !== 'งดเลื่อน') {
      setTypenovisit('');
      setReasonQuery('');
      setReasonDropdownOpen(false);
    }
  };

  const handleSelectReason = (val: string) => {
    setTypenovisit(val);
    setReasonQuery(val);
    setReasonDropdownOpen(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!hn.trim()) {
      showErrorAlert('ข้อมูลไม่ครบถ้วน', 'กรุณาระบุ HN ผู้ป่วย');
      return;
    }

    if (!notedate.trim()) {
      showErrorAlert('ข้อมูลไม่ครบถ้วน', 'กรุณาเลือกวันที่เยี่ยม');
      return;
    }

    const finalTypeNoVisit = typevisit === 'งดเลื่อน' ? (typenovisit || reasonQuery).trim() : '';
    if (typevisit === 'งดเลื่อน' && !finalTypeNoVisit) {
      showErrorAlert('ข้อมูลไม่ครบถ้วน', 'กรุณาเลือกหรือระบุสาเหตุงดเลือน');
      return;
    }

    showLoadingAlert('กำลังบันทึกข้อมูล Pre-op...');

    try {
      if (editingIdVisit) {
        await updateVisit(editingIdVisit, {
          hn: hn.trim(),
          depttype,
          pct,
          visit,
          typevisit,
          typenovisit: finalTypeNoVisit,
          notedate,
          fullname: fullname.trim() || currentUser?.AN || ''
        });
        closeAlert();
        await showSuccessAlert('แก้ไขสำเร็จ', `อัปเดตข้อมูล Pre-op รหัส ${editingIdVisit} เรียบร้อยแล้ว`);
      } else {
        const newIdVisit = generateIdVisit();
        await addVisit({
          idvisit: newIdVisit,
          hn: hn.trim(),
          depttype,
          pct,
          visit,
          typevisit,
          typenovisit: finalTypeNoVisit,
          notedate,
          fullname: fullname.trim() || currentUser?.AN || ''
        });
        closeAlert();
        await showSuccessAlert('บันทึกสำเร็จ', `บันทึกข้อมูล Pre-op รหัส ${newIdVisit} เรียบร้อยแล้ว`);
      }

      resetForm();
      await loadData();
    } catch (err: any) {
      closeAlert();
      showErrorAlert('บันทึกไม่สำเร็จ', err?.message || 'ไม่สามารถบันทึกข้อมูลได้');
    }
  };

  const handleDelete = async (item: PreopVisitRecord) => {
    const confirmed = await showConfirmDialog(
      'ยืนยันการลบข้อมูล',
      `ต้องการลบข้อมูล Pre-op รหัส ${item.idvisit} (HN: ${item.hn}) ใช่หรือไม่?`
    );
    if (!confirmed) return;

    showLoadingAlert('กำลังลบข้อมูล...');
    try {
      await deleteVisit(item.idvisit);
      closeAlert();
      await showSuccessAlert('ลบข้อมูลสำเร็จ');
      if (editingIdVisit === item.idvisit) {
        resetForm();
      }
      await loadData();
    } catch (err: any) {
      closeAlert();
      showErrorAlert('ลบไม่สำเร็จ', err?.message || 'ไม่สามารถลบข้อมูลได้');
    }
  };

  const filteredVisits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return visits.filter(item => {
      if (filterNotedate && item.notedate !== filterNotedate) return false;
      if (!q) return true;
      return (
        (item.idvisit && item.idvisit.toLowerCase().includes(q)) ||
        (item.hn && item.hn.toLowerCase().includes(q)) ||
        (item.depttype && item.depttype.toLowerCase().includes(q)) ||
        (item.pct && item.pct.toLowerCase().includes(q)) ||
        (item.visit && item.visit.toLowerCase().includes(q)) ||
        (item.typevisit && item.typevisit.toLowerCase().includes(q)) ||
        (item.typenovisit && item.typenovisit.toLowerCase().includes(q)) ||
        (item.notedate && item.notedate.includes(q)) ||
        (item.fullname && item.fullname.toLowerCase().includes(q))
      );
    });
  }, [visits, searchQuery, filterNotedate]);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="bg-white rounded-3xl p-6 shadow-sm border border-emerald-50 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <span className="w-2 h-6 bg-emerald-400 rounded-full shrink-0"></span>
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-800 flex items-center gap-2">
              <ClipboardList className="w-5 h-5 text-emerald-600" />
              <span>เยี่ยมประเมินก่อนผ่าตัด (Pre-op)</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              บันทึกและติดตามการทำ Counselling และผลประเมินผู้ป่วยก่อนผ่าตัด (ตาราง tblvisit)
            </p>
          </div>
        </div>

        <button
          type="button"
          id="refresh-preop-btn"
          onClick={loadData}
          className="self-start md:self-auto p-2 text-emerald-700 hover:text-emerald-900 bg-emerald-50 hover:bg-emerald-100 rounded-xl border border-emerald-100 transition-colors cursor-pointer"
          title="รีเฟรชข้อมูล"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-emerald-600' : ''}`} />
        </button>
      </div>

      {/* Add / Edit Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-3xl p-6 shadow-sm border border-emerald-100 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
            <h3 className="font-bold text-base text-slate-800">
              {editingIdVisit ? `แก้ไขข้อมูล Pre-op (${editingIdVisit})` : 'บันทึกข้อมูล Pre-op ใหม่'}
            </h3>
          </div>
          <div className="text-xs font-mono bg-emerald-50 text-emerald-800 px-3 py-1 rounded-full border border-emerald-200">
            รหัส (idvisit): <strong>{idvisitPreview}</strong>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* HN */}
          <div>
            <label htmlFor="preop-hn" className="block text-xs font-semibold text-slate-700 mb-1">
              HN <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              id="preop-hn"
              value={hn}
              onChange={e => setHn(e.target.value)}
              placeholder="ระบุหมายเลข HN..."
              required
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-emerald-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:bg-white text-slate-800 font-mono"
            />
          </div>

          {/* วันที่เยี่ยม (notedate) */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              วันที่เยี่ยม <span className="text-red-500">*</span>
            </label>
            <BEDatePicker
              value={notedate}
              onChange={setNotedate}
              placeholder="เลือกวันที่ (พ.ศ.)"
              required
            />
          </div>

          {/* ประเภทหน่วยงาน (depttype) */}
          <div>
            <label htmlFor="preop-depttype" className="block text-xs font-semibold text-slate-700 mb-1">
              ประเภทหน่วยงาน <span className="text-red-500">*</span>
            </label>
            <select
              id="preop-depttype"
              value={depttype}
              onChange={e => setDepttype(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-emerald-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:bg-white text-slate-800"
            >
              {DEPT_TYPE_OPTIONS.map(opt => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          {/* PCT */}
          <div>
            <label htmlFor="preop-pct" className="block text-xs font-semibold text-slate-700 mb-1">
              PCT <span className="text-red-500">*</span>
            </label>
            <select
              id="preop-pct"
              value={pct}
              onChange={e => setPct(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-emerald-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:bg-white text-slate-800"
            >
              {PREOP_PCT_OPTIONS.map(opt => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          {/* counselling (visit) */}
          <div>
            <label htmlFor="preop-visit" className="block text-xs font-semibold text-slate-700 mb-1">
              counselling <span className="text-red-500">*</span>
            </label>
            <select
              id="preop-visit"
              value={visit}
              onChange={e => setVisit(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-emerald-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:bg-white text-slate-800"
            >
              {VISIT_OPTIONS.map(opt => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          {/* ผลcounselling (typevisit) */}
          <div>
            <label htmlFor="preop-typevisit" className="block text-xs font-semibold text-slate-700 mb-1">
              ผลcounselling <span className="text-red-500">*</span>
            </label>
            <select
              id="preop-typevisit"
              value={typevisit}
              onChange={e => handleTypevisitChange(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-emerald-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:bg-white text-slate-800"
            >
              {TYPE_VISIT_OPTIONS.map(opt => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          {/* สาเหตุงดเลือน (typenovisit) — แสดงเมื่อ typevisit === "งดเลื่อน" */}
          {typevisit === 'งดเลื่อน' && (
            <div className="sm:col-span-2 relative" ref={reasonBoxRef}>
              <label htmlFor="preop-typenovisit-search" className="block text-xs font-semibold text-rose-700 mb-1">
                สาเหตุงดเลือน <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-rose-500 absolute left-3 top-2.5 pointer-events-none" />
                <input
                  type="text"
                  id="preop-typenovisit-search"
                  value={reasonQuery}
                  onFocus={() => setReasonDropdownOpen(true)}
                  onChange={e => {
                    setReasonQuery(e.target.value);
                    setTypenovisit(e.target.value);
                    setReasonDropdownOpen(true);
                  }}
                  placeholder="พิมพ์ค้นหาหรือเลือกสาเหตุงดเลือน..."
                  autoComplete="off"
                  className="w-full pl-9 pr-14 py-2 text-xs bg-rose-50/40 border border-rose-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-400 focus:bg-white text-slate-800"
                />
                <div className="absolute right-2 top-1.5 flex items-center gap-1">
                  {(reasonQuery || typenovisit) && (
                    <button
                      type="button"
                      onClick={() => {
                        setReasonQuery('');
                        setTypenovisit('');
                        setReasonDropdownOpen(true);
                      }}
                      className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                      title="ล้างสาเหตุ"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setReasonDropdownOpen(prev => !prev)}
                    className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                    title="แสดงรายการสาเหตุทั้งหมด"
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {reasonDropdownOpen && (
                <div className="absolute z-30 mt-1 w-full bg-white rounded-2xl shadow-xl border border-rose-100 max-h-56 overflow-y-auto py-1">
                  {filteredReasons.length === 0 ? (
                    <div className="px-3 py-3 text-xs text-slate-400 text-center">
                      {reasonOptions.length === 0
                        ? 'ยังไม่มีข้อมูลในตาราง tbltypenovisit (กรุณาเพิ่มในเมนูสาเหตุงดเลื่อน)'
                        : 'ไม่พบสาเหตุที่ตรงกับคำค้นหา'}
                    </div>
                  ) : (
                    filteredReasons.map(opt => {
                      const isSelected = typenovisit === opt.typenovisit;
                      return (
                        <button
                          key={opt.typenovisit}
                          type="button"
                          onClick={() => handleSelectReason(opt.typenovisit)}
                          className={`w-full text-left px-3.5 py-2 text-xs transition-colors flex items-center justify-between cursor-pointer ${
                            isSelected
                              ? 'bg-rose-50 text-rose-800 font-semibold'
                              : 'text-slate-700 hover:bg-emerald-50/70'
                          }`}
                        >
                          <span>{opt.typenovisit}</span>
                          {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-rose-600 shrink-0" />}
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          )}

          {/* ผู้บันทึก (fullname - จาก AN หน้า login) */}
          <div className={typevisit === 'งดเลื่อน' ? 'sm:col-span-2 lg:col-span-4' : 'sm:col-span-2'}>
            <label htmlFor="preop-fullname" className="block text-xs font-semibold text-slate-700 mb-1">
              ผู้ประเมิน / ผู้บันทึก (fullname จาก AN)
            </label>
            <div className="relative">
              <UserCheck className="w-3.5 h-3.5 text-emerald-600 absolute left-3 top-2.5 pointer-events-none" />
              <input
                type="text"
                id="preop-fullname"
                value={fullname}
                readOnly
                className="w-full pl-9 pr-3 py-2 text-xs bg-emerald-50/50 border border-emerald-100 rounded-xl text-emerald-900 font-semibold cursor-default"
              />
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
          {editingIdVisit && (
            <button
              type="button"
              onClick={resetForm}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
            >
              ยกเลิกการแก้ไข
            </button>
          )}
          <button
            type="submit"
            id="save-preop-btn"
            className="px-5 py-2 bg-emerald-500 hover:bg-emerald-600 active:bg-emerald-700 text-white text-xs font-semibold rounded-xl shadow-sm transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{editingIdVisit ? 'บันทึกการแก้ไข' : 'บันทึกข้อมูล Pre-op'}</span>
          </button>
        </div>
      </form>

      {/* Search & Records Table */}
      <div className="bg-white rounded-3xl shadow-sm border border-emerald-50 overflow-hidden">
        <div className="p-4 sm:p-5 bg-white border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="w-2 h-4 bg-emerald-400 rounded-full shrink-0"></span>
            <h3 className="font-bold text-sm text-slate-800">
              รายการบันทึก Pre-op ({filteredVisits.length.toLocaleString()} รายการ)
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Search by text */}
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-emerald-600 absolute left-3 top-2" />
              <input
                type="text"
                id="search-preop-input"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="ค้นหา HN, รหัส, PCT, สาเหตุ..."
                className="w-full pl-9 pr-7 py-1.5 text-xs bg-slate-50 border border-emerald-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:bg-white text-slate-800"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1.5 text-xs text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  ✕
                </button>
              )}
            </div>

            {/* Filter by date */}
            <div className="flex items-center gap-1.5 bg-emerald-50/50 px-2.5 py-1 rounded-xl border border-emerald-100">
              <Calendar className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <div className="w-32">
                <BEDatePicker
                  value={filterNotedate}
                  onChange={setFilterNotedate}
                  placeholder="กรองวันที่เยี่ยม"
                />
              </div>
              {filterNotedate && (
                <button
                  type="button"
                  onClick={() => setFilterNotedate('')}
                  className="text-xs text-red-500 hover:text-red-700 font-medium cursor-pointer"
                >
                  ล้าง
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="overflow-auto max-h-[600px]">
          <table className="w-full text-left text-xs text-slate-700 border-collapse">
            <thead className="bg-slate-50 text-[11px] uppercase tracking-wider font-bold text-slate-600 border-b border-slate-200 sticky top-0 z-10">
              <tr>
                <th className="py-3 px-3 text-center w-12">ลำดับ</th>
                <th className="py-3 px-3">รหัส (idvisit)</th>
                <th className="py-3 px-3">HN</th>
                <th className="py-3 px-3">วันที่เยี่ยม</th>
                <th className="py-3 px-3 text-center">หน่วยงาน</th>
                <th className="py-3 px-3">PCT</th>
                <th className="py-3 px-3 text-center">counselling</th>
                <th className="py-3 px-3 text-center">ผลcounselling</th>
                <th className="py-3 px-3">สาเหตุงดเลือน</th>
                <th className="py-3 px-3">ผู้บันทึก (fullname)</th>
                <th className="py-3 px-3 text-right">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={11} className="py-10 text-center text-slate-400">
                    กำลังโหลดข้อมูล Pre-op...
                  </td>
                </tr>
              ) : filteredVisits.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-10 text-center text-slate-400">
                    {visits.length === 0 ? 'ยังไม่มีข้อมูลการเยี่ยม Pre-op' : 'ไม่พบข้อมูลที่ตรงกับเงื่อนไขการค้นหา'}
                  </td>
                </tr>
              ) : (
                filteredVisits.map((item, idx) => (
                  <tr key={item.idvisit} className="hover:bg-emerald-50/40 transition-colors">
                    <td className="py-2.5 px-3 text-center text-slate-400 font-mono text-[11px]">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">
                      {item.idvisit}
                    </td>
                    <td className="py-2.5 px-3 font-mono font-bold text-emerald-800">
                      <span className="bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                        {item.hn}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap font-medium text-slate-700">
                      {item.notedate}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                          item.depttype === 'OPD'
                            ? 'bg-sky-50 text-sky-700 border-sky-200'
                            : 'bg-indigo-50 text-indigo-700 border-indigo-200'
                        }`}
                      >
                        {item.depttype}
                      </span>
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="font-semibold text-purple-800 bg-purple-50 px-2 py-0.5 rounded text-[11px] border border-purple-200">
                        {item.pct}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          item.visit === 'ทำ'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-slate-100 text-slate-600 border border-slate-200'
                        }`}
                      >
                        {item.visit}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                          item.typevisit === 'งดเลื่อน'
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : 'bg-teal-50 text-teal-700 border-teal-200'
                        }`}
                      >
                        {item.typevisit}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-rose-700 font-medium">
                      {item.typevisit === 'งดเลื่อน' && item.typenovisit ? item.typenovisit : '-'}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-slate-700">
                      {item.fullname || '-'}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleStartEdit(item)}
                          className="p-1.5 text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
                          title="แก้ไข"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(item)}
                          className="p-1.5 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                          title="ลบ"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
