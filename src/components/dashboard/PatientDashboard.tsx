import React, { useState, useEffect, useMemo } from 'react';
import {
  PieChart as PieIcon,
  BarChart3,
  Calendar,
  Filter,
  RefreshCw,
  Users,
  Clock,
  Activity,
  Award,
  Search,
  FileText,
  UserCheck,
  AlertTriangle
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Cell
} from 'recharts';
import { PatientRecord, UserLogin } from '../../types';
import { getPatientsFromSupabase, getUsers } from '../../services/db';
import { BEDatePicker } from '../common/BEDatePicker';
import { isDateInRange, parseBEDateToTimestamp } from '../../utils/dateUtils';

const normalizeSpaces = (str: string): string => str.trim().replace(/\s+/g, ' ');

const compareNumericOrText = (rawA: string, rawB: string): number => {
  const a = rawA.trim();
  const b = rawB.trim();
  if (!a && !b) return 0;
  if (!a) return 1;
  if (!b) return -1;

  const numA = Number(a);
  const numB = Number(b);
  const isNumA = !Number.isNaN(numA);
  const isNumB = !Number.isNaN(numB);

  if (isNumA && isNumB) {
    if (numA !== numB) return numA - numB;
  } else {
    const cmp = a.localeCompare(b, 'th', { numeric: true });
    if (cmp !== 0) return cmp;
  }
  return 0;
};

const compareByNocaseAsc = (a: PatientRecord, b: PatientRecord): number => {
  const nocaseCmp = compareNumericOrText(a.nocase || '', b.nocase || '');
  if (nocaseCmp !== 0) return nocaseCmp;

  const dateA = parseBEDateToTimestamp(a.operdate || '');
  const dateB = parseBEDateToTimestamp(b.operdate || '');
  if (dateA !== dateB) return dateA - dateB;

  return compareNumericOrText(a.no || '', b.no || '');
};

const CHART_COLORS = [
  '#059669', // emerald
  '#0284c7', // sky
  '#f59e0b', // amber
  '#e11d48', // rose
  '#7c3aed', // violet
  '#0d9488', // teal
  '#ea580c', // orange
  '#4f46e5', // indigo
  '#10b981', // green
  '#64748b'  // slate
];

export const PatientDashboard: React.FC = () => {
  const [patients, setPatients] = useState<PatientRecord[]>([]);
  const [supabaseTotal, setSupabaseTotal] = useState<number | null>(null);
  const [syncError, setSyncError] = useState<string>('');
  const [users, setUsers] = useState<UserLogin[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [selectedChknote, setSelectedChknote] = useState<string>('');
  const [patientSearch, setPatientSearch] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'list' | 'stats'>('list');
  const [selectedBreakdown, setSelectedBreakdown] = useState<
    'sex' | 'ASA' | 'pct' | 'tegnic' | 'Airway' | 'CaseCode' | 'disect' | 'PainIn' | 'PainOut' | 'postopvisit' | 'AN' | 'chknote'
  >('tegnic');

  const loadData = async () => {
    setLoading(true);
    setSyncError('');
    try {
      const [patRes, userList] = await Promise.all([
        getPatientsFromSupabase(),
        getUsers()
      ]);
      setPatients(patRes.data);
      setSupabaseTotal(patRes.exactCount ?? patRes.data.length);
      setUsers(userList);
    } catch (err: any) {
      console.error('Failed to load patients from Supabase:', err);
      setSyncError(err?.message || 'ไม่สามารถเชื่อมต่อฐานข้อมูล Supabase เพื่อดึงข้อมูลผู้ป่วยได้');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Distinct list of chknote authors (normalized spacing to avoid duplicates)
  const chknoteOptions = useMemo(() => {
    const map = new Map<string, string>();
    patients.forEach(p => {
      if (p.chknote && p.chknote.trim()) {
        const norm = normalizeSpaces(p.chknote);
        if (!map.has(norm)) map.set(norm, norm);
      }
    });
    users.forEach(u => {
      if (u.AN && u.AN.trim()) {
        const norm = normalizeSpaces(u.AN);
        if (!map.has(norm)) map.set(norm, norm);
      }
    });
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b, 'th'));
  }, [patients, users]);

  // Filter patients by operdate range and selected chknote, then sort ascending by nocase
  const filteredPatients = useMemo(() => {
    return patients
      .filter(p => {
        // Date filter
        if (startDate || endDate) {
          if (!isDateInRange(p.operdate, startDate || undefined, endDate || undefined)) {
            return false;
          }
        }
        // chknote filter
        if (selectedChknote) {
          const cNote = normalizeSpaces(p.chknote || '');
          if (cNote !== normalizeSpaces(selectedChknote)) return false;
        }
        return true;
      })
      .sort(compareByNocaseAsc);
  }, [patients, startDate, endDate, selectedChknote]);

  // Search filter for patient table list
  const searchedPatients = useMemo(() => {
    if (!patientSearch.trim()) return filteredPatients;
    const q = patientSearch.trim().toLowerCase();
    return filteredPatients.filter(p => {
      return (
        (p.hn && p.hn.toLowerCase().includes(q)) ||
        (p.no && p.no.toLowerCase().includes(q)) ||
        (p.nocase && p.nocase.toLowerCase().includes(q)) ||
        (p.operdate && p.operdate.includes(q)) ||
        (p.CaseCode && p.CaseCode.toLowerCase().includes(q)) ||
        (p.tegnic && p.tegnic.toLowerCase().includes(q)) ||
        (p.Airway && p.Airway.toLowerCase().includes(q)) ||
        (p.pct && p.pct.toLowerCase().includes(q)) ||
        (p.AN && p.AN.toLowerCase().includes(q)) ||
        (p.chknote && p.chknote.toLowerCase().includes(q))
      );
    });
  }, [filteredPatients, patientSearch]);

  const totalCount = filteredPatients.length;

  // Averages: age, TimeOR, TimePACU
  const averages = useMemo(() => {
    if (totalCount === 0) return { age: 0, timeOR: 0, timePACU: 0 };
    let sumAge = 0, countAge = 0;
    let sumTimeOR = 0, countTimeOR = 0;
    let sumTimePACU = 0, countTimePACU = 0;

    filteredPatients.forEach(p => {
      const numAge = parseFloat(p.age);
      if (!isNaN(numAge)) {
        sumAge += numAge;
        countAge++;
      }
      const numOR = parseFloat(p.TimeOR);
      if (!isNaN(numOR)) {
        sumTimeOR += numOR;
        countTimeOR++;
      }
      const numPACU = parseFloat(p.TimePACU);
      if (!isNaN(numPACU)) {
        sumTimePACU += numPACU;
        countTimePACU++;
      }
    });

    return {
      age: countAge ? (sumAge / countAge).toFixed(1) : '0',
      timeOR: countTimeOR ? (sumTimeOR / countTimeOR).toFixed(1) : '0',
      timePACU: countTimePACU ? (sumTimePACU / countTimePACU).toFixed(1) : '0'
    };
  }, [filteredPatients, totalCount]);

  // Breakdown counts and percentages
  const breakdownData = useMemo(() => {
    if (totalCount === 0) return [];
    const counts: Record<string, number> = {};

    filteredPatients.forEach(p => {
      const val = (p[selectedBreakdown] as string) || '(ไม่ระบุ)';
      counts[val] = (counts[val] || 0) + 1;
    });

    return Object.entries(counts)
      .map(([name, count]) => ({
        name,
        count,
        percent: ((count / totalCount) * 100).toFixed(1)
      }))
      .sort((a, b) => b.count - a.count);
  }, [filteredPatients, totalCount, selectedBreakdown]);

  const breakdownLabels: Record<string, string> = {
    sex: 'เพศ (sex)',
    ASA: 'ระดับความเสี่ยง (ASA)',
    pct: 'แผนก (pct)',
    tegnic: 'วิธีระงับความรู้สึก (tegnic)',
    Airway: 'ทางเดินหายใจ (Airway)',
    CaseCode: 'ประเภทเคส (CaseCode)',
    disect: 'อุณหภูมิร่างกาย (disect)',
    PainIn: 'Pain In',
    PainOut: 'Pain Out',
    postopvisit: 'การเยี่ยมหลังผ่าตัด (postopvisit)',
    AN: 'ชื่อพยาบาลดมยา (AN)',
    chknote: 'ชื่อผู้บันทึกข้อมูล (chknote)'
  };

  return (
    <div className="space-y-6">
      {/* Header & Date Range + chknote Filter */}
      <div className="bg-white rounded-3xl p-6 shadow-sm border border-emerald-50 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="w-2 h-6 bg-emerald-400 rounded-full shrink-0"></span>
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-800">
                รายงานผู้ป่วย
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                รายชื่อผู้ป่วยและสรุปสถิติตามผู้บันทึกข้อมูล (chknote) และช่วงวันที่ทำหัตถการ
              </p>
            </div>
          </div>
        </div>

        {/* Filters: chknote + Date Picker */}
        <div className="flex flex-wrap items-center gap-3">
          {/* chknote Dropdown Selector */}
          <div className="flex items-center gap-2 bg-emerald-50/60 p-1.5 px-3 rounded-2xl border border-emerald-100">
            <span className="text-xs font-semibold text-emerald-900 flex items-center gap-1 shrink-0">
              <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
              ผู้บันทึก (chknote):
            </span>
            <select
              value={selectedChknote}
              onChange={e => setSelectedChknote(e.target.value)}
              className="px-2.5 py-1 text-xs bg-white border border-emerald-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-700 font-medium cursor-pointer"
            >
              <option value="">ทั้งหมด ({chknoteOptions.length} คน)</option>
              {chknoteOptions.map(name => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
            {selectedChknote && (
              <button
                type="button"
                onClick={() => setSelectedChknote('')}
                className="text-xs text-red-600 hover:text-red-800 font-medium px-1 cursor-pointer"
                title="ล้างตัวกรองผู้บันทึก"
              >
                ✕
              </button>
            )}
          </div>

          {/* Date Filters in Buddhist Era */}
          <div className="flex items-center gap-2 bg-emerald-50/60 p-1.5 px-3 rounded-2xl border border-emerald-100">
            <span className="text-xs font-semibold text-emerald-900 flex items-center gap-1 shrink-0">
              <Calendar className="w-3.5 h-3.5 text-emerald-600" />
              ช่วงวันที่:
            </span>
            <div className="w-32">
              <BEDatePicker
                value={startDate}
                onChange={setStartDate}
                placeholder="จากวันที่ (พ.ศ.)"
              />
            </div>
            <span className="text-xs text-slate-400">ถึง</span>
            <div className="w-32">
              <BEDatePicker
                value={endDate}
                onChange={setEndDate}
                placeholder="ถึงวันที่ (พ.ศ.)"
              />
            </div>
            {(startDate || endDate) && (
              <button
                type="button"
                onClick={() => {
                  setStartDate('');
                  setEndDate('');
                }}
                className="text-xs text-red-600 hover:text-red-800 font-medium px-1 cursor-pointer"
                title="ล้างตัวกรองวันที่"
              >
                ล้าง
              </button>
            )}
          </div>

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

      {/* Supabase Error Alert if sync fails */}
      {syncError && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl p-4 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
            <div>
              <p className="font-bold">เกิดข้อผิดพลาดในการดึงข้อมูลจากฐานข้อมูล Supabase</p>
              <p className="text-rose-700 mt-0.5">{syncError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={loadData}
            className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-semibold rounded-xl transition cursor-pointer shrink-0"
          >
            ลองใหม่
          </button>
        </div>
      )}

      {/* Summary KPI Cards & Averages */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-emerald-50 hover:border-emerald-100 transition-all">
          <p className="text-sm text-slate-500 font-medium">ผู้รับบริการรวม (HN)</p>
          <h3 className="text-3xl font-black text-emerald-600 font-mono mt-1">
            {totalCount.toLocaleString()}
          </h3>
          <p className="text-xs text-emerald-600 font-medium mt-1">
            {selectedChknote
              ? `บันทึกโดย: ${selectedChknote}`
              : supabaseTotal !== null
              ? `✓ ตรงกับ Supabase (${supabaseTotal.toLocaleString()} รายการ)`
              : '✓ ทุกผู้บันทึกข้อมูล'}
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl shadow-sm border border-emerald-50 hover:border-emerald-100 transition-all">
          <p className="text-sm text-slate-500 font-medium">ค่าเฉลี่ยอายุ (age)</p>
          <h3 className="text-3xl font-black text-emerald-600 font-mono mt-1">
            {averages.age}
          </h3>
          <p className="text-xs text-slate-400 mt-1">ปี (Mean Age)</p>
        </div>

        <div className="bg-white p-5 rounded-2xl shadow-sm border border-emerald-50 hover:border-emerald-100 transition-all">
          <p className="text-sm text-slate-500 font-medium">เวลาผ่าตัดเฉลี่ย (TimeOR)</p>
          <h3 className="text-3xl font-black text-emerald-600 font-mono mt-1">
            {averages.timeOR}
          </h3>
          <p className="text-xs text-slate-400 mt-1">นาที (ห้องผ่าตัด)</p>
        </div>

        <div className="bg-white p-5 rounded-2xl shadow-sm border border-emerald-50 hover:border-emerald-100 transition-all">
          <p className="text-sm text-slate-500 font-medium">เวลาพักฟื้นเฉลี่ย (TimePACU)</p>
          <h3 className="text-3xl font-black text-emerald-600 font-mono mt-1">
            {averages.timePACU}
          </h3>
          <p className="text-xs text-slate-400 mt-1">นาที (ห้องพักฟื้น)</p>
        </div>
      </div>

      {/* View Mode Toggle: รายการผู้ป่วย (ตาราง) vs รายงานสถิติและแผนภูมิ */}
      <div className="bg-white p-4 rounded-3xl border border-emerald-50 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500 font-medium">รูปแบบการแสดงผล:</span>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab('list')}
              className={`px-4 py-1.5 rounded-xl text-xs font-medium transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'list'
                  ? 'bg-emerald-600 text-white shadow-sm font-semibold'
                  : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>รายการผู้ป่วยตาม chknote ({totalCount} ราย)</span>
            </button>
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
              <span>สรุปสถิติ & แผนภูมิ</span>
            </button>
          </div>
        </div>

        {selectedChknote && (
          <div className="text-xs text-emerald-800 bg-emerald-50 px-3 py-1 rounded-xl border border-emerald-200 font-medium">
            กำลังแสดงข้อมูลเฉพาะผู้บันทึก: <strong className="font-bold">{selectedChknote}</strong>
          </div>
        )}
      </div>

      {/* Main Tab 1: รายการผู้ป่วย ประกอบด้วยคอลัมภ์ hn, operdate, CaseCode, tegnic, Airway, pct, AN, chknote */}
      {activeTab === 'list' ? (
        <div className="bg-white rounded-3xl border border-emerald-100 shadow-sm overflow-hidden p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-100 shrink-0">
                <FileText className="w-5 h-5 text-emerald-600" />
              </div>
              <div>
                <h3 className="font-bold text-base text-slate-800 flex items-center gap-2">
                  <span>ตารางข้อมูลผู้ป่วย</span>
                  {selectedChknote && (
                    <span className="text-xs bg-emerald-100 text-emerald-800 font-semibold px-2.5 py-0.5 rounded-full">
                      ผู้บันทึก: {selectedChknote}
                    </span>
                  )}
                  <span className="text-xs bg-slate-100 text-slate-700 font-semibold px-2 py-0.5 rounded-full">
                    {totalCount} รายการ
                  </span>
                </h3>
                <p className="text-xs text-slate-500">
                  แสดงรายการผู้รับบริการระงับความรู้สึกทั้งหมด ({totalCount.toLocaleString()} รายการ) เรียงตาม ใบที่ (nocase) จากน้อยไปมาก
                </p>
              </div>
            </div>

            {/* Table Search Input */}
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={patientSearch}
                onChange={e => setPatientSearch(e.target.value)}
                placeholder="ค้นหา HN, วันที่, พยาบาล, ผู้บันทึก..."
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-700"
              />
              {patientSearch && (
                <button
                  type="button"
                  onClick={() => setPatientSearch('')}
                  className="absolute right-2.5 top-2 text-xs text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  ✕
                </button>
              )}
            </div>
          </div>

          {/* Table: hn, no, nocase, operdate, CaseCode, tegnic, Airway, pct, AN, chknote */}
          <div className="overflow-auto max-h-[650px] rounded-2xl border border-slate-100">
            <table className="w-full text-left text-xs text-slate-700 border-collapse">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wider font-bold text-slate-600 border-b border-slate-200 sticky top-0 z-10 shadow-2xs">
                <tr>
                  <th className="py-3 px-3 text-center w-12">ลำดับ</th>
                  <th className="py-3 px-3">HN</th>
                  <th className="py-3 px-3 text-center">ครั้งที่ (no)</th>
                  <th className="py-3 px-3 text-center">ใบที่ (nocase)</th>
                  <th className="py-3 px-3">วันที่ผ่าตัด (operdate)</th>
                  <th className="py-3 px-3">ประเภทเคส (CaseCode)</th>
                  <th className="py-3 px-3">วิธีระงับความรู้สึก (tegnic)</th>
                  <th className="py-3 px-3">ทางเดินหายใจ (Airway)</th>
                  <th className="py-3 px-3">แผนก (pct)</th>
                  <th className="py-3 px-3">พยาบาลดมยา (AN)</th>
                  <th className="py-3 px-3">ผู้บันทึกข้อมูล (chknote)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {searchedPatients.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="py-12 text-center text-slate-400">
                      {filteredPatients.length === 0
                        ? 'ไม่พบข้อมูลผู้ป่วยตามเงื่อนไขที่เลือก'
                        : 'ไม่พบข้อมูลที่ตรงกับคำค้นหา'}
                    </td>
                  </tr>
                ) : (
                  searchedPatients.map((pat, idx) => (
                    <tr
                      key={pat.id || `${pat.hn}_${pat.operdate}_${idx}`}
                      className="hover:bg-emerald-50/40 transition-colors"
                    >
                      <td className="py-2.5 px-3 text-center text-slate-400 font-mono text-[11px]">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-emerald-800">
                        <span className="bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                          {pat.hn || '-'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono font-semibold text-slate-700">
                        <span className="bg-slate-100 px-2 py-0.5 rounded text-[11px]">
                          {pat.no || '-'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono text-slate-700">
                        {pat.nocase || '-'}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-slate-700 font-medium">
                        {pat.operdate || '-'}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sky-50 text-sky-800 border border-sky-200">
                          {pat.CaseCode || '-'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-800">
                        <span className="bg-slate-100 px-2 py-0.5 rounded text-[11px] font-semibold text-slate-700">
                          {pat.tegnic || '-'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">
                        {pat.Airway || '-'}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="font-semibold text-purple-800 bg-purple-50 px-2 py-0.5 rounded text-[11px] border border-purple-200">
                          {pat.pct || '-'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-800">
                        {pat.AN || '-'}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-emerald-800">
                        <span className="bg-emerald-50/80 px-2 py-0.5 rounded border border-emerald-200/80">
                          {pat.chknote || '-'}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="text-[11px] text-slate-400 pt-1 flex items-center justify-between flex-wrap gap-2">
            <span>แสดงผล {searchedPatients.length.toLocaleString()} จากทั้งหมด {filteredPatients.length.toLocaleString()} รายการ</span>
            <span>ฐานข้อมูล Supabase (tblPateint): {supabaseTotal !== null ? `${supabaseTotal.toLocaleString()} รายการ` : '-'}</span>
          </div>
        </div>
      ) : (
        /* Main Tab 2: สรุปสถิติ & แผนภูมิ */
        <div className="space-y-6">
          {/* Breakdown Dimension Selector */}
          <div className="bg-white p-5 rounded-3xl border border-emerald-50 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs font-bold text-slate-700 uppercase tracking-wide flex items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-emerald-600" />
                <span>เลือกมิติข้อมูลสำหรับวิเคราะห์ (จำนวนนับ & ร้อยละ):</span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(breakdownLabels) as Array<keyof typeof breakdownLabels>).map(key => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelectedBreakdown(key as any)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                      selectedBreakdown === key
                        ? 'bg-emerald-600 text-white shadow-sm font-semibold'
                        : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                    }`}
                  >
                    {breakdownLabels[key]}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Chart & Table Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Chart View */}
            <div className="bg-white p-6 rounded-3xl border border-emerald-50 shadow-sm flex flex-col">
              <div className="flex items-center justify-between mb-4 border-b border-slate-100 pb-3">
                <h3 className="font-bold text-base text-slate-700 flex items-center gap-2">
                  <span className="w-2 h-5 bg-emerald-400 rounded-full shrink-0"></span>
                  <span>แผนภูมิสัดส่วน: {breakdownLabels[selectedBreakdown]}</span>
                </h3>
                <span className="text-xs text-slate-400 font-medium">รวม {totalCount} ราย</span>
              </div>

              <div className="w-full h-72">
                {breakdownData.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400">
                    ไม่มีข้อมูลในช่วงเวลาที่เลือก
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={breakdownData} margin={{ top: 10, right: 10, left: -20, bottom: 20 }}>
                      <XAxis
                        dataKey="name"
                        interval={0}
                        angle={-25}
                        textAnchor="end"
                        tick={{ fontSize: 10, fill: '#475569' }}
                      />
                      <YAxis tick={{ fontSize: 10, fill: '#475569' }} />
                      <Tooltip
                        formatter={(val: any) => [`${val} ราย (${((val / totalCount) * 100).toFixed(1)}%)`, 'จำนวน']}
                        contentStyle={{ backgroundColor: '#ffffff', borderRadius: 12, borderColor: '#d1fae5', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.05)' }}
                      />
                      <Bar dataKey="count" radius={[8, 8, 0, 0]}>
                        {breakdownData.map((_, index) => (
                          <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            {/* Table View */}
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
                    {breakdownData.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="py-6 text-center text-slate-400">
                          ไม่มีข้อมูล
                        </td>
                      </tr>
                    ) : (
                      breakdownData.map((item, idx) => (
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
        </div>
      )}
    </div>
  );
};
