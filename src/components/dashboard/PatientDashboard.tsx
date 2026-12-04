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
  AlertTriangle,
  FileSpreadsheet
} from 'lucide-react';
import * as XLSX from 'xlsx';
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
import { isDateInRange, parseBEDateToTimestamp, getTodayBEDate } from '../../utils/dateUtils';
import { showSuccessAlert, showErrorAlert } from '../../utils/sweetalert';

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

const AGE_GROUP_ORDER = ['<1ปี', '1-12ปี', '13-65ปี', '66-85ปี', '>85ปี'] as const;
const TIME_OR_GROUP_ORDER = ['1-30 นาที', '>30-60นาที', '>60-120นาที', '>120-240 นาที', '>240นาที'] as const;

const classifyAgeGroup = (rawVal: string | undefined): string => {
  const raw = String(rawVal ?? '').trim();
  const num = Number(raw);
  if (!raw || Number.isNaN(num) || num < 0) return '(ไม่ระบุ)';
  if (num < 1) return '<1ปี';
  if (num <= 12) return '1-12ปี';
  if (num <= 65) return '13-65ปี';
  if (num <= 85) return '66-85ปี';
  return '>85ปี';
};

const classifyTimeORGroup = (rawVal: string | undefined): string => {
  const raw = String(rawVal ?? '').trim();
  const num = Number(raw);
  if (!raw || Number.isNaN(num) || num < 0) return '(ไม่ระบุ)';
  if (num === 0) return '0 นาที';
  if (num <= 30) return '1-30 นาที';
  if (num <= 60) return '>30-60นาที';
  if (num <= 120) return '>60-120นาที';
  if (num <= 240) return '>120-240 นาที';
  return '>240นาที';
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

type BreakdownKey =
  | 'sex'
  | 'ageGroup'
  | 'ASA'
  | 'pct'
  | 'tegnic'
  | 'Airway'
  | 'CaseCode'
  | 'disect'
  | 'PainIn'
  | 'PainOut'
  | 'postopvisit'
  | 'timeORGroup'
  | 'TimePACU'
  | 'AN'
  | 'chknote';

const BREAKDOWN_LABELS: Record<BreakdownKey, string> = {
  sex: 'เพศ (sex)',
  ageGroup: 'กลุ่มอายุ (age)',
  ASA: 'ระดับความเสี่ยง (ASA)',
  pct: 'แผนก (pct)',
  tegnic: 'วิธีระงับความรู้สึก (tegnic)',
  Airway: 'ทางเดินหายใจ (Airway)',
  CaseCode: 'ประเภทเคส (CaseCode)',
  disect: 'อุณหภูมิร่างกาย (disect)',
  PainIn: 'Pain In',
  PainOut: 'Pain Out',
  postopvisit: 'การเยี่ยมหลังผ่าตัด (postopvisit)',
  timeORGroup: 'กลุ่มเวลาในห้องผ่าตัด (TimeOR)',
  TimePACU: 'ระยะเวลาในห้องพักฟื้น (นาที)',
  AN: 'ชื่อพยาบาลดมยา (AN)',
  chknote: 'ชื่อผู้บันทึกข้อมูล (chknote)'
};

const computeBreakdown = (
  records: PatientRecord[],
  key: BreakdownKey
): Array<{ name: string; count: number; percent: string }> => {
  const total = records.length;
  if (total === 0) return [];
  const counts: Record<string, number> = {};

  if (key === 'ageGroup') {
    AGE_GROUP_ORDER.forEach(label => {
      counts[label] = 0;
    });
  } else if (key === 'timeORGroup') {
    TIME_OR_GROUP_ORDER.forEach(label => {
      counts[label] = 0;
    });
  }

  records.forEach(p => {
    let val: string;
    if (key === 'TimePACU') {
      const raw = String(p.TimePACU ?? '').trim();
      const num = Number(raw);
      if (!raw || Number.isNaN(num) || num < 0) {
        val = '(ไม่ระบุ)';
      } else if (num === 0) {
        val = 'ไม่เข้าPACU';
      } else {
        val = 'เข้าPACU';
      }
    } else if (key === 'ageGroup') {
      val = classifyAgeGroup(p.age);
    } else if (key === 'timeORGroup') {
      val = classifyTimeORGroup(p.TimeOR);
    } else {
      val = (p[key] as string) || '(ไม่ระบุ)';
    }
    counts[val] = (counts[val] || 0) + 1;
  });

  const items = Object.entries(counts).map(([name, count]) => ({
    name,
    count,
    percent: ((count / total) * 100).toFixed(1)
  }));

  if (key === 'ageGroup') {
    const order = [...AGE_GROUP_ORDER, '(ไม่ระบุ)'];
    return items.sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name));
  }
  if (key === 'timeORGroup') {
    const order = [...TIME_OR_GROUP_ORDER, '0 นาที', '(ไม่ระบุ)'];
    return items.sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name));
  }

  return items.sort((a, b) => b.count - a.count);
};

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
  const [selectedBreakdown, setSelectedBreakdown] = useState<BreakdownKey>('tegnic');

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
    return computeBreakdown(filteredPatients, selectedBreakdown);
  }, [filteredPatients, selectedBreakdown]);

  // Age group summary (<1ปี, 1-12ปี, 13-65ปี, 66-85ปี, >85ปี)
  const ageGroupSummary = useMemo(() => {
    const counts: Record<string, number> = {};
    AGE_GROUP_ORDER.forEach(label => {
      counts[label] = 0;
    });
    filteredPatients.forEach(p => {
      const grp = classifyAgeGroup(p.age);
      counts[grp] = (counts[grp] || 0) + 1;
    });
    const order = [...AGE_GROUP_ORDER];
    if ((counts['(ไม่ระบุ)'] || 0) > 0) order.push('(ไม่ระบุ)' as any);
    return order.map(name => ({
      name,
      count: counts[name] || 0,
      percent: totalCount > 0 ? (((counts[name] || 0) / totalCount) * 100).toFixed(1) : '0.0'
    }));
  }, [filteredPatients, totalCount]);

  // TimeOR group summary (1-30 นาที, >30-60นาที, >60-120นาที, >120-240 นาที, >240นาที)
  const timeORGroupSummary = useMemo(() => {
    const counts: Record<string, number> = {};
    TIME_OR_GROUP_ORDER.forEach(label => {
      counts[label] = 0;
    });
    filteredPatients.forEach(p => {
      const grp = classifyTimeORGroup(p.TimeOR);
      counts[grp] = (counts[grp] || 0) + 1;
    });
    const order: string[] = [...TIME_OR_GROUP_ORDER];
    if ((counts['0 นาที'] || 0) > 0) order.push('0 นาที');
    if ((counts['(ไม่ระบุ)'] || 0) > 0) order.push('(ไม่ระบุ)');
    return order.map(name => ({
      name,
      count: counts[name] || 0,
      percent: totalCount > 0 ? (((counts[name] || 0) / totalCount) * 100).toFixed(1) : '0.0'
    }));
  }, [filteredPatients, totalCount]);

  // Summary for TimePACU ("ไม่เข้าPACU" vs "เข้าPACU") & patients with TimePACU > 150 ("อยู่เกินเวลากำหนด")
  const pacuAnalysis = useMemo(() => {
    let notEntered = 0;
    let entered = 0;
    let unspecified = 0;
    const overtimeList: Array<{
      id?: string;
      hn: string;
      TimePACU: string;
      timePacuNum: number;
      operdate: string;
      tegnic: string;
    }> = [];

    filteredPatients.forEach(p => {
      const raw = String(p.TimePACU ?? '').trim();
      const num = Number(raw);
      if (!raw || Number.isNaN(num) || num < 0) {
        unspecified++;
        return;
      }
      if (num === 0) {
        notEntered++;
      } else if (num > 1) {
        entered++;
      } else {
        // Handle TimePACU === 1 cleanly as entered PACU
        entered++;
      }

      if (num > 150) {
        overtimeList.push({
          id: p.id,
          hn: p.hn || '-',
          TimePACU: raw,
          timePacuNum: num,
          operdate: p.operdate || '-',
          tegnic: p.tegnic || '-'
        });
      }
    });

    overtimeList.sort((a, b) => b.timePacuNum - a.timePacuNum);

    return {
      notEntered,
      entered,
      unspecified,
      overtimeList
    };
  }, [filteredPatients]);

  const breakdownLabels = BREAKDOWN_LABELS;

  const handleExportAllReportsXlsx = () => {
    try {
      if (filteredPatients.length === 0) {
        showErrorAlert('ไม่มีข้อมูลสำหรับส่งออก', 'ไม่พบข้อมูลผู้ป่วยตามเงื่อนไขที่เลือก');
        return;
      }

      const fitSheetColumns = (ws: XLSX.WorkSheet, rows: Array<Array<string | number>>) => {
        const colWidths: number[] = [];
        rows.forEach(row => {
          row.forEach((cell, idx) => {
            const len = String(cell ?? '').length;
            colWidths[idx] = Math.max(colWidths[idx] || 10, Math.min(len + 4, 48));
          });
        });
        ws['!cols'] = colWidths.map(wch => ({ wch }));
      };

      const appendAoASheet = (wb: XLSX.WorkBook, name: string, rows: Array<Array<string | number>>) => {
        const ws = XLSX.utils.aoa_to_sheet(rows);
        fitSheetColumns(ws, rows);
        XLSX.utils.book_append_sheet(wb, ws, name);
      };

      const buildBreakdownRows = (key: BreakdownKey): Array<Array<string | number>> => {
        const data = computeBreakdown(filteredPatients, key);
        const rows: Array<Array<string | number>> = [
          [BREAKDOWN_LABELS[key]],
          ['ลำดับ', 'รายการ', 'จำนวนนับ (ราย)', 'ร้อยละ (%)']
        ];
        data.forEach((item, idx) => {
          rows.push([idx + 1, item.name, item.count, `${item.percent}%`]);
        });
        rows.push(['', 'รวมทั้งหมด', totalCount, '100.0%']);
        return rows;
      };

      const wb = XLSX.utils.book_new();
      const dateRangeLabel =
        startDate || endDate
          ? `${startDate || 'เริ่มต้น'} ถึง ${endDate || 'ปัจจุบัน'}`
          : 'ทั้งหมด (ทุกช่วงวันที่)';
      const authorLabel = selectedChknote || 'ทั้งหมด';

      // Sheet 1: ภาพรวม_สรุปทุกมิติ
      const overviewRows: Array<Array<string | number>> = [
        ['รายงานสรุปสถิติข้อมูลผู้รับบริการระงับความรู้สึก (โรงพยาบาลพัทลุง)'],
        ['ช่วงวันที่ทำหัตถการ', dateRangeLabel],
        ['ผู้บันทึกข้อมูล (chknote)', authorLabel],
        ['วันที่ส่งออกรายงาน', getTodayBEDate()],
        [],
        ['ตัวชี้วัดภาพรวม (KPI)', 'ค่า', 'หน่วย'],
        ['ผู้รับบริการรวม (HN)', totalCount, 'ราย'],
        ['ค่าเฉลี่ยอายุ (age)', Number(averages.age) || 0, 'ปี'],
        ['เวลาผ่าตัดเฉลี่ย (TimeOR)', Number(averages.timeOR) || 0, 'นาที'],
        ['เวลาพักฟื้นเฉลี่ย (TimePACU)', Number(averages.timePACU) || 0, 'นาที'],
        []
      ];

      (Object.keys(BREAKDOWN_LABELS) as BreakdownKey[]).forEach(key => {
        overviewRows.push(...buildBreakdownRows(key));
        overviewRows.push([]);
      });
      appendAoASheet(wb, 'ภาพรวม_สรุปทุกมิติ', overviewRows);

      // Sheet 2: กลุ่มอายุ_age
      appendAoASheet(wb, 'กลุ่มอายุ_age', [
        ['รายงานสรุปตามกลุ่มอายุ (age)'],
        ['ช่วงวันที่', dateRangeLabel, 'ผู้บันทึก', authorLabel],
        [],
        ['ลำดับ', 'ช่วงอายุ', 'จำนวนนับ (ราย)', 'ร้อยละ (%)'],
        ...ageGroupSummary.map((item, idx) => [idx + 1, item.name, item.count, `${item.percent}%`]),
        ['', 'รวมทั้งหมด', totalCount, '100.0%']
      ]);

      // Sheet 3: เวลาห้องผ่าตัด_TimeOR
      appendAoASheet(wb, 'เวลาห้องผ่าตัด_TimeOR', [
        ['รายงานสรุปกลุ่มเวลาในห้องผ่าตัด (TimeOR)'],
        ['ช่วงวันที่', dateRangeLabel, 'ผู้บันทึก', authorLabel],
        [],
        ['ลำดับ', 'ช่วงเวลาในห้องผ่าตัด', 'จำนวนนับ (ราย)', 'ร้อยละ (%)'],
        ...timeORGroupSummary.map((item, idx) => [idx + 1, item.name, item.count, `${item.percent}%`]),
        ['', 'รวมทั้งหมด', totalCount, '100.0%']
      ]);

      // Sheet 4: ห้องพักฟื้น_PACU & อยู่เกินเวลากำหนด (>150 นาที)
      const pacuRows: Array<Array<string | number>> = [
        ['รายงานสรุประยะเวลาในห้องพักฟื้น (TimePACU)'],
        ['ช่วงวันที่', dateRangeLabel, 'ผู้บันทึก', authorLabel],
        [],
        ['สถานะ', 'จำนวนนับ (ราย)', 'ร้อยละ (%)'],
        [
          'เข้าPACU (TimePACU > 1)',
          pacuAnalysis.entered,
          `${totalCount > 0 ? ((pacuAnalysis.entered / totalCount) * 100).toFixed(1) : '0.0'}%`
        ],
        [
          'ไม่เข้าPACU (TimePACU = 0)',
          pacuAnalysis.notEntered,
          `${totalCount > 0 ? ((pacuAnalysis.notEntered / totalCount) * 100).toFixed(1) : '0.0'}%`
        ],
        [
          'อยู่เกินเวลากำหนด (TimePACU > 150)',
          pacuAnalysis.overtimeList.length,
          `${totalCount > 0 ? ((pacuAnalysis.overtimeList.length / totalCount) * 100).toFixed(1) : '0.0'}%`
        ],
        [],
        ['รายชื่อผู้ป่วยที่อยู่เกินเวลากำหนด (TimePACU > 150 นาที)'],
        ['ลำดับ', 'HN', 'TimePACU (นาที)', 'วันที่ผ่าตัด (operdate)', 'วิธีระงับความรู้สึก (tegnic)'],
        ...pacuAnalysis.overtimeList.map((item, idx) => [
          idx + 1,
          item.hn,
          Number(item.TimePACU) || item.TimePACU,
          item.operdate,
          item.tegnic
        ])
      ];
      appendAoASheet(wb, 'ห้องพักฟื้น_PACU', pacuRows);

      // Individual breakdown sheets
      const singleSheets: Array<{ key: BreakdownKey; sheetName: string }> = [
        { key: 'sex', sheetName: 'เพศ_sex' },
        { key: 'ASA', sheetName: 'ระดับความเสี่ยง_ASA' },
        { key: 'pct', sheetName: 'แผนก_pct' },
        { key: 'tegnic', sheetName: 'วิธีระงับ_tegnic' },
        { key: 'Airway', sheetName: 'ทางเดินหายใจ_Airway' },
        { key: 'CaseCode', sheetName: 'ประเภทเคส_CaseCode' },
        { key: 'disect', sheetName: 'อุณหภูมิ_disect' },
        { key: 'postopvisit', sheetName: 'เยี่ยมหลังผ่าตัด_postop' },
        { key: 'AN', sheetName: 'พยาบาลดมยา_AN' },
        { key: 'chknote', sheetName: 'ผู้บันทึก_chknote' }
      ];
      singleSheets.forEach(({ key, sheetName }) => {
        appendAoASheet(wb, sheetName, [
          ...buildBreakdownRows(key)
        ]);
      });

      // Pain In & Pain Out combined sheet
      appendAoASheet(wb, 'Pain_In_Out', [
        ...buildBreakdownRows('PainIn'),
        [],
        ...buildBreakdownRows('PainOut')
      ]);

      // Full filtered patient records sheet (sorted ascending by nocase)
      appendAoASheet(wb, 'รายชื่อผู้ป่วยทั้งหมด', [
        [
          'ลำดับ',
          'HN',
          'ครั้งที่ (no)',
          'ใบที่ (nocase)',
          'วันที่ผ่าตัด (operdate)',
          'เพศ (sex)',
          'อายุ (age)',
          'ASA',
          'ประเภทเคส (CaseCode)',
          'วิธีระงับความรู้สึก (tegnic)',
          'ทางเดินหายใจ (Airway)',
          'แผนก (pct)',
          'เวลา OR (TimeOR)',
          'เวลา PACU (TimePACU)',
          'PainIn',
          'PainOut',
          'อุณหภูมิ (disect)',
          'เยี่ยมหลังผ่าตัด (postopvisit)',
          'พยาบาลดมยา (AN)',
          'ผู้บันทึกข้อมูล (chknote)'
        ],
        ...filteredPatients.map((p, idx) => [
          idx + 1,
          p.hn || '-',
          p.no || '-',
          p.nocase || '-',
          p.operdate || '-',
          p.sex || '-',
          p.age || '-',
          p.ASA || '-',
          p.CaseCode || '-',
          p.tegnic || '-',
          p.Airway || '-',
          p.pct || '-',
          p.TimeOR || '-',
          p.TimePACU || '-',
          p.PainIn || '-',
          p.PainOut || '-',
          p.disect || '-',
          p.postopvisit || '-',
          p.AN || '-',
          p.chknote || '-'
        ])
      ]);

      const wbOut = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      const blob = new Blob([wbOut], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const safeDate = getTodayBEDate().replace(/\//g, '-');
      a.href = url;
      a.download = `รายงานผู้ป่วย_สรุปสถิติ_${safeDate}.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      showSuccessAlert('ส่งออกรายงาน (.xlsx) เรียบร้อยแล้ว', `ส่งออกข้อมูลทั้งหมด ${totalCount.toLocaleString()} รายการ ครบทุกหมวดรายงาน`);
    } catch (err: any) {
      console.error('Export .xlsx error:', err);
      showErrorAlert('ไม่สามารถส่งออกไฟล์ Excel ได้', err?.message || 'เกิดข้อผิดพลาดระหว่างการสร้างไฟล์ .xlsx');
    }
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

        <div className="flex flex-wrap items-center gap-2">
          {selectedChknote && (
            <div className="text-xs text-emerald-800 bg-emerald-50 px-3 py-1.5 rounded-xl border border-emerald-200 font-medium">
              กำลังแสดงข้อมูลเฉพาะผู้บันทึก: <strong className="font-bold">{selectedChknote}</strong>
            </div>
          )}
          {activeTab === 'stats' && (
            <button
              type="button"
              id="export-all-stats-xlsx-btn"
              onClick={handleExportAllReportsXlsx}
              disabled={loading || filteredPatients.length === 0}
              className="px-4 py-1.5 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white shadow-sm transition-all cursor-pointer flex items-center gap-1.5"
              title="ส่งออกรายงานสรุปสถิติทุกหมวดเป็นไฟล์ Excel (.xlsx)"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>ส่งออกทุกรายงาน (.xlsx)</span>
            </button>
          )}
        </div>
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

          {/* ระยะเวลาในห้องพักฟื้น (นาที) & อยู่เกินเวลากำหนด (TimePACU > 150) */}
          <div className="bg-white p-6 rounded-3xl border border-emerald-50 shadow-sm space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-100 shrink-0">
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-800">
                    ระยะเวลาในห้องพักฟื้น (นาที)
                  </h3>
                  <p className="text-xs text-slate-500">
                    สรุปจำนวนผู้ป่วยเข้า/ไม่เข้าห้องพักฟื้น (TimePACU) และรายชื่อผู้ป่วยที่อยู่เกินเวลากำหนด (&gt; 150 นาที)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBreakdown('TimePACU')}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer self-start sm:self-auto ${
                  selectedBreakdown === 'TimePACU'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                }`}
              >
                แสดงในแผนภูมิด้านบน
              </button>
            </div>

            {/* Summary Count Cards for TimePACU */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 rounded-2xl bg-emerald-50/60 border border-emerald-100">
                <p className="text-xs font-semibold text-emerald-800">เข้าPACU (TimePACU &gt; 1)</p>
                <div className="flex items-baseline justify-between mt-1.5">
                  <span className="text-2xl font-black text-emerald-700 font-mono">
                    {pacuAnalysis.entered.toLocaleString()}
                  </span>
                  <span className="text-xs font-bold text-emerald-600 font-mono">
                    {totalCount > 0 ? ((pacuAnalysis.entered / totalCount) * 100).toFixed(1) : '0.0'}%
                  </span>
                </div>
                <p className="text-[11px] text-emerald-700/80 mt-1">ราย</p>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80">
                <p className="text-xs font-semibold text-slate-700">ไม่เข้าPACU (TimePACU = 0)</p>
                <div className="flex items-baseline justify-between mt-1.5">
                  <span className="text-2xl font-black text-slate-800 font-mono">
                    {pacuAnalysis.notEntered.toLocaleString()}
                  </span>
                  <span className="text-xs font-bold text-slate-600 font-mono">
                    {totalCount > 0 ? ((pacuAnalysis.notEntered / totalCount) * 100).toFixed(1) : '0.0'}%
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1">ราย</p>
              </div>

              <div className="p-4 rounded-2xl bg-rose-50/70 border border-rose-200/80">
                <p className="text-xs font-semibold text-rose-800">อยู่เกินเวลากำหนด (TimePACU &gt; 150)</p>
                <div className="flex items-baseline justify-between mt-1.5">
                  <span className="text-2xl font-black text-rose-600 font-mono">
                    {pacuAnalysis.overtimeList.length.toLocaleString()}
                  </span>
                  <span className="text-xs font-bold text-rose-600 font-mono">
                    {totalCount > 0 ? ((pacuAnalysis.overtimeList.length / totalCount) * 100).toFixed(1) : '0.0'}%
                  </span>
                </div>
                <p className="text-[11px] text-rose-700/80 mt-1">ราย</p>
              </div>
            </div>

            {/* Overtime Patients Table: อยู่เกินเวลากำหนด */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-sm text-rose-800 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>อยู่เกินเวลากำหนด (TimePACU &gt; 150 นาที)</span>
                </h4>
                <span className="text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 px-2.5 py-0.5 rounded-full">
                  {pacuAnalysis.overtimeList.length.toLocaleString()} รายการ
                </span>
              </div>

              <div className="overflow-auto max-h-80 rounded-2xl border border-slate-100">
                <table className="w-full text-left text-xs text-slate-700 border-collapse">
                  <thead className="bg-slate-50 text-[11px] uppercase tracking-wider font-bold text-slate-600 border-b border-slate-200 sticky top-0 z-10">
                    <tr>
                      <th className="py-3 px-4 text-center w-14">ลำดับ</th>
                      <th className="py-3 px-4">HN</th>
                      <th className="py-3 px-4 text-right">TimePACU (นาที)</th>
                      <th className="py-3 px-4">วันที่ผ่าตัด (operdate)</th>
                      <th className="py-3 px-4">วิธีระงับความรู้สึก (tegnic)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pacuAnalysis.overtimeList.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-400">
                          ไม่พบผู้ป่วยที่อยู่ห้องพักฟื้นเกินเวลากำหนด (&gt; 150 นาที)
                        </td>
                      </tr>
                    ) : (
                      pacuAnalysis.overtimeList.map((item, idx) => (
                        <tr key={item.id || `${item.hn}_${item.operdate}_${idx}`} className="hover:bg-rose-50/30 transition-colors">
                          <td className="py-2.5 px-4 text-center text-slate-400 font-mono text-[11px]">
                            {idx + 1}
                          </td>
                          <td className="py-2.5 px-4 font-mono font-bold text-emerald-800">
                            <span className="bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                              {item.hn}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono font-bold text-rose-600">
                            {item.TimePACU}
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap text-slate-700 font-medium">
                            {item.operdate}
                          </td>
                          <td className="py-2.5 px-4">
                            <span className="bg-slate-100 px-2 py-0.5 rounded text-[11px] font-semibold text-slate-700">
                              {item.tegnic}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* กลุ่มอายุ (age) & กลุ่มเวลาในห้องผ่าตัด (TimeOR) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* กลุ่มอายุ (age) */}
            <div className="bg-white p-6 rounded-3xl border border-emerald-50 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center border border-sky-100 shrink-0">
                    <Users className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-base text-slate-800">
                      กลุ่มอายุ (age)
                    </h3>
                    <p className="text-xs text-slate-500">
                      แบ่งช่วงอายุ &lt;1ปี, 1-12ปี, 13-65ปี, 66-85ปี, &gt;85ปี
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedBreakdown('ageGroup')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer self-start sm:self-auto ${
                    selectedBreakdown === 'ageGroup'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                  }`}
                >
                  แสดงในแผนภูมิด้านบน
                </button>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-slate-100">
                <table className="w-full text-left text-xs text-slate-700 border-collapse">
                  <thead className="bg-slate-50 text-[11px] uppercase tracking-wider font-bold text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-4">ช่วงอายุ</th>
                      <th className="py-3 px-4 text-right">จำนวนนับ (ราย)</th>
                      <th className="py-3 px-4 text-right">ร้อยละ (%)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {ageGroupSummary.map((item, idx) => (
                      <tr key={item.name} className="hover:bg-sky-50/30 transition-colors">
                        <td className="py-2.5 px-4 font-semibold text-slate-800 flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                          />
                          <span>{item.name}</span>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-bold text-slate-800">
                          {item.count.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-bold text-sky-700">
                          {item.percent}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* จัดกลุ่มเวลาในห้องผ่าตัด (TimeOR) */}
            <div className="bg-white p-6 rounded-3xl border border-emerald-50 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center border border-amber-100 shrink-0">
                    <Activity className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-base text-slate-800">
                      กลุ่มเวลาในห้องผ่าตัด (TimeOR)
                    </h3>
                    <p className="text-xs text-slate-500">
                      แบ่งช่วงเวลา 1-30, &gt;30-60, &gt;60-120, &gt;120-240, &gt;240 นาที
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedBreakdown('timeORGroup')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer self-start sm:self-auto ${
                    selectedBreakdown === 'timeORGroup'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                  }`}
                >
                  แสดงในแผนภูมิด้านบน
                </button>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-slate-100">
                <table className="w-full text-left text-xs text-slate-700 border-collapse">
                  <thead className="bg-slate-50 text-[11px] uppercase tracking-wider font-bold text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-4">ช่วงเวลาในห้องผ่าตัด</th>
                      <th className="py-3 px-4 text-right">จำนวนนับ (ราย)</th>
                      <th className="py-3 px-4 text-right">ร้อยละ (%)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {timeORGroupSummary.map((item, idx) => (
                      <tr key={item.name} className="hover:bg-amber-50/30 transition-colors">
                        <td className="py-2.5 px-4 font-semibold text-slate-800 flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                          />
                          <span>{item.name}</span>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-bold text-slate-800">
                          {item.count.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-bold text-amber-700">
                          {item.percent}%
                        </td>
                      </tr>
                    ))}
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
