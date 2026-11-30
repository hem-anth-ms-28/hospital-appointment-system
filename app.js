(() => {
  "use strict";

  const DB_KEY = "hospital_appointment_system_db_v1";
  const META_KEY = "hospital_appointment_system_meta_v1";

  const DEFAULT_SLOTS = [
    "09:00 AM",
    "09:30 AM",
    "10:00 AM",
    "11:00 AM",
    "11:30 AM",
    "02:00 PM",
    "03:00 PM",
    "04:30 PM",
  ];

  function getTodayISO() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function addDaysISO(baseISO, days) {
    const [y, m, d] = baseISO.split("-").map(Number);
    const dt = new Date(y, m - 1, d + days);
    const yy = dt.getFullYear();
    const mm = String(dt.getMonth() + 1).padStart(2, "0");
    const dd = String(dt.getDate()).padStart(2, "0");
    return `${yy}-${mm}-${dd}`;
  }

  function createSeedDB() {
    const today = getTodayISO();
    const tomorrow = addDaysISO(today, 1);

    return {
      patients: [
        { id: 1, name: "Rohan Mehta", phone: "9876543210" },
        { id: 2, name: "Priya Nair", phone: "9820112233" },
        { id: 3, name: "Karthik Rao", phone: "9765432109" },
      ],
      doctors: [
        { id: 1, name: "Dr. Aarav Sharma", specialization: "Cardiology" },
        { id: 2, name: "Dr. Sneha Kulkarni", specialization: "Pediatrics" },
        { id: 3, name: "Dr. Vikram Joshi", specialization: "Orthopedics" },
        { id: 4, name: "Dr. Nisha Kapoor", specialization: "Dermatology" },
      ],
      doctorSlots: {
        1: ["09:00 AM", "09:30 AM", "10:00 AM", "11:00 AM", "02:00 PM", "03:00 PM"],
        2: ["09:30 AM", "10:30 AM", "11:30 AM", "02:30 PM", "04:00 PM"],
        3: ["09:00 AM", "10:00 AM", "11:00 AM", "03:00 PM", "04:30 PM"],
        4: ["10:00 AM", "11:30 AM", "02:00 PM", "03:30 PM", "05:00 PM"],
      },
      appointments: [
        {
          id: 101,
          patient_id: 1,
          doctor_id: 1,
          date: today,
          time: "09:00 AM",
          status: "Confirmed",
        },
        {
          id: 102,
          patient_id: 2,
          doctor_id: 1,
          date: today,
          time: "10:00 AM",
          status: "Completed",
        },
        {
          id: 103,
          patient_id: 3,
          doctor_id: 2,
          date: today,
          time: "10:30 AM",
          status: "Confirmed",
        },
        {
          id: 104,
          patient_id: 1,
          doctor_id: 3,
          date: tomorrow,
          time: "11:00 AM",
          status: "Confirmed",
        },
      ],
    };
  }

  function loadDB() {
    try {
      const raw = localStorage.getItem(DB_KEY);
      if (!raw) {
        const seed = createSeedDB();
        localStorage.setItem(DB_KEY, JSON.stringify(seed));
        return seed;
      }
      const parsed = JSON.parse(raw);
      if (!parsed.patients || !parsed.doctors || !parsed.appointments) {
        throw new Error("Invalid DB shape");
      }
      return parsed;
    } catch {
      const seed = createSeedDB();
      localStorage.setItem(DB_KEY, JSON.stringify(seed));
      return seed;
    }
  }

  function saveDB() {
    localStorage.setItem(DB_KEY, JSON.stringify(state.db));
    updateMetricsAndDBView();
  }

  const state = {
    db: loadDB(),
    activeRoleTab: "patient",
    session: {
      patientId: null,
      doctorId: null,
      adminLoggedIn: false,
    },
    booking: {
      doctorId: null,
      date: getTodayISO(),
      time: null,
      step: 1,
    },
    doctorFilter: "today",
    dbViewTable: "patient",
    rescheduleTargetId: null,
    rescheduleSelectedTime: null,
  };

  // DOM helpers
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  function escapeHTML(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function showToast(message, type = "info") {
    const container = $("#toastContainer");
    const toast = document.createElement("div");
    toast.className = `toast ${type === "success" ? "toast-success" : type === "error" ? "toast-error" : ""}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.remove();
    }, 3400);
  }

  function timeToMinutes(timeStr) {
    const match = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(String(timeStr).trim());
    if (!match) return 0;
    let hours = Number(match[1]) % 12;
    const mins = Number(match[2]);
    if (match[3].toUpperCase() === "PM") hours += 12;
    return hours * 60 + mins;
  }

  function nextId(items, floor = 1) {
    if (!items.length) return floor;
    return Math.max(...items.map((x) => Number(x.id) || 0)) + 1;
  }

  function getDoctorSlots(doctorId) {
    return state.db.doctorSlots[doctorId] || DEFAULT_SLOTS.slice();
  }

  function isSlotBooked(doctorId, date, time, excludeAppointmentId = null) {
    return state.db.appointments.some(
      (a) =>
        a.id !== excludeAppointmentId &&
        Number(a.doctor_id) === Number(doctorId) &&
        a.date === date &&
        a.time === time &&
        a.status !== "Cancelled"
    );
  }

  function findPatient(id) {
    return state.db.patients.find((p) => Number(p.id) === Number(id));
  }

  function findDoctor(id) {
    return state.db.doctors.find((d) => Number(d.id) === Number(id));
  }

  function statusPill(status) {
    if (status === "Confirmed") return `<span class="pill pill-teal">Confirmed</span>`;
    if (status === "Completed") return `<span class="pill pill-emerald">Completed</span>`;
    return `<span class="pill pill-coral">Cancelled</span>`;
  }

  // ==================== NAVIGATION & ROLE TABS ====================
  function switchRoleTab(role) {
    state.activeRoleTab = role;
    $$(".role-tab").forEach((btn) => {
      const isMatch = btn.dataset.roleTab === role;
      btn.classList.toggle("active", isMatch);
      btn.setAttribute("aria-selected", String(isMatch));
    });
    $$(".role-panel").forEach((panel) => {
      panel.classList.toggle("active", panel.id === `panel-${role}`);
    });
    updateSessionBadge();
  }

  function updateSessionBadge() {
    const badge = $("#navSessionBadge");
    const text = $("#navSessionText");
    badge.className = "session-pill";

    if (state.activeRoleTab === "patient" && state.session.patientId) {
      const p = findPatient(state.session.patientId);
      badge.classList.add("role-patient");
      text.textContent = p ? `Patient: ${p.name}` : "Patient Logged In";
    } else if (state.activeRoleTab === "doctor" && state.session.doctorId) {
      const d = findDoctor(state.session.doctorId);
      badge.classList.add("role-doctor");
      text.textContent = d ? d.name : "Doctor Logged In";
    } else if (state.activeRoleTab === "admin" && state.session.adminLoggedIn) {
      badge.classList.add("role-admin");
      text.textContent = "Admin Active";
    } else {
      badge.classList.add("role-guest");
      text.textContent = "Not Logged In";
    }
  }

  // ==================== PATIENT MODULE ====================
  function renderDemoPatientChips() {
    const wrap = $("#demoPatientChips");
    wrap.innerHTML = state.db.patients
      .slice(0, 4)
      .map(
        (p) =>
          `<button type="button" class="demo-chip" data-demo-patient-phone="${escapeHTML(p.phone)}">${escapeHTML(
            p.name
          )} (${escapeHTML(p.phone)})</button>`
      )
      .join("");
  }

  function loginPatientById(patientId) {
    state.session.patientId = patientId;
    state.booking.step = 2;
    $("#patientLoginError").textContent = "";
    $("#patientRegError").textContent = "";
    renderPatientPortal();
    updateSessionBadge();
  }

  function updateBookingStepper() {
    const items = $$(".booking-stepper .step-item");
    items.forEach((el) => {
      const stepNum = Number(el.dataset.step);
      el.classList.remove("active", "completed");
      if (stepNum < state.booking.step) {
        el.classList.add("completed");
      } else if (stepNum === state.booking.step) {
        if (state.booking.step === 5) {
          el.classList.add("completed");
        } else {
          el.classList.add("active");
        }
      }
    });
  }

  function renderPatientPortal() {
    const authBox = $("#patientAuthBox");
    const workspace = $("#patientWorkspace");
    const patient = findPatient(state.session.patientId);

    renderDemoPatientChips();

    if (!patient) {
      authBox.classList.remove("hidden");
      workspace.classList.add("hidden");
      return;
    }

    authBox.classList.add("hidden");
    workspace.classList.remove("hidden");

    $("#patientAvatar").textContent = patient.name.charAt(0).toUpperCase();
    $("#patientWelcomeName").textContent = patient.name;
    $("#patientWelcomeMeta").textContent = `Patient ID #${patient.id} • Phone: ${patient.phone}`;

    populateSpecializationFilter();
    renderDoctorCardsForPatient();
    renderSlotPicker();
    renderMyAppointments();
    updateBookingStepper();
  }

  function populateSpecializationFilter() {
    const select = $("#specFilterSelect");
    const current = select.value || "all";
    const specs = Array.from(new Set(state.db.doctors.map((d) => d.specialization))).sort();
    select.innerHTML =
      `<option value="all">All Specializations</option>` +
      specs.map((s) => `<option value="${escapeHTML(s)}">${escapeHTML(s)}</option>`).join("");
    if (specs.includes(current) || current === "all") {
      select.value = current;
    }
  }

  function renderDoctorCardsForPatient() {
    const grid = $("#doctorCardsGrid");
    const query = ($("#doctorSearchInput").value || "").trim().toLowerCase();
    const spec = $("#specFilterSelect").value;
    const date = state.booking.date || getTodayISO();

    const filtered = state.db.doctors.filter((doc) => {
      const matchesSpec = spec === "all" || doc.specialization === spec;
      const matchesQuery =
        !query ||
        doc.name.toLowerCase().includes(query) ||
        doc.specialization.toLowerCase().includes(query);
      return matchesSpec && matchesQuery;
    });

    if (!filtered.length) {
      grid.innerHTML = `<div class="empty-state">No doctors match your search criteria.</div>`;
      return;
    }

    grid.innerHTML = filtered
      .map((doc) => {
        const slots = getDoctorSlots(doc.id);
        const freeCount = slots.filter((t) => !isSlotBooked(doc.id, date, t)).length;
        const isSelected = Number(state.booking.doctorId) === Number(doc.id);
        return `
          <button type="button" class="doctor-card ${isSelected ? "selected" : ""}" data-select-doctor="${doc.id}">
            <span class="doctor-card-id">DOCTOR #${doc.id}</span>
            <h5>${escapeHTML(doc.name)}</h5>
            <span class="spec">${escapeHTML(doc.specialization)}</span>
            <div class="slots-meta">${freeCount} / ${slots.length} slots free on ${escapeHTML(date)}</div>
          </button>
        `;
      })
      .join("");
  }

  function renderSlotPicker() {
    const section = $("#slotPickerSection");
    const confirmBox = $("#bookingConfirmBox");
    const doctor = findDoctor(state.booking.doctorId);

    if (!doctor) {
      section.classList.add("hidden");
      return;
    }

    section.classList.remove("hidden");
    $("#selectedDoctorBadge").textContent = `${doctor.name} • ${doctor.specialization}`;

    const dateInput = $("#bookingDateInput");
    dateInput.min = getTodayISO();
    if (!state.booking.date || state.booking.date < getTodayISO()) {
      state.booking.date = getTodayISO();
    }
    dateInput.value = state.booking.date;

    const slots = getDoctorSlots(doctor.id);
    const grid = $("#timeSlotsGrid");

    if (!slots.length) {
      grid.innerHTML = `<div class="empty-state">No time slots configured for this doctor. Ask Admin to set time slots.</div>`;
      confirmBox.classList.add("hidden");
      return;
    }

    grid.innerHTML = slots
      .map((slot) => {
        const booked = isSlotBooked(doctor.id, state.booking.date, slot);
        const isSelected = !booked && state.booking.time === slot;
        return `
          <button
            type="button"
            class="slot-btn ${booked ? "booked" : ""} ${isSelected ? "selected" : ""}"
            ${booked ? "disabled" : ""}
            data-pick-slot="${escapeHTML(slot)}"
          >
            <span>${escapeHTML(slot)}</span>
            <small>${booked ? "Booked • Blocked" : isSelected ? "Selected" : "Available"}</small>
          </button>
        `;
      })
      .join("");

    if (state.booking.time && !isSlotBooked(doctor.id, state.booking.date, state.booking.time)) {
      const patient = findPatient(state.session.patientId);
      confirmBox.classList.remove("hidden");
      $("#confirmSummaryText").innerHTML = `
        Patient <strong>${escapeHTML(patient.name)}</strong> with
        <strong>${escapeHTML(doctor.name)}</strong> (${escapeHTML(doctor.specialization)}) on
        <strong>${escapeHTML(state.booking.date)}</strong> at <strong>${escapeHTML(state.booking.time)}</strong>.
      `;
    } else {
      state.booking.time = null;
      confirmBox.classList.add("hidden");
    }
  }

  function renderMyAppointments() {
    const list = $("#myAppointmentsList");
    const countBadge = $("#myAppointmentsCount");
    const patientId = state.session.patientId;

    const mine = state.db.appointments
      .filter((a) => Number(a.patient_id) === Number(patientId))
      .sort((a, b) => b.id - a.id);

    countBadge.textContent = `${mine.length} booking${mine.length === 1 ? "" : "s"}`;

    if (!mine.length) {
      list.innerHTML = `<div class="empty-state">No appointments yet. Choose a doctor and pick an available slot to book.</div>`;
      return;
    }

    list.innerHTML = mine
      .map((appt) => {
        const doc = findDoctor(appt.doctor_id);
        const docName = doc ? doc.name : `Doctor #${appt.doctor_id}`;
        const docSpec = doc ? doc.specialization : "Removed";
        const canModify = appt.status === "Confirmed";
        return `
          <div class="appt-card">
            <div class="appt-card-top">
              <div>
                <strong>${escapeHTML(docName)}</strong>
                <div class="appt-meta">
                  Appt #${appt.id} • ${escapeHTML(docSpec)}<br />
                  ${escapeHTML(appt.date)} at <strong>${escapeHTML(appt.time)}</strong>
                </div>
              </div>
              ${statusPill(appt.status)}
            </div>
            ${
              canModify
                ? `<div class="appt-actions">
                    <button type="button" class="btn btn-ghost btn-sm" data-reschedule-id="${appt.id}">Reschedule</button>
                    <button type="button" class="btn btn-danger btn-sm" data-cancel-appt-id="${appt.id}">Cancel</button>
                  </div>`
                : ""
            }
          </div>
        `;
      })
      .join("");
  }

  // ==================== DOCTOR MODULE ====================
  function renderDoctorLoginOptions() {
    const select = $("#loginDoctorSelect");
    const chips = $("#demoDoctorChips");
    const current = select.value;

    select.innerHTML = state.db.doctors
      .map((d) => `<option value="${d.id}">${escapeHTML(d.name)} (${escapeHTML(d.specialization)})</option>`)
      .join("");

    if (current && findDoctor(current)) {
      select.value = current;
    }

    chips.innerHTML = state.db.doctors
      .map(
        (d) =>
          `<button type="button" class="demo-chip" data-demo-doctor-id="${d.id}">${escapeHTML(
            d.name
          )} (DOC${d.id})</button>`
      )
      .join("");
  }

  function renderDoctorPortal() {
    renderDoctorLoginOptions();
    const authBox = $("#doctorAuthBox");
    const workspace = $("#doctorWorkspace");
    const doc = findDoctor(state.session.doctorId);

    if (!doc) {
      authBox.classList.remove("hidden");
      workspace.classList.add("hidden");
      return;
    }

    authBox.classList.add("hidden");
    workspace.classList.remove("hidden");

    $("#doctorAvatar").textContent = doc.name.replace(/^Dr\.\s*/i, "").charAt(0).toUpperCase();
    $("#doctorWelcomeName").textContent = doc.name;
    $("#doctorWelcomeMeta").textContent = `${doc.specialization} • Doctor ID #${doc.id}`;

    const today = getTodayISO();
    $("#doctorDateBadge").textContent = state.doctorFilter === "today" ? `Today: ${today}` : "All Upcoming & Today";

    const docAppts = state.db.appointments.filter((a) => Number(a.doctor_id) === Number(doc.id));
    const todayAppts = docAppts.filter((a) => a.date === today);

    $("#docStatToday").textContent = todayAppts.length;
    $("#docStatPending").textContent = todayAppts.filter((a) => a.status === "Confirmed").length;
    $("#docStatDone").textContent = todayAppts.filter((a) => a.status === "Completed").length;

    const visible = (state.doctorFilter === "today" ? todayAppts : docAppts.filter((a) => a.date >= today)).sort(
      (a, b) => (a.date === b.date ? timeToMinutes(a.time) - timeToMinutes(b.time) : a.date.localeCompare(b.date))
    );

    $("#doctorListTitle").textContent =
      state.doctorFilter === "today" ? "Today's Patient List" : "Upcoming Patient Schedule";

    const wrap = $("#doctorQueueTableWrap");
    if (!visible.length) {
      wrap.innerHTML = `<div class="empty-state">No appointments scheduled for this view.</div>`;
      return;
    }

    wrap.innerHTML = `
      <table class="data-table">
        <thead>
          <tr>
            <th>Appt ID</th>
            <th>Patient</th>
            <th>Phone</th>
            <th>Date</th>
            <th>Time</th>
            <th>Status</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          ${visible
            .map((a) => {
              const p = findPatient(a.patient_id);
              return `
                <tr>
                  <td>#${a.id}</td>
                  <td><strong>${escapeHTML(p ? p.name : `Patient #${a.patient_id}`)}</strong></td>
                  <td>${escapeHTML(p ? p.phone : "—")}</td>
                  <td>${escapeHTML(a.date)}</td>
                  <td><strong>${escapeHTML(a.time)}</strong></td>
                  <td>${statusPill(a.status)}</td>
                  <td>
                    ${
                      a.status === "Confirmed"
                        ? `<button type="button" class="btn btn-emerald btn-sm" data-mark-done-id="${a.id}">Mark Visit Done</button>`
                        : `<span class="hint-text">—</span>`
                    }
                  </td>
                </tr>
              `;
            })
            .join("")}
        </tbody>
      </table>
    `;
  }

  // ==================== ADMIN MODULE ====================
  function renderAdminPortal() {
    const authBox = $("#adminAuthBox");
    const workspace = $("#adminWorkspace");

    if (!state.session.adminLoggedIn) {
      authBox.classList.remove("hidden");
      workspace.classList.add("hidden");
      return;
    }

    authBox.classList.add("hidden");
    workspace.classList.remove("hidden");

    renderAdminDoctorsList();
    renderAdminSlotControls();
    renderAdminAllBookings();
  }

  function renderAdminDoctorsList() {
    const list = $("#adminDoctorsList");
    if (!state.db.doctors.length) {
      list.innerHTML = `<div class="empty-state">No doctors in database.</div>`;
      return;
    }

    list.innerHTML = state.db.doctors
      .map(
        (d) => `
        <div class="admin-list-item">
          <div>
            <strong>${escapeHTML(d.name)}</strong>
            <div class="hint-text" style="margin-top:2px;">ID #${d.id} • ${escapeHTML(d.specialization)}</div>
          </div>
          <button type="button" class="btn btn-danger btn-sm" data-remove-doctor-id="${d.id}">Remove</button>
        </div>
      `
      )
      .join("");
  }

  function renderAdminSlotControls() {
    const select = $("#slotDoctorSelect");
    const prev = select.value;

    select.innerHTML = state.db.doctors
      .map((d) => `<option value="${d.id}">${escapeHTML(d.name)} (${escapeHTML(d.specialization)})</option>`)
      .join("");

    if (prev && findDoctor(prev)) {
      select.value = prev;
    }

    const selectedDocId = Number(select.value);
    const wrap = $("#adminSlotsList");

    if (!selectedDocId) {
      wrap.innerHTML = `<div class="empty-state">Add a doctor first to configure slots.</div>`;
      return;
    }

    const slots = getDoctorSlots(selectedDocId);
    if (!slots.length) {
      wrap.innerHTML = `<div class="empty-state">No time slots set for this doctor yet.</div>`;
      return;
    }

    wrap.innerHTML = slots
      .map(
        (slot) => `
        <span class="slot-tag">
          ${escapeHTML(slot)}
          <button type="button" title="Remove slot" data-remove-slot="${escapeHTML(slot)}" data-slot-doc="${selectedDocId}">&times;</button>
        </span>
      `
      )
      .join("");
  }

  function renderAdminAllBookings() {
    const statusFilter = $("#adminBookingStatusFilter").value;
    const query = ($("#adminBookingSearch").value || "").trim().toLowerCase();
    const wrap = $("#adminBookingsTableWrap");

    const rows = state.db.appointments
      .filter((a) => {
        if (statusFilter !== "all" && a.status !== statusFilter) return false;
        if (!query) return true;
        const p = findPatient(a.patient_id);
        const d = findDoctor(a.doctor_id);
        const hay = `${a.id} ${p ? p.name : ""} ${p ? p.phone : ""} ${d ? d.name : ""} ${
          d ? d.specialization : ""
        } ${a.date} ${a.time}`.toLowerCase();
        return hay.includes(query);
      })
      .sort((a, b) => b.id - a.id);

    if (!rows.length) {
      wrap.innerHTML = `<div class="empty-state">No matching bookings found.</div>`;
      return;
    }

    wrap.innerHTML = `
      <table class="data-table">
        <thead>
          <tr>
            <th>ID</th>
            <th>Patient</th>
            <th>Doctor</th>
            <th>Date</th>
            <th>Time</th>
            <th>Status</th>
            <th>Quick Action</th>
          </tr>
        </thead>
        <tbody>
          ${rows
            .map((a) => {
              const p = findPatient(a.patient_id);
              const d = findDoctor(a.doctor_id);
              return `
                <tr>
                  <td>#${a.id}</td>
                  <td>${escapeHTML(p ? p.name : `#${a.patient_id}`)} <small class="hint-text">(${escapeHTML(
                    p ? p.phone : ""
                  )})</small></td>
                  <td>${escapeHTML(d ? d.name : `Doctor #${a.doctor_id}`)}</td>
                  <td>${escapeHTML(a.date)}</td>
                  <td>${escapeHTML(a.time)}</td>
                  <td>${statusPill(a.status)}</td>
                  <td>
                    ${
                      a.status === "Confirmed"
                        ? `<button type="button" class="btn btn-ghost btn-sm" data-admin-cancel-id="${a.id}">Cancel</button>`
                        : `<span class="hint-text">Locked</span>`
                    }
                  </td>
                </tr>
              `;
            })
            .join("")}
        </tbody>
      </table>
    `;
  }

  // ==================== METRICS & LIVE DB INSPECTOR ====================
  function updateMetricsAndDBView() {
    $("#metricDoctors").textContent = state.db.doctors.length;
    $("#metricPatients").textContent = state.db.patients.length;
    $("#metricBookings").textContent = state.db.appointments.length;

    $("#dbCountPatient").textContent = `${state.db.patients.length} rows`;
    $("#dbCountDoctor").textContent = `${state.db.doctors.length} rows`;
    $("#dbCountAppointment").textContent = `${state.db.appointments.length} rows`;

    renderLiveDBTable();
  }

  function renderLiveDBTable() {
    const container = $("#liveDbTableContainer");
    const table = state.dbViewTable;

    if (table === "patient") {
      container.innerHTML = `
        <table class="data-table">
          <thead><tr><th>id</th><th>name</th><th>phone</th></tr></thead>
          <tbody>
            ${state.db.patients
              .map(
                (p) =>
                  `<tr><td>${p.id}</td><td>${escapeHTML(p.name)}</td><td><code>${escapeHTML(p.phone)}</code></td></tr>`
              )
              .join("")}
          </tbody>
        </table>
      `;
    } else if (table === "doctor") {
      container.innerHTML = `
        <table class="data-table">
          <thead><tr><th>id</th><th>name</th><th>specialization</th></tr></thead>
          <tbody>
            ${state.db.doctors
              .map(
                (d) =>
                  `<tr><td>${d.id}</td><td>${escapeHTML(d.name)}</td><td>${escapeHTML(d.specialization)}</td></tr>`
              )
              .join("")}
          </tbody>
        </table>
      `;
    } else {
      container.innerHTML = `
        <table class="data-table">
          <thead>
            <tr><th>id</th><th>patient_id</th><th>doctor_id</th><th>date</th><th>time</th><th>status</th></tr>
          </thead>
          <tbody>
            ${state.db.appointments
              .slice()
              .sort((a, b) => b.id - a.id)
              .map(
                (a) => `
                  <tr>
                    <td>${a.id}</td>
                    <td>${a.patient_id}</td>
                    <td>${a.doctor_id}</td>
                    <td>${escapeHTML(a.date)}</td>
                    <td>${escapeHTML(a.time)}</td>
                    <td>${statusPill(a.status)}</td>
                  </tr>
                `
              )
              .join("")}
          </tbody>
        </table>
      `;
    }
  }

  // ==================== RESCHEDULE MODAL ====================
  function openRescheduleModal(apptId) {
    const appt = state.db.appointments.find((a) => Number(a.id) === Number(apptId));
    if (!appt) return;
    const doc = findDoctor(appt.doctor_id);

    state.rescheduleTargetId = appt.id;
    state.rescheduleSelectedTime = null;
    $("#rescheduleError").textContent = "";
    $("#rescheduleMeta").textContent = `Appointment #${appt.id} with ${
      doc ? doc.name : "Doctor"
    } (currently ${appt.date} at ${appt.time})`;

    const dateInput = $("#rescheduleDateInput");
    dateInput.min = getTodayISO();
    dateInput.value = appt.date >= getTodayISO() ? appt.date : getTodayISO();

    renderRescheduleSlots();
    $("#rescheduleModal").classList.remove("hidden");
  }

  function renderRescheduleSlots() {
    const appt = state.db.appointments.find((a) => Number(a.id) === Number(state.rescheduleTargetId));
    if (!appt) return;
    const date = $("#rescheduleDateInput").value || getTodayISO();
    const slots = getDoctorSlots(appt.doctor_id);
    const grid = $("#rescheduleSlotsGrid");

    grid.innerHTML = slots
      .map((slot) => {
        const booked = isSlotBooked(appt.doctor_id, date, slot, appt.id);
        const isCurrentSame = date === appt.date && slot === appt.time;
        const isSelected = !booked && !isCurrentSame && state.rescheduleSelectedTime === slot;
        return `
          <button
            type="button"
            class="slot-btn ${booked || isCurrentSame ? "booked" : ""} ${isSelected ? "selected" : ""}"
            ${booked || isCurrentSame ? "disabled" : ""}
            data-reschedule-slot="${escapeHTML(slot)}"
          >
            <span>${escapeHTML(slot)}</span>
            <small>${isCurrentSame ? "Current Slot" : booked ? "Booked" : isSelected ? "Selected" : "Available"}</small>
          </button>
        `;
      })
      .join("");
  }

  function closeRescheduleModal() {
    $("#rescheduleModal").classList.add("hidden");
    state.rescheduleTargetId = null;
    state.rescheduleSelectedTime = null;
  }

  // ==================== EVENT BINDINGS ====================
  function bindEvents() {
    // Hero & Nav launches
    $("#navPortalBtn").addEventListener("click", () => {
      $("#portals").scrollIntoView({ behavior: "smooth" });
    });

    $$("[data-launch-role]").forEach((btn) => {
      btn.addEventListener("click", () => {
        switchRoleTab(btn.dataset.launchRole);
        $("#portals").scrollIntoView({ behavior: "smooth" });
      });
    });

    // Role Tabs
    $$(".role-tab").forEach((tab) => {
      tab.addEventListener("click", () => switchRoleTab(tab.dataset.roleTab));
    });

    // Patient Auth Toggle
    $$("[data-patient-auth-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mode = btn.dataset.patientAuthMode;
        $$("[data-patient-auth-mode]").forEach((b) => b.classList.toggle("active", b === btn));
        $("#patientLoginForm").classList.toggle("hidden", mode !== "login");
        $("#patientRegisterForm").classList.toggle("hidden", mode !== "register");
        $("#patientLoginError").textContent = "";
        $("#patientRegError").textContent = "";
      });
    });

    // Demo patient chips
    $("#demoPatientChips").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-demo-patient-phone]");
      if (!btn) return;
      const phone = btn.dataset.demoPatientPhone;
      const patient = state.db.patients.find((p) => p.phone === phone);
      if (patient) {
        loginPatientById(patient.id);
        showToast(`Logged in as ${patient.name}`, "success");
      }
    });

    // Patient Login
    $("#patientLoginForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const phone = $("#loginPatientPhone").value.trim();
      const err = $("#patientLoginError");

      if (!/^\d{10}$/.test(phone)) {
        err.textContent = "Please enter a valid 10-digit phone number.";
        return;
      }

      const existing = state.db.patients.find((p) => p.phone === phone);
      if (!existing) {
        err.textContent = "No patient found with this phone number. Switch to 'New Registration'.";
        return;
      }

      loginPatientById(existing.id);
      showToast(`Welcome back, ${existing.name}!`, "success");
    });

    // Patient Register
    $("#patientRegisterForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const name = $("#regPatientName").value.trim();
      const phone = $("#regPatientPhone").value.trim();
      const err = $("#patientRegError");

      if (name.length < 2 || !/^[a-zA-Z.\s]+$/.test(name)) {
        err.textContent = "Please enter a valid full name (letters and spaces only, min 2 chars).";
        return;
      }
      if (!/^\d{10}$/.test(phone)) {
        err.textContent = "Please enter a valid 10-digit phone number.";
        return;
      }
      if (state.db.patients.some((p) => p.phone === phone)) {
        err.textContent = "Phone number is already registered. Please use Existing Patient login.";
        return;
      }

      const newPatient = {
        id: nextId(state.db.patients, 1),
        name,
        phone,
      };
      state.db.patients.push(newPatient);
      saveDB();
      $("#patientRegisterForm").reset();
      loginPatientById(newPatient.id);
      showToast(`Patient registered & saved to DB (ID #${newPatient.id})`, "success");
    });

    $("#patientLogoutBtn").addEventListener("click", () => {
      state.session.patientId = null;
      state.booking.doctorId = null;
      state.booking.time = null;
      state.booking.step = 1;
      renderPatientPortal();
      updateSessionBadge();
    });

    // Doctor search & filter
    $("#doctorSearchInput").addEventListener("input", renderDoctorCardsForPatient);
    $("#specFilterSelect").addEventListener("change", renderDoctorCardsForPatient);

    // Choose Doctor (Step 2 -> 3)
    $("#doctorCardsGrid").addEventListener("click", (e) => {
      const card = e.target.closest("[data-select-doctor]");
      if (!card) return;
      state.booking.doctorId = Number(card.dataset.selectDoctor);
      state.booking.time = null;
      state.booking.step = 3;
      renderDoctorCardsForPatient();
      renderSlotPicker();
      updateBookingStepper();
    });

    // Pick Date
    $("#bookingDateInput").addEventListener("change", (e) => {
      const val = e.target.value;
      if (val < getTodayISO()) {
        showToast("Cannot select a past date.", "error");
        e.target.value = getTodayISO();
        state.booking.date = getTodayISO();
      } else {
        state.booking.date = val;
      }
      state.booking.time = null;
      state.booking.step = 3;
      renderDoctorCardsForPatient();
      renderSlotPicker();
      updateBookingStepper();
    });

    // Pick Slot (Step 3 -> 4)
    $("#timeSlotsGrid").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-pick-slot]");
      if (!btn || btn.disabled) return;
      state.booking.time = btn.dataset.pickSlot;
      state.booking.step = 4;
      renderSlotPicker();
      updateBookingStepper();
    });

    $("#cancelSelectionBtn").addEventListener("click", () => {
      state.booking.time = null;
      state.booking.step = 3;
      renderSlotPicker();
      updateBookingStepper();
    });

    // Confirm Booking (Step 4 -> 5: Saved in DB)
    $("#confirmBookingBtn").addEventListener("click", () => {
      const patient = findPatient(state.session.patientId);
      const doctor = findDoctor(state.booking.doctorId);
      const { date, time } = state.booking;

      if (!patient || !doctor || !date || !time) {
        showToast("Please complete all booking steps.", "error");
        return;
      }
      if (date < getTodayISO()) {
        showToast("Selected date cannot be in the past.", "error");
        return;
      }
      if (isSlotBooked(doctor.id, date, time)) {
        showToast("Double booking blocked! That slot was just taken.", "error");
        renderSlotPicker();
        return;
      }

      const newAppt = {
        id: nextId(state.db.appointments, 101),
        patient_id: patient.id,
        doctor_id: doctor.id,
        date,
        time,
        status: "Confirmed",
      };
      state.db.appointments.push(newAppt);
      state.booking.time = null;
      state.booking.step = 5;
      saveDB();

      renderDoctorCardsForPatient();
      renderSlotPicker();
      renderMyAppointments();
      updateBookingStepper();
      if (state.session.doctorId) renderDoctorPortal();
      if (state.session.adminLoggedIn) renderAdminAllBookings();

      showToast(`Appointment #${newAppt.id} saved in DB! Slot locked against double booking.`, "success");
    });

    // Cancel / Reschedule in Patient's Appointments
    $("#myAppointmentsList").addEventListener("click", (e) => {
      const cancelBtn = e.target.closest("[data-cancel-appt-id]");
      if (cancelBtn) {
        const id = Number(cancelBtn.dataset.cancelApptId);
        const appt = state.db.appointments.find((a) => a.id === id);
        if (appt && appt.status === "Confirmed") {
          appt.status = "Cancelled";
          saveDB();
          renderDoctorCardsForPatient();
          renderSlotPicker();
          renderMyAppointments();
          if (state.session.doctorId) renderDoctorPortal();
          if (state.session.adminLoggedIn) renderAdminAllBookings();
          showToast(`Appointment #${id} cancelled. Time slot is now open again.`, "info");
        }
        return;
      }

      const reschedBtn = e.target.closest("[data-reschedule-id]");
      if (reschedBtn) {
        openRescheduleModal(Number(reschedBtn.dataset.rescheduleId));
      }
    });

    // Reschedule Modal Events
    $("#rescheduleDateInput").addEventListener("change", (e) => {
      if (e.target.value < getTodayISO()) {
        e.target.value = getTodayISO();
        $("#rescheduleError").textContent = "Date cannot be in the past.";
      } else {
        $("#rescheduleError").textContent = "";
      }
      state.rescheduleSelectedTime = null;
      renderRescheduleSlots();
    });

    $("#rescheduleSlotsGrid").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-reschedule-slot]");
      if (!btn || btn.disabled) return;
      state.rescheduleSelectedTime = btn.dataset.rescheduleSlot;
      $("#rescheduleError").textContent = "";
      renderRescheduleSlots();
    });

    $("#confirmRescheduleBtn").addEventListener("click", () => {
      const appt = state.db.appointments.find((a) => Number(a.id) === Number(state.rescheduleTargetId));
      const newDate = $("#rescheduleDateInput").value;
      const newTime = state.rescheduleSelectedTime;

      if (!appt) return;
      if (!newDate || newDate < getTodayISO()) {
        $("#rescheduleError").textContent = "Please choose today or a future date.";
        return;
      }
      if (!newTime) {
        $("#rescheduleError").textContent = "Please pick an available time slot.";
        return;
      }
      if (isSlotBooked(appt.doctor_id, newDate, newTime, appt.id)) {
        $("#rescheduleError").textContent = "Selected slot is already booked. Choose another.";
        renderRescheduleSlots();
        return;
      }

      appt.date = newDate;
      appt.time = newTime;
      saveDB();
      closeRescheduleModal();
      renderDoctorCardsForPatient();
      renderSlotPicker();
      renderMyAppointments();
      if (state.session.doctorId) renderDoctorPortal();
      if (state.session.adminLoggedIn) renderAdminAllBookings();
      showToast(`Appointment #${appt.id} rescheduled to ${newDate} at ${newTime}.`, "success");
    });

    $$("[data-close-modal='true']").forEach((el) => {
      el.addEventListener("click", closeRescheduleModal);
    });

    // Doctor Auth & Queue
    $("#demoDoctorChips").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-demo-doctor-id]");
      if (!btn) return;
      state.session.doctorId = Number(btn.dataset.demoDoctorId);
      $("#doctorLoginError").textContent = "";
      renderDoctorPortal();
      updateSessionBadge();
      showToast(`Logged in as ${findDoctor(state.session.doctorId).name}`, "success");
    });

    $("#doctorLoginForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const docId = Number($("#loginDoctorSelect").value);
      const pin = $("#loginDoctorPin").value.trim().toUpperCase();
      const err = $("#doctorLoginError");

      if (!docId) {
        err.textContent = "Please select a doctor.";
        return;
      }
      if (pin !== `DOC${docId}` && pin !== String(docId)) {
        err.textContent = `Invalid access code. Use DOC${docId} or ${docId} for this doctor.`;
        return;
      }

      state.session.doctorId = docId;
      err.textContent = "";
      $("#loginDoctorPin").value = "";
      renderDoctorPortal();
      updateSessionBadge();
      showToast(`Doctor desk opened for ${findDoctor(docId).name}`, "success");
    });

    $("#doctorLogoutBtn").addEventListener("click", () => {
      state.session.doctorId = null;
      renderDoctorPortal();
      updateSessionBadge();
    });

    $$("[data-doc-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.doctorFilter = btn.dataset.docFilter;
        $$("[data-doc-filter]").forEach((b) => b.classList.toggle("active", b === btn));
        renderDoctorPortal();
      });
    });

    $("#doctorQueueTableWrap").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-mark-done-id]");
      if (!btn) return;
      const id = Number(btn.dataset.markDoneId);
      const appt = state.db.appointments.find((a) => a.id === id);
      if (appt && appt.status === "Confirmed") {
        appt.status = "Completed";
        saveDB();
        renderDoctorPortal();
        if (state.session.patientId) renderMyAppointments();
        if (state.session.adminLoggedIn) renderAdminAllBookings();
        showToast(`Visit #${id} marked as Completed.`, "success");
      }
    });

    // Admin Auth & Actions
    $("#adminLoginForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const user = $("#adminUsername").value.trim();
      const pass = $("#adminPassword").value.trim();
      const err = $("#adminLoginError");

      if (user !== "admin" || pass !== "admin123") {
        err.textContent = "Invalid credentials. Use admin / admin123.";
        return;
      }

      err.textContent = "";
      state.session.adminLoggedIn = true;
      renderAdminPortal();
      updateSessionBadge();
      showToast("Logged in as Hospital Administrator.", "success");
    });

    $("#adminLogoutBtn").addEventListener("click", () => {
      state.session.adminLoggedIn = false;
      renderAdminPortal();
      updateSessionBadge();
    });

    $("#resetDemoDataBtn").addEventListener("click", () => {
      state.db = createSeedDB();
      state.booking.doctorId = null;
      state.booking.time = null;
      saveDB();
      renderPatientPortal();
      renderDoctorPortal();
      renderAdminPortal();
      showToast("Database reset to initial synopsis demo records.", "info");
    });

    // Admin Add Doctor
    $("#addDoctorForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const nameRaw = $("#newDoctorName").value.trim();
      const specRaw = $("#newDoctorSpec").value.trim();
      const err = $("#addDoctorError");

      if (nameRaw.length < 3) {
        err.textContent = "Enter doctor's full name (min 3 characters).";
        return;
      }
      if (specRaw.length < 3) {
        err.textContent = "Enter specialization (e.g. Neurology).";
        return;
      }

      const name = /^dr\./i.test(nameRaw) ? nameRaw : `Dr. ${nameRaw}`;
      if (
        state.db.doctors.some(
          (d) =>
            d.name.toLowerCase() === name.toLowerCase() &&
            d.specialization.toLowerCase() === specRaw.toLowerCase()
        )
      ) {
        err.textContent = "This doctor & specialization already exists.";
        return;
      }

      err.textContent = "";
      const newDoc = {
        id: nextId(state.db.doctors, 1),
        name,
        specialization: specRaw,
      };
      state.db.doctors.push(newDoc);
      state.db.doctorSlots[newDoc.id] = ["09:30 AM", "10:30 AM", "02:00 PM", "04:00 PM"];
      saveDB();

      $("#addDoctorForm").reset();
      renderAdminPortal();
      renderDoctorLoginOptions();
      if (state.session.patientId) renderPatientPortal();
      showToast(`${newDoc.name} (${newDoc.specialization}) added to DB.`, "success");
    });

    // Admin Remove Doctor
    $("#adminDoctorsList").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-remove-doctor-id]");
      if (!btn) return;
      const docId = Number(btn.dataset.removeDoctorId);
      const doc = findDoctor(docId);
      if (!doc) return;

      state.db.doctors = state.db.doctors.filter((d) => Number(d.id) !== docId);
      delete state.db.doctorSlots[docId];
      // Cancel any future/confirmed bookings for removed doctor
      state.db.appointments.forEach((a) => {
        if (Number(a.doctor_id) === docId && a.status === "Confirmed") {
          a.status = "Cancelled";
        }
      });

      if (Number(state.booking.doctorId) === docId) {
        state.booking.doctorId = null;
        state.booking.time = null;
      }
      if (Number(state.session.doctorId) === docId) {
        state.session.doctorId = null;
      }

      saveDB();
      renderAdminPortal();
      renderDoctorPortal();
      if (state.session.patientId) renderPatientPortal();
      showToast(`Removed ${doc.name}. Active bookings were marked Cancelled.`, "info");
    });

    // Admin Slot Controls
    $("#slotDoctorSelect").addEventListener("change", renderAdminSlotControls);

    $("#addSlotForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const docId = Number($("#slotDoctorSelect").value);
      const timeRaw = $("#newSlotTime").value.trim().toUpperCase();
      const err = $("#addSlotError");

      if (!docId) {
        err.textContent = "Please select a doctor.";
        return;
      }
      const match = /^(0?[1-9]|1[0-2]):([0-5]\d)\s?(AM|PM)$/.exec(timeRaw);
      if (!match) {
        err.textContent = "Enter time as HH:MM AM/PM (e.g. 05:30 PM).";
        return;
      }

      const normalized = `${match[1].padStart(2, "0")}:${match[2]} ${match[3]}`;
      const slots = getDoctorSlots(docId);
      if (slots.includes(normalized)) {
        err.textContent = "This time slot already exists for the selected doctor.";
        return;
      }

      err.textContent = "";
      state.db.doctorSlots[docId] = [...slots, normalized].sort(
        (a, b) => timeToMinutes(a) - timeToMinutes(b)
      );
      saveDB();
      $("#newSlotTime").value = "";
      renderAdminSlotControls();
      if (state.session.patientId) {
        renderDoctorCardsForPatient();
        renderSlotPicker();
      }
      showToast(`Added slot ${normalized} for ${findDoctor(docId).name}.`, "success");
    });

    $("#adminSlotsList").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-remove-slot]");
      if (!btn) return;
      const docId = Number(btn.dataset.slotDoc);
      const slot = btn.dataset.removeSlot;
      state.db.doctorSlots[docId] = getDoctorSlots(docId).filter((s) => s !== slot);
      saveDB();
      renderAdminSlotControls();
      if (state.session.patientId) {
        renderDoctorCardsForPatient();
        renderSlotPicker();
      }
      showToast(`Removed slot ${slot}.`, "info");
    });

    // Admin Bookings Filters & Cancel
    $("#adminBookingStatusFilter").addEventListener("change", renderAdminAllBookings);
    $("#adminBookingSearch").addEventListener("input", renderAdminAllBookings);

    $("#adminBookingsTableWrap").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-admin-cancel-id]");
      if (!btn) return;
      const id = Number(btn.dataset.adminCancelId);
      const appt = state.db.appointments.find((a) => a.id === id);
      if (appt && appt.status === "Confirmed") {
        appt.status = "Cancelled";
        saveDB();
        renderAdminAllBookings();
        if (state.session.patientId) renderPatientPortal();
        if (state.session.doctorId) renderDoctorPortal();
        showToast(`Admin cancelled Appointment #${id}.`, "info");
      }
    });

    // Live DB Inspector Table Switch
    $$("[data-db-view]").forEach((card) => {
      card.addEventListener("click", () => {
        state.dbViewTable = card.dataset.dbView;
        $$("[data-db-view]").forEach((c) => c.classList.toggle("active", c === card));
        renderLiveDBTable();
      });
    });

    // Footer Team Members & Guide Persistence
    const teamInput = $("#teamMembersInput");
    const guideInput = $("#guideNameInput");
    try {
      const savedMeta = JSON.parse(localStorage.getItem(META_KEY) || "{}");
      if (savedMeta.team) teamInput.value = savedMeta.team;
      if (savedMeta.guide) guideInput.value = savedMeta.guide;
    } catch {
      // ignore malformed meta
    }

    function saveFooterMeta() {
      localStorage.setItem(
        META_KEY,
        JSON.stringify({ team: teamInput.value, guide: guideInput.value })
      );
    }
    teamInput.addEventListener("input", saveFooterMeta);
    guideInput.addEventListener("input", saveFooterMeta);
  }

  // ==================== INIT ====================
  function init() {
    bindEvents();
    renderPatientPortal();
    renderDoctorPortal();
    renderAdminPortal();
    updateMetricsAndDBView();
    updateSessionBadge();
  }

  init();
})();
