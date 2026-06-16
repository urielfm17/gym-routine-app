const API_BASE = 'https://cdn.jsdelivr.net/gh/JahelCuadrado/ExerciseGymGifsDB@v1.1.0';
const API_LANG = 'es';
const LS_KEY = 'workoutflow_data';

const DAYS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const MUSCLE_LABELS = {
  abductors: 'Abductores', abs: 'Abdominales', adductors: 'Aductores',
  biceps: 'Bíceps', calves: 'Pantorrillas', cardio: 'Cardio',
  delts: 'Hombros', forearms: 'Antebrazos', glutes: 'Glúteos',
  hamstrings: 'Isquiotibiales', lats: 'Dorsales', 'levator-scapulae': 'Elevador Escápula',
  pectorals: 'Pectorales', quads: 'Cuádriceps', 'serratus-anterior': 'Serrato',
  spine: 'Espalda Baja', traps: 'Trapecios', triceps: 'Tríceps', 'upper-back': 'Espalda Alta',
};

// State
let state = {
  routines: [],
  weekPlan: {},
  workoutLog: [],
  muscles: [],
  exercises: {},
  homeExercises: {},
};

let editingRoutineId = null;
let selectedMuscle = null;
let workoutTimer = null;
let timerSeconds = 60;
let isTimerRunning = false;

// DOM refs
const $ = (id) => document.getElementById(id);
const $$ = (sel) => document.querySelectorAll(sel);
const viewWeek = $('view-week');
const viewRoutines = $('view-routines');
const viewExercises = $('view-exercises');

// ============ DATA ============

function loadState() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      state.routines = parsed.routines || [];
      state.weekPlan = parsed.weekPlan || {};
      state.workoutLog = parsed.workoutLog || [];
    }
  } catch {}
}

function saveState() {
  localStorage.setItem(LS_KEY, JSON.stringify({
    routines: state.routines,
    weekPlan: state.weekPlan,
    workoutLog: state.workoutLog,
  }));
}

function genId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

// ============ API ============

async function fetchMuscles() {
  const res = await fetch(`${API_BASE}/api/${API_LANG}/muscles.json`);
  state.muscles = await res.json();
}

async function fetchExercises(muscle) {
  if (state.exercises[muscle]) return state.exercises[muscle];
  const res = await fetch(`${API_BASE}/api/${API_LANG}/muscles/${muscle}.json`);
  const data = await res.json();
  state.exercises[muscle] = data.exercises || [];
  return state.exercises[muscle];
}

async function fetchEquipmentExercises(equipment) {
  if (state.homeExercises[equipment]) return state.homeExercises[equipment];
  const res = await fetch(`${API_BASE}/api/${API_LANG}/equipment/${equipment}.json`);
  const data = await res.json();
  state.homeExercises[equipment] = data.exercises || [];
  return state.homeExercises[equipment];
}

function getGifUrl(file) {
  return `${API_BASE}/${file}`;
}

// ============ NAVIGATION ============

function switchView(viewId) {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  $(viewId).classList.add('active');
  document.querySelector(`[data-view="${viewId.replace('view-', '')}"]`).classList.add('active');
  document.querySelector('.nav').classList.remove('open');
}

// ============ WEEK VIEW ============

function renderWeek() {
  const today = new Date().getDay();
  const todayIdx = today === 0 ? 6 : today - 1;

  const weekGrid = $('weekGrid');
  weekGrid.innerHTML = '';

  DAYS.forEach((day, i) => {
    const card = document.createElement('div');
    card.className = 'week-day';
    if (i === todayIdx) card.classList.add('today');

    const routineId = state.weekPlan[day];
    const routine = routineId ? state.routines.find(r => r.id === routineId) : null;

    if (routine) {
      card.classList.add('has-workout');
    }

    card.innerHTML = `
      <div class="week-day-name">${day}</div>
      ${routine ? `<div class="week-day-routine">${routine.name}</div>` : `<div class="week-day-empty">Descanso</div>`}
      ${routine ? `<div class="week-day-exercises">${routine.exercises.length} ejercicios</div>` : ''}
    `;

    card.addEventListener('click', () => openDayModal(day));
    weekGrid.appendChild(card);
  });
}

// ============ ROUTINES ============

function renderRoutines() {
  const list = $('routinesList');
  list.innerHTML = '';

  if (state.routines.length === 0) {
    list.innerHTML = `
      <div class="empty-state" style="grid-column:1/-1;">
        <div class="empty-icon">&#128221;</div>
        <h3 class="empty-title">No tienes rutinas</h3>
        <p class="empty-desc">Crea tu primera rutina para empezar a entrenar</p>
      </div>
    `;
    return;
  }

  state.routines.forEach(routine => {
    const card = document.createElement('div');
    card.className = 'routine-card';

    card.innerHTML = `
      <div class="routine-card-header">
        <h3 class="routine-card-title">${routine.name}</h3>
        <span class="routine-card-count">${routine.exercises.length} ejercicios</span>
      </div>
      <div class="routine-card-exercises">
        ${routine.exercises.slice(0, 5).map(ex => `
          <div class="routine-card-ex">
            ${ex.name}
            <span>${ex.sets}×${ex.reps}${ex.weight ? ` · ${ex.weight}kg` : ''}</span>
          </div>
        `).join('')}
        ${routine.exercises.length > 5 ? `<div class="routine-card-ex" style="color:rgba(255,255,255,0.3);">+${routine.exercises.length - 5} más</div>` : ''}
      </div>
      <div class="routine-card-actions">
        <button class="btn btn-sm btn-secondary routine-edit" data-id="${routine.id}">Editar</button>
        <button class="btn btn-sm btn-secondary routine-start" data-id="${routine.id}">&#9654; Entrenar</button>
        <button class="btn btn-sm btn-danger routine-delete" data-id="${routine.id}" style="margin-left:auto;">Eliminar</button>
      </div>
    `;

    card.querySelector('.routine-edit').addEventListener('click', () => openRoutineModal(routine.id));
    card.querySelector('.routine-start').addEventListener('click', () => startWorkout(routine.id));
    card.querySelector('.routine-delete').addEventListener('click', () => deleteRoutine(routine.id));
    list.appendChild(card);
  });
}

function deleteRoutine(id) {
  if (!confirm('¿Eliminar esta rutina?')) return;
  state.routines = state.routines.filter(r => r.id !== id);
  Object.keys(state.weekPlan).forEach(day => {
    if (state.weekPlan[day] === id) delete state.weekPlan[day];
  });
  saveState();
  renderAll();
}

// ============ ROUTINE MODAL ============

function openRoutineModal(id) {
  editingRoutineId = id || null;
  const modal = $('routineModal');
  const title = $('routineModalTitle');
  const nameInput = $('routineName');
  const list = $('routineExerciseList');

  if (id) {
    const routine = state.routines.find(r => r.id === id);
    title.textContent = 'Editar Rutina';
    nameInput.value = routine.name;
    renderRoutineExerciseList(routine.exercises);
  } else {
    title.textContent = 'Nueva Rutina';
    nameInput.value = '';
    renderRoutineExerciseList([]);
  }

  modal.classList.add('active');
  nameInput.focus();
}

function renderRoutineExerciseList(exercises) {
  const list = $('routineExerciseList');
  if (exercises.length === 0) {
    list.innerHTML = `<div style="text-align:center;padding:20px;color:rgba(255,255,255,0.3);font-size:13px;">Sin ejercicios aún. Haz clic en "+ Agregar"</div>`;
    return;
  }

  list.innerHTML = exercises.map((ex, i) => `
    <div class="routine-ex-item" data-idx="${i}" data-gif="${ex.gifUrl || ''}">
      <div class="routine-ex-item-header">
        <span class="routine-ex-name">${ex.name}</span>
        <button class="btn-icon remove-ex" data-idx="${i}">&#10005;</button>
      </div>
      <div class="routine-ex-config">
        <label>Series:</label>
        <input type="number" class="ex-sets" value="${ex.sets}" min="1" max="20" data-idx="${i}">
        <label>Reps:</label>
        <input type="number" class="ex-reps" value="${ex.reps}" min="1" max="999" data-idx="${i}">
        <label>Peso (kg):</label>
        <input type="number" class="ex-weight" value="${ex.weight || ''}" min="0" step="0.5" data-idx="${i}" placeholder="0">
      </div>
    </div>
  `).join('');

  list.querySelectorAll('.remove-ex').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = parseInt(btn.dataset.idx);
      const exercises = getCurrentExercises();
      exercises.splice(idx, 1);
      renderRoutineExerciseList(exercises);
    });
  });

  list.querySelectorAll('.ex-sets, .ex-reps, .ex-weight').forEach(input => {
    input.addEventListener('change', () => {
      const exercises = getCurrentExercises();
      const idx = parseInt(input.dataset.idx);
      exercises[idx].sets = parseInt(document.querySelectorAll('.ex-sets')[idx]?.value) || 3;
      exercises[idx].reps = parseInt(document.querySelectorAll('.ex-reps')[idx]?.value) || 10;
      exercises[idx].weight = parseFloat(document.querySelectorAll('.ex-weight')[idx]?.value) || 0;
    });
  });
}

function getCurrentExercises() {
  const items = $('routineExerciseList').querySelectorAll('.routine-ex-item');
  const exercises = [];
  items.forEach((item, idx) => {
    const name = item.querySelector('.routine-ex-name')?.textContent || '';
    const sets = parseInt(item.querySelector('.ex-sets')?.value) || 3;
    const reps = parseInt(item.querySelector('.ex-reps')?.value) || 10;
    const weight = parseFloat(item.querySelector('.ex-weight')?.value) || 0;
    const gifUrl = item.dataset.gif || '';
    exercises.push({ name, sets, reps, weight, gifUrl });
  });
  return exercises;
}

function saveRoutine() {
  const name = $('routineName').value.trim();
  if (!name) {
    alert('Ingresa un nombre para la rutina');
    return;
  }

  const exercises = getCurrentExercises();
  if (exercises.length === 0) {
    alert('Agrega al menos un ejercicio');
    return;
  }

  if (editingRoutineId) {
    const idx = state.routines.findIndex(r => r.id === editingRoutineId);
    if (idx !== -1) {
      state.routines[idx].name = name;
      state.routines[idx].exercises = exercises;
    }
  } else {
    state.routines.push({ id: genId(), name, exercises });
  }

  saveState();
  $('routineModal').classList.remove('active');
  renderAll();
}

// ============ EXERCISE PICKER ============

let pickerCallback = null;
let pickerMuscle = null;
let pickerAllExercises = [];

async function openPicker(callback) {
  pickerCallback = callback;
  const modal = $('pickerModal');
  const musclesContainer = $('pickerMuscles');
  const grid = $('pickerGrid');
  const searchInput = $('pickerSearch');

  modal.classList.add('active');
  searchInput.value = '';
  pickerMuscle = null;
  pickerAllExercises = [];

  if (state.muscles.length === 0) await fetchMuscles();

  musclesContainer.innerHTML = `
    <button class="muscle-tab active" data-muscle="">Todos</button>
    ${state.muscles.map(m => `
      <button class="muscle-tab" data-muscle="${m.muscle}">${MUSCLE_LABELS[m.muscle] || m.muscle}</button>
    `).join('')}
  `;

  grid.innerHTML = '<div style="text-align:center;padding:20px;color:rgba(255,255,255,0.3);">Cargando...</div>';

  // Load all exercises
  const allExercises = [];
  for (const m of state.muscles) {
    const exs = await fetchExercises(m.muscle);
    allExercises.push(...exs);
  }
  pickerAllExercises = allExercises;
  renderPickerGrid(allExercises);

  musclesContainer.querySelectorAll('.muscle-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      musclesContainer.querySelectorAll('.muscle-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      const muscle = tab.dataset.muscle;
      pickerMuscle = muscle;
      filterPicker();
    });
  });

  searchInput.addEventListener('input', () => filterPicker());
}

function filterPicker() {
  const query = $('pickerSearch').value.toLowerCase().trim();
  let filtered = pickerAllExercises;

  if (pickerMuscle) {
    filtered = filtered.filter(ex => ex.muscle === pickerMuscle);
  }

  if (query) {
    filtered = filtered.filter(ex => ex.name.toLowerCase().includes(query));
  }

  renderPickerGrid(filtered);
}

function renderPickerGrid(exercises) {
  const grid = $('pickerGrid');

  if (exercises.length === 0) {
    grid.innerHTML = '<div style="text-align:center;padding:20px;color:rgba(255,255,255,0.3);">Sin resultados</div>';
    return;
  }

  grid.innerHTML = exercises.slice(0, 50).map(ex => `
    <div class="picker-item" data-id="${ex.id}">
      <img src="${getGifUrl(ex.file)}" alt="${ex.name}" loading="lazy">
      <span>${ex.name}</span>
    </div>
  `).join('');

  grid.querySelectorAll('.picker-item').forEach(item => {
    item.addEventListener('click', () => {
      const id = item.dataset.id;
      const ex = exercises.find(e => e.id === id);
      if (ex && pickerCallback) {
        pickerCallback({
          name: ex.name,
          gifUrl: getGifUrl(ex.file),
          sets: 3,
          reps: 10,
          weight: 0,
        });
        $('pickerModal').classList.remove('active');
      }
    });
  });
}

// ============ DAY MODAL ============

let selectedDay = null;

function openDayModal(day) {
  selectedDay = day;
  $('dayModalTitle').textContent = day.charAt(0).toUpperCase() + day.slice(1);
  $('dayModal').classList.add('active');

  const list = $('dayRoutinesList');
  if (state.routines.length === 0) {
    list.innerHTML = '<div style="text-align:center;padding:20px;color:rgba(255,255,255,0.3);font-size:13px;">Crea una rutina primero</div>';
    return;
  }

  const currentId = state.weekPlan[day];

  list.innerHTML = state.routines.map(r => `
    <div class="day-routine-option ${r.id === currentId ? 'selected' : ''}" data-id="${r.id}">
      <div>
        <div class="day-routine-option-name">${r.name}</div>
        <div class="day-routine-option-count">${r.exercises.length} ejercicios</div>
      </div>
      ${r.id === currentId ? '<span style="color:#e50914;font-size:12px;">&#10003; Asignada</span>' : ''}
    </div>
  `).join('');

  list.querySelectorAll('.day-routine-option').forEach(opt => {
    opt.addEventListener('click', () => {
      const id = opt.dataset.id;
      state.weekPlan[selectedDay] = id;
      saveState();
      $('dayModal').classList.remove('active');
      renderAll();
    });
  });
}

$('clearDayBtn').addEventListener('click', () => {
  delete state.weekPlan[selectedDay];
  saveState();
  $('dayModal').classList.remove('active');
  renderAll();
});

// ============ WORKOUT MODE ============

let currentWorkoutRoutine = null;
let currentWorkoutExercises = [];

function startWorkout(routineId) {
  const routine = state.routines.find(r => r.id === routineId);
  if (!routine) return;

  currentWorkoutRoutine = routine;
  currentWorkoutExercises = routine.exercises.map(ex => ({
    ...ex,
    setsData: Array.from({ length: ex.sets }, (_, i) => ({ done: false, num: i + 1 })),
  }));

  const today = DAYS[new Date().getDay() === 0 ? 6 : new Date().getDay() - 1];
  $('workoutDayName').textContent = today.charAt(0).toUpperCase() + today.slice(1);
  $('workoutRoutineName').textContent = routine.name;
  renderWorkoutExercises();
  $('workoutOverlay').classList.add('active');
  resetTimer();
}

function renderWorkoutExercises() {
  const container = $('workoutExercises');
  container.innerHTML = currentWorkoutExercises.map((ex, ei) => `
    <div class="workout-ex-card">
      <div class="workout-ex-header">
        <span class="workout-ex-name">${ex.name}</span>
        ${ex.gifUrl ? `<img class="workout-ex-gif" src="${ex.gifUrl}" alt="${ex.name}" title="Ver demostración">` : ''}
      </div>
      <div class="workout-ex-sets">
        ${ex.setsData.map((set, si) => `
          <div class="workout-set ${set.done ? 'done' : ''}">
            <span class="workout-set-num">#${set.num}</span>
            <span class="workout-set-info">${ex.reps} reps ${ex.weight ? `· ${ex.weight}kg` : ''}</span>
            <button class="workout-set-check" data-ei="${ei}" data-si="${si}">${set.done ? '&#10003;' : ''}</button>
          </div>
        `).join('')}
      </div>
    </div>
  `).join('');

  container.querySelectorAll('.workout-set-check').forEach(btn => {
    btn.addEventListener('click', () => {
      const ei = parseInt(btn.dataset.ei);
      const si = parseInt(btn.dataset.si);
      currentWorkoutExercises[ei].setsData[si].done = !currentWorkoutExercises[ei].setsData[si].done;
      renderWorkoutExercises();
    });
  });

  container.querySelectorAll('.workout-ex-gif').forEach(img => {
    img.addEventListener('click', () => {
      window.open(img.src, '_blank');
    });
  });
}

function finishWorkout() {
  const allDone = currentWorkoutExercises.every(ex =>
    ex.setsData.every(set => set.done)
  );

  if (!allDone && !confirm('No has completado todas las series. ¿Finalizar de todas formas?')) return;

  const log = {
    date: new Date().toISOString(),
    routineId: currentWorkoutRoutine.id,
    routineName: currentWorkoutRoutine.name,
    exercises: currentWorkoutExercises.map(ex => ({
      name: ex.name,
      sets: ex.sets,
      reps: ex.reps,
      weight: ex.weight,
      completedSets: ex.setsData.filter(s => s.done).length,
    })),
  };

  state.workoutLog.push(log);
  saveState();
  $('workoutOverlay').classList.remove('active');

  if (isTimerRunning) stopTimer();

  renderAll();
}

// ============ TIMER ============

function resetTimer() {
  if (isTimerRunning) stopTimer();
  timerSeconds = 60;
  updateTimerDisplay();
}

function startTimer() {
  if (isTimerRunning) return;
  isTimerRunning = true;
  $('timerStartBtn').textContent = '⏸ Pausar';
  workoutTimer = setInterval(() => {
    timerSeconds--;
    updateTimerDisplay();
    if (timerSeconds <= 0) {
      stopTimer();
      timerSeconds = 0;
      updateTimerDisplay();
    }
  }, 1000);
}

function stopTimer() {
  isTimerRunning = false;
  clearInterval(workoutTimer);
  $('timerStartBtn').textContent = '► Iniciar';
}

function toggleTimer() {
  if (isTimerRunning) {
    stopTimer();
  } else {
    if (timerSeconds <= 0) timerSeconds = 60;
    startTimer();
  }
}

function updateTimerDisplay() {
  const mins = Math.floor(timerSeconds / 60);
  const secs = timerSeconds % 60;
  $('timerDisplay').textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

// ============ EXERCISE LIBRARY ============

function renderMuscleTabs() {
  const tabs = $('muscleTabs');
  tabs.innerHTML = `
    <button class="muscle-tab active" data-muscle="">Todos</button>
    ${state.muscles.map(m => `
      <button class="muscle-tab" data-muscle="${m.muscle}">${MUSCLE_LABELS[m.muscle] || m.muscle}</button>
    `).join('')}
  `;

  tabs.querySelectorAll('.muscle-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      tabs.querySelectorAll('.muscle-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      selectedMuscle = tab.dataset.muscle;
      renderExerciseGrid();
    });
  });
}

async function renderExerciseGrid() {
  const grid = $('exercisesGrid');
  grid.innerHTML = '<div style="text-align:center;padding:40px;color:rgba(255,255,255,0.3);grid-column:1/-1;">Cargando ejercicios...</div>';

  let exercises = [];
  if (selectedMuscle) {
    exercises = await fetchExercises(selectedMuscle);
  } else {
    for (const m of state.muscles) {
      const exs = await fetchExercises(m.muscle);
      exercises.push(...exs);
    }
  }

  const searchQuery = $('exerciseSearch').value.toLowerCase().trim();
  if (searchQuery) {
    exercises = exercises.filter(ex => ex.name.toLowerCase().includes(searchQuery));
  }

  if (exercises.length === 0) {
    grid.innerHTML = '<div style="text-align:center;padding:40px;color:rgba(255,255,255,0.3);grid-column:1/-1;">Sin ejercicios</div>';
    return;
  }

  grid.innerHTML = exercises.map(ex => `
    <div class="exercise-card" data-id="${ex.id}">
      <img class="exercise-card-gif" src="${getGifUrl(ex.file)}" alt="${ex.name}" loading="lazy">
      <div class="exercise-card-info">
        <div class="exercise-card-name">${ex.name}</div>
        <div class="exercise-card-meta">${MUSCLE_LABELS[ex.muscle] || ex.muscle} · ${ex.equipment}</div>
      </div>
    </div>
  `).join('');

  grid.querySelectorAll('.exercise-card').forEach(card => {
    card.addEventListener('click', () => {
      const id = card.dataset.id;
      const ex = exercises.find(e => e.id === id);
      if (ex) openDetailModal(ex);
    });
  });
}

// ============ DETAIL MODAL ============

function openDetailModal(ex) {
  $('detailTitle').textContent = ex.name;
  $('detailGif').src = getGifUrl(ex.file);
  $('detailGif').alt = ex.name;

  const tags = $('detailTags');
  tags.innerHTML = `
    <span class="detail-tag">${MUSCLE_LABELS[ex.muscle] || ex.muscle}</span>
    <span class="detail-tag">${ex.equipment}</span>
    <span class="detail-tag">${ex.category}</span>
    ${ex.bodyPart ? `<span class="detail-tag">${ex.bodyPart}</span>` : ''}
    ${ex.secondaryMuscles?.filter(Boolean).slice(0, 2).map(m => `<span class="detail-tag">${MUSCLE_LABELS[m] || m}</span>`).join('') || ''}
  `;

  const instructions = $('detailInstructions');
  if (ex.instructions && ex.instructions.length > 0) {
    instructions.innerHTML = ex.instructions.map(inst => `<li>${inst}</li>`).join('');
  } else {
    instructions.innerHTML = '<li style="color:rgba(255,255,255,0.3);">Instrucciones no disponibles</li>';
  }

  $('detailModal').classList.add('active');
}

// ============ EVENT LISTENERS ============

// Navigation
document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const view = btn.dataset.view;
    if (view === 'week') renderWeek();
    if (view === 'routines') renderRoutines();
    if (view === 'exercises') renderExerciseGrid();
    if (view === 'home') { renderHomeView(); renderHomeExercises(); }
    switchView(`view-${view}`);
  });
});

$('menuToggle').addEventListener('click', () => {
  document.querySelector('.nav').classList.toggle('open');
});

// Routine modal
$('newRoutineBtn').addEventListener('click', () => openRoutineModal(null));
$('routineModalClose').addEventListener('click', () => $('routineModal').classList.remove('active'));
$('routineCancelBtn').addEventListener('click', () => $('routineModal').classList.remove('active'));
$('routineSaveBtn').addEventListener('click', saveRoutine);

$('addExerciseBtn').addEventListener('click', () => {
  openPicker((exercise) => {
    const exercises = getCurrentExercises();
    exercises.push(exercise);
    renderRoutineExerciseList(exercises);
  });
});

// Picker modal
$('pickerClose').addEventListener('click', () => $('pickerModal').classList.remove('active'));

// Detail modal
$('detailClose').addEventListener('click', () => $('detailModal').classList.remove('active'));
$('detailModal').addEventListener('click', (e) => {
  if (e.target === $('detailModal')) $('detailModal').classList.remove('active');
});

// Day modal
$('dayModalClose').addEventListener('click', () => $('dayModal').classList.remove('active'));
$('dayModal').addEventListener('click', (e) => {
  if (e.target === $('dayModal')) $('dayModal').classList.remove('active');
});

// Routine modal overlay
$('routineModal').addEventListener('click', (e) => {
  if (e.target === $('routineModal')) $('routineModal').classList.remove('active');
});

$('pickerModal').addEventListener('click', (e) => {
  if (e.target === $('pickerModal')) $('pickerModal').classList.remove('active');
});

// Workout
$('workoutClose').addEventListener('click', () => {
  if (confirm('¿Salir del entrenamiento? El progreso se perderá.')) {
    if (isTimerRunning) stopTimer();
    $('workoutOverlay').classList.remove('active');
  }
});

$('workoutFinishBtn').addEventListener('click', finishWorkout);

// Timer
$('timerStartBtn').addEventListener('click', toggleTimer);
$('timerResetBtn').addEventListener('click', resetTimer);

// Exercise search
$('exerciseSearch').addEventListener('input', () => renderExerciseGrid());

// Home view
$('createHomeRoutineBtn').addEventListener('click', () => {
  const category = HOME_CATEGORIES.find(c => c.id === homeSelectedCategory);
  if (!category) return;

  const exercises = homeCachedExercises[category.id] || [];
  if (exercises.length === 0) return;

  const routineName = prompt('Nombre de la rutina:', `Rutina ${category.label}`);
  if (!routineName) return;

  const selectedExs = [];
  const checkboxes = prompt(
    `Agrega ejercicios a "${routineName}"\nEscribe los números separados por coma:\n\n` +
    exercises.slice(0, 20).map((ex, i) => `${i + 1}. ${ex.name}`).join('\n') +
    '\n\n(Ej: 1,3,5,7)'
  );
  if (!checkboxes) return;

  const indices = checkboxes.split(',').map(s => parseInt(s.trim()) - 1).filter(i => i >= 0 && i < 20);
  if (indices.length === 0) return;

  indices.forEach(i => {
    const ex = exercises[i];
    if (ex) {
      selectedExs.push({
        name: ex.name,
        gifUrl: getGifUrl(ex.file),
        sets: 3,
        reps: 12,
        weight: 0,
      });
    }
  });

  if (selectedExs.length === 0) return;

  state.routines.push({
    id: genId(),
    name: routineName,
    exercises: selectedExs,
  });
  saveState();
  renderRoutines();
  alert(`Rutina "${routineName}" creada con ${selectedExs.length} ejercicios`);
});

// Keyboard
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    document.querySelectorAll('.modal-overlay.active, .workout-overlay.active').forEach(el => {
      if (el === $('workoutOverlay')) {
        if (confirm('¿Salir del entrenamiento?')) {
          if (isTimerRunning) stopTimer();
          el.classList.remove('active');
        }
      } else {
        el.classList.remove('active');
      }
    });
  }
});

// ============ HOME VIEW ============

const HOME_CATEGORIES = [
  { id: 'bodyweight', icon: '&#128170;', label: 'Sin Equipo', desc: 'Peso corporal' },
  { id: 'band', icon: '&#127756;', label: 'Bandas', desc: 'Resistencia elástica' },
  { id: 'kettlebell', icon: '&#127992;', label: 'Kettlebell', desc: 'Pesa rusa' },
  { id: 'cardio', icon: '&#128153;', label: 'Cardio', desc: 'Quema calorías' },
  { id: 'stretching', icon: '&#129495;', label: 'Estiramientos', desc: 'Flexibilidad' },
];

let homeSelectedCategory = null;
let homeSelectedMuscle = null;
let homeCachedExercises = {};

async function renderHomeView() {
  const categoriesContainer = $('homeCategories');
  const grid = $('homeGrid');
  const sectionTitle = $('homeSectionTitle');
  const createBtn = $('createHomeRoutineBtn');

  categoriesContainer.innerHTML = HOME_CATEGORIES.map(cat => `
    <div class="home-cat-card ${homeSelectedCategory === cat.id ? 'selected' : ''}" data-cat="${cat.id}">
      <div class="home-cat-icon">${cat.icon}</div>
      <div class="home-cat-name">${cat.label}</div>
      <div class="home-cat-count">${cat.desc}</div>
    </div>
  `).join('');

  categoriesContainer.querySelectorAll('.home-cat-card').forEach(card => {
    card.addEventListener('click', () => {
      homeSelectedCategory = card.dataset.cat;
      homeSelectedMuscle = null;
      renderHomeExercises();
      renderHomeView();
    });
  });

  // Show create routine button only when exercises are shown
  createBtn.style.display = homeSelectedCategory ? 'inline-flex' : 'none';
}

async function renderHomeExercises() {
  const grid = $('homeGrid');
  const sectionTitle = $('homeSectionTitle');
  const category = HOME_CATEGORIES.find(c => c.id === homeSelectedCategory);

  if (!category) {
    grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;">
      <div class="empty-icon">&#128071;</div>
      <h3 class="empty-title">Selecciona una categoría</h3>
      <p class="empty-desc">Elige el tipo de ejercicio para ver ejemplos con GIF</p>
    </div>`;
    sectionTitle.textContent = 'Selecciona una categoría';
    $('homeMuscleFilter').style.display = 'none';
    return;
  }

  sectionTitle.textContent = `${category.icon} ${category.label}`;
  grid.innerHTML = '<div style="text-align:center;padding:40px;color:rgba(255,255,255,0.3);grid-column:1/-1;">Cargando ejercicios...</div>';

  try {
    let exercises;
    if (category.id === 'cardio') {
      const res = await fetch(`${API_BASE}/api/${API_LANG}/categories/cardio.json`);
      const data = await res.json();
      exercises = data.exercises || [];
    } else if (category.id === 'stretching') {
      const res = await fetch(`${API_BASE}/api/${API_LANG}/categories/stretching.json`);
      const data = await res.json();
      exercises = data.exercises || [];
    } else {
      exercises = await fetchEquipmentExercises(category.id);
    }
    homeCachedExercises[category.id] = exercises;

    if (exercises.length === 0) {
      grid.innerHTML = '<div style="text-align:center;padding:40px;color:rgba(255,255,255,0.3);grid-column:1/-1;">Sin ejercicios disponibles</div>';
      $('homeMuscleFilter').style.display = 'none';
      return;
    }

    // Build muscle filter from loaded exercises
    const uniqueMuscles = [...new Set(exercises.map(ex => ex.muscle).filter(Boolean))];
    const filterContainer = $('homeMuscleFilter');
    if (uniqueMuscles.length > 1) {
      filterContainer.style.display = 'flex';
      filterContainer.innerHTML = `
        <button class="muscle-tab active" data-muscle="">Todos</button>
        ${uniqueMuscles.map(m => `
          <button class="muscle-tab" data-muscle="${m}">${MUSCLE_LABELS[m] || m}</button>
        `).join('')}
      `;
      filterContainer.querySelectorAll('.muscle-tab').forEach(tab => {
        tab.addEventListener('click', () => {
          filterContainer.querySelectorAll('.muscle-tab').forEach(t => t.classList.remove('active'));
          tab.classList.add('active');
          homeSelectedMuscle = tab.dataset.muscle;
          renderHomeExercises();
        });
      });
    } else {
      filterContainer.style.display = 'none';
    }

    // Filter by selected muscle
    let filteredExercises = exercises;
    if (homeSelectedMuscle) {
      filteredExercises = exercises.filter(ex => ex.muscle === homeSelectedMuscle);
    }

    // Filter by equipment matching the category (e.g. "bodyweight" for "Sin Equipo")
    const expectedEquipment = category.id === 'cardio' ? null : category.id;
    if (expectedEquipment) {
      filteredExercises = filteredExercises.filter(ex => ex.equipment === expectedEquipment);
    }

    if (filteredExercises.length === 0) {
      grid.innerHTML = '<div style="text-align:center;padding:40px;color:rgba(255,255,255,0.3);grid-column:1/-1;">Sin ejercicios para este músculo</div>';
      return;
    }

    grid.innerHTML = filteredExercises.map(ex => `
      <div class="home-ex-card" data-id="${ex.id}">
        <img class="home-ex-card-img" src="${getGifUrl(ex.file)}" alt="${ex.name}" loading="lazy">
        <div class="home-ex-card-body">
          <div class="home-ex-card-name">${ex.name}</div>
          <div class="home-ex-card-meta">${MUSCLE_LABELS[ex.muscle] || ex.muscle} · ${ex.equipment}</div>
          <button class="home-ex-card-add add-to-routine" data-id="${ex.id}">+ Agregar a rutina</button>
        </div>
      </div>
    `).join('');

    grid.querySelectorAll('.home-ex-card').forEach(card => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('.add-to-routine')) return;
        const id = card.dataset.id;
        const ex = exercises.find(e => e.id === id);
        if (ex) {
          $('detailTitle').textContent = ex.name;
          $('detailGif').src = getGifUrl(ex.file);
          $('detailGif').alt = ex.name;
          const tags = $('detailTags');
          tags.innerHTML = `
            <span class="detail-tag">${MUSCLE_LABELS[ex.muscle] || ex.muscle}</span>
            <span class="detail-tag">${ex.equipment}</span>
            <span class="detail-tag">${ex.category}</span>
          `;
          const instructions = $('detailInstructions');
          if (ex.instructions && ex.instructions.length > 0) {
            instructions.innerHTML = ex.instructions.map(inst => `<li>${inst}</li>`).join('');
          } else {
            instructions.innerHTML = '<li style="color:rgba(255,255,255,0.3);">Instrucciones no disponibles</li>';
          }
          $('detailModal').classList.add('active');
        }
      });
    });

    grid.querySelectorAll('.add-to-routine').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const id = btn.dataset.id;
        const ex = exercises.find(e => e.id === id);
        if (!ex) return;

        if (state.routines.length === 0) {
          // Create a new routine with this exercise
          const routine = {
            id: genId(),
            name: `${category.label}`,
            exercises: [{
              name: ex.name,
              gifUrl: getGifUrl(ex.file),
              sets: 3,
              reps: 12,
              weight: 0,
            }],
          };
          state.routines.push(routine);
          saveState();
          alert(`Rutina "${routine.name}" creada con "${ex.name}"`);
          renderRoutines();
          return;
        }

        // Ask which routine to add to
        const routineNames = state.routines.map((r, i) => `${i + 1}. ${r.name}`).join('\n');
        const choice = prompt(`Agregar "${ex.name}" a qué rutina?\n${routineNames}\n\n(0 para crear nueva)`);
        if (choice === null) return;

        const idx = parseInt(choice) - 1;
        if (idx === -1) {
          const name = prompt('Nombre de la nueva rutina:', `${category.label}`);
          if (!name) return;
          state.routines.push({
            id: genId(),
            name,
            exercises: [{
              name: ex.name,
              gifUrl: getGifUrl(ex.file),
              sets: 3,
              reps: 12,
              weight: 0,
            }],
          });
        } else if (idx >= 0 && idx < state.routines.length) {
          state.routines[idx].exercises.push({
            name: ex.name,
            gifUrl: getGifUrl(ex.file),
            sets: 3,
            reps: 12,
            weight: 0,
          });
        } else {
          alert('Número inválido');
          return;
        }
        saveState();
        renderRoutines();
        btn.textContent = '✓ Agregado';
        btn.style.background = 'rgba(76,175,80,0.2)';
        btn.style.color = '#4caf50';
      });
    });

  } catch (err) {
    console.error('Error loading home exercises:', err);
    grid.innerHTML = '<div style="text-align:center;padding:40px;color:rgba(255,255,255,0.3);grid-column:1/-1;">Error al cargar ejercicios</div>';
  }
}

// ============ RENDER ALL ============

function renderAll() {
  renderWeek();
  renderRoutines();
}

// ============ INIT ============

async function init() {
  loadState();

  try {
    await fetchMuscles();
    renderMuscleTabs();
  } catch (err) {
    console.error('Error loading muscles:', err);
  }

  renderAll();
  renderExerciseGrid();
  renderHomeView();
  renderHomeExercises();
}

init();
