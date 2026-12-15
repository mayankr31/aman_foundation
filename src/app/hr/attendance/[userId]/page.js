// src/app/hr/attendance/[userId]/page.js
"use client";
/* eslint-disable react-hooks/set-state-in-effect */

import { pageContainerClass } from "@/components/ui/PageContainer";
import Link from "next/link";
import { useState, useEffect, useMemo, use } from "react";
import { useAuth } from "@/lib/useAuth";
import { useToast } from "@/context/ToastContext";
import { formatDate } from "@/lib/date";
import { formatWorkHours } from "@/lib/time";
import { SHIFT_LABEL, computeAttendanceMetrics } from "@/lib/attendanceMetrics";
import AttendanceLocation from "@/components/AttendanceLocation";
import FilePreviewLink from "@/components/files/FilePreviewLink";
import FilePreviewImage from "@/components/files/FilePreviewImage";
import {
  TASK_TIME_SLOT_CLASSES,
  TASK_TIME_SLOT_LABELS,
  normalizeTaskTimeSlot,
} from "@/lib/taskSlots";
import {
  getDateKeysInRange,
  parseDateOnly,
  parseLegacyLeaveRange,
} from "@/lib/leavePolicy";
import { isProgramStaffRole } from "@/lib/roles";


// Formats a stored date-only value without letting the local timezone shift
// the day (leave dates are stored at UTC midnight).
function formatDateOnly(value) {
  if (!value) return "";
  const parsed = parseDateOnly(value);
  return formatDate(parsed ? parsed.toISOString().slice(0, 10) : value);
}

const RANGE_MAX_DAYS = 366;

function toLocalDateKey(date) {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function enumerateDays(start, end) {
  if (!start || !end) return [];
  const days = [];
  const cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  const limit = new Date(end.getFullYear(), end.getMonth(), end.getDate());
  while (cursor <= limit && days.length < RANGE_MAX_DAYS) {
    days.push(new Date(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return days;
}

// Status colors
const statusColors = {
  logged: 'bg-emerald-100',
  calculating: 'bg-blue-100',
  holiday: 'bg-gray-100',
  absent: 'bg-rose-100',
  leave: 'bg-yellow-100',
  default: 'bg-white'
};

export default function UserAttendanceDetails({ params }) {
  const { userId } = use(params);
  const { token } = useAuth();
  const toast = useToast();
  
  const [userData, setUserData] = useState(null);
  const [attendanceData, setAttendanceData] = useState([]);
  const [leaveData, setLeaveData] = useState([]);
  const [holidayData, setHolidayData] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(null);
  const [selectedLeave, setSelectedLeave] = useState(null);

  const fetchUserLogs = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`/api/attendance/${userId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok) {
        setUserData(data.user);
        setAttendanceData(data.data || []);
        setLeaveData(data.leaves || []);
        setHolidayData(data.holidays || []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (token && userId) {
      fetchUserLogs();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, userId]);

  // Process data for the selected month
  const processedData = useMemo(() => {
    const processed = {};
    attendanceData.forEach(item => {
      // Use exact logdate if available, fallback to createdAt formatted as YYYY-MM-DD
      let dateKey = item.logdate;
      if (!dateKey) {
        const d = new Date(item.createdAt);
        const yyyy = d.getFullYear();
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const dd = String(d.getDate()).padStart(2, '0');
        dateKey = `${yyyy}-${mm}-${dd}`;
      }
      const workStatusLower = (item.workstatus || "").toLowerCase();
      
      let status = "absent";
      if (workStatusLower.includes("log") || workStatusLower.includes("work") || workStatusLower.includes("check")) status = "logged";
      else if (workStatusLower.includes("calc")) status = "calculating";
      else if (workStatusLower.includes("hol")) status = "holiday";
      else if (workStatusLower.includes("leav")) status = "leave";
      
      processed[dateKey] = {
        ...item,
        status,
        metrics: computeAttendanceMetrics(item),
        taskDetails: item.taskDetails || []
      };
    });
    return processed;
  }, [attendanceData]);

  const leaveByDate = useMemo(() => {
    const map = {};
    for (const leave of leaveData) {
      const start = parseDateOnly(leave.startDate);
      const end = parseDateOnly(leave.endDate) || start;
      let keys = start && end ? getDateKeysInRange(start, end) : [];
      if (!keys.length) {
        const legacy = parseLegacyLeaveRange(leave.dates);
        keys = getDateKeysInRange(legacy.startDate, legacy.endDate);
      }
      for (const key of keys) {
        if (!map[key]) map[key] = leave;
      }
    }
    return map;
  }, [leaveData]);

  const holidayByDate = useMemo(() => {
    const map = {};
    for (const holiday of holidayData) {
      if (holiday.dateKey) map[holiday.dateKey] = holiday;
    }
    return map;
  }, [holidayData]);

  // Analytics for the selected month
  const analytics = useMemo(() => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const todayKey = toLocalDateKey(new Date());
    const start = new Date(year, month, 1);
    const end = new Date(year, month + 1, 0);
    const days = enumerateDays(start, end);

    let loggedDays = 0, absentDays = 0, leaveDays = 0, holidayDays = 0, weeklyOffDays = 0;
    let totalInMins = 0, inCount = 0;
    let totalOutMins = 0, outCount = 0;
    let tasksCompleted = 0, tasksTotal = 0;
    let extraSeconds = 0;

    for (const dateObj of days) {
      const dateKey1 = toLocalDateKey(dateObj);
      const dateKey2 = `${dateObj.getMonth() + 1}/${dateObj.getDate()}/${dateObj.getFullYear()}`;
      const dateKey3 = dateObj.toLocaleDateString('en-US');

      const dayData = processedData[dateKey1] || processedData[dateKey2] || processedData[dateKey3] || null;
      if (dayData) {
        if (dayData.status === 'logged') loggedDays++;
        else if (dayData.status === 'leave') leaveDays++;
        else if (dayData.status === 'holiday') holidayDays++;
        else absentDays++;

        if (Array.isArray(dayData.taskDetails)) {
          tasksTotal += dayData.taskDetails.length;
          tasksCompleted += dayData.taskDetails.filter(t => t.completed).length;
        }

        extraSeconds += dayData.metrics?.extraSeconds || 0;

        const parseTime = (timeStr) => {
          if (!timeStr || timeStr === "N/A" || !timeStr.includes(':')) return null;
          try {
            const [time, modifier] = timeStr.split(' ');
            let [hours, minutes] = time.split(':');
            hours = parseInt(hours, 10);
            if (hours === 12) hours = 0;
            if (modifier && modifier.toUpperCase() === 'PM') hours += 12;
            return hours * 60 + parseInt(minutes, 10);
          } catch(e) { return null; }
        };

        const inMins = parseTime(dayData.intimelog);
        if (inMins !== null) { totalInMins += inMins; inCount++; }

        const outMins = parseTime(dayData.outtimelog);
        if (outMins !== null) { totalOutMins += outMins; outCount++; }
      } else {
        const isWeekend = dateObj.getDay() === 0;
        const holiday = holidayByDate[dateKey1];
        const leave = leaveByDate[dateKey1];
        if (holiday) {
          holidayDays++;
        } else if (isWeekend) {
          weeklyOffDays++;
        } else if (leave) {
          leaveDays++;
        } else if (dateKey1 <= todayKey) {
          // Past weekdays (and today) with no log are treated as absent.
          absentDays++;
        }
      }
    }

    const formatAvg = (total, count) => {
      if (count === 0) return 'N/A';
      const avg = Math.round(total / count);
      let h = Math.floor(avg / 60);
      let m = avg % 60;
      let mod = 'AM';
      if (h >= 12) { mod = 'PM'; if (h > 12) h -= 12; }
      if (h === 0) h = 12;
      return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')} ${mod}`;
    };

    const denominator = days.length - holidayDays - weeklyOffDays - leaveDays;
    const attendancePercentage = denominator > 0 ? Math.round((loggedDays / denominator) * 100) : 0;

    return {
      totalDays: days.length,
      loggedDays,
      absentDays,
      leaveDays,
      holidayDays,
      weeklyOffDays,
      tasksCompleted,
      tasksTotal,
      extraSeconds,
      extraHours: formatWorkHours(extraSeconds),
      attendancePercentage: Math.min(100, attendancePercentage),
      averageCheckInTime: formatAvg(totalInMins, inCount),
      averageCheckOutTime: formatAvg(totalOutMins, outCount)
    };
  }, [processedData, currentDate, leaveByDate, holidayByDate]);

  // Exports
  const getExportDays = () => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    return enumerateDays(new Date(year, month, 1), new Date(year, month + 1, 0));
  };

  const getExportLabel = () => {
    return `${currentDate.getFullYear()}-${currentDate.getMonth() + 1}`;
  };

  const exportCSV = () => {
    const days = getExportDays();
    const rows = [['Date', 'Status', 'Login Time', 'Logout Time', 'Work Hours', 'Early In', 'Late In', 'Early Out', 'Late Out', 'Extra Hours', 'Tasks']];

    for (const dateObj of days) {
      const dateKey1 = toLocalDateKey(dateObj);
      const dateKey2 = `${dateObj.getMonth()+1}/${dateObj.getDate()}/${dateObj.getFullYear()}`;
      const dateKey3 = dateObj.toLocaleDateString('en-US');
      const data = processedData[dateKey1] || processedData[dateKey2] || processedData[dateKey3];

      if (data) {
        const tasks = Array.isArray(data.taskDetails)
          ? data.taskDetails.map(t => t.text).filter(Boolean).join('; ')
          : '';
        rows.push([
          dateKey1,
          data.status,
          data.intimelog || 'N/A',
          data.outtimelog || 'N/A',
          data.metrics?.autoClosed ? 'Auto checkout' : data.workhours || 'N/A',
          data.metrics?.earlyHours || '0h 0m',
          data.metrics?.lateInHours || '0h 0m',
          data.metrics?.earlyOutHours || '0h 0m',
          data.metrics?.lateHours || '0h 0m',
          data.metrics?.autoClosed ? 'Not counted (auto checkout)' : data.metrics?.extraHours || '0h 0m',
          `"${tasks.replace(/"/g, '""')}"`
        ]);
      } else {
        const holiday = holidayByDate[dateKey1];
        const leave = leaveByDate[dateKey1];
        const isWeekend = dateObj.getDay() === 0;
        const status = holiday
          ? `Holiday: ${holiday.name}`
          : isWeekend
          ? 'Weekly Off'
          : leave
          ? `Leave: ${leave.type}`
          : 'No Data';
        rows.push([dateKey1, status, 'N/A', 'N/A', 'N/A', 'N/A', 'N/A', 'N/A', 'N/A', 'N/A', '']);
      }
    }

    const csvContent = rows.map(r => r.join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `attendance_${userData?.name}_${getExportLabel()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const exportPDF = () => {
    import('jspdf').then((jsPDF) => {
      import('jspdf-autotable').then((autoTable) => {
        const doc = new jsPDF.default();
        const year = currentDate.getFullYear();
        const month = currentDate.getMonth();
        const rangeLabel = `${monthNames[month]} ${year}`;

        doc.setFontSize(18);
        doc.text(`Attendance Report - ${userData?.name} - ${rangeLabel}`, 14, 20);

        doc.setFontSize(12);
        doc.text(`Total Days: ${analytics.totalDays}`, 14, 30);
        doc.text(`Days Present: ${analytics.loggedDays}`, 14, 36);
        doc.text(`Absent Days: ${analytics.absentDays}`, 14, 42);
        doc.text(`Attendance %: ${analytics.attendancePercentage}%`, 14, 48);
        doc.text(`Average Check-in: ${analytics.averageCheckInTime}`, 14, 54);
        doc.text(`Average Check-out: ${analytics.averageCheckOutTime}`, 14, 60);
        doc.text(`Extra Hours: ${analytics.extraHours} (${SHIFT_LABEL})`, 14, 66);

        const tableColumn = ['Date', 'Status', 'Login Time', 'Logout Time', 'Work Hours', 'Early In', 'Late In', 'Early Out', 'Late Out', 'Extra Hours', 'Tasks'];
        const tableRows = [];
        const days = getExportDays();

        for (const dateObj of days) {
          const dateKey1 = toLocalDateKey(dateObj);
          const dateKey2 = `${dateObj.getMonth()+1}/${dateObj.getDate()}/${dateObj.getFullYear()}`;
          const dateKey3 = dateObj.toLocaleDateString('en-US');
          const data = processedData[dateKey1] || processedData[dateKey2] || processedData[dateKey3];

          if (data) {
            const tasks = Array.isArray(data.taskDetails) && data.taskDetails.length > 0
              ? data.taskDetails.map(t => `• ${t.text}`).filter(Boolean).join('\n')
              : 'No tasks';
            tableRows.push([
              dateKey1,
              data.status,
              data.intimelog || 'N/A',
              data.outtimelog || 'N/A',
              data.metrics?.autoClosed ? 'Auto checkout' : data.workhours || 'N/A',
              data.metrics?.earlyHours || '0h 0m',
              data.metrics?.lateInHours || '0h 0m',
              data.metrics?.earlyOutHours || '0h 0m',
              data.metrics?.lateHours || '0h 0m',
              data.metrics?.autoClosed ? 'Auto checkout' : data.metrics?.extraHours || '0h 0m',
              tasks
            ]);
          } else {
            const holiday = holidayByDate[dateKey1];
            const leave = leaveByDate[dateKey1];
            const isWeekend = dateObj.getDay() === 0;
            const status = holiday
              ? `Holiday: ${holiday.name}`
              : isWeekend
              ? 'Weekly Off'
              : leave
              ? `Leave: ${leave.type}`
              : 'No Data';
            tableRows.push([dateKey1, status, 'N/A', 'N/A', 'N/A', 'N/A', 'N/A', 'N/A', 'N/A', 'N/A', '']);
          }
        }

        autoTable.default(doc, {
          head: [tableColumn],
          body: tableRows,
          startY: 76,
          theme: 'grid',
          headStyles: { fillColor: [22, 163, 74] },
          styles: { cellPadding: 3, fontSize: 8 }
        });

        doc.save(`attendance_${userData?.name}_${getExportLabel()}.pdf`);
      }).catch(err => {
        console.error("Attendance PDF export failed:", err);
        toast.error("Failed to export attendance PDF. Please try again.");
      });
    }).catch(err => {
      console.error("Attendance PDF export failed:", err);
      toast.error("Failed to export attendance PDF. Please try again.");
    });
  };

  const handleMonthChange = (dir) => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + dir, 1));
  };
  const handleYearChange = (dir) => {
    setCurrentDate(new Date(currentDate.getFullYear() + dir, currentDate.getMonth(), 1));
  };

  const firstDayOfMonth = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1).getDay();
  const daysInMonth = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0).getDate();
  const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  if (isLoading) return <div className="p-10 text-center text-slate-500">Loading details...</div>;
  if (!userData) return <div className="p-10 text-center text-slate-500">User not found.</div>;

  const isPm = isProgramStaffRole(userData?.role?.name);

  return (
    <div className={pageContainerClass({ className: "flex-grow flex flex-col overflow-y-auto font-sans bg-gray-50/50" })}>
      <Link href="/hr/attendance" className="flex items-center gap-2 text-slate-500 hover:text-teal-600 transition-colors mb-4 group w-fit">
        <span className="material-symbols-outlined text-sm group-hover:-translate-x-1 transition-transform tracking-normal font-bold">arrow_back</span>
        <span className="text-xs font-bold uppercase tracking-widest">Back to Attendance Logs</span>
      </Link>

      <div className="mb-6">
        <h2 className="text-2xl md:text-3xl font-headline font-semibold text-on-surface mb-2 break-words">Employee: {userData.name}</h2>
        <p className="text-sm text-on-surface-variant font-medium break-words">{userData.email} • {userData.department || "Unassigned"}</p>
      </div>

      <div className="bg-white rounded-xl shadow-sm p-4 sm:p-6 mb-6 border border-gray-200">
        <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center mb-6 gap-4">
          <div>
            <h2 className="text-lg font-semibold text-gray-800">Attendance Summary</h2>
            <p className="text-xs text-gray-500 mt-1">
              {monthNames[currentDate.getMonth()]} {currentDate.getFullYear()} • Office hours: {SHIFT_LABEL}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 w-full xl:w-auto">
            <div className="flex items-center justify-between gap-1 bg-slate-100 p-1 rounded-lg w-full sm:w-auto">
              <button type="button" onClick={() => handleYearChange(-1)} aria-label="Previous year" className="p-2 rounded-md hover:bg-white text-slate-600 font-bold text-sm transition-colors cursor-pointer">&lt;&lt;</button>
              <button type="button" onClick={() => handleMonthChange(-1)} aria-label="Previous month" className="p-2 rounded-md hover:bg-white text-slate-600 font-bold text-sm transition-colors cursor-pointer">&lt;</button>
              <span className="font-semibold text-slate-800 px-2 sm:px-4 text-sm whitespace-nowrap">{monthNames[currentDate.getMonth()]} {currentDate.getFullYear()}</span>
              <button type="button" onClick={() => handleMonthChange(1)} aria-label="Next month" className="p-2 rounded-md hover:bg-white text-slate-600 font-bold text-sm transition-colors cursor-pointer">&gt;</button>
              <button type="button" onClick={() => handleYearChange(1)} aria-label="Next year" className="p-2 rounded-md hover:bg-white text-slate-600 font-bold text-sm transition-colors cursor-pointer">&gt;&gt;</button>
            </div>
            <div className="flex gap-2">
              <button onClick={exportCSV} className="flex-1 sm:flex-none px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap">Export CSV</button>
              <button onClick={exportPDF} className="flex-1 sm:flex-none px-4 py-2 bg-emerald-600 text-white rounded-md hover:bg-emerald-700 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap">Export PDF</button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-4">
          <div className="bg-blue-50/50 border border-blue-100 p-4 rounded-lg">
            <p className="text-xs font-semibold text-slate-500 uppercase">Total Days</p>
            <p className="text-2xl font-bold text-blue-700">{analytics.totalDays}</p>
          </div>
          <div className="bg-emerald-50/50 border border-emerald-100 p-4 rounded-lg">
            <p className="text-xs font-semibold text-slate-500 uppercase">Days Present</p>
            <p className="text-2xl font-bold text-emerald-700">{analytics.loggedDays}</p>
          </div>
          <div className="bg-rose-50/50 border border-rose-100 p-4 rounded-lg">
            <p className="text-xs font-semibold text-slate-500 uppercase">Absent Days</p>
            <p className="text-2xl font-bold text-rose-700">{analytics.absentDays}</p>
          </div>
          <div className="bg-purple-50/50 border border-purple-100 p-4 rounded-lg">
            <p className="text-xs font-semibold text-slate-500 uppercase">Attendance %</p>
            <p className="text-2xl font-bold text-purple-700">{analytics.attendancePercentage}%</p>
          </div>
          <div className="bg-teal-50/50 border border-teal-100 p-4 rounded-lg">
            <p className="text-xs font-semibold text-slate-500 uppercase">Extra Hours</p>
            <p className="text-2xl font-bold text-teal-700">{analytics.extraHours}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          <div className="bg-slate-50 border border-slate-100 p-4 rounded-lg">
            <p className="text-xs font-semibold text-slate-500 uppercase">Average Check-in</p>
            <p className="text-lg font-bold text-slate-800">{analytics.averageCheckInTime}</p>
          </div>
          <div className="bg-slate-50 border border-slate-100 p-4 rounded-lg">
            <p className="text-xs font-semibold text-slate-500 uppercase">Average Check-out</p>
            <p className="text-lg font-bold text-slate-800">{analytics.averageCheckOutTime}</p>
          </div>
          <div className="bg-slate-50 border border-slate-100 p-4 rounded-lg">
            <p className="text-xs font-semibold text-slate-500 uppercase">Tasks Completed</p>
            <p className="text-lg font-bold text-slate-800">{analytics.tasksCompleted} / {analytics.tasksTotal}</p>
          </div>
          <div className="bg-amber-50/60 border border-amber-100 p-4 rounded-lg">
            <p className="text-xs font-semibold text-amber-700 uppercase">Leaves Taken</p>
            <p className="text-lg font-bold text-amber-800">{analytics.leaveDays}</p>
            <p className="text-[10px] text-amber-700/80 mt-0.5">Approved leave days</p>
          </div>
          <div className="bg-slate-50 border border-slate-200 p-4 rounded-lg">
            <p className="text-xs font-semibold text-slate-500 uppercase">Weekly Off</p>
            <p className="text-lg font-bold text-slate-700">{analytics.weeklyOffDays}</p>
            <p className="text-[10px] text-slate-400 mt-0.5">Sundays not worked</p>
          </div>
          <div className="bg-violet-50/60 border border-violet-100 p-4 rounded-lg">
            <p className="text-xs font-semibold text-violet-700 uppercase">Holidays</p>
            <p className="text-lg font-bold text-violet-800">{analytics.holidayDays}</p>
            <p className="text-[10px] text-violet-700/80 mt-0.5">Holidays not worked</p>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-200">
        <div className="flex flex-col md:flex-row justify-between items-center mb-6">
          <h2 className="text-xl font-bold text-gray-800">
            Monthly Attendance - {monthNames[currentDate.getMonth()]} {currentDate.getFullYear()}
          </h2>
          <div className="flex items-center space-x-2 mt-4 md:mt-0 bg-slate-100 p-1 rounded-lg">
            <button onClick={() => handleYearChange(-1)} className="p-2 rounded-md hover:bg-white text-slate-600 font-bold text-sm transition-colors cursor-pointer">&lt;&lt;</button>
            <button onClick={() => handleMonthChange(-1)} className="p-2 rounded-md hover:bg-white text-slate-600 font-bold text-sm transition-colors cursor-pointer">&lt;</button>
            <span className="font-semibold text-slate-800 px-4 text-sm">{monthNames[currentDate.getMonth()]} {currentDate.getFullYear()}</span>
            <button onClick={() => handleMonthChange(1)} className="p-2 rounded-md hover:bg-white text-slate-600 font-bold text-sm transition-colors cursor-pointer">&gt;</button>
            <button onClick={() => handleYearChange(1)} className="p-2 rounded-md hover:bg-white text-slate-600 font-bold text-sm transition-colors cursor-pointer">&gt;&gt;</button>
          </div>
        </div>

        <div className="rounded-lg border border-gray-200 overflow-hidden">
          <div className="grid grid-cols-7 gap-0 border-b border-gray-200 bg-gray-50">
            {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((day) => (
              <div key={day} className="py-2 sm:py-3 text-center text-[10px] sm:text-xs font-bold text-gray-500 uppercase tracking-wider border-r border-gray-200 last:border-r-0">
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-0">
            {[...Array(firstDayOfMonth)].map((_, index) => (
              <div key={`empty-${index}`} className="h-14 sm:h-28 border-r border-b border-gray-100 bg-gray-50/50"></div>
            ))}

            {[...Array(daysInMonth)].map((_, index) => {
              const day = index + 1;
              const yyyy = currentDate.getFullYear();
              const mm = String(currentDate.getMonth() + 1).padStart(2, '0');
              const dd = String(day).padStart(2, '0');
              const dateKey1 = `${yyyy}-${mm}-${dd}`;
              const dateKey2 = `${currentDate.getMonth()+1}/${day}/${currentDate.getFullYear()}`;
              const dateKey3 = new Date(yyyy, currentDate.getMonth(), day).toLocaleDateString('en-US');
              const dayData = processedData[dateKey1] || processedData[dateKey2] || processedData[dateKey3] || null;
              
              const now = new Date();
              const todayYyyy = now.getFullYear();
              const todayMm = String(now.getMonth() + 1).padStart(2, '0');
              const todayDd = String(now.getDate()).padStart(2, '0');
              const isToday = `${todayYyyy}-${todayMm}-${todayDd}` === dateKey1;
              
              const dateObj = new Date(yyyy, currentDate.getMonth(), day);
              const isWeekend = dateObj.getDay() === 0;
              const holiday = holidayByDate[dateKey1] || null;
              const leave = leaveByDate[dateKey1] || null;
              const colorClass = dayData
                ? (statusColors[dayData.status] || statusColors.default)
                : holiday
                ? statusColors.holiday
                : isWeekend
                ? statusColors.holiday
                : leave
                ? statusColors.leave
                : statusColors.default;

              return (
                <div
                  key={day}
                  onClick={() => {
                    if (dayData) setSelectedDate(dayData);
                    else if (leave && !holiday && !isWeekend) setSelectedLeave(leave);
                  }}
                  title={!dayData && holiday ? holiday.name : undefined}
                  className={`h-14 sm:h-28 border-r border-b border-gray-100 p-1 sm:p-2 relative flex flex-col group ${colorClass} ${isToday ? 'ring-2 ring-inset ring-blue-500' : ''} ${
                    dayData || (leave && !holiday && !isWeekend)
                      ? 'cursor-pointer hover:opacity-90'
                      : ''
                  }`}
                >
                  <span className={`text-[11px] sm:text-sm font-semibold self-center sm:self-end mb-0.5 sm:mb-1 ${isToday ? 'text-blue-600' : 'text-slate-600'}`}>
                    {day}
                  </span>

                  {!dayData && holiday && (
                    <div className="hidden sm:flex flex-col gap-1 mt-auto items-center justify-center h-full opacity-90">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-violet-700">
                        Holiday
                      </span>
                      <span className="text-[10px] font-medium text-slate-600 text-center leading-tight line-clamp-2">
                        {holiday.name}
                      </span>
                    </div>
                  )}

                  {!dayData && !holiday && isWeekend && (
                    <div className="hidden sm:flex flex-col gap-1 mt-auto items-center justify-center h-full opacity-50">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Weekly Off
                      </span>
                    </div>
                  )}

                  {!dayData && !holiday && !isWeekend && leave && (
                    <div className="hidden sm:flex flex-col gap-1 mt-auto">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 bg-white/60 px-1.5 py-0.5 rounded w-fit">
                        Leave
                      </span>
                      <span className="text-[10px] font-medium text-amber-900/80 truncate">{leave.type}</span>
                    </div>
                  )}

                  {!dayData && (
                    <span
                      className={`sm:hidden absolute bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full ${
                        holiday ? 'bg-violet-500' : leave ? 'bg-amber-500' : ''
                      }`}
                    />
                  )}

                  {dayData && (
                    <div className="hidden sm:flex flex-col gap-1 mt-auto">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-800 bg-white/60 px-1.5 py-0.5 rounded w-fit">
                        {dayData.status}
                      </span>
                      {dayData.intimelog && (
                         <span className="text-[10px] font-medium text-slate-600 truncate">{dayData.intimelog} - {dayData.outtimelog || '...'}</span>
                      )}
                    </div>
                  )}
                  {dayData?.metrics?.extraSeconds > 0 && (
                    <span className="hidden sm:inline-flex absolute top-2 right-2 bg-emerald-600 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-full shadow-sm" title={`Extra worked: ${dayData.metrics.extraHours}`}>
                      +{dayData.metrics.extraHours}
                    </span>
                  )}
                  {dayData && Array.isArray(dayData.taskDetails) && dayData.taskDetails.length > 0 && (() => {
                     const completed = dayData.taskDetails.filter(t => t.completed).length;
                     const pending = dayData.taskDetails.length - completed;
                     return (
                       <div className="hidden sm:flex absolute top-2 left-2 gap-1">
                         {pending > 0 && (
                           <span className="bg-rose-500 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-full shadow-sm" title={`${pending} pending`}>
                             {pending}P
                           </span>
                         )}
                         {completed > 0 && (
                           <span className="bg-emerald-500 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-full shadow-sm" title={`${completed} completed`}>
                             {completed}C
                           </span>
                         )}
                       </div>
                     );
                  })()}
                  {dayData && (
                    <span className="sm:hidden absolute bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-slate-700/70" />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {selectedLeave && (
        <div
          className="fixed inset-0 bg-black/50 z-[100] flex items-center justify-center p-4"
          onClick={() => setSelectedLeave(null)}
        >
          <div
            className="bg-white rounded-xl max-w-md w-full p-4 sm:p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex justify-between items-start border-b border-gray-100 pb-4 gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-amber-700">Approved Leave</p>
                <h3 className="text-lg font-bold text-gray-900">{selectedLeave.type || "Leave"}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLeave(null)}
                className="p-1 rounded-full hover:bg-gray-100 text-gray-500 cursor-pointer"
                aria-label="Close leave details"
              >
                <span className="material-symbols-outlined text-lg">close</span>
              </button>
            </div>

            <div className="space-y-3 text-sm">
              <div className="flex justify-between gap-4">
                <span className="text-gray-500">Dates</span>
                <span className="font-semibold text-gray-800 text-right">
                  {selectedLeave.startDate ? formatDateOnly(selectedLeave.startDate) : selectedLeave.dates}
                  {selectedLeave.startDate &&
                  selectedLeave.endDate &&
                  new Date(selectedLeave.startDate).toDateString() !==
                    new Date(selectedLeave.endDate).toDateString()
                    ? ` – ${formatDateOnly(selectedLeave.endDate)}`
                    : ""}
                </span>
              </div>
              {selectedLeave.days ? (
                <div className="flex justify-between gap-4">
                  <span className="text-gray-500">Days</span>
                  <span className="font-semibold text-gray-800">{selectedLeave.days}</span>
                </div>
              ) : null}
              {selectedLeave.reason ? (
                <div>
                  <p className="text-gray-500 mb-1">Reason</p>
                  <p className="text-gray-800 bg-gray-50 border border-gray-100 rounded-lg px-3 py-2 break-words">
                    {selectedLeave.reason}
                  </p>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      )}

      {selectedDate && (
        <div className="fixed inset-0 bg-black/50 z-[100] flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-4 sm:p-6 shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-gray-100 pb-4">
              <h3 className="text-lg font-bold text-gray-900">
                Details for {formatDate(selectedDate.logdate || selectedDate.createdAt)}
              </h3>
              <button onClick={() => setSelectedDate(null)} className="text-gray-400 hover:text-gray-700 cursor-pointer">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-gray-50 p-4 rounded-lg">
                <p className="text-xs font-semibold text-gray-500 uppercase mb-1">Check In</p>
                <p className="font-bold text-gray-800">{selectedDate.intimelog || 'N/A'}</p>
                <AttendanceLocation
                  lat={selectedDate.checkInLat}
                  lng={selectedDate.checkInLng}
                  accuracy={selectedDate.checkInAccuracy}
                  className="mt-2"
                />
                {selectedDate.checkInSelfie && (
                  <div className="mt-3">
                    <p className="text-[10px] font-semibold text-gray-500 uppercase mb-1">Selfie</p>
                    <FilePreviewImage
                      src={selectedDate.checkInSelfie}
                      alt="Check-in selfie"
                      name="Check-in selfie"
                      className="h-24 w-24 rounded-lg border border-gray-200 object-cover"
                    />
                  </div>
                )}
              </div>
              <div className="bg-gray-50 p-4 rounded-lg">
                <p className="text-xs font-semibold text-gray-500 uppercase mb-1">Check Out</p>
                <p className="font-bold text-gray-800">{selectedDate.outtimelog || 'N/A'}</p>
                <AttendanceLocation
                  lat={selectedDate.checkOutLat}
                  lng={selectedDate.checkOutLng}
                  accuracy={selectedDate.checkOutAccuracy}
                  className="mt-2"
                />
                {selectedDate.checkOutSelfie && (
                  <div className="mt-3">
                    <p className="text-[10px] font-semibold text-gray-500 uppercase mb-1">Selfie</p>
                    <FilePreviewImage
                      src={selectedDate.checkOutSelfie}
                      alt="Check-out selfie"
                      name="Check-out selfie"
                      className="h-24 w-24 rounded-lg border border-gray-200 object-cover"
                    />
                  </div>
                )}
              </div>
              <div className="bg-gray-50 p-4 rounded-lg col-span-2 flex justify-between items-center">
                 <div>
                   <p className="text-xs font-semibold text-gray-500 uppercase mb-1">Work Hours</p>
                   <p className="font-bold text-gray-800">{selectedDate.metrics?.autoClosed ? '—' : selectedDate.workhours || 'N/A'}</p>
                 </div>
                 <div>
                   <span className="text-[10px] font-bold uppercase tracking-wider text-slate-800 bg-white shadow-sm border border-gray-200 px-2 py-1 rounded">
                     {selectedDate.status}
                   </span>
                 </div>
              </div>

              <div className="col-span-2 rounded-lg border border-emerald-100 bg-emerald-50/60 p-4">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">Extra Hours Breakdown</p>
                  <p className="text-[10px] font-semibold text-emerald-700">{SHIFT_LABEL}</p>
                </div>
                {selectedDate.metrics?.autoClosed && (
                  <p className="text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2 mb-3">
                    This shift was auto-closed at midnight, so extra time is not counted.
                  </p>
                )}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 text-center">
                  <div className="rounded-lg bg-white/80 border border-emerald-100 px-2 py-2">
                    <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500">Early In</p>
                    <p className="text-sm font-bold text-amber-700 tabular-nums">{selectedDate.metrics?.earlyHours || "0h 0m"}</p>
                  </div>
                  <div className="rounded-lg bg-white/80 border border-emerald-100 px-2 py-2">
                    <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500">Late In</p>
                    <p className="text-sm font-bold text-rose-700 tabular-nums">{selectedDate.metrics?.lateInHours || "0h 0m"}</p>
                  </div>
                  <div className="rounded-lg bg-white/80 border border-emerald-100 px-2 py-2">
                    <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500">Early Out</p>
                    <p className="text-sm font-bold text-orange-700 tabular-nums">{selectedDate.metrics?.earlyOutHours || "0h 0m"}</p>
                  </div>
                  <div className="rounded-lg bg-white/80 border border-emerald-100 px-2 py-2">
                    <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500">Late Out</p>
                    <p className="text-sm font-bold text-indigo-700 tabular-nums">{selectedDate.metrics?.lateHours || "0h 0m"}</p>
                  </div>
                  <div className="rounded-lg bg-white/80 border border-emerald-100 px-2 py-2">
                    <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500">Extra Worked</p>
                    <p className="text-sm font-bold text-emerald-700 tabular-nums">
                      {selectedDate.metrics?.autoClosed ? "—" : selectedDate.metrics?.extraHours || "0h 0m"}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div>
              <h4 className="font-bold text-sm text-gray-800 mb-3">Daily Tasks Recorded</h4>
              <div className="space-y-2 max-h-48 overflow-y-auto no-scrollbar bg-gray-50 p-3 rounded-lg border border-gray-100">
                {Array.isArray(selectedDate.taskDetails) && selectedDate.taskDetails.length > 0 ? (
                  selectedDate.taskDetails.map((task, idx) => (
                    <div key={idx} className="flex items-start gap-2 text-sm">
                      <span className={`material-symbols-outlined text-[18px] ${task.completed ? 'text-emerald-500' : 'text-gray-400'}`}>
                        {task.completed ? 'check_circle' : 'radio_button_unchecked'}
                      </span>
                      <div className="flex flex-col min-w-0">
                        <span className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded w-fit mb-1 ${TASK_TIME_SLOT_CLASSES[normalizeTaskTimeSlot(task.timeSlot)]}`}>
                          {TASK_TIME_SLOT_LABELS[normalizeTaskTimeSlot(task.timeSlot)]}
                        </span>
                        <span className={`break-words ${task.completed ? 'line-through text-gray-500 font-normal' : 'text-gray-800 font-semibold'}`}>{task.text}</span>
                        {task.description && (
                          <span className="text-xs text-slate-500 mt-0.5 break-words">{task.description}</span>
                        )}
                        {task.completed && task.completionDate && (
                          <span className="text-[10px] text-emerald-600 font-semibold mt-0.5">
                            Completed on {formatDate(task.completionDate)}
                          </span>
                        )}
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-gray-500 text-center py-2">No tasks recorded on this day.</p>
                )}
              </div>
            </div>

            {!isPm && (selectedDate.lessonPlanText || (Array.isArray(selectedDate.lessonPlanFiles) && selectedDate.lessonPlanFiles.length > 0)) && (
              <div>
                <h4 className="font-bold text-sm text-gray-800 mb-3">Daily Lesson Plan</h4>
                <div className="bg-gray-50 p-3 rounded-lg border border-gray-100 space-y-3">
                  {selectedDate.lessonPlanText && (
                    <div>
                      <p className="text-xs font-semibold text-gray-500 uppercase mb-1">Plan Notes</p>
                      <p className="text-sm text-gray-800 leading-relaxed whitespace-pre-wrap">{selectedDate.lessonPlanText}</p>
                    </div>
                  )}
                  {Array.isArray(selectedDate.lessonPlanFiles) && selectedDate.lessonPlanFiles.length > 0 && (
                    <div>
                      <p className="text-xs font-semibold text-gray-500 uppercase mb-2">Attached Files</p>
                      <div className="space-y-2">
                        {selectedDate.lessonPlanFiles.map((fileUrl, idx) => (
                          /\.(jpg|jpeg|png|gif|webp|svg)$/i.test(fileUrl) ? (
                            <FilePreviewImage
                              key={idx}
                              src={fileUrl}
                              alt="Lesson plan attachment"
                              name={`Lesson plan ${idx + 1}`}
                              className="max-w-full max-h-48 rounded-lg border border-gray-200 object-contain cursor-pointer"
                            />
                          ) : (
                            <FilePreviewLink
                              key={idx}
                              href={fileUrl}
                              name={fileUrl.split("/").pop()}
                              className="flex items-center gap-2 text-sm text-blue-600 hover:underline bg-white px-3 py-1.5 rounded border border-gray-200 max-w-full"
                            >
                              <span className="material-symbols-outlined text-[16px] shrink-0">description</span>
                              <span className="truncate">{fileUrl.split("/").pop()}</span>
                            </FilePreviewLink>
                          )
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
