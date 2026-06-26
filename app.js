/* ============================================
   PhysiqueTrack — app logic
   All calculations run locally. Nothing leaves this device.
   ============================================ */

const STORAGE_KEY = 'physiqueTrackState';

const state = {
  units: 'metric',
  sex: 'male',
  age: null,
  height: null,   // always stored internally in cm
  weight: null,   // always stored internally in kg
  waist: null,    // cm
  neck: null,     // cm
  hip: null,      // cm
  activity: 1.55,
  goalType: 'maintain',
  targetBF: 15,
  todayPhoto: null,
  goalPhoto: null,
  dreamText: ''
};

let currentStep = 1;
const TOTAL_STEPS = 3;

/* ---------- persistence ---------- */
function saveState(){
  try{
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }catch(e){
    console.warn('Could not save — storage may be full', e);
  }
}

function loadState(){
  try{
    const raw = localStorage.getItem(STORAGE_KEY);
    if(!raw) return;
    const saved = JSON.parse(raw);
    Object.assign(state, saved);
  }catch(e){
    console.warn('Could not load saved data', e);
  }
}

/* ---------- unit helpers ---------- */
const CM_PER_IN = 2.54;
const KG_PER_LB = 0.453592;

function cmToIn(cm){ return cm / CM_PER_IN; }
function inToCm(inches){ return inches * CM_PER_IN; }
function kgToLb(kg){ return kg / KG_PER_LB; }
function lbToKg(lb){ return lb * KG_PER_LB; }

/* ---------- DOM refs ---------- */
const el = (id) => document.getElementById(id);

const fields = {
  sex: el('sex'),
  age: el('age'),
  height: el('height'),
  weight: el('weight'),
  waist: el('waist'),
  neck: el('neck'),
  hip: el('hip'),
  activity: el('activity'),
  dreamText: el('dreamText'),
  targetBF: el('targetBF')
};

/* ============================================
   Wizard navigation
   ============================================ */
function showStep(n){
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  el(`screen-${n}`).classList.add('active');

  document.querySelectorAll('.step').forEach(s => {
    const stepNum = Number(s.dataset.step);
    s.classList.toggle('active', stepNum === n);
    s.classList.toggle('done', stepNum < n);
  });

  el('btnBack').disabled = (n === 1);
  el('btnNext').textContent = (n === TOTAL_STEPS) ? 'Done' : 'Next';
  currentStep = n;

  if(n === 3) renderResults();
  window.scrollTo({top: 0, behavior: 'instant'});
}

function validateStep1(){
  const required = ['age','height','weight','waist','neck'];
  if(state.sex === 'female') required.push('hip');
  for(const key of required){
    if(!state[key] || state[key] <= 0){
      el('error-1').hidden = false;
      el('error-1').textContent = 'Please fill in every field above before continuing.';
      return false;
    }
  }
  el('error-1').hidden = true;
  return true;
}

el('btnNext').addEventListener('click', () => {
  if(currentStep === 1 && !validateStep1()) return;
  if(currentStep < TOTAL_STEPS){
    showStep(currentStep + 1);
  }
});

el('btnBack').addEventListener('click', () => {
  if(currentStep > 1) showStep(currentStep - 1);
});

el('btnRestart').addEventListener('click', () => {
  if(confirm('Clear everything and start over?')){
    localStorage.removeItem(STORAGE_KEY);
    location.reload();
  }
});

/* ============================================
   Unit toggle
   ============================================ */
document.querySelectorAll('.unit-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const newUnits = btn.dataset.units;
    if(newUnits === state.units) return;
    document.querySelectorAll('.unit-btn').forEach(b => b.classList.toggle('active', b === btn));
    convertDisplayedFields(state.units, newUnits);
    state.units = newUnits;
    updateUnitTags();
    saveState();
  });
});

function updateUnitTags(){
  const lenUnit = state.units === 'metric' ? 'cm' : 'in';
  const wtUnit = state.units === 'metric' ? 'kg' : 'lb';
  document.querySelectorAll('[data-unit="height"], [data-unit="waist"], [data-unit="neck"], [data-unit="hip"]')
    .forEach(t => t.textContent = lenUnit);
  document.querySelector('[data-unit="weight"]').textContent = wtUnit;
}

function convertDisplayedFields(from, to){
  const lenFields = [fields.height, fields.waist, fields.neck, fields.hip];
  lenFields.forEach(f => {
    if(!f.value) return;
    const v = parseFloat(f.value);
    f.value = (to === 'imperial') ? round1(cmToIn(v)) : round1(inToCm(v));
  });
  if(fields.weight.value){
    const v = parseFloat(fields.weight.value);
    fields.weight.value = (to === 'imperial') ? round1(kgToLb(v)) : round1(lbToKg(v));
  }
}

function round1(n){ return Math.round(n * 10) / 10; }

/* ---------- keep `state` in metric regardless of displayed units ---------- */
function bindLengthField(input, key){
  input.addEventListener('input', () => {
    const v = parseFloat(input.value);
    if(isNaN(v)){ state[key] = null; return; }
    state[key] = (state.units === 'imperial') ? inToCm(v) : v;
    saveState();
  });
}
function bindWeightField(input, key){
  input.addEventListener('input', () => {
    const v = parseFloat(input.value);
    if(isNaN(v)){ state[key] = null; return; }
    state[key] = (state.units === 'imperial') ? lbToKg(v) : v;
    saveState();
  });
}

bindLengthField(fields.height, 'height');
bindLengthField(fields.waist, 'waist');
bindLengthField(fields.neck, 'neck');
bindLengthField(fields.hip, 'hip');
bindWeightField(fields.weight, 'weight');

fields.age.addEventListener('input', () => {
  state.age = parseFloat(fields.age.value) || null;
  saveState();
});

fields.sex.addEventListener('change', () => {
  state.sex = fields.sex.value;
  el('hipField').hidden = (state.sex !== 'female');
  updateTargetBFBounds();
  saveState();
});

fields.activity.addEventListener('change', () => {
  state.activity = parseFloat(fields.activity.value);
  saveState();
});

fields.dreamText.addEventListener('input', () => {
  state.dreamText = fields.dreamText.value;
  saveState();
});

/* ============================================
   Goal pills
   ============================================ */
document.querySelectorAll('#goalPills .pill').forEach(pill => {
  pill.addEventListener('click', () => {
    document.querySelectorAll('#goalPills .pill').forEach(p => p.classList.toggle('active', p === pill));
    state.goalType = pill.dataset.goal;
    saveState();
  });
});

/* ============================================
   Target body fat slider
   ============================================ */
function updateTargetBFBounds(){
  const slider = fields.targetBF;
  if(state.sex === 'female'){
    slider.min = 12; slider.max = 35;
    if(Number(slider.value) < 12) slider.value = 18;
  }else{
    slider.min = 5; slider.max = 30;
    if(Number(slider.value) < 5) slider.value = 12;
  }
  state.targetBF = Number(slider.value);
  renderTargetBF();
}

function renderTargetBF(){
  el('targetBFValue').textContent = `${state.targetBF}%`;
  const lowThreshold = state.sex === 'female' ? 16 : 8;
  if(state.targetBF <= lowThreshold){
    el('bfWarning').textContent = 'That\u2019s a very lean target — typically athlete-level. Consider working with a coach if aiming this low.';
  }else{
    el('bfWarning').textContent = '';
  }
}

fields.targetBF.addEventListener('input', () => {
  state.targetBF = Number(fields.targetBF.value);
  renderTargetBF();
  saveState();
});

/* ============================================
   Photo upload — resized client-side, never uploaded anywhere
   ============================================ */
function handlePhoto(inputId, previewId, stateKey){
  el(inputId).addEventListener('change', (e) => {
    const file = e.target.files[0];
    if(!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const MAX_W = 700;
        const scale = Math.min(1, MAX_W / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        state[stateKey] = dataUrl;
        const previewEl = el(previewId);
        previewEl.src = dataUrl;
        previewEl.hidden = false;
        saveState();
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });
}
handlePhoto('input-today-photo', 'preview-today', 'todayPhoto');
handlePhoto('input-goal-photo', 'preview-goal', 'goalPhoto');

/* ============================================
   Calculations
   ============================================ */

// U.S. Navy method — formula uses inches internally, state stores cm
function estimateBodyFat(){
  const heightIn = cmToIn(state.height);
  const waistIn = cmToIn(state.waist);
  const neckIn = cmToIn(state.neck);

  let bf;
  if(state.sex === 'male'){
    bf = 86.010 * Math.log10(waistIn - neckIn) - 70.041 * Math.log10(heightIn) + 36.76;
  }else{
    const hipIn = cmToIn(state.hip);
    bf = 163.205 * Math.log10(waistIn + hipIn - neckIn) - 97.684 * Math.log10(heightIn) - 78.387;
  }
  // clamp to a sane physiological range
  return Math.min(60, Math.max(3, bf));
}

// Mifflin-St Jeor
function calculateBMR(){
  const base = 10 * state.weight + 6.25 * state.height - 5 * state.age;
  return state.sex === 'male' ? base + 5 : base - 161;
}

function calculateTDEE(bmr){
  return bmr * state.activity;
}

function calculateCalorieTarget(tdee){
  let target = tdee;
  const SAFE_MIN = state.sex === 'male' ? 1500 : 1200;

  if(state.goalType === 'lose'){
    const deficit = Math.min(500, tdee * 0.25); // cap deficit at 25% of TDEE
    target = tdee - deficit;
  }else if(state.goalType === 'gain'){
    target = tdee + 350;
  }
  return Math.max(SAFE_MIN, Math.round(target));
}

function calculateMacros(calories){
  const proteinPerKg = state.goalType === 'lose' ? 2.2 : 1.8;
  let proteinG = Math.round(state.weight * proteinPerKg);
  let proteinCal = proteinG * 4;

  let fatCal = calories * 0.25;
  let fatG = Math.round(fatCal / 9);

  let carbCal = Math.max(0, calories - proteinCal - fatG * 9);
  let carbG = Math.round(carbCal / 4);

  return { proteinG, fatG, carbG };
}

const VITAMIN_GUIDE = {
  male: [
    { name: 'Vitamin D', amount: '15–20 mcg (600–800 IU)' },
    { name: 'Vitamin B12', amount: '2.4 mcg' },
    { name: 'Vitamin C', amount: '90 mg' },
    { name: 'Magnesium', amount: '400–420 mg' },
    { name: 'Zinc', amount: '11 mg' },
    { name: 'Iron', amount: '8 mg' },
    { name: 'Omega-3 (EPA/DHA)', amount: '250–500 mg' }
  ],
  female: [
    { name: 'Vitamin D', amount: '15–20 mcg (600–800 IU)' },
    { name: 'Vitamin B12', amount: '2.4 mcg' },
    { name: 'Vitamin C', amount: '75 mg' },
    { name: 'Magnesium', amount: '310–320 mg' },
    { name: 'Zinc', amount: '8 mg' },
    { name: 'Iron', amount: '18 mg' },
    { name: 'Calcium', amount: '1000 mg' },
    { name: 'Omega-3 (EPA/DHA)', amount: '250–500 mg' }
  ]
};

/* ============================================
   Render results screen
   ============================================ */
function renderResults(){
  const bf = estimateBodyFat();
  const bmr = calculateBMR();
  const tdee = calculateTDEE(bmr);
  const calories = calculateCalorieTarget(tdee);
  const { proteinG, fatG, carbG } = calculateMacros(calories);

  el('resultBF').textContent = `${bf.toFixed(1)}%`;
  el('resultBMR').textContent = `${Math.round(bmr)}`;
  el('resultTDEE').textContent = `${Math.round(tdee)}`;
  el('resultCalories').textContent = calories;

  // dial: scale against a fixed 4000 kcal ceiling for a consistent visual
  const circumference = 2 * Math.PI * 86; // ~540
  const pct = Math.min(1, calories / 4000);
  const offset = circumference * (1 - pct);
  const dial = el('dialFill');
  dial.style.strokeDasharray = circumference;
  dial.style.strokeDashoffset = offset;
  dial.style.stroke = state.goalType === 'lose' ? 'var(--accent-now)'
                    : state.goalType === 'gain' ? 'var(--accent-goal)'
                    : '#8AB4F8';

  // macro bars — scale relative to calorie contribution
  const proteinCal = proteinG * 4, fatCal = fatG * 9, carbCal = carbG * 4;
  const maxCal = Math.max(proteinCal, fatCal, carbCal, 1);
  requestAnimationFrame(() => {
    el('barProtein').style.width = `${(proteinCal / maxCal) * 100}%`;
    el('barFat').style.width = `${(fatCal / maxCal) * 100}%`;
    el('barCarbs').style.width = `${(carbCal / maxCal) * 100}%`;
  });
  el('valProtein').textContent = `${proteinG} g`;
  el('valFat').textContent = `${fatG} g`;
  el('valCarbs').textContent = `${carbG} g`;

  // photos
  const todayImg = el('result-today-photo');
  const goalImg = el('result-goal-photo');
  todayImg.src = state.todayPhoto || placeholderSVG('Today');
  goalImg.src = state.goalPhoto || placeholderSVG('Goal');

  // vitamins
  const list = el('vitaminList');
  list.innerHTML = '';
  VITAMIN_GUIDE[state.sex].forEach(v => {
    const li = document.createElement('li');
    li.innerHTML = `<span>${v.name}</span><span class="v-amount">${v.amount}</span>`;
    list.appendChild(li);
  });
}

function placeholderSVG(label){
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="400">
    <rect width="100%" height="100%" fill="#1C2024"/>
    <text x="50%" y="50%" fill="#8B939B" font-family="sans-serif" font-size="16" text-anchor="middle">${label} photo</text>
  </svg>`;
  return 'data:image/svg+xml;base64,' + btoa(svg);
}

/* ============================================
   Restore saved state into the UI on load
   ============================================ */
function hydrateUI(){
  if(state.sex) fields.sex.value = state.sex;
  el('hipField').hidden = (state.sex !== 'female');
  if(state.age) fields.age.value = state.age;
  if(state.activity) fields.activity.value = state.activity;
  if(state.dreamText) fields.dreamText.value = state.dreamText;

  const lenUnit = state.units === 'imperial';
  if(state.height) fields.height.value = round1(lenUnit ? cmToIn(state.height) : state.height);
  if(state.waist) fields.waist.value = round1(lenUnit ? cmToIn(state.waist) : state.waist);
  if(state.neck) fields.neck.value = round1(lenUnit ? cmToIn(state.neck) : state.neck);
  if(state.hip) fields.hip.value = round1(lenUnit ? cmToIn(state.hip) : state.hip);
  if(state.weight) fields.weight.value = round1(state.units === 'imperial' ? kgToLb(state.weight) : state.weight);

  if(state.units === 'imperial'){
    document.querySelectorAll('.unit-btn').forEach(b => b.classList.toggle('active', b.dataset.units === 'imperial'));
  }
  updateUnitTags();

  if(state.todayPhoto){ el('preview-today').src = state.todayPhoto; el('preview-today').hidden = false; }
  if(state.goalPhoto){ el('preview-goal').src = state.goalPhoto; el('preview-goal').hidden = false; }

  document.querySelectorAll('#goalPills .pill').forEach(p => p.classList.toggle('active', p.dataset.goal === state.goalType));

  fields.targetBF.value = state.targetBF;
  updateTargetBFBounds();
}

/* ============================================
   Init
   ============================================ */
loadState();
hydrateUI();
showStep(1);
