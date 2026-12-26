"use client";

import { ModalActionButton } from "@/components/ui/ModalActions";
import Link from "next/link";
import { useState, useEffect } from "react";
import { useAuth } from "@/lib/useAuth";
import { pageGutterClass } from "@/components/ui/PageContainer";
import { useToast } from "@/context/ToastContext";
import EmptyState from "@/components/ui/EmptyState";
import Modal from "@/components/ui/Modal";
import Pagination from "@/components/ui/Pagination";
import DateInput from "@/components/ui/DateInput";
import usePagination from "@/lib/usePagination";
import { formatDate } from "@/lib/date";
import { isProgramStaffRole } from "@/lib/roles";

function mapEventRecord(ev) {
  const dt = ev?.date ? new Date(ev.date) : null;
  const valid = dt && !Number.isNaN(dt.getTime());
  const timeStr = valid
    ? dt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : "";
  return {
    id: ev.id,
    title: ev.title,
    status: ev.status,
    statusClass:
      ev.status === "Completed"
        ? "bg-surface-container text-on-surface-variant"
        : "bg-primary-fixed text-on-primary-fixed",
    description: ev.description,
    rawDate: ev.date,
    date: `${formatDate(ev.date)}${timeStr ? ` • ${timeStr}` : ""}`,
    location: ev.location,
    programId: ev.programId,
  };
}

const FORM_LABEL_CLASS =
  "text-[11px] font-semibold text-on-surface-variant uppercase tracking-wide";

export default function PtaPrograms() {
  const { token, user } = useAuth();
  const toast = useToast();
  const isAdmin = user?.roleName === "ADMIN";
  const canManageEvents = user?.roleName === "ADMIN" || isProgramStaffRole(user?.roleName);
  const [showAddModal, setShowAddModal] = useState(false);
  const [modalType, setModalType] = useState("Program"); // "Program" or "Event"

  const [programs, setPrograms] = useState([]);
  const [events, setEvents] = useState([]);

  // Calendar states and logic
  const [currentDate, setCurrentDate] = useState(() => new Date());
  const [selectedCell, setSelectedCell] = useState(null);

  const monthNames = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const firstDayOfMonth = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const daysInPrevMonth = new Date(year, month, 0).getDate();

  const calendarCells = [];

  // Padding days from previous month
  for (let i = firstDayOfMonth - 1; i >= 0; i--) {
    calendarCells.push({
      day: daysInPrevMonth - i,
      month: month === 0 ? 11 : month - 1,
      year: month === 0 ? year - 1 : year,
      isCurrentMonth: false,
    });
  }

  // Current month days
  for (let i = 1; i <= daysInMonth; i++) {
    calendarCells.push({
      day: i,
      month: month,
      year: year,
      isCurrentMonth: true,
    });
  }

  // Padding days from next month
  const totalCellsNeeded = calendarCells.length <= 35 ? 35 : 42;
  const nextMonthPaddingCount = totalCellsNeeded - calendarCells.length;
  for (let i = 1; i <= nextMonthPaddingCount; i++) {
    calendarCells.push({
      day: i,
      month: month === 11 ? 0 : month + 1,
      year: month === 11 ? year + 1 : year,
      isCurrentMonth: false,
    });
  }

  useEffect(() => {
    async function loadProgramsAndEvents() {
      try {
        const headers = token ? { Authorization: `Bearer ${token}` } : {};
        const res = await fetch("/api/programs", { headers });
        const json = await res.json();
        if (json.success) {
          setPrograms(json.data);
        }
        
        const eventRes = await fetch("/api/events", { headers });
        const eventJson = await eventRes.json();
        if (eventJson.success) {
          setEvents(eventJson.data.map(mapEventRecord));
        }
      } catch (err) {
        console.error("Failed to load programs/events:", err);
      }
    }
    loadProgramsAndEvents();
  }, [token]);

  const getEventDate = (event) => {
    if (!event?.rawDate) return null;
    const d = new Date(event.rawDate);
    return Number.isNaN(d.getTime()) ? null : d;
  };

  const getEventsForDay = (cell) => {
    return events.filter((e) => {
      const d = getEventDate(e);
      if (!d) return false;
      return (
        d.getDate() === cell.day &&
        d.getMonth() === cell.month &&
        d.getFullYear() === cell.year
      );
    });
  };

  const handlePrevMonth = () => {
    setCurrentDate(new Date(year, month - 1, 1));
    setSelectedCell(null);
  };

  const handleNextMonth = () => {
    setCurrentDate(new Date(year, month + 1, 1));
    setSelectedCell(null);
  };

  const formatEventDate = (dateStr, timeStr) => {
    if (!dateStr) return "TBD";
    const dateObj = new Date(dateStr);
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const monthName = months[dateObj.getMonth()];
    const day = dateObj.getDate();
    const yr = dateObj.getFullYear();
    
    let timeFormatted = "";
    if (timeStr) {
      const [hourStr, minStr] = timeStr.split(":");
      let hour = parseInt(hourStr);
      const ampm = hour >= 12 ? "PM" : "AM";
      hour = hour % 12;
      hour = hour ? hour : 12;
      timeFormatted = ` • ${hour}:${minStr} ${ampm}`;
    }
    return `${monthName} ${day}, ${yr}${timeFormatted}`;
  };

  const displayedEvents = selectedCell
    ? getEventsForDay(selectedCell)
    : events.filter((e) => {
        const d = getEventDate(e);
        if (!d) return false;
        return d.getMonth() === month && d.getFullYear() === year;
      });

  const { pageItems: pagedPrograms, currentPage: programsPage, setCurrentPage: setProgramsPage } = usePagination(programs, 6, { pageParam: "ptaProgramsPage" });
  const { pageItems: pagedDisplayedEvents, currentPage: eventsPage, setCurrentPage: setEventsPage } = usePagination(displayedEvents, 6, { pageParam: "ptaEventsPage" });

  // Form states
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newDate, setNewDate] = useState("");
  const [newEventDate, setNewEventDate] = useState("");
  const [newEventTime, setNewEventTime] = useState("");
  const [newLoc, setNewLoc] = useState("");
  const [newPriority, setNewPriority] = useState("Active");
  const [newProgramId, setNewProgramId] = useState("");

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    if (!newName || !newDesc) {
      toast.error("Title and Description are required.");
      return;
    }

    try {
      const headers = {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      };

      if (modalType === "Program") {
        const res = await fetch("/api/programs", {
          method: "POST",
          headers,
          body: JSON.stringify({
            title: newName,
            description: newDesc,
            duration: newDate || "Indefinite",
            participantsText: newLoc || "0 Enrolled",
            status: newPriority || "Planning",
            icon: "campaign",
            iconBg: "bg-primary/10 text-primary"
          })
        });
        const json = await res.json();
        if (json.success) {
          const loadRes = await fetch("/api/programs", { headers: token ? { Authorization: `Bearer ${token}` } : {} });
          const loadJson = await loadRes.json();
          if (loadJson.success) {
            setPrograms(loadJson.data);
          }
        } else {
          toast.error(json.error || "Failed to add program");
        }
      } else {
        let isoDate = new Date().toISOString();
        if (newEventDate && newEventTime) {
          isoDate = new Date(`${newEventDate}T${newEventTime}:00`).toISOString();
        } else if (newEventDate) {
          isoDate = new Date(newEventDate).toISOString();
        }
        
        const res = await fetch("/api/events", {
          method: "POST",
          headers,
          body: JSON.stringify({
            title: newName,
            description: newDesc,
            date: isoDate,
            location: newLoc || "TBD",
            status: newPriority === "Active" ? "Scheduled" : "Completed",
            programId: newProgramId || "None"
          })
        });
        const json = await res.json();
        if (json.success) {
          const loadRes = await fetch("/api/events", { headers: token ? { Authorization: `Bearer ${token}` } : {} });
          const loadJson = await loadRes.json();
          if (loadJson.success) {
            setEvents(loadJson.data.map(mapEventRecord));
          }
        } else {
          toast.error(json.error || "Failed to add event");
        }
      }
    } catch (err) {
      console.error("Failed to add program/event:", err);
    }

    setNewName("");
    setNewDesc("");
    setNewDate("");
    setNewEventDate("");
    setNewEventTime("");
    setNewLoc("");
    setNewPriority("Active");
    setNewProgramId("");
    setShowAddModal(false);
  };

  return (
    <div className="flex-grow flex flex-col overflow-y-auto">
      {/* Header */}
      <div className={pageGutterClass({ className: "flex flex-col pt-4 pb-2 sm:pt-6 md:pt-10 z-10 relative" })}>
        <Link
          href="/education"
          className="flex items-center gap-2 text-slate-500 hover:text-teal-600 transition-colors mb-4 group w-fit"
        >
          <span className="material-symbols-outlined text-sm group-hover:-translate-x-1 transition-transform tracking-normal font-bold">
            arrow_back
          </span>
          <span className="text-[11px] font-bold uppercase tracking-widest font-sans">
            Back to Education Hub
          </span>
        </Link>
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div>
            <p className="text-[0.75rem] uppercase tracking-[0.05em] font-semibold text-on-surface-variant mb-2 font-sans">
              Education Module
            </p>
            <h1 className="page-title text-on-background">
              PTA &amp; Programs Hub
            </h1>
          </div>
          <div className="grid w-full grid-cols-2 gap-2 font-sans sm:w-auto md:flex md:flex-wrap md:gap-3 md:shrink-0">
            {canManageEvents && (
              <button
                onClick={() => {
                  setModalType("Event");
                  setShowAddModal(true);
                }}
                className="w-full md:w-auto bg-surface-container-lowest text-on-surface border border-outline-variant/30 px-3 md:px-4 py-2 rounded-full text-xs md:text-sm font-medium hover:bg-surface-container-low transition-colors shadow-sm flex items-center justify-center gap-1.5 md:gap-2 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px] shrink-0">calendar_month</span>
                <span className="whitespace-nowrap">Schedule Meeting</span>
              </button>
            )}
            {isAdmin && (
              <button
                onClick={() => {
                  setModalType("Program");
                  setShowAddModal(true);
                }}
                className="w-full md:w-auto bg-gradient-to-br from-primary to-primary-container text-on-primary px-3 md:px-4 py-2 rounded-full text-xs md:text-sm font-medium hover:opacity-90 transition-opacity shadow-[0_4px_12px_rgba(0,104,87,0.2)] flex items-center justify-center gap-1.5 md:gap-2 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px] shrink-0">add</span>
                <span className="whitespace-nowrap">Launch Program</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Content Dashboard */}
      <div className={pageGutterClass({ className: "flex-grow pb-24 sm:pb-6 md:pb-10 mt-5" })}>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          
          {/* Active Statistics Card */}
          <div className="lg:col-span-12 grid grid-cols-1 md:grid-cols-2 gap-4 font-sans mb-2">
            <div className="bg-surface-container-lowest rounded-xl p-5 ambient-shadow relative overflow-hidden shadow-[0_8px_24px_rgba(25,28,29,0.04)]">
              <p className="text-[11px] uppercase tracking-[0.05em] font-semibold text-on-surface-variant mb-2">
                Running Programs
              </p>
              <div className="stat-value text-on-surface">{programs.length} Active</div>
              <p className="text-xs text-on-surface-variant mt-2">Continuous impact assessment</p>
            </div>

            <div className="bg-surface-container-lowest rounded-xl p-5 ambient-shadow relative overflow-hidden shadow-[0_8px_24px_rgba(25,28,29,0.04)]">
              <p className="text-[11px] uppercase tracking-[0.05em] font-semibold text-on-surface-variant mb-2">
                Meetings Held
              </p>
              <div className="stat-value text-on-surface">{events.filter(e => e.status === "Completed").length}</div>
              <p className="text-xs text-on-surface-variant mt-2">Parent-Teacher linkages complete</p>
            </div>
          </div>

          {/* Column Left: Long Running Programs */}
          <div className="lg:col-span-6 space-y-6">
            <div className="bg-surface-container-lowest rounded-xl p-6 shadow-ambient border border-outline-variant/10 min-h-[450px]">
              <h3 className="font-headline font-bold text-xl text-on-surface mb-6 flex items-center gap-2">
                <span className="material-symbols-outlined text-primary">workspace_premium</span>
                Long-Running Programs
              </h3>
              <div
                className="space-y-4"
                data-list-page-param="ptaProgramsPage"
                data-list-detail-prefix="/education/pta/program/"
              >
                {programs.length === 0 && (
                  <EmptyState
                    icon="workspace_premium"
                    title="No programs yet"
                    message="There are no long-running PTA programs to display."
                  />
                )}
                {pagedPrograms.map((p) => (
                  <Link
                    key={p.id}
                    href={`/education/pta/program/${p.id}`}
                    data-list-item-key={p.id}
                    className="p-4 bg-surface rounded-lg border border-surface-container hover:bg-surface-container-low transition-colors block group cursor-pointer"
                  >
                    <div className="flex justify-between items-start gap-3 mb-2 font-sans">
                      <h4 className="font-bold text-on-surface text-base group-hover:text-primary transition-colors break-words">{p.title}</h4>
                      <span className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase tracking-wider shrink-0 ${p.statusClass || (p.status === "Active" ? "bg-primary-fixed text-on-primary-fixed" : "bg-secondary-container text-on-secondary-fixed")}`}>
                        {p.status}
                      </span>
                    </div>
                    <p className="text-sm text-on-surface-variant leading-relaxed mb-4">{p.description}</p>
                    <div className="flex justify-between gap-3 text-xs text-slate-500 font-sans mt-2 pt-2 border-t border-surface-container">
                      <span className="truncate">Duration: {p.duration}</span>
                      <span className="font-semibold text-primary shrink-0">{p.participantsText || p.participants}</span>
                    </div>
                  </Link>
                ))}
                <Pagination currentPage={programsPage} totalItems={programs.length} itemsPerPage={6} onPageChange={setProgramsPage} />
              </div>
            </div>
          </div>

          {/* Column Right: Events & PTA Meetings Calendar */}
          <div className="lg:col-span-6 space-y-6">
            <div className="bg-surface-container-lowest rounded-xl p-6 shadow-ambient border border-outline-variant/10 min-h-[450px]">
              <h3 className="font-headline font-bold text-xl text-on-surface mb-6 flex items-center gap-2">
                <span className="material-symbols-outlined text-secondary">calendar_month</span>
                Events &amp; Meetings Calendar
              </h3>
              
              {/* Calendar Control Header */}
              <div className="flex items-center justify-between mb-4 font-sans">
                <span className="text-md font-semibold text-on-surface">
                  {monthNames[month]} {year}
                </span>
                <div className="flex items-center gap-1">
                  <button 
                    onClick={handlePrevMonth}
                    className="p-1.5 hover:bg-surface-container rounded-full text-on-surface transition-colors cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[20px]">chevron_left</span>
                  </button>
                  <button 
                    onClick={handleNextMonth}
                    className="p-1.5 hover:bg-surface-container rounded-full text-on-surface transition-colors cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[20px]">chevron_right</span>
                  </button>
                </div>
              </div>

              {/* Calendar Grid */}
              <div className="grid grid-cols-7 gap-1 text-center font-sans text-xs mb-6">
                {/* Weekday Labels */}
                {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((dayName) => (
                  <div key={dayName} className="font-bold text-on-surface-variant py-2">
                    {dayName}
                  </div>
                ))}
                
                {/* Calendar Cells */}
                {calendarCells.map((cell, idx) => {
                  const dayEvents = getEventsForDay(cell);
                  const today = new Date();
                  const isToday =
                    cell.day === today.getDate() &&
                    cell.month === today.getMonth() &&
                    cell.year === today.getFullYear();
                  const isSelected = selectedCell && 
                                     selectedCell.day === cell.day && 
                                     selectedCell.month === cell.month && 
                                     selectedCell.year === cell.year;

                  return (
                    <button
                      key={idx}
                      onClick={() => {
                        if (isSelected) {
                          setSelectedCell(null);
                        } else {
                          setSelectedCell(cell);
                        }
                      }}
                      className={`h-10 rounded-lg flex flex-col items-center justify-center relative transition-all cursor-pointer ${
                        !cell.isCurrentMonth 
                          ? "text-on-surface-variant/40 hover:bg-surface-container/50" 
                          : "text-on-surface hover:bg-surface-container"
                      } ${isSelected ? "bg-primary text-white hover:bg-primary-container" : ""} ${
                        isToday && !isSelected ? "border border-primary font-bold" : ""
                      }`}
                    >
                      <span>{cell.day}</span>
                      {dayEvents.length > 0 && (
                        <span className={`w-1 h-1 rounded-full absolute bottom-1 ${isSelected ? "bg-white" : "bg-primary"}`}></span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Event Listings for Month/Day */}
              <div className="border-t border-surface-container-highest pt-4">
                <h4 className="font-bold text-sm text-on-surface mb-4 flex items-center justify-between font-sans">
                  <span>
                    {selectedCell 
                      ? `Events on ${monthNames[selectedCell.month]} ${selectedCell.day}, ${selectedCell.year}` 
                      : `Events in ${monthNames[month]} ${year}`}
                  </span>
                  {selectedCell && (
                    <button 
                      onClick={() => setSelectedCell(null)}
                      className="text-primary hover:text-primary-container text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Show All Month
                    </button>
                  )}
                </h4>

                <div
                  className="space-y-3"
                  data-list-page-param="ptaEventsPage"
                  data-list-detail-prefix="/education/pta/event/"
                >
                  {pagedDisplayedEvents.map((e) => (
                    <Link
                      key={e.id}
                      href={`/education/pta/event/${e.id}`}
                      data-list-item-key={e.id}
                      className="p-3 bg-surface rounded-lg border border-surface-container hover:bg-surface-container-low transition-colors block group cursor-pointer"
                    >
                      <div className="flex justify-between items-start gap-3 mb-1 font-sans">
                        <h5 className="font-bold text-on-surface text-sm group-hover:text-primary transition-colors break-words">{e.title}</h5>
                        <span className={`px-1.5 py-0.5 rounded text-[8px] font-bold uppercase tracking-wider shrink-0 ${e.statusClass}`}>
                          {e.status}
                        </span>
                      </div>
                      <p className="text-xs text-on-surface-variant leading-relaxed mb-2">{e.description}</p>
                      <div className="flex justify-between text-[10px] text-slate-500 font-sans mt-1 pt-1 border-t border-surface-container">
                        <span>{e.date}</span>
                        <span className="font-medium">{e.location}</span>
                      </div>
                    </Link>
                  ))}
                  {displayedEvents.length === 0 && (
                    <p className="text-center py-6 text-xs text-slate-400 font-sans">
                      No events scheduled for this period.
                    </p>
                  )}
                  <Pagination currentPage={eventsPage} totalItems={displayedEvents.length} itemsPerPage={6} onPageChange={setEventsPage} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Unified Add Modal */}
      {showAddModal && (
        <Modal
          title={`Launch New ${modalType}`}
          onClose={() => setShowAddModal(false)}
          footer={
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-3">
              <ModalActionButton
                type="button"
                onClick={() => setShowAddModal(false)}
                className="px-4 py-2 rounded-full border border-outline-variant text-on-surface hover:bg-surface-container transition-colors cursor-pointer text-sm"
              >
                Close
              </ModalActionButton>
              <ModalActionButton
                type="submit"
                form="pta-add-form"
                className="px-4 py-2 rounded-full bg-primary text-white font-semibold hover:bg-primary-container transition-colors cursor-pointer text-sm"
              >
                Launch Now
              </ModalActionButton>
            </div>
          }
        >
          <form id="pta-add-form" onSubmit={handleAddSubmit} className="space-y-4 text-sm font-sans">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="pta-add-name" className={FORM_LABEL_CLASS}>
                {modalType === "Program" ? "Program Name" : "Event Title"} <span className="text-error">*</span>
              </label>
              <input
                id="pta-add-name"
                type="text"
                required
                placeholder={modalType === "Program" ? "Program title, e.g. Vocational Training Camp" : "Meeting title, e.g. PTA Special Assembly"}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:border-primary border-outline-variant bg-transparent text-on-surface"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="pta-add-description" className={FORM_LABEL_CLASS}>
                Description <span className="text-error">*</span>
              </label>
              <textarea
                id="pta-add-description"
                required
                rows="3"
                placeholder={modalType === "Program" ? "Program description, goals and outline" : "Meeting agenda and description"}
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:border-primary border-outline-variant bg-transparent text-on-surface resize-none"
              />
            </div>
            {modalType === "Program" ? (
              <div className="flex flex-col gap-1.5">
                <label htmlFor="pta-add-duration" className={FORM_LABEL_CLASS}>
                  Planned Duration <span className="text-error">*</span>
                </label>
                <input
                  id="pta-add-duration"
                  type="text"
                  required
                  placeholder="Planned duration, e.g. 4 Months"
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:border-primary border-outline-variant bg-transparent text-on-surface"
                />
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="pta-add-event-date" className={FORM_LABEL_CLASS}>
                    Event Date <span className="text-error">*</span>
                  </label>
                  <DateInput
                    id="pta-add-event-date"
                    required
                    placeholder="Event date"
                    value={newEventDate}
                    onChange={(e) => setNewEventDate(e.target.value)}
                    className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:border-primary border-outline-variant bg-transparent dark:bg-slate-900 text-on-surface"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="pta-add-event-time" className={FORM_LABEL_CLASS}>
                    Event Time <span className="text-error">*</span>
                  </label>
                  <input
                    id="pta-add-event-time"
                    type="time"
                    required
                    value={newEventTime}
                    onChange={(e) => setNewEventTime(e.target.value)}
                    className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:border-primary border-outline-variant bg-transparent dark:bg-slate-900 text-on-surface"
                  />
                </div>
              </div>
            )}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="pta-add-loc" className={FORM_LABEL_CLASS}>
                {modalType === "Program" ? "Expected Participants" : "Location or Venue"} <span className="text-error">*</span>
              </label>
              <input
                id="pta-add-loc"
                type="text"
                required
                placeholder={modalType === "Program" ? "Expected participants, e.g. 80 Enrolled" : "Location or venue, e.g. Classroom 4A"}
                value={newLoc}
                onChange={(e) => setNewLoc(e.target.value)}
                className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:border-primary border-outline-variant bg-transparent text-on-surface"
              />
            </div>
            {modalType === "Event" && (
              <div className="flex flex-col gap-1.5">
                <label htmlFor="pta-add-program" className={FORM_LABEL_CLASS}>
                  Linked Program (optional)
                </label>
                <div className="relative">
                  <select
                    id="pta-add-program"
                    value={newProgramId}
                    onChange={(e) => setNewProgramId(e.target.value)}
                    className="w-full px-4 py-2 pr-10 border rounded-lg focus:outline-none focus:border-primary border-outline-variant bg-transparent dark:bg-slate-900 text-on-surface appearance-none cursor-pointer"
                  >
                    <option value="">No linked program (independent event)</option>
                    {programs.map(p => (
                      <option key={p.id} value={p.id}>{p.title}</option>
                    ))}
                  </select>
                  <span className="material-symbols-outlined absolute right-3 top-1/2 -translate-y-1/2 text-[18px] text-on-surface-variant pointer-events-none">expand_more</span>
                </div>
              </div>
            )}
          </form>
        </Modal>
      )}
    </div>
  );
}
