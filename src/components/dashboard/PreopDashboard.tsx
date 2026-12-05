import React, { useState, useEffect, useMemo } from 'react';
import {
  BarChart3,
  Calendar,
  Filter,
  RefreshCw,
  ClipboardList,
  Search,
  FileSpreadsheet,
  TrendingUp,
  Users,
  AlertTriangle,
  CheckCircle2
} from 'lucide-react';
import * as XLSX from 'xlsx';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Cell,
  PieChart,
  Pie,
  Legend
} from 'recharts';
import { PreopVisitRecord } from '../../types';
import { getVisits } from '../../services/db';
import { BEDatePicker } from '../common/BEDatePicker';
import { isDateInRange, parseBEDateToTimestamp, getTodayBEDate } from '../../utils/dateUtils';
import { showSuccessAlert, showErrorAlert } from '../../utils/sweetalert';

const DEPT_OPTIONS = ['OPD', 'IPD'] as const;
const PCT_OPTIONS = [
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

const CHART_COLORS = [
  '#059669',
  '#0284c7',
  '#f59e0b',
  '#e11d48',
  '#7c3aed',
  '#0d9488',
  '#ea580c',
  '#4f46e5',
  '#10b981',
  '#ec4899',
  '#64748b'
];

type PreopDimension =
  | 'depttype'
  | 'pct'
  | 'visit'
  | 'typevisit'
  | 'typenovisit'
  | 'fullname'
  | 'notedate';

const DIMENSION_LABELS: Record<PreopDimension, string> = {
  depttype: 'ประเภทหน่วยงาน (depttype)',
  pct: 'แผนก / PCT (pct)',
  visit: 'การทำ counselling (visit)',
  typevisit: 'ผล counselling (typevisit)',
  typenovisit: 'สาเหตุงดเลือน (typenovisit)',
  fullname: 'ผู้ประเมิน / ผู้บันทึก (fullname)',
  notedate: 'รายวันตามวันที่เยี่ยม (notedate)'
};

const summarizeField = (
  records: PreopVisitRecord[],
  getter: (r: PreopVisitRecord) => string,
  sortMode: 'count' | 'date' = 'count'
): Array<{ name: string; count: number; percent: string }> => {
  const total = records.length;
  if (total === 0) return [];
  const counts: Record<string, number> = {};
  records.forEach(r => {
    const val = getter(r).trim() || '(ไม่ระบุ)';
    counts[val] = (counts[val] || 0) + 1;
  });

  const items = Object.entries(counts).map(([name, count]) => ({
    name,
    count,
    percent: ((count / total) * 100).toFixed(1)
  }));

  if (sortMode === 'date') {
    return items.sort(
      (a, b) => parseBEDateToTimestamp(a.name) - parseBEDateToTimestamp(b.name)
    );
  }
  return items.sort((a, b) => b.count - a.count);
};

export const PreopDashboard: React.FC = () => {
  const [visits, setVisits] = useState<PreopVisitRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Filters
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [filterDepttype, setFilterDepttype] = useState<string>('');
  const [filterPct, setFilterPct] = useState<string>('');
  const [filterVisit, setFilterVisit] = useState<string>('');
  const [filterTypevisit, setFilterTypevisit] = useState<string>('');
  const [searchText, setSearchText] = useState<string>('');

  // Active dimension for main interactive chart + summary table
  const [selectedDimension, setSelectedDimension] = useState<PreopDimension>('pct');
  const [activeTab, setActiveTab] = useState<'stats' | 'list'>('stats');

  const loadData = async () => {
    setLoading(true);
    try {
      const data = await getVisits();
      setVisits(data);
    } catch (err) {
      console.error('Failed to load pre-op visits:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filteredVisits = useMemo(() => {
    return visits.filter(item => {
      if (startDate || endDate) {
        if (!isDateInRange(item.notedate, startDate || undefined, endDate || undefined)) {
          return false;
        }
      }
      if (filterDepttype && item.depttype !== filterDepttype) return false;
      if (filterPct && item.pct !== filterPct) return false;
      if (filterVisit && item.visit !== filterVisit) return false;
      if (filterTypevisit && item.typevisit !== filterTypevisit) return false;
      return true;
    });
  }, [visits, startDate, endDate, filterDepttype, filterPct, filterVisit, filterTypevisit]);

  const searchedList = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return filteredVisits;
    return filteredVisits.filter(item =>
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
  }, [filteredVisits, searchText]);

  const totalCount = filteredVisits.length;

  // KPI Metrics
  const kpi = useMemo(() => {
    const counselDone = filteredVisits.filter(v => v.visit === 'ทำ').length;
    const counselNotDone = filteredVisits.filter(v => v.visit === 'ไม่ทำ').length;
    const cancelled = filteredVisits.filter(v => v.typevisit === 'งดเลื่อน').length;
    const proceeded = filteredVisits.filter(v => v.typevisit === 'ไม่งดเลื่อน').length;
    const opdCount = filteredVisits.filter(v => v.depttype === 'OPD').length;
    const ipdCount = filteredVisits.filter(v => v.depttype === 'IPD').length;

    return {
      counselDone,
      counselNotDone,
      counselDonePct: totalCount > 0 ? ((counselDone / totalCount) * 100).toFixed(1) : '0.0',
      cancelled,
      proceeded,
      cancelledPct: totalCount > 0 ? ((cancelled / totalCount) * 100).toFixed(1) : '0.0',
      proceededPct: totalCount > 0 ? ((proceeded / totalCount) * 100).toFixed(1) : '0.0',
      opdCount,
      ipdCount
    };
  }, [filteredVisits, totalCount]);

  // Precomputed Summaries for each key dimension
  const depttypeSummary = useMemo(
    () => summarizeField(filteredVisits, r => r.depttype || ''),
    [filteredVisits]
  );
  const pctSummary = useMemo(
    () => summarizeField(filteredVisits, r => r.pct || ''),
    [filteredVisits]
  );
  const visitSummary = useMemo(
    () => summarizeField(filteredVisits, r => r.visit || ''),
    [filteredVisits]
  );
  const typevisitSummary = useMemo(
    () => summarizeField(filteredVisits, r => r.typevisit || ''),
    [filteredVisits]
  );
  const typenovisitSummary = useMemo(() => {
    const cancelledOnly = filteredVisits.filter(r => r.typevisit === 'งดเลื่อน');
    return summarizeField(cancelledOnly, r => r.typenovisit || '(ไม่ระบุสาเหตุ)');
  }, [filteredVisits]);
  const fullnameSummary = useMemo(
    () => summarizeField(filteredVisits, r => r.fullname || ''),
    [filteredVisits]
  );
  const notedateSummary = useMemo(
    () => summarizeField(filteredVisits, r => r.notedate || '', 'date'),
    [filteredVisits]
  );

  // Active Dimension Data
  const activeDimensionData = useMemo(() => {
    switch (selectedDimension) {
      case 'depttype':
        return depttypeSummary;
      case 'pct':
        return pctSummary;
      case 'visit':
        return visitSummary;
      case 'typevisit':
        return typevisitSummary;
      case 'typenovisit':
        return typenovisitSummary;
      case 'fullname':
        return fullnameSummary;
      case 'notedate':
        return notedateSummary;
    }
  }, [
    selectedDimension,
    depttypeSummary,
    pctSummary,
    visitSummary,
    typevisitSummary,
    typenovisitSummary,
    fullnameSummary,
    notedateSummary
  ]);

  const activeDimensionDenominator =
    selectedDimension === 'typenovisit' ? kpi.cancelled : totalCount;

  const hasActiveFilters = Boolean(
    startDate || endDate || filterDepttype || filterPct || filterVisit || filterTypevisit
  );

  const handleClearFilters = () => {
    setStartDate('');
    setEndDate('');
    setFilterDepttype('');
    setFilterPct('');
    setFilterVisit('');
    setFilterTypevisit('');
  };

  const handleExportXlsx = () => {
    try {
      if (filteredVisits.length === 0) {
        showErrorAlert('ไม่มีข้อมูลสำหรับส่งออก', 'ไม่พบข้อมูล Pre-op ตามเงื่อนไขที่เลือก');
        return;
      }

      const fitCols = (ws: XLSX.WorkSheet, rows: Array<Array<string | number>>) => {
        const widths: number[] = [];
        rows.forEach(row => {
          row.forEach((cell, i) => {
            const len = String(cell ?? '').length;
            widths[i] = Math.max(widths[i] || 10, Math.min(len + 4, 48));
          });
        });
        ws['!cols'] = widths.map(wch => ({ wch }));
      };

      const addSheet = (wb: XLSX.WorkBook, name: string, rows: Array<Array<string | number>>) => {
        const ws = XLSX.utils.aoa_to_sheet(rows);
        fitCols(ws, rows);
        XLSX.utils.book_append_sheet(wb, ws, name);
      };

      const buildSummaryRows = (
        title: string,
        data: Array<{ name: string; count: number; percent: string }>,
        denom: number
      ): Array<Array<string | number>> => [
        [title],
        ['ลำดับ', 'รายการ', 'จำนวนนับ (ราย)', 'ร้อยละ (%)'],
        ...data.map((d, idx) => [idx + 1, d.name, d.count, `${d.percent}%`]),
        ['', 'รวมทั้งหมด', denom, '100.0%']
      ];

      const wb = XLSX.utils.book_new();
      const dateLabel =
        startDate || endDate
          ? `${startDate || 'เริ่มต้น'} ถึง ${endDate || 'ปัจจุบัน'}`
          : 'ทั้งหมด';

      const overviewRows: Array<Array<string | number>> = [
        ['รายงานการเยี่ยมประเมินก่อนผ่าตัด (Pre-op)'],
        ['ช่วงวันที่เยี่ยม (notedate)', dateLabel],
        ['ประเภทหน่วยงาน (depttype)', filterDepttype || 'ทั้งหมด'],
        ['PCT', filterPct || 'ทั้งหมด'],
        ['counselling (visit)', filterVisit || 'ทั้งหมด'],
        ['ผล counselling (typevisit)', filterTypevisit || 'ทั้งหมด'],
        ['วันที่ส่งออก', getTodayBEDate()],
        [],
        ['ตัวชี้วัดภาพรวม', 'จำนวน (ราย)', 'ร้อยละ (%)'],
        ['ผู้ป่วย Pre-op ทั้งหมด', totalCount, '100.0%'],
        ['ทำ counselling', kpi.counselDone, `${kpi.counselDonePct}%`],
        ['งดเลื่อน', kpi.cancelled, `${kpi.cancelledPct}%`],
        ['ไม่งดเลื่อน', kpi.proceeded, `${kpi.proceededPct}%`],
        [],
        ...buildSummaryRows('1. ประเภทหน่วยงาน (depttype)', depttypeSummary, totalCount),
        [],
        ...buildSummaryRows('2. แผนก / PCT (pct)', pctSummary, totalCount),
        [],
        ...buildSummaryRows('3. การทำ counselling (visit)', visitSummary, totalCount),
        [],
        ...buildSummaryRows('4. ผล counselling (typevisit)', typevisitSummary, totalCount),
        [],
        ...buildSummaryRows('5. สาเหตุงดเลือน (typenovisit)', typenovisitSummary, kpi.cancelled),
        [],
        ...buildSummaryRows('6. ผู้ประเมิน / ผู้บันทึก (fullname)', fullnameSummary, totalCount),
        [],
        ...buildSummaryRows('7. รายวันตามวันที่เยี่ยม (notedate)', notedateSummary, totalCount)
      ];

      addSheet(wb, 'ภาพรวม_Preop', overviewRows);
      addSheet(wb, 'สาเหตุงดเลือน', buildSummaryRows('สาเหตุงดเลือน (typenovisit)', typenovisitSummary, kpi.cancelled));
      addSheet(wb, 'รายชื่อ_Preop', [
        [
          'ลำดับ',
          'รหัส (idvisit)',
          'HN',
          'วันที่เยี่ยม (notedate)',
          'หน่วยงาน (depttype)',
          'PCT',
          'counselling (visit)',
          'ผลcounselling (typevisit)',
          'สาเหตุงดเลือน (typenovisit)',
          'ผู้บันทึก (fullname)'
        ],
        ...filteredVisits.map((r, idx) => [
          idx + 1,
          r.idvisit,
          r.hn,
          r.notedate,
          r.depttype,
          r.pct,
          r.visit,
          r.typevisit,
          r.typevisit === 'งดเลื่อน' ? r.typenovisit || '-' : '-',
          r.fullname || '-'
        ])
      ]);

      const wbOut = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      const blob = new Blob([wbOut], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `รายงาน_Preop_${getTodayBEDate().replace(/\//g, '-')}.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      showSuccessAlert('ส่งออกรายงาน (.xlsx) เรียบร้อยแล้ว');
    } catch (err: any) {
      showErrorAlert('ส่งออกไม่สำเร็จ', err?.message || 'เกิดข้อผิดพลาด');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-3xl p-6 shadow-sm border border-emerald-50 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <span className="w-2 h-6 bg-emerald-400 rounded-full shrink-0"></span>
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-800 flex items-center gap-2">
              <ClipboardList className="w-5 h-5 text-emerald-600" />
              <span>รายงาน Pre-op</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              สรุปผลการเยี่ยมประเมินก่อนผ่าตัด counselling และการงดเลื่อน (ตาราง tblvisit)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportXlsx}
            disabled={loading || filteredVisits.length === 0}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white shadow-sm transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>ส่งออกรายงาน (.xlsx)</span>
          </button>
          <button
            type="button"
            onClick={loadData}
            className="p-2 text-emerald-700 hover:text-emerald-900 bg-emerald-50 hover:bg-emerald-100 rounded-xl border border-emerald-100 transition-colors cursor-pointer"
            title="รีเฟรชข้อมูล"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-emerald-600' : ''}`} />
          </button>
        </div>
      </div>

      {/* Filters Card */}
      <div className="bg-white rounded-3xl p-5 shadow-sm border border-emerald-50 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-700 uppercase tracking-wide">
            <Filter className="w-3.5 h-3.5 text-emerald-600" />
            <span>ตัวกรองข้อมูลรายงาน Pre-op</span>
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="text-xs text-rose-600 hover:text-rose-800 font-semibold cursor-pointer"
            >
              ล้างตัวกรองทั้งหมด
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          {/* Start Date */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1 flex items-center gap-1">
              <Calendar className="w-3 h-3 text-emerald-600" />
              จากวันที่เยี่ยม
            </label>
            <BEDatePicker
              value={startDate}
              onChange={setStartDate}
              placeholder="จากวันที่ (พ.ศ.)"
            />
          </div>

          {/* End Date */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1 flex items-center gap-1">
              <Calendar className="w-3 h-3 text-emerald-600" />
              ถึงวันที่เยี่ยม
            </label>
            <BEDatePicker
              value={endDate}
              onChange={setEndDate}
              placeholder="ถึงวันที่ (พ.ศ.)"
            />
          </div>

          {/* depttype */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              ประเภทหน่วยงาน (depttype)
            </label>
            <select
              value={filterDepttype}
              onChange={e => setFilterDepttype(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-emerald-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-400 text-slate-700"
            >
              <option value="">ทั้งหมด</option>
              {DEPT_OPTIONS.map(opt => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          {/* pct */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              PCT
            </label>
            <select
              value={filterPct}
              onChange={e => setFilterPct(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-emerald-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-400 text-slate-700"
            >
              <option value="">ทั้งหมด</option>
              {PCT_OPTIONS.map(opt => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          {/* visit */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              counselling (visit)
            </label>
            <select
              value={filterVisit}
              onChange={e => setFilterVisit(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-emerald-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-400 text-slate-700"
            >
              <option value="">ทั้งหมด</option>
              {VISIT_OPTIONS.map(opt => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          {/* typevisit */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              ผล counselling (typevisit)
            </label>
            <select
              value={filterTypevisit}
              onChange={e => setFilterTypevisit(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-emerald-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-400 text-slate-700"
            >
              <option value="">ทั้งหมด</option>
              {TYPE_VISIT_OPTIONS.map(opt => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-emerald-50">
          <p className="text-xs font-semibold text-slate-500">จำนวนเยี่ยม Pre-op รวม</p>
          <h3 className="text-3xl font-black text-emerald-600 font-mono mt-1">
            {totalCount.toLocaleString()}
          </h3>
          <p className="text-xs text-slate-400 mt-1">
            OPD {kpi.opdCount.toLocaleString()} / IPD {kpi.ipdCount.toLocaleString()} ราย
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl shadow-sm border border-emerald-50">
          <p className="text-xs font-semibold text-slate-500">ทำ counselling</p>
          <h3 className="text-3xl font-black text-sky-600 font-mono mt-1">
            {kpi.counselDone.toLocaleString()}
          </h3>
          <p className="text-xs text-sky-700 font-medium mt-1">
            คิดเป็น {kpi.counselDonePct}% (ไม่ทำ {kpi.counselNotDone.toLocaleString()} ราย)
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl shadow-sm border border-emerald-50">
          <p className="text-xs font-semibold text-slate-500">ไม่งดเลื่อน</p>
          <h3 className="text-3xl font-black text-teal-600 font-mono mt-1">
            {kpi.proceeded.toLocaleString()}
          </h3>
          <p className="text-xs text-teal-700 font-medium mt-1">
            คิดเป็น {kpi.proceededPct}% ของทั้งหมด
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl shadow-sm border border-rose-100">
          <p className="text-xs font-semibold text-rose-700">งดเลื่อน</p>
          <h3 className="text-3xl font-black text-rose-600 font-mono mt-1">
            {kpi.cancelled.toLocaleString()}
          </h3>
          <p className="text-xs text-rose-600 font-medium mt-1">
            คิดเป็น {kpi.cancelledPct}% ของทั้งหมด
          </p>
        </div>
      </div>

      {/* Mode Switch */}
      <div className="bg-white p-4 rounded-3xl border border-emerald-50 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500 font-medium">รูปแบบการแสดงผล:</span>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab('stats')}
              className={`px-4 py-1.5 rounded-xl text-xs font-medium transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'stats'
                  ? 'bg-emerald-600 text-white shadow-sm font-semibold'
                  : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>สรุปสถิติ & กราฟ</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('list')}
              className={`px-4 py-1.5 rounded-xl text-xs font-medium transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'list'
                  ? 'bg-emerald-600 text-white shadow-sm font-semibold'
                  : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
              }`}
            >
              <ClipboardList className="w-3.5 h-3.5" />
              <span>รายชื่อผู้ป่วย Pre-op ({totalCount.toLocaleString()} ราย)</span>
            </button>
          </div>
        </div>
      </div>

      {activeTab === 'stats' ? (
        <div className="space-y-6">
          {/* Interactive Dimension Selector */}
          <div className="bg-white p-5 rounded-3xl border border-emerald-50 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs font-bold text-slate-700 uppercase tracking-wide flex items-center gap-1.5">
                <BarChart3 className="w-3.5 h-3.5 text-emerald-600" />
                <span>เลือกมิติข้อมูลเพื่อแสดงกราฟและตารางสรุป:</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(DIMENSION_LABELS) as PreopDimension[]).map(dim => (
                  <button
                    key={dim}
                    type="button"
                    onClick={() => setSelectedDimension(dim)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                      selectedDimension === dim
                        ? 'bg-emerald-600 text-white shadow-sm font-semibold'
                        : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                    }`}
                  >
                    {DIMENSION_LABELS[dim]}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Interactive Main Chart & Table */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Bar Chart */}
            <div className="bg-white p-6 rounded-3xl border border-emerald-50 shadow-sm flex flex-col">
              <div className="flex items-center justify-between mb-4 border-b border-slate-100 pb-3">
                <h3 className="font-bold text-base text-slate-700 flex items-center gap-2">
                  <span className="w-2 h-5 bg-emerald-400 rounded-full shrink-0"></span>
                  <span>แผนภูมิ: {DIMENSION_LABELS[selectedDimension]}</span>
                </h3>
                <span className="text-xs text-slate-400 font-medium">
                  รวม {activeDimensionDenominator.toLocaleString()} ราย
                </span>
              </div>

              <div className="w-full h-72">
                {activeDimensionData.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400">
                    ไม่มีข้อมูลตามเงื่อนไขที่เลือก
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={activeDimensionData}
                      margin={{ top: 10, right: 10, left: -15, bottom: 25 }}
                    >
                      <XAxis
                        dataKey="name"
                        interval={0}
                        angle={-20}
                        textAnchor="end"
                        tick={{ fontSize: 10, fill: '#475569' }}
                      />
                      <YAxis tick={{ fontSize: 10, fill: '#475569' }} allowDecimals={false} />
                      <Tooltip
                        formatter={(val: any) => [
                          `${val} ราย (${
                            activeDimensionDenominator > 0
                              ? ((Number(val) / activeDimensionDenominator) * 100).toFixed(1)
                              : '0.0'
                          }%)`,
                          'จำนวน'
                        ]}
                        contentStyle={{
                          backgroundColor: '#ffffff',
                          borderRadius: 12,
                          borderColor: '#d1fae5'
                        }}
                      />
                      <Bar dataKey="count" radius={[8, 8, 0, 0]}>
                        {activeDimensionData.map((_, index) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={CHART_COLORS[index % CHART_COLORS.length]}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            {/* Summary Table */}
            <div className="bg-white p-6 rounded-3xl border border-emerald-50 shadow-sm flex flex-col overflow-hidden">
              <div className="flex items-center justify-between mb-4 border-b border-slate-100 pb-3">
                <h3 className="font-bold text-base text-slate-700 flex items-center gap-2">
                  <span className="w-2 h-5 bg-emerald-400 rounded-full shrink-0"></span>
                  <span>ตารางสรุปจำนวนนับและร้อยละ</span>
                </h3>
              </div>

              <div className="overflow-y-auto max-h-72 rounded-xl border border-slate-100">
                <table className="w-full text-left text-xs text-slate-700 border-collapse">
                  <thead className="bg-slate-50 text-[11px] uppercase tracking-wider font-bold text-slate-500 sticky top-0 border-b border-slate-100">
                    <tr>
                      <th className="py-3 px-4">รายการ</th>
                      <th className="py-3 px-4 text-right">จำนวนนับ (ราย)</th>
                      <th className="py-3 px-4 text-right">ร้อยละ (%)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {activeDimensionData.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="py-6 text-center text-slate-400">
                          ไม่มีข้อมูล
                        </td>
                      </tr>
                    ) : (
                      activeDimensionData.map((item, idx) => (
                        <tr key={item.name} className="hover:bg-emerald-50/30 transition-colors">
                          <td className="py-2.5 px-4 font-medium flex items-center gap-2">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                            />
                            <span>{item.name}</span>
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono font-semibold text-slate-800">
                            {item.count.toLocaleString()}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono text-emerald-700 font-bold">
                            {item.percent}%
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* All Key Pre-op Summaries Side-by-Side (depttype, visit, typevisit, typenovisit, pct, fullname) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* depttype Pie/Summary */}
            <div className="bg-white p-5 rounded-3xl border border-emerald-50 shadow-sm space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <h4 className="font-bold text-sm text-slate-800">ประเภทหน่วยงาน (depttype)</h4>
                <span className="text-[11px] text-slate-400">{totalCount} ราย</span>
              </div>
              <div className="h-44">
                {depttypeSummary.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400">ไม่มีข้อมูล</div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={depttypeSummary}
                        dataKey="count"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={36}
                        outerRadius={58}
                        paddingAngle={3}
                      >
                        {depttypeSummary.map((_, idx) => (
                          <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(val: any) => [`${val} ราย`, 'จำนวน']} />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                {depttypeSummary.map(item => (
                  <div key={item.name} className="py-1.5 flex items-center justify-between">
                    <span className="font-medium text-slate-700">{item.name}</span>
                    <span className="font-mono font-bold text-emerald-700">
                      {item.count.toLocaleString()} ({item.percent}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* visit (counselling) Summary */}
            <div className="bg-white p-5 rounded-3xl border border-emerald-50 shadow-sm space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <h4 className="font-bold text-sm text-slate-800 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-sky-600" />
                  <span>counselling (visit)</span>
                </h4>
                <span className="text-[11px] text-slate-400">{totalCount} ราย</span>
              </div>
              <div className="h-44">
                {visitSummary.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400">ไม่มีข้อมูล</div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={visitSummary}
                        dataKey="count"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={36}
                        outerRadius={58}
                        paddingAngle={3}
                      >
                        {visitSummary.map((item, idx) => (
                          <Cell
                            key={idx}
                            fill={item.name === 'ทำ' ? '#0284c7' : '#94a3b8'}
                          />
                        ))}
                      </Pie>
                      <Tooltip formatter={(val: any) => [`${val} ราย`, 'จำนวน']} />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                {visitSummary.map(item => (
                  <div key={item.name} className="py-1.5 flex items-center justify-between">
                    <span className="font-medium text-slate-700">{item.name}</span>
                    <span className="font-mono font-bold text-sky-700">
                      {item.count.toLocaleString()} ({item.percent}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* typevisit (ผล counselling) Summary */}
            <div className="bg-white p-5 rounded-3xl border border-emerald-50 shadow-sm space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <h4 className="font-bold text-sm text-slate-800 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-rose-600" />
                  <span>ผล counselling (typevisit)</span>
                </h4>
                <span className="text-[11px] text-slate-400">{totalCount} ราย</span>
              </div>
              <div className="h-44">
                {typevisitSummary.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400">ไม่มีข้อมูล</div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={typevisitSummary}
                        dataKey="count"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={36}
                        outerRadius={58}
                        paddingAngle={3}
                      >
                        {typevisitSummary.map((item, idx) => (
                          <Cell
                            key={idx}
                            fill={item.name === 'งดเลื่อน' ? '#e11d48' : '#059669'}
                          />
                        ))}
                      </Pie>
                      <Tooltip formatter={(val: any) => [`${val} ราย`, 'จำนวน']} />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                {typevisitSummary.map(item => (
                  <div key={item.name} className="py-1.5 flex items-center justify-between">
                    <span className="font-medium text-slate-700">{item.name}</span>
                    <span
                      className={`font-mono font-bold ${
                        item.name === 'งดเลื่อน' ? 'text-rose-600' : 'text-emerald-700'
                      }`}
                    >
                      {item.count.toLocaleString()} ({item.percent}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Typenovisit (สาเหตุงดเลือน) & Fullname / PCT Summaries */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* typenovisit */}
            <div className="bg-white p-6 rounded-3xl border border-rose-100 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h4 className="font-bold text-sm text-rose-800 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600" />
                  <span>สรุปสาเหตุงดเลือน (typenovisit)</span>
                </h4>
                <span className="text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 px-2.5 py-0.5 rounded-full">
                  งดเลื่อนทั้งหมด {kpi.cancelled.toLocaleString()} ราย
                </span>
              </div>

              <div className="overflow-y-auto max-h-64 rounded-xl border border-slate-100">
                <table className="w-full text-left text-xs text-slate-700 border-collapse">
                  <thead className="bg-slate-50 text-[11px] uppercase font-bold text-slate-500 sticky top-0 border-b border-slate-100">
                    <tr>
                      <th className="py-2.5 px-4">ลำดับ</th>
                      <th className="py-2.5 px-4">สาเหตุงดเลือน</th>
                      <th className="py-2.5 px-4 text-right">จำนวน (ราย)</th>
                      <th className="py-2.5 px-4 text-right">ร้อยละ (ของงดเลื่อน)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {typenovisitSummary.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-6 text-center text-slate-400">
                          ไม่พบรายการที่งดเลื่อนตามเงื่อนไขที่เลือก
                        </td>
                      </tr>
                    ) : (
                      typenovisitSummary.map((item, idx) => (
                        <tr key={item.name} className="hover:bg-rose-50/30">
                          <td className="py-2 px-4 text-slate-400 font-mono">{idx + 1}</td>
                          <td className="py-2 px-4 font-semibold text-rose-800">{item.name}</td>
                          <td className="py-2 px-4 text-right font-mono font-bold">
                            {item.count.toLocaleString()}
                          </td>
                          <td className="py-2 px-4 text-right font-mono font-bold text-rose-600">
                            {item.percent}%
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* fullname (Staff summary) */}
            <div className="bg-white p-6 rounded-3xl border border-emerald-50 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h4 className="font-bold text-sm text-slate-800 flex items-center gap-2">
                  <Users className="w-4 h-4 text-emerald-600" />
                  <span>สรุปจำนวนตามผู้บันทึก / ผู้ประเมิน (fullname)</span>
                </h4>
                <span className="text-xs text-slate-400">{fullnameSummary.length} คน</span>
              </div>

              <div className="overflow-y-auto max-h-64 rounded-xl border border-slate-100">
                <table className="w-full text-left text-xs text-slate-700 border-collapse">
                  <thead className="bg-slate-50 text-[11px] uppercase font-bold text-slate-500 sticky top-0 border-b border-slate-100">
                    <tr>
                      <th className="py-2.5 px-4">ลำดับ</th>
                      <th className="py-2.5 px-4">ชื่อ-สกุล (fullname)</th>
                      <th className="py-2.5 px-4 text-right">จำนวน (ราย)</th>
                      <th className="py-2.5 px-4 text-right">ร้อยละ (%)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {fullnameSummary.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-6 text-center text-slate-400">
                          ไม่มีข้อมูล
                        </td>
                      </tr>
                    ) : (
                      fullnameSummary.map((item, idx) => (
                        <tr key={item.name} className="hover:bg-emerald-50/30">
                          <td className="py-2 px-4 text-slate-400 font-mono">{idx + 1}</td>
                          <td className="py-2 px-4 font-medium text-slate-800">{item.name}</td>
                          <td className="py-2 px-4 text-right font-mono font-bold">
                            {item.count.toLocaleString()}
                          </td>
                          <td className="py-2 px-4 text-right font-mono font-bold text-emerald-700">
                            {item.percent}%
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Detailed Table List */
        <div className="bg-white rounded-3xl border border-emerald-100 shadow-sm overflow-hidden p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-600" />
              <h3 className="font-bold text-base text-slate-800">
                ตารางรายละเอียดผู้ป่วย Pre-op ({searchedList.length.toLocaleString()} รายการ)
              </h3>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2" />
              <input
                type="text"
                value={searchText}
                onChange={e => setSearchText(e.target.value)}
                placeholder="ค้นหา HN, PCT, สาเหตุงดเลือน..."
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-700"
              />
            </div>
          </div>

          <div className="overflow-auto max-h-[600px] rounded-2xl border border-slate-100">
            <table className="w-full text-left text-xs text-slate-700 border-collapse">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wider font-bold text-slate-600 border-b border-slate-200 sticky top-0 z-10">
                <tr>
                  <th className="py-3 px-3 text-center w-12">ลำดับ</th>
                  <th className="py-3 px-3">idvisit</th>
                  <th className="py-3 px-3">HN</th>
                  <th className="py-3 px-3">วันที่เยี่ยม</th>
                  <th className="py-3 px-3 text-center">หน่วยงาน</th>
                  <th className="py-3 px-3">PCT</th>
                  <th className="py-3 px-3 text-center">counselling</th>
                  <th className="py-3 px-3 text-center">ผลcounselling</th>
                  <th className="py-3 px-3">สาเหตุงดเลือน</th>
                  <th className="py-3 px-3">ผู้บันทึก (fullname)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {searchedList.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-10 text-center text-slate-400">
                      ไม่พบข้อมูลตามเงื่อนไขที่เลือก
                    </td>
                  </tr>
                ) : (
                  searchedList.map((item, idx) => (
                    <tr key={item.idvisit} className="hover:bg-emerald-50/40 transition-colors">
                      <td className="py-2.5 px-3 text-center text-slate-400 font-mono text-[11px]">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500">
                        {item.idvisit}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-emerald-800">
                        <span className="bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                          {item.hn}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap font-medium">
                        {item.notedate}
                      </td>
                      <td className="py-2.5 px-3 text-center font-semibold">
                        {item.depttype}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-purple-800">
                        {item.pct}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        {item.visit}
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
                      <td className="py-2.5 px-3">{item.fullname || '-'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
