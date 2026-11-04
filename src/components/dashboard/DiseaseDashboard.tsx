import React, { useState, useEffect, useMemo } from 'react';
import {
  HeartPulse,
  BarChart3,
  Calendar,
  RefreshCw,
  PieChart as PieIcon,
  Layers,
  CheckCircle,
  AlertCircle,
  Search,
  Activity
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
import { DiseaseRecord, PatientRecord } from '../../types';
import { getDiseaseRecords, getPatients } from '../../services/db';
import { BEDatePicker } from '../common/BEDatePicker';
import { isDateInRange } from '../../utils/dateUtils';

const CHART_COLORS = [
  '#e11d48', // rose
  '#059669', // emerald
  '#0284c7', // sky
  '#f59e0b', // amber
  '#7c3aed', // violet
  '#ea580c', // orange
  '#0d9488', // teal
  '#4f46e5', // indigo
  '#10b981', // green
  '#64748b'  // slate
];

export const DiseaseDashboard: React.FC = () => {
  const [diseaseRecords, setDiseaseRecords] = useState<DiseaseRecord[]>([]);
  const [patients, setPatients] = useState<PatientRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [metricMode, setMetricMode] = useState<'summary' | 'has_disease' | 'no_disease'>('summary');
  const [hasDiseaseSearch, setHasDiseaseSearch] = useState<string>('');
  const [noDiseaseSearch, setNoDiseaseSearch] = useState<string>('');

  const loadData = async () => {
    setLoading(true);
    try {
      const [disList, patList] = await Promise.all([
        getDiseaseRecords(),
        getPatients()
      ]);
      setDiseaseRecords(disList);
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

  // Filter patients by operdate in Buddhist Era
  const filteredPatients = useMemo(() => {
    return patients.filter(p => {
      if (startDate || endDate) {
        if (!p.operdate) return true;
        return isDateInRange(p.operdate, startDate, endDate);
      }
      return true;
    });
  }, [patients, startDate, endDate]);

  // Lookup maps for patient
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

  // Map of diseases per patient idpat or hn from tbldis
  // Key: idpat or hn (lower case) -> Set of disease strings
  const tbldisMap = useMemo(() => {
    const map = new Map<string, Set<string>>();
    diseaseRecords.forEach(d => {
      const disName = (d.dis || '').trim();
      if (!disName) return;

      if (d.idpat) {
        if (!map.has(d.idpat)) map.set(d.idpat, new Set());
        map.get(d.idpat)!.add(disName);
      }
      if (d.hn) {
        const hnKey = d.hn.trim().toLowerCase();
        if (!map.has(hnKey)) map.set(hnKey, new Set());
        map.get(hnKey)!.add(disName);
      }
    });
    return map;
  }, [diseaseRecords]);

  // Helper to extract disease text for a patient
  const getPatientDiseaseText = (pat: PatientRecord): string => {
    const disList: string[] = [];

    // From tbldis by idpat
    if (pat.idpat && tbldisMap.has(pat.idpat)) {
      tbldisMap.get(pat.idpat)!.forEach(item => {
        if (!disList.includes(item)) disList.push(item);
      });
    }
    // From tbldis by hn
    if (pat.hn) {
      const hnKey = pat.hn.trim().toLowerCase();
      if (tbldisMap.has(hnKey)) {
        tbldisMap.get(hnKey)!.forEach(item => {
          if (!disList.includes(item)) disList.push(item);
        });
      }
    }
    // From tblPateint 'โรคประจำตัว' column
    if (pat.โรคประจำตัว && pat.โรคประจำตัว.trim()) {
      const directNote = pat.โรคประจำตัว.trim();
      if (!disList.includes(directNote) && directNote !== '-' && directNote !== 'ไม่มี') {
        disList.push(directNote);
      }
    }

    return disList.join(', ');
  };

  // Patients who have chronic disease
  const patientsWithDisease = useMemo(() => {
    return filteredPatients
      .map(p => {
        const disText = getPatientDiseaseText(p);
        return {
          patient: p,
          diseaseText: disText
        };
      })
      .filter(item => item.diseaseText.length > 0 && item.diseaseText !== '-' && item.diseaseText !== 'ไม่มี');
  }, [filteredPatients, tbldisMap]);

  // Patients who have NO chronic disease
  const patientsWithoutDisease = useMemo(() => {
    return filteredPatients
      .map(p => {
        const disText = getPatientDiseaseText(p);
        return {
          patient: p,
          diseaseText: disText
        };
      })
      .filter(item => !item.diseaseText || item.diseaseText.trim() === '' || item.diseaseText === '-' || item.diseaseText === 'ไม่มี');
  }, [filteredPatients, tbldisMap]);

  // Search filtered lists
  const searchedHasDiseaseList = useMemo(() => {
    if (!hasDiseaseSearch.trim()) return patientsWithDisease;
    const q = hasDiseaseSearch.trim().toLowerCase();
    return patientsWithDisease.filter(({ patient: p, diseaseText }) => {
      return (
        (p.hn && p.hn.toLowerCase().includes(q)) ||
        (p.operdate && p.operdate.includes(q)) ||
        (p.CaseCode && p.CaseCode.toLowerCase().includes(q)) ||
        (p.tegnic && p.tegnic.toLowerCase().includes(q)) ||
        (p.Airway && p.Airway.toLowerCase().includes(q)) ||
        (p.pct && p.pct.toLowerCase().includes(q)) ||
        (diseaseText && diseaseText.toLowerCase().includes(q)) ||
        (p.AN && p.AN.toLowerCase().includes(q)) ||
        (p.chknote && p.chknote.toLowerCase().includes(q))
      );
    });
  }, [patientsWithDisease, hasDiseaseSearch]);

  const searchedNoDiseaseList = useMemo(() => {
    if (!noDiseaseSearch.trim()) return patientsWithoutDisease;
    const q = noDiseaseSearch.trim().toLowerCase();
    return patientsWithoutDisease.filter(({ patient: p, diseaseText }) => {
      return (
        (p.hn && p.hn.toLowerCase().includes(q)) ||
        (p.operdate && p.operdate.includes(q)) ||
        (p.CaseCode && p.CaseCode.toLowerCase().includes(q)) ||
        (p.tegnic && p.tegnic.toLowerCase().includes(q)) ||
        (p.Airway && p.Airway.toLowerCase().includes(q)) ||
        (p.pct && p.pct.toLowerCase().includes(q)) ||
        (p.AN && p.AN.toLowerCase().includes(q)) ||
        (p.chknote && p.chknote.toLowerCase().includes(q))
      );
    });
  }, [patientsWithoutDisease, noDiseaseSearch]);

  // Filter tbldis records by operdate in Buddhist Era
  const filteredDiseaseRecords = useMemo(() => {
    return diseaseRecords.filter(r => {
      const pat = (r.idpat && patientMapByIdpat.get(r.idpat)) || (r.hn && patientMapByHn.get(r.hn.trim().toLowerCase()));
      const opDate = r.operdate || pat?.operdate || '';
      if (startDate || endDate) {
        if (!opDate) return true;
        return isDateInRange(opDate, startDate, endDate);
      }
      return true;
    });
  }, [diseaseRecords, patientMapByIdpat, patientMapByHn, startDate, endDate]);

  const totalPatientsWithDis = filteredDiseaseRecords.length;

  // Aggregate count and percentage by disease (dis)
  const diseaseStats = useMemo(() => {
    if (totalPatientsWithDis === 0) return [];
    const counts: Record<string, number> = {};

    filteredDiseaseRecords.forEach(r => {
      const d = r.dis?.trim() || '(ไม่ระบุ)';
      counts[d] = (counts[d] || 0) + 1;
    });

    return Object.entries(counts)
      .map(([name, count]) => ({
        name,
        count,
        percent: ((count / totalPatientsWithDis) * 100).toFixed(1)
      }))
      .sort((a, b) => b.count - a.count);
  }, [filteredDiseaseRecords, totalPatientsWithDis]);

  return (
    <div className="space-y-6">
      {/* Header & Date Filters */}
      <div className="bg-white rounded-3xl p-6 shadow-sm border border-emerald-50 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <span className="w-2 h-6 bg-emerald-400 rounded-full shrink-0"></span>
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-800">
              รายงานโรคประจำตัว
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              สรุปผลจำนวนนับ ร้อยละ และรายงานรายชื่อเคสที่มี/ไม่มีโรคประจำตัว เชื่อมโยงทะเบียนผู้ป่วย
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

      {/* Overview Stats Selector */}
      <div className="bg-white p-5 rounded-3xl border border-emerald-50 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-700 uppercase tracking-wide">ผู้ป่วยทั้งหมด:</span>
            <span className="text-xs font-bold text-slate-800 bg-slate-100 px-2.5 py-1 rounded-xl border border-slate-200">
              {filteredPatients.length} ราย
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-700 uppercase tracking-wide">มีโรคประจำตัว:</span>
            <span className="text-xs font-bold text-amber-800 bg-amber-50 px-2.5 py-1 rounded-xl border border-amber-200">
              {patientsWithDisease.length} ราย
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-700 uppercase tracking-wide">ไม่มีโรคประจำตัว:</span>
            <span className="text-xs font-bold text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-xl border border-emerald-200">
              {patientsWithoutDisease.length} ราย
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500 font-medium">ดูรายงาน:</span>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setMetricMode('summary')}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                metricMode === 'summary'
                  ? 'bg-emerald-600 text-white shadow-sm font-semibold'
                  : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
              }`}
            >
              แผนภูมิและสรุปสถิติ
            </button>
            <button
              type="button"
              onClick={() => setMetricMode('has_disease')}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all cursor-pointer flex items-center gap-1.5 ${
                metricMode === 'has_disease'
                  ? 'bg-amber-600 text-white shadow-sm font-semibold'
                  : 'bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-200'
              }`}
            >
              <Activity className="w-3.5 h-3.5 text-amber-500" />
              <span>รายชื่อที่มีโรคประจำตัว ({patientsWithDisease.length} ราย)</span>
            </button>
            <button
              type="button"
              onClick={() => setMetricMode('no_disease')}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all cursor-pointer flex items-center gap-1.5 ${
                metricMode === 'no_disease'
                  ? 'bg-emerald-600 text-white shadow-sm font-semibold'
                  : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200'
              }`}
            >
              <CheckCircle className="w-3.5 h-3.5 text-emerald-500" />
              <span>ไม่มีโรคประจำตัว ({patientsWithoutDisease.length} ราย)</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Sections */}
      {metricMode === 'has_disease' ? (
        /* Table of patients WITH chronic disease */
        <div className="bg-white rounded-3xl border border-amber-100 shadow-sm overflow-hidden p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center border border-amber-100 shrink-0">
                <HeartPulse className="w-5 h-5 text-amber-600" />
              </div>
              <div>
                <h3 className="font-bold text-base text-slate-800 flex items-center gap-2">
                  <span>รายชื่อเคสที่มีโรคประจำตัว</span>
                  <span className="text-xs bg-amber-100 text-amber-800 font-semibold px-2.5 py-0.5 rounded-full">
                    {patientsWithDisease.length} ราย
                  </span>
                </h3>
                <p className="text-xs text-slate-500">
                  รายชื่อผู้ป่วยที่ตรวจพบประวัติโรคประจำตัวจากตาราง tbldis หรือบันทึกในทะเบียนผู้ป่วย
                </p>
              </div>
            </div>

            {/* Search Input */}
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={hasDiseaseSearch}
                onChange={e => setHasDiseaseSearch(e.target.value)}
                placeholder="ค้นหา HN, โรค, AN, ผู้บันทึก..."
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500 text-slate-700"
              />
              {hasDiseaseSearch && (
                <button
                  type="button"
                  onClick={() => setHasDiseaseSearch('')}
                  className="absolute right-2.5 top-2 text-xs text-slate-400 hover:text-slate-600"
                >
                  ✕
                </button>
              )}
            </div>
          </div>

          {/* Table: hn, operdate, CaseCode, tegnic, Airway, pct, โรคประจำตัว, AN, chknote */}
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
                  <th className="py-3 px-3">โรคประจำตัว</th>
                  <th className="py-3 px-3">พยาบาลดมยา (AN)</th>
                  <th className="py-3 px-3">ผู้บันทึก (chknote)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {searchedHasDiseaseList.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-12 text-center text-slate-400">
                      {patientsWithDisease.length === 0
                        ? 'ไม่พบข้อมูลเคสที่มีโรคประจำตัวในช่วงเวลาที่เลือก'
                        : 'ไม่พบข้อมูลที่ตรงกับคำค้นหา'}
                    </td>
                  </tr>
                ) : (
                  searchedHasDiseaseList.map(({ patient: pat, diseaseText }, idx) => (
                    <tr
                      key={pat.id || `${pat.hn}_${pat.operdate}_${idx}`}
                      className="hover:bg-amber-50/40 transition-colors"
                    >
                      <td className="py-2.5 px-3 text-center text-slate-400 font-mono text-[11px]">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-amber-800">
                        <span className="bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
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
                      <td className="py-2.5 px-3 font-bold text-rose-700">
                        <span className="bg-rose-50 px-2 py-0.5 rounded border border-rose-200 inline-block">
                          {diseaseText || '-'}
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
            <span>แสดงผล {searchedHasDiseaseList.length} จากทั้งหมด {patientsWithDisease.length} ราย</span>
            <span className="text-amber-700 font-medium">ตรวจพบโรคประจำตัว (tbldis / tblPateint)</span>
          </div>
        </div>
      ) : metricMode === 'no_disease' ? (
        /* Table of patients WITHOUT chronic disease */
        <div className="bg-white rounded-3xl border border-emerald-100 shadow-sm overflow-hidden p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-100 shrink-0">
                <CheckCircle className="w-5 h-5 text-emerald-600" />
              </div>
              <div>
                <h3 className="font-bold text-base text-slate-800 flex items-center gap-2">
                  <span>รายชื่อเคสที่ไม่มีโรคประจำตัว</span>
                  <span className="text-xs bg-emerald-100 text-emerald-800 font-semibold px-2.5 py-0.5 rounded-full">
                    {patientsWithoutDisease.length} ราย
                  </span>
                </h3>
                <p className="text-xs text-slate-500">
                  รายชื่อผู้ป่วยที่ไม่พบประวัติโรคประจำตัวในระบบ
                </p>
              </div>
            </div>

            {/* Search Input */}
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={noDiseaseSearch}
                onChange={e => setNoDiseaseSearch(e.target.value)}
                placeholder="ค้นหา HN, AN, ผู้บันทึก, แผนก..."
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-700"
              />
              {noDiseaseSearch && (
                <button
                  type="button"
                  onClick={() => setNoDiseaseSearch('')}
                  className="absolute right-2.5 top-2 text-xs text-slate-400 hover:text-slate-600"
                >
                  ✕
                </button>
              )}
            </div>
          </div>

          {/* Table: hn, operdate, CaseCode, tegnic, Airway, pct, โรคประจำตัว, AN, chknote */}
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
                  <th className="py-3 px-3">โรคประจำตัว</th>
                  <th className="py-3 px-3">พยาบาลดมยา (AN)</th>
                  <th className="py-3 px-3">ผู้บันทึก (chknote)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {searchedNoDiseaseList.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-12 text-center text-slate-400">
                      {patientsWithoutDisease.length === 0
                        ? 'ไม่พบข้อมูลเคสที่ไม่มีโรคประจำตัวในช่วงเวลาที่เลือก'
                        : 'ไม่พบข้อมูลที่ตรงกับคำค้นหา'}
                    </td>
                  </tr>
                ) : (
                  searchedNoDiseaseList.map(({ patient: pat }, idx) => (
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
                      <td className="py-2.5 px-3">
                        <span className="text-slate-400 italic bg-slate-50 px-2 py-0.5 rounded text-[11px] border border-slate-200">
                          ไม่มีโรคประจำตัว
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
            <span>แสดงผล {searchedNoDiseaseList.length} จากทั้งหมด {patientsWithoutDisease.length} ราย</span>
            <span className="text-emerald-700 font-medium">สุขภาพพื้นฐานปกติ ไม่พบโรคประจำตัว</span>
          </div>
        </div>
      ) : (
        /* Summary & Chart View */
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-white p-5 rounded-2xl shadow-sm border border-emerald-50 hover:border-emerald-100 transition-all">
              <p className="text-sm text-slate-500 font-medium">บันทึกโรคประจำตัวทั้งหมด</p>
              <h3 className="text-3xl font-black text-emerald-600 font-mono mt-1">
                {totalPatientsWithDis.toLocaleString()}
              </h3>
              <p className="text-xs text-slate-400 mt-1">ครั้งที่ได้รับการวินิจฉัย</p>
            </div>

            <div className="bg-white p-5 rounded-2xl shadow-sm border border-emerald-50 hover:border-emerald-100 transition-all">
              <p className="text-sm text-slate-500 font-medium">จำนวนชนิดโรคที่พบ</p>
              <h3 className="text-3xl font-black text-emerald-600 font-mono mt-1">
                {diseaseStats.length}
              </h3>
              <p className="text-xs text-slate-400 mt-1">โรคประจำตัวที่แตกต่างกัน</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Bar Chart */}
            <div className="bg-white p-6 rounded-3xl border border-emerald-50 shadow-sm flex flex-col">
              <div className="flex items-center justify-between mb-4 border-b border-slate-100 pb-3">
                <h3 className="font-bold text-base text-slate-700 flex items-center gap-2">
                  <span className="w-2 h-5 bg-emerald-400 rounded-full shrink-0"></span>
                  <span>แผนภูมิแท่งแสดงจำนวนผู้ป่วยแยกตามโรค</span>
                </h3>
              </div>

              <div className="w-full h-72">
                {diseaseStats.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400">
                    ไม่มีข้อมูลในช่วงเวลาที่เลือก
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={diseaseStats} margin={{ top: 10, right: 10, left: -20, bottom: 20 }}>
                      <XAxis
                        dataKey="name"
                        interval={0}
                        angle={-25}
                        textAnchor="end"
                        tick={{ fontSize: 10, fill: '#475569' }}
                      />
                      <YAxis tick={{ fontSize: 10, fill: '#475569' }} />
                      <Tooltip
                        formatter={(val: any) => [`${val} ราย (${((val / totalPatientsWithDis) * 100).toFixed(1)}%)`, 'จำนวน']}
                        contentStyle={{ backgroundColor: '#ffffff', borderRadius: 12, borderColor: '#d1fae5', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.05)' }}
                      />
                      <Bar dataKey="count" radius={[8, 8, 0, 0]}>
                        {diseaseStats.map((_, index) => (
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
                  <span>ตารางสรุปจำนวนนับและร้อยละ (dis)</span>
                </h3>
              </div>

              <div className="overflow-y-auto max-h-72 rounded-xl border border-slate-100">
                <table className="w-full text-left text-xs text-slate-700 border-collapse">
                  <thead className="bg-slate-50 text-[11px] uppercase tracking-wider font-bold text-slate-500 sticky top-0 border-b border-slate-100">
                    <tr>
                      <th className="py-3 px-4">โรคประจำตัว (dis)</th>
                      <th className="py-3 px-4 text-right">จำนวนนับ (ราย)</th>
                      <th className="py-3 px-4 text-right">ร้อยละ (%)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {diseaseStats.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="py-6 text-center text-slate-400">
                          ไม่มีข้อมูล
                        </td>
                      </tr>
                    ) : (
                      diseaseStats.map((item, idx) => (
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
        </>
      )}
    </div>
  );
};
