import React, { useState, useEffect, useMemo } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Calendar,
  RefreshCw,
  PieChart as PieIcon,
  Layers,
  Filter,
  CheckCircle,
  Search,
  UserCheck,
  ShieldAlert,
  FileSpreadsheet
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Cell,
  PieChart,
  Pie
} from 'recharts';
import { ComplicationRecord, PatientRecord } from '../../types';
import { getOperationRecords, getPatients } from '../../services/db';
import { BEDatePicker } from '../common/BEDatePicker';
import { isDateInRange } from '../../utils/dateUtils';

const CHART_COLORS = [
  '#f59e0b', // amber
  '#e11d48', // rose
  '#0284c7', // sky
  '#059669', // emerald
  '#7c3aed', // violet
  '#ea580c', // orange
  '#0d9488', // teal
  '#4f46e5', // indigo
  '#10b981', // green
  '#64748b'  // slate
];

export const ComplicationDashboard: React.FC = () => {
  const [operations, setOperations] = useState<ComplicationRecord[]>([]);
  const [patients, setPatients] = useState<PatientRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [metricMode, setMetricMode] = useState<'Complication' | 'riskroom' | 'no_complication' | 'has_complication'>('Complication');
  const [noCompSearch, setNoCompSearch] = useState<string>('');
  const [hasCompSearch, setHasCompSearch] = useState<string>('');

  const loadData = async () => {
    setLoading(true);
    try {
      const [opList, patList] = await Promise.all([getOperationRecords(), getPatients()]);
      setOperations(opList);
      setPatients(patList);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Filter patients by operdate
  const filteredPatients = useMemo(() => {
    return patients.filter(p => {
      if (startDate || endDate) {
        if (!p.operdate) return true;
        return isDateInRange(p.operdate, startDate, endDate);
      }
      return true;
    });
  }, [patients, startDate, endDate]);

  // Set of HN that exist in tblOperation
  const operationHnSet = useMemo(() => {
    const hnSet = new Set<string>();
    operations.forEach(op => {
      if (op.hn) {
        hnSet.add(op.hn.trim().toLowerCase());
      }
    });
    return hnSet;
  }, [operations]);

  // Patients who have NO complication (hn in tblPateint but not in tblOperation)
  const patientsWithoutComplication = useMemo(() => {
    return filteredPatients.filter(p => {
      const patHn = (p.hn || '').trim().toLowerCase();
      if (!patHn) return false;
      return !operationHnSet.has(patHn);
    });
  }, [filteredPatients, operationHnSet]);

  // Filter patientsWithoutComplication by search query
  const searchedNoComplicationList = useMemo(() => {
    if (!noCompSearch.trim()) return patientsWithoutComplication;
    const q = noCompSearch.trim().toLowerCase();
    return patientsWithoutComplication.filter(p => {
      return (
        (p.hn && p.hn.toLowerCase().includes(q)) ||
        (p.AN && p.AN.toLowerCase().includes(q)) ||
        (p.chknote && p.chknote.toLowerCase().includes(q)) ||
        (p.CaseCode && p.CaseCode.toLowerCase().includes(q)) ||
        (p.pct && p.pct.toLowerCase().includes(q)) ||
        (p.tegnic && p.tegnic.toLowerCase().includes(q)) ||
        (p.Airway && p.Airway.toLowerCase().includes(q)) ||
        (p.operdate && p.operdate.includes(q))
      );
    });
  }, [patientsWithoutComplication, noCompSearch]);

  // Patient map by idpat and by hn for joining
  const patientMapByIdpat = useMemo(() => {
    const map = new Map<string, PatientRecord>();
    patients.forEach(p => {
      if (p.idpat) map.set(p.idpat, p);
    });
    return map;
  }, [patients]);

  const patientMapByHn = useMemo(() => {
    const map = new Map<string, PatientRecord>();
    patients.forEach(p => {
      if (p.hn) map.set(p.hn.trim().toLowerCase(), p);
    });
    return map;
  }, [patients]);

  // Join tblOperation with tblPateint by idpat to filter by operdate
  const joinedRecords = useMemo(() => {
    return operations.filter(op => {
      const pat = (op.idpat && patientMapByIdpat.get(op.idpat)) || (op.hn && patientMapByHn.get(op.hn.trim().toLowerCase()));
      const opDate = pat ? pat.operdate : '';
      if (startDate || endDate) {
        if (!opDate) return true; // if no date found, keep or exclude based on range
        return isDateInRange(opDate, startDate, endDate);
      }
      return true;
    });
  }, [operations, patientMapByIdpat, patientMapByHn, startDate, endDate]);

  // Detailed records with complication enriched with patient details
  const enrichedComplicationList = useMemo(() => {
    return joinedRecords.map(op => {
      const pat = (op.idpat && patientMapByIdpat.get(op.idpat)) || (op.hn && patientMapByHn.get(op.hn.trim().toLowerCase()));
      return {
        id: op.id,
        idoper: op.idoper,
        idpat: op.idpat,
        hn: op.hn || pat?.hn || '-',
        operdate: pat?.operdate || '-',
        CaseCode: pat?.CaseCode || '-',
        tegnic: pat?.tegnic || '-',
        Airway: pat?.Airway || '-',
        pct: pat?.pct || '-',
        AN: pat?.AN || '-',
        chknote: pat?.chknote || '-',
        Complication: op.Complication || '-',
        riskroom: op.riskroom || '-'
      };
    });
  }, [joinedRecords, patientMapByIdpat, patientMapByHn]);

  // Filtered list of Complication records by search
  const searchedHasComplicationList = useMemo(() => {
    if (!hasCompSearch.trim()) return enrichedComplicationList;
    const q = hasCompSearch.trim().toLowerCase();
    return enrichedComplicationList.filter(item => {
      return (
        item.hn.toLowerCase().includes(q) ||
        item.operdate.toLowerCase().includes(q) ||
        item.CaseCode.toLowerCase().includes(q) ||
        item.tegnic.toLowerCase().includes(q) ||
        item.Airway.toLowerCase().includes(q) ||
        item.pct.toLowerCase().includes(q) ||
        item.AN.toLowerCase().includes(q) ||
        item.chknote.toLowerCase().includes(q) ||
        item.Complication.toLowerCase().includes(q) ||
        item.riskroom.toLowerCase().includes(q)
      );
    });
  }, [enrichedComplicationList, hasCompSearch]);

  const totalComplications = joinedRecords.length;
  const totalPatientsInRange = filteredPatients.length;
  const totalNoComplication = patientsWithoutComplication.length;

  // Breakdown by Complication
  const complicationStats = useMemo(() => {
    if (totalComplications === 0) return [];
    const counts: Record<string, number> = {};

    joinedRecords.forEach(r => {
      const c = r.Complication?.trim() || '(ไม่ระบุ)';
      counts[c] = (counts[c] || 0) + 1;
    });

    return Object.entries(counts)
      .map(([name, count]) => ({
        name,
        count,
        percent: ((count / totalComplications) * 100).toFixed(1)
      }))
      .sort((a, b) => b.count - a.count);
  }, [joinedRecords, totalComplications]);

  // Breakdown by riskroom
  const riskroomStats = useMemo(() => {
    if (totalComplications === 0) return [];
    const counts: Record<string, number> = {};

    joinedRecords.forEach(r => {
      const rm = r.riskroom || '(ไม่ระบุ)';
      counts[rm] = (counts[rm] || 0) + 1;
    });

    return Object.entries(counts)
      .map(([name, count]) => ({
        name,
        count,
        percent: ((count / totalComplications) * 100).toFixed(1)
      }))
      .sort((a, b) => b.count - a.count);
  }, [joinedRecords, totalComplications]);

  const activeStats = metricMode === 'Complication' ? complicationStats : riskroomStats;

  return (
    <div className="space-y-6">
      {/* Header & Filters */}
      <div className="bg-white rounded-3xl p-6 shadow-sm border border-emerald-50 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <span className="w-2 h-6 bg-emerald-400 rounded-full shrink-0"></span>
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-800">
              รายงาน Complication
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              วิเคราะห์และติดตามรายชื่อเคสที่มี/ไม่มีภาวะแทรกซ้อน เชื่อมโยงทะเบียนผู้ป่วย
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 bg-emerald-50/60 p-1.5 px-3 rounded-2xl border border-emerald-100">
            <span className="text-xs font-semibold text-emerald-900 flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-emerald-600" />
              ช่วงวันที่ทำหัตถการ (พ.ศ.):
            </span>
            <div className="w-36">
              <BEDatePicker
                value={startDate}
                onChange={setStartDate}
                placeholder="จากวันที่ (พ.ศ.)"
              />
            </div>
            <span className="text-xs text-slate-400">ถึง</span>
            <div className="w-36">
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
                className="text-xs text-red-600 hover:text-red-800 font-medium px-1.5"
                title="ล้างตัวกรอง"
              >
                ล้าง
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={loadData}
            className="p-2 text-emerald-700 hover:text-emerald-900 bg-emerald-50 hover:bg-emerald-100 rounded-xl border border-emerald-100 transition-colors"
            title="รีเฟรชข้อมูล"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-emerald-600' : ''}`} />
          </button>
        </div>
      </div>

      {/* Summary metric selector */}
      <div className="bg-white p-5 rounded-3xl border border-emerald-50 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-700 uppercase tracking-wide">ผู้ป่วยทั้งหมด:</span>
            <span className="text-xs font-bold text-slate-800 bg-slate-100 px-2.5 py-1 rounded-xl border border-slate-200">
              {totalPatientsInRange} ราย
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-700 uppercase tracking-wide">พบ Complication:</span>
            <span className="text-xs font-bold text-rose-800 bg-rose-50 px-2.5 py-1 rounded-xl border border-rose-200">
              {totalComplications} เหตุการณ์
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-700 uppercase tracking-wide">ไม่มี Complication:</span>
            <span className="text-xs font-bold text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-xl border border-emerald-200">
              {totalNoComplication} ราย
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500 font-medium">ดูรายงาน:</span>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setMetricMode('Complication')}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                metricMode === 'Complication'
                  ? 'bg-emerald-600 text-white shadow-sm font-semibold'
                  : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
              }`}
            >
              ชนิด Complication
            </button>
            <button
              type="button"
              onClick={() => setMetricMode('riskroom')}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                metricMode === 'riskroom'
                  ? 'bg-emerald-600 text-white shadow-sm font-semibold'
                  : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
              }`}
            >
              สถานที่เกิดเหตุ
            </button>
            <button
              type="button"
              onClick={() => setMetricMode('has_complication')}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all cursor-pointer flex items-center gap-1.5 ${
                metricMode === 'has_complication'
                  ? 'bg-rose-600 text-white shadow-sm font-semibold'
                  : 'bg-rose-50 text-rose-800 hover:bg-rose-100 border border-rose-200'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />
              <span>รายชื่อที่มี Complication ({totalComplications} ราย)</span>
            </button>
            <button
              type="button"
              onClick={() => setMetricMode('no_complication')}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all cursor-pointer flex items-center gap-1.5 ${
                metricMode === 'no_complication'
                  ? 'bg-emerald-600 text-white shadow-sm font-semibold'
                  : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200'
              }`}
            >
              <CheckCircle className="w-3.5 h-3.5 text-emerald-500" />
              <span>ไม่มี Complication ({totalNoComplication} ราย)</span>
            </button>
          </div>
        </div>
      </div>

      {/* Conditional Content based on metricMode */}
      {metricMode === 'no_complication' ? (
        /* No Complication View */
        <div className="bg-white rounded-3xl border border-emerald-100 shadow-sm overflow-hidden p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-100 shrink-0">
                <CheckCircle className="w-5 h-5 text-emerald-600" />
              </div>
              <div>
                <h3 className="font-bold text-base text-slate-800 flex items-center gap-2">
                  <span>รายชื่อเคสที่ไม่มี Complication</span>
                  <span className="text-xs bg-emerald-100 text-emerald-800 font-semibold px-2.5 py-0.5 rounded-full">
                    {patientsWithoutComplication.length} ราย
                  </span>
                </h3>
                <p className="text-xs text-slate-500">
                  รายชื่อผู้ป่วยที่มีข้อมูลในทะเบียนผู้ป่วย (tblpatient) แต่ไม่พบประวัติภาวะแทรกซ้อนใน (tbloperation)
                </p>
              </div>
            </div>

            {/* Search Input */}
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={noCompSearch}
                onChange={e => setNoCompSearch(e.target.value)}
                placeholder="ค้นหา HN, AN, ผู้บันทึก, แผนก..."
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-700"
              />
              {noCompSearch && (
                <button
                  type="button"
                  onClick={() => setNoCompSearch('')}
                  className="absolute right-2.5 top-2 text-xs text-slate-400 hover:text-slate-600"
                >
                  ✕
                </button>
              )}
            </div>
          </div>

          {/* Table displaying hn, operdate, CaseCode, tegnic, Airway, pct, AN, chknote */}
          <div className="overflow-x-auto rounded-2xl border border-slate-100">
            <table className="w-full text-left text-xs text-slate-700 border-collapse">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wider font-bold text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-3 text-center w-12">ลำดับ</th>
                  <th className="py-3 px-3">HN</th>
                  <th className="py-3 px-3">วันที่ผ่าตัด (operdate)</th>
                  <th className="py-3 px-3">ประเภทเคส (CaseCode)</th>
                  <th className="py-3 px-3">วิธีระงับความรู้สึก (tegnic)</th>
                  <th className="py-3 px-3">ทางเดินหายใจ (Airway)</th>
                  <th className="py-3 px-3">แผนก (pct)</th>
                  <th className="py-3 px-3">พยาบาลดมยา (AN)</th>
                  <th className="py-3 px-3">ผู้บันทึก (chknote)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {searchedNoComplicationList.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-slate-400">
                      {patientsWithoutComplication.length === 0
                        ? 'ไม่พบข้อมูลเคสที่ไม่มี Complication ในช่วงเวลาที่เลือก'
                        : 'ไม่พบข้อมูลที่ตรงกับคำค้นหา'}
                    </td>
                  </tr>
                ) : (
                  searchedNoComplicationList.map((pat, idx) => (
                    <tr
                      key={pat.id || `${pat.hn}_${pat.operdate}_${idx}`}
                      className="hover:bg-emerald-50/40 transition-colors"
                    >
                      <td className="py-2.5 px-3 text-center text-slate-400 font-mono text-[11px]">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-emerald-800">
                        <span className="bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                          {pat.hn}
                        </span>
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
                      <td className="py-2.5 px-3 text-slate-600">
                        {pat.chknote || '-'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="text-[11px] text-slate-400 pt-1 flex items-center justify-between">
            <span>แสดงผล {searchedNoComplicationList.length} จากทั้งหมด {patientsWithoutComplication.length} ราย</span>
            <span>สถานะ: ปลอดภัย ไม่พบภาวะแทรกซ้อน</span>
          </div>
        </div>
      ) : metricMode === 'has_complication' ? (
        /* Has Complication View from tbloperation joined with tblpatient */
        <div className="bg-white rounded-3xl border border-rose-100 shadow-sm overflow-hidden p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center border border-rose-100 shrink-0">
                <AlertTriangle className="w-5 h-5 text-rose-600" />
              </div>
              <div>
                <h3 className="font-bold text-base text-slate-800 flex items-center gap-2">
                  <span>รายชื่อเคสที่มี Complication (จากตาราง tbloperation)</span>
                  <span className="text-xs bg-rose-100 text-rose-800 font-semibold px-2.5 py-0.5 rounded-full">
                    {joinedRecords.length} รายการ
                  </span>
                </h3>
                <p className="text-xs text-slate-500">
                  รายชื่อเคสที่บันทึกพบภาวะแทรกซ้อนในตาราง tbloperation เชื่อมโยงข้อมูลผู้ป่วยจาก tblpatient
                </p>
              </div>
            </div>

            {/* Search Input */}
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={hasCompSearch}
                onChange={e => setHasCompSearch(e.target.value)}
                placeholder="ค้นหา HN, ภาวะแทรกซ้อน, AN, ผู้บันทึก..."
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500 text-slate-700"
              />
              {hasCompSearch && (
                <button
                  type="button"
                  onClick={() => setHasCompSearch('')}
                  className="absolute right-2.5 top-2 text-xs text-slate-400 hover:text-slate-600"
                >
                  ✕
                </button>
              )}
            </div>
          </div>

          {/* Table displaying hn, operdate, CaseCode, tegnic, Airway, pct, AN, chknote + Complication & riskroom */}
          <div className="overflow-x-auto rounded-2xl border border-slate-100">
            <table className="w-full text-left text-xs text-slate-700 border-collapse">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wider font-bold text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-3 text-center w-12">ลำดับ</th>
                  <th className="py-3 px-3">HN</th>
                  <th className="py-3 px-3">วันที่ผ่าตัด (operdate)</th>
                  <th className="py-3 px-3">ประเภทเคส (CaseCode)</th>
                  <th className="py-3 px-3">วิธีระงับความรู้สึก (tegnic)</th>
                  <th className="py-3 px-3">ทางเดินหายใจ (Airway)</th>
                  <th className="py-3 px-3">แผนก (pct)</th>
                  <th className="py-3 px-3">พยาบาลดมยา (AN)</th>
                  <th className="py-3 px-3">ผู้บันทึก (chknote)</th>
                  <th className="py-3 px-3">Complication ที่พบ</th>
                  <th className="py-3 px-3">สถานที่เกิดเหตุ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {searchedHasComplicationList.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="py-12 text-center text-slate-400">
                      {enrichedComplicationList.length === 0
                        ? 'ไม่พบข้อมูลเคสที่มี Complication ในช่วงเวลาที่เลือก'
                        : 'ไม่พบข้อมูลที่ตรงกับคำค้นหา'}
                    </td>
                  </tr>
                ) : (
                  searchedHasComplicationList.map((item, idx) => (
                    <tr
                      key={item.id || `${item.hn}_${item.idoper}_${idx}`}
                      className="hover:bg-rose-50/40 transition-colors"
                    >
                      <td className="py-2.5 px-3 text-center text-slate-400 font-mono text-[11px]">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-rose-800">
                        <span className="bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                          {item.hn}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-slate-700 font-medium">
                        {item.operdate}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sky-50 text-sky-800 border border-sky-200">
                          {item.CaseCode}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-800">
                        <span className="bg-slate-100 px-2 py-0.5 rounded text-[11px] font-semibold text-slate-700">
                          {item.tegnic}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">
                        {item.Airway}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="font-semibold text-purple-800 bg-purple-50 px-2 py-0.5 rounded text-[11px] border border-purple-200">
                          {item.pct}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-800">
                        {item.AN}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">
                        {item.chknote}
                      </td>
                      <td className="py-2.5 px-3 font-bold text-rose-700">
                        <span className="bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                          {item.Complication}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">
                        <span className="bg-amber-50 text-amber-800 px-2 py-0.5 rounded text-[11px] font-medium border border-amber-200">
                          {item.riskroom}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="text-[11px] text-slate-400 pt-1 flex items-center justify-between">
            <span>แสดงผล {searchedHasComplicationList.length} จากทั้งหมด {joinedRecords.length} รายการ</span>
            <span className="text-rose-600 font-medium">ตรวจพบภาวะแทรกซ้อน (tbloperation)</span>
          </div>
        </div>
      ) : (
        /* Chart & Table for Complication / riskroom */
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Chart */}
          <div className="bg-white p-6 rounded-3xl border border-emerald-50 shadow-sm flex flex-col">
            <div className="flex items-center justify-between mb-4 border-b border-slate-100 pb-3">
              <h3 className="font-bold text-base text-slate-700 flex items-center gap-2">
                <span className="w-2 h-5 bg-emerald-400 rounded-full shrink-0"></span>
                <span>
                  แผนภูมิสรุป: {metricMode === 'Complication' ? 'ภาวะแทรกซ้อน' : 'ห้องที่เกิดเหตุ'}
                </span>
              </h3>
            </div>

            <div className="w-full h-72">
              {activeStats.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-400">
                  ไม่มีข้อมูลในช่วงเวลาที่เลือก
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={activeStats} margin={{ top: 10, right: 10, left: -20, bottom: 20 }}>
                    <XAxis
                      dataKey="name"
                      interval={0}
                      angle={-20}
                      textAnchor="end"
                      tick={{ fontSize: 10, fill: '#475569' }}
                    />
                    <YAxis tick={{ fontSize: 10, fill: '#475569' }} />
                    <Tooltip
                      formatter={(val: any) => [`${val} ครั้ง (${((val / totalComplications) * 100).toFixed(1)}%)`, 'จำนวน']}
                      contentStyle={{ backgroundColor: '#ffffff', borderRadius: 12, borderColor: '#d1fae5', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.05)' }}
                    />
                    <Bar dataKey="count" radius={[8, 8, 0, 0]}>
                      {activeStats.map((_, index) => (
                        <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* Table */}
          <div className="bg-white p-6 rounded-3xl border border-emerald-50 shadow-sm flex flex-col overflow-hidden">
            <div className="flex items-center justify-between mb-4 border-b border-slate-100 pb-3">
              <h3 className="font-bold text-base text-slate-700 flex items-center gap-2">
                <span className="w-2 h-5 bg-emerald-400 rounded-full shrink-0"></span>
                <span>ตารางสรุปจำนวนนับและร้อยละ ({metricMode})</span>
              </h3>
            </div>

            <div className="overflow-y-auto max-h-72 rounded-xl border border-slate-100">
              <table className="w-full text-left text-xs text-slate-700 border-collapse">
                <thead className="bg-slate-50 text-[11px] uppercase tracking-wider font-bold text-slate-500 sticky top-0 border-b border-slate-100">
                  <tr>
                    <th className="py-3 px-4">รายการ</th>
                    <th className="py-3 px-4 text-right">จำนวนนับ (ครั้ง)</th>
                    <th className="py-3 px-4 text-right">ร้อยละ (%)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {activeStats.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="py-6 text-center text-slate-400">
                        ไม่มีข้อมูล
                      </td>
                    </tr>
                  ) : (
                    activeStats.map((item, idx) => (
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
      )}
    </div>
  );
};
