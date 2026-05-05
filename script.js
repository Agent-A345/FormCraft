/**
 * FormCraft — script.js
 * Complete drag-and-drop form builder logic.
 * No dependencies. Pure vanilla JS.
 */

/* ═══════════════════════════════════════════════════════
   STATE
═══════════════════════════════════════════════════════ */
let formData = [];          // Array of field objects
let selectedId = null;      // Currently selected field id
let currentMode = 'edit';   // 'edit' | 'preview'
let currentStep = 0;        // Current page (multi-step)
let previewSize = 'desktop';
let dragSourceType = null;  // Drag from palette → type string
let dragSourceId = null;    // Drag reorder → field id
let dragOverId = null;      // Drop indicator target

/* ═══════════════════════════════════════════════════════
   FIELD DEFAULTS
═══════════════════════════════════════════════════════ */
const FIELD_DEFAULTS = {
  text:       { label: 'Text Field',      placeholder: 'Type here…',      required: false, helpText: '' },
  email:      { label: 'Email Address',   placeholder: 'you@example.com', required: false, helpText: '' },
  number:     { label: 'Number',          placeholder: '0',               required: false, helpText: '', validation: { min: '', max: '' } },
  textarea:   { label: 'Long Answer',     placeholder: 'Write here…',     required: false, helpText: '' },
  checkbox:   { label: 'Checkbox Group',  placeholder: '',                required: false, helpText: '', options: ['Option 1', 'Option 2'] },
  radio:      { label: 'Radio Group',     placeholder: '',                required: false, helpText: '', options: ['Option A', 'Option B'] },
  dropdown:   { label: 'Dropdown',        placeholder: 'Select one…',     required: false, helpText: '', options: ['Choice 1', 'Choice 2'] },
  date:       { label: 'Date',            placeholder: '',                required: false, helpText: '' },
  divider:    { label: '',                placeholder: '',                required: false, helpText: '' },
  heading:    { label: 'Section Title',   placeholder: '',                required: false, helpText: '' },
  'page-break': { label: 'Page Break',   placeholder: '',                required: false, helpText: '' },
};

/* ═══════════════════════════════════════════════════════
   INIT
═══════════════════════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', () => {
  initPaletteDrag();
  initCanvasDrop();
  autoLoadForm();
  renderCanvas();
  updateConditionFieldSelect();
});

/* ═══════════════════════════════════════════════════════
   ID GENERATOR
═══════════════════════════════════════════════════════ */
function uid() {
  return '_' + Math.random().toString(36).slice(2, 10);
}

/* ═══════════════════════════════════════════════════════
   PALETTE DRAG — from sidebar to canvas
═══════════════════════════════════════════════════════ */
function initPaletteDrag() {
  document.querySelectorAll('.palette-item').forEach(item => {
    item.addEventListener('dragstart', e => {
      dragSourceType = item.dataset.type;
      dragSourceId = null;
      item.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'copy';
    });
    item.addEventListener('dragend', () => {
      item.classList.remove('dragging');
      dragSourceType = null;
    });
    // Click to add instantly
    item.addEventListener('click', () => {
      addField(item.dataset.type);
    });
  });
}

/* ═══════════════════════════════════════════════════════
   CANVAS DROP
═══════════════════════════════════════════════════════ */
function initCanvasDrop() {
  const canvas = document.getElementById('canvas');

  canvas.addEventListener('dragover', e => {
    e.preventDefault();
    e.dataTransfer.dropEffect = dragSourceType ? 'copy' : 'move';
    canvas.classList.add('drag-over');
    updateDropIndicator(e.clientY);
  });

  canvas.addEventListener('dragleave', e => {
    if (!canvas.contains(e.relatedTarget)) {
      canvas.classList.remove('drag-over');
      clearDropIndicators();
      dragOverId = null;
    }
  });

  canvas.addEventListener('drop', e => {
    e.preventDefault();
    canvas.classList.remove('drag-over');
    clearDropIndicators();

    if (dragSourceType) {
      // Palette → Canvas
      const insertIdx = getInsertIndex(e.clientY);
      addField(dragSourceType, insertIdx);
    } else if (dragSourceId) {
      // Reorder
      const insertIdx = getInsertIndex(e.clientY);
      reorderField(dragSourceId, insertIdx);
    }

    dragSourceType = null;
    dragSourceId = null;
    dragOverId = null;
  });
}

/* ── Compute insert index from mouse Y ── */
function getInsertIndex(mouseY) {
  const wrappers = [...document.querySelectorAll('#canvas .field-wrapper')];
  if (!wrappers.length) return 0;

  for (let i = 0; i < wrappers.length; i++) {
    const rect = wrappers[i].getBoundingClientRect();
    if (mouseY < rect.top + rect.height / 2) return i;
  }
  return wrappers.length;
}

/* ── Visual drop indicator ── */
function updateDropIndicator(mouseY) {
  clearDropIndicators();
  const idx = getInsertIndex(mouseY);
  const wrappers = [...document.querySelectorAll('#canvas .field-wrapper')];
  const canvas = document.getElementById('canvas');

  const indicator = document.createElement('div');
  indicator.className = 'drop-indicator';

  if (idx === 0 && wrappers.length === 0) {
    // Do nothing (empty state handles it)
  } else if (idx < wrappers.length) {
    canvas.insertBefore(indicator, wrappers[idx]);
  } else if (wrappers.length > 0) {
    canvas.appendChild(indicator);
  }
}

function clearDropIndicators() {
  document.querySelectorAll('.drop-indicator').forEach(el => el.remove());
}

/* ═══════════════════════════════════════════════════════
   ADD / REMOVE / REORDER FIELDS
═══════════════════════════════════════════════════════ */
function addField(type, insertIdx = null) {
  const defaults = FIELD_DEFAULTS[type] || FIELD_DEFAULTS.text;
  const field = {
    id: uid(),
    type,
    ...JSON.parse(JSON.stringify(defaults)),
    condition: { field: '', value: '' },
  };

  if (insertIdx !== null && insertIdx >= 0 && insertIdx <= formData.length) {
    formData.splice(insertIdx, 0, field);
  } else {
    formData.push(field);
  }

  renderCanvas();
  selectField(field.id);
  updateConditionFieldSelect();
}

function deleteField(id) {
  formData = formData.filter(f => f.id !== id);
  if (selectedId === id) {
    selectedId = null;
    showSettingsEmpty();
  }
  renderCanvas();
  updateConditionFieldSelect();
}

function deleteSelectedField() {
  if (selectedId) deleteField(selectedId);
}

function duplicateSelectedField() {
  if (!selectedId) return;
  const idx = formData.findIndex(f => f.id === selectedId);
  if (idx === -1) return;
  const copy = JSON.parse(JSON.stringify(formData[idx]));
  copy.id = uid();
  copy.label += ' (copy)';
  formData.splice(idx + 1, 0, copy);
  renderCanvas();
  selectField(copy.id);
  toast('Field duplicated');
}

function reorderField(id, toIndex) {
  const fromIndex = formData.findIndex(f => f.id === id);
  if (fromIndex === -1) return;
  const [field] = formData.splice(fromIndex, 1);
  // Adjust index after splice
  const adjustedIdx = toIndex > fromIndex ? toIndex - 1 : toIndex;
  formData.splice(Math.max(0, adjustedIdx), 0, field);
  renderCanvas();
  selectField(id);
}

/* ═══════════════════════════════════════════════════════
   RENDER CANVAS
═══════════════════════════════════════════════════════ */
function renderCanvas() {
  const canvas = document.getElementById('canvas');
  const emptyState = document.getElementById('canvasEmpty');
  const isPreview = currentMode === 'preview';

  // Clear existing fields (not the empty state)
  canvas.querySelectorAll('.field-wrapper, .preview-submit-wrap').forEach(el => el.remove());

  if (formData.length === 0) {
    emptyState.classList.remove('hidden');
    updateStepUI();
    return;
  }
  emptyState.classList.add('hidden');

  // In multi-step mode, figure out page ranges
  const pages = getPages();
  const pageFields = pages[currentStep] || formData;

  pageFields.forEach(field => {
    const el = createFieldElement(field, isPreview);
    canvas.appendChild(el);
  });

  // Preview submit button
  if (isPreview) {
    const isLastPage = currentStep === pages.length - 1;
    if (isLastPage || pages.length <= 1) {
      const wrap = document.createElement('div');
      wrap.className = 'preview-submit-wrap';
      const btn = document.createElement('button');
      btn.className = 'preview-submit';
      btn.textContent = 'Submit Form';
      btn.onclick = submitPreviewForm;
      wrap.appendChild(btn);
      canvas.appendChild(wrap);
    }
  }

  updateStepUI();
}

/* ── Split formData into pages (by page-break fields) ── */
function getPages() {
  const pages = [[]];
  for (const field of formData) {
    if (field.type === 'page-break') {
      pages.push([]);
    } else {
      pages[pages.length - 1].push(field);
    }
  }
  return pages;
}

/* ── Create one field DOM element ── */
function createFieldElement(field, isPreview) {
  const wrapper = document.createElement('div');
  wrapper.className = 'field-wrapper';
  wrapper.dataset.id = field.id;
  if (field.id === selectedId && !isPreview) wrapper.classList.add('selected');

  // Condition-based visibility
  if (!isPreview) {
    const condActive = isConditionActive(field);
    if (!condActive && field.condition && field.condition.field) {
      wrapper.classList.add('condition-inactive');
      const badge = document.createElement('span');
      badge.className = 'condition-badge';
      badge.textContent = 'Conditional';
      wrapper.appendChild(badge);
    }
  }

  // Drag handle (edit mode)
  if (!isPreview) {
    const handle = document.createElement('div');
    handle.className = 'field-drag-handle';
    handle.innerHTML = '⠿';
    handle.draggable = true;
    handle.addEventListener('dragstart', e => {
      dragSourceId = field.id;
      dragSourceType = null;
      e.dataTransfer.effectAllowed = 'move';
    });
    wrapper.appendChild(handle);
  }

  // Inner content
  const inner = document.createElement('div');
  inner.className = 'field-inner';

  // Special types (no label row)
  if (field.type === 'divider') {
    const div = document.createElement('div');
    div.className = 'field-divider';
    inner.appendChild(div);
  } else if (field.type === 'heading') {
    const h = document.createElement('div');
    h.className = 'field-heading-text';
    h.textContent = field.label || 'Section Title';
    inner.appendChild(h);
    if (field.helpText) {
      const help = document.createElement('div');
      help.className = 'field-help';
      help.textContent = field.helpText;
      inner.appendChild(help);
    }
  } else if (field.type === 'page-break') {
    const pb = document.createElement('div');
    pb.className = 'field-page-break';
    pb.textContent = 'Page Break';
    inner.appendChild(pb);
  } else {
    // Label row
    const labelRow = document.createElement('div');
    labelRow.className = 'field-label-row';
    const labelEl = document.createElement('span');
    labelEl.className = 'field-label';
    labelEl.textContent = field.label || 'Untitled';
    labelRow.appendChild(labelEl);
    if (field.required) {
      const req = document.createElement('span');
      req.className = 'field-required';
      req.textContent = '*';
      labelRow.appendChild(req);
    }
    inner.appendChild(labelRow);

    // Help text
    if (field.helpText) {
      const help = document.createElement('div');
      help.className = 'field-help';
      help.textContent = field.helpText;
      inner.appendChild(help);
    }

    // Control
    const controlWrap = document.createElement('div');
    controlWrap.className = 'field-control';
    controlWrap.dataset.id = field.id;

    controlWrap.appendChild(buildFieldControl(field, isPreview));
    inner.appendChild(controlWrap);
  }

  wrapper.appendChild(inner);

  // Quick-action buttons (edit mode)
  if (!isPreview && field.type !== 'divider') {
    const actions = document.createElement('div');
    actions.className = 'field-actions';

    const upBtn = document.createElement('button');
    upBtn.className = 'field-action-btn';
    upBtn.title = 'Move up';
    upBtn.innerHTML = '↑';
    upBtn.onclick = e => { e.stopPropagation(); moveField(field.id, -1); };

    const downBtn = document.createElement('button');
    downBtn.className = 'field-action-btn';
    downBtn.title = 'Move down';
    downBtn.innerHTML = '↓';
    downBtn.onclick = e => { e.stopPropagation(); moveField(field.id, 1); };

    const delBtn = document.createElement('button');
    delBtn.className = 'field-action-btn delete';
    delBtn.title = 'Delete';
    delBtn.innerHTML = '✕';
    delBtn.onclick = e => { e.stopPropagation(); deleteField(field.id); };

    actions.appendChild(upBtn);
    actions.appendChild(downBtn);
    actions.appendChild(delBtn);
    wrapper.appendChild(actions);
  }

  // Click to select (edit mode)
  if (!isPreview) {
    wrapper.addEventListener('click', e => {
      // Don't re-select if clicking action buttons
      if (e.target.closest('.field-action-btn') || e.target.closest('.field-drag-handle')) return;
      selectField(field.id);
    });
  }

  return wrapper;
}

/* ── Build the actual input control ── */
function buildFieldControl(field, isPreview) {
  const type = field.type;

  if (type === 'text' || type === 'email' || type === 'number' || type === 'date') {
    const input = document.createElement('input');
    input.type = type === 'number' ? 'number' : type === 'date' ? 'date' : type === 'email' ? 'email' : 'text';
    input.placeholder = field.placeholder || '';
    input.dataset.id = field.id;
    if (!isPreview) input.tabIndex = -1;
    return input;
  }

  if (type === 'textarea') {
    const ta = document.createElement('textarea');
    ta.placeholder = field.placeholder || '';
    ta.dataset.id = field.id;
    if (!isPreview) ta.tabIndex = -1;
    return ta;
  }

  if (type === 'dropdown') {
    const sel = document.createElement('select');
    sel.dataset.id = field.id;
    if (!isPreview) sel.tabIndex = -1;
    const defaultOpt = document.createElement('option');
    defaultOpt.value = '';
    defaultOpt.textContent = field.placeholder || 'Select one…';
    sel.appendChild(defaultOpt);
    (field.options || []).forEach(opt => {
      const o = document.createElement('option');
      o.value = opt; o.textContent = opt;
      sel.appendChild(o);
    });
    return sel;
  }

  if (type === 'radio') {
    const group = document.createElement('div');
    group.className = 'radio-group';
    (field.options || []).forEach((opt, i) => {
      const row = document.createElement('label');
      row.className = 'radio-opt';
      const inp = document.createElement('input');
      inp.type = 'radio';
      inp.name = `radio_${field.id}`;
      inp.value = opt;
      inp.dataset.id = field.id;
      if (!isPreview) inp.tabIndex = -1;
      row.appendChild(inp);
      row.appendChild(document.createTextNode(opt));
      group.appendChild(row);
    });
    return group;
  }

  if (type === 'checkbox') {
    const group = document.createElement('div');
    group.className = 'checkbox-group';
    (field.options || []).forEach((opt, i) => {
      const row = document.createElement('label');
      row.className = 'check-opt';
      const inp = document.createElement('input');
      inp.type = 'checkbox';
      inp.value = opt;
      inp.dataset.id = field.id;
      if (!isPreview) inp.tabIndex = -1;
      row.appendChild(inp);
      row.appendChild(document.createTextNode(opt));
      group.appendChild(row);
    });
    return group;
  }

  return document.createTextNode('');
}

/* ═══════════════════════════════════════════════════════
   MOVE FIELD (arrow buttons)
═══════════════════════════════════════════════════════ */
function moveField(id, direction) {
  const idx = formData.findIndex(f => f.id === id);
  if (idx === -1) return;
  const newIdx = idx + direction;
  if (newIdx < 0 || newIdx >= formData.length) return;
  [formData[idx], formData[newIdx]] = [formData[newIdx], formData[idx]];
  renderCanvas();
  selectField(id);
}

/* ═══════════════════════════════════════════════════════
   SELECT / DESELECT FIELD
═══════════════════════════════════════════════════════ */
function selectField(id) {
  selectedId = id;
  const field = formData.find(f => f.id === id);
  if (!field) { showSettingsEmpty(); return; }

  // Highlight
  document.querySelectorAll('.field-wrapper').forEach(el => {
    el.classList.toggle('selected', el.dataset.id === id);
  });

  showSettingsContent(field);
}

function showSettingsEmpty() {
  document.getElementById('settingsEmpty').style.display = '';
  document.getElementById('settingsContent').style.display = 'none';
}

function showSettingsContent(field) {
  document.getElementById('settingsEmpty').style.display = 'none';
  document.getElementById('settingsContent').style.display = '';

  const typeLabel = {
    text: 'Text Input', email: 'Email', number: 'Number', textarea: 'Long Text',
    checkbox: 'Checkbox', radio: 'Radio', dropdown: 'Dropdown',
    date: 'Date', divider: 'Divider', heading: 'Heading', 'page-break': 'Page Break'
  };
  document.getElementById('settingsPanelTitle').textContent = typeLabel[field.type] || 'Field';

  document.getElementById('sLabel').value = field.label || '';
  document.getElementById('sPlaceholder').value = field.placeholder || '';
  document.getElementById('sHelp').value = field.helpText || '';
  document.getElementById('sRequired').checked = !!field.required;

  // Show/hide sections
  const hasPlaceholder = ['text','email','number','textarea','dropdown'].includes(field.type);
  const hasOptions = ['checkbox','radio','dropdown'].includes(field.type);
  const hasValidation = ['text','email','textarea','number'].includes(field.type);

  document.getElementById('sgPlaceholder').style.display = hasPlaceholder ? '' : 'none';
  document.getElementById('sgOptions').style.display = hasOptions ? '' : 'none';
  document.getElementById('sgValidation').style.display = hasValidation ? '' : 'none';

  // Validation
  if (hasValidation && field.validation) {
    document.getElementById('sMinLen').value = field.validation.min || '';
    document.getElementById('sMaxLen').value = field.validation.max || '';
  }

  // Options
  if (hasOptions) renderOptionsList(field);

  // Condition
  updateConditionFieldSelect(field);
  const condField = field.condition?.field || '';
  document.getElementById('sCondField').value = condField;
  document.getElementById('condValueWrap').style.display = condField ? '' : 'none';
  document.getElementById('sCondValue').value = field.condition?.value || '';
}

/* ═══════════════════════════════════════════════════════
   UPDATE SELECTED FIELD
═══════════════════════════════════════════════════════ */
function updateSelectedField(key, value) {
  if (!selectedId) return;
  const field = formData.find(f => f.id === selectedId);
  if (!field) return;
  field[key] = value;
  renderCanvas();
  // Keep selection
  document.querySelectorAll('.field-wrapper').forEach(el => {
    el.classList.toggle('selected', el.dataset.id === selectedId);
  });
}

function updateValidation(key, value) {
  if (!selectedId) return;
  const field = formData.find(f => f.id === selectedId);
  if (!field) return;
  if (!field.validation) field.validation = {};
  field.validation[key] = value === '' ? '' : Number(value);
}

/* ═══════════════════════════════════════════════════════
   OPTIONS EDITOR
═══════════════════════════════════════════════════════ */
function renderOptionsList(field) {
  const list = document.getElementById('optionsList');
  list.innerHTML = '';
  (field.options || []).forEach((opt, i) => {
    const row = document.createElement('div');
    row.className = 'option-row';

    const inp = document.createElement('input');
    inp.type = 'text';
    inp.value = opt;
    inp.placeholder = `Option ${i + 1}`;
    inp.oninput = () => {
      field.options[i] = inp.value;
      renderCanvas();
      document.querySelectorAll('.field-wrapper').forEach(el => {
        el.classList.toggle('selected', el.dataset.id === selectedId);
      });
    };

    const del = document.createElement('button');
    del.className = 'option-del';
    del.textContent = '✕';
    del.onclick = () => {
      field.options.splice(i, 1);
      renderOptionsList(field);
      renderCanvas();
    };

    row.appendChild(inp);
    row.appendChild(del);
    list.appendChild(row);
  });
}

function addOption() {
  if (!selectedId) return;
  const field = formData.find(f => f.id === selectedId);
  if (!field || !field.options) return;
  field.options.push(`Option ${field.options.length + 1}`);
  renderOptionsList(field);
  renderCanvas();
}

/* ═══════════════════════════════════════════════════════
   CONDITIONAL LOGIC
═══════════════════════════════════════════════════════ */
function updateConditionFieldSelect(currentField) {
  const sel = document.getElementById('sCondField');
  const cf = currentField || formData.find(f => f.id === selectedId);
  sel.innerHTML = '<option value="">Always visible</option>';

  formData
    .filter(f => f.id !== (cf?.id) && ['text','email','radio','dropdown','checkbox'].includes(f.type))
    .forEach(f => {
      const opt = document.createElement('option');
      opt.value = f.id;
      opt.textContent = f.label || f.type;
      sel.appendChild(opt);
    });

  if (cf?.condition?.field) sel.value = cf.condition.field;
}

function updateCondition(key, value) {
  if (!selectedId) return;
  const field = formData.find(f => f.id === selectedId);
  if (!field) return;
  if (!field.condition) field.condition = { field: '', value: '' };
  field.condition[key] = value;

  if (key === 'field') {
    document.getElementById('condValueWrap').style.display = value ? '' : 'none';
  }

  renderCanvas();
}

/* ── Check if a field's condition is satisfied ── */
function isConditionActive(field) {
  if (!field.condition || !field.condition.field) return true;
  const targetField = formData.find(f => f.id === field.condition.field);
  if (!targetField) return true;

  // Read current value from canvas
  const condValue = field.condition.value?.toLowerCase().trim() || '';
  const canvasEl = document.querySelector(`[data-id="${targetField.id}"]`);
  if (!canvasEl) return false;

  let currentVal = '';
  const inputEl = canvasEl.closest('.field-control')?.querySelector('input, select, textarea');
  if (inputEl) {
    if (inputEl.type === 'checkbox' || inputEl.type === 'radio') {
      currentVal = inputEl.checked ? inputEl.value.toLowerCase() : '';
    } else {
      currentVal = (inputEl.value || '').toLowerCase().trim();
    }
  }

  return currentVal === condValue || currentVal.includes(condValue);
}

/* ── Re-evaluate conditions in preview ── */
function refreshConditions() {
  if (currentMode !== 'preview') return;
  document.querySelectorAll('#canvas .field-wrapper').forEach(wrapper => {
    const id = wrapper.dataset.id;
    const field = formData.find(f => f.id === id);
    if (!field) return;
    const active = isConditionActive(field);
    if (!field.condition?.field) {
      wrapper.style.display = '';
      return;
    }
    wrapper.style.display = active ? '' : 'none';
  });
}

/* ═══════════════════════════════════════════════════════
   MULTI-STEP
═══════════════════════════════════════════════════════ */
function updateStepUI() {
  const pages = getPages();
  const isMultiStep = pages.length > 1;
  const stepBar = document.getElementById('stepBar');
  const stepNav = document.getElementById('stepNav');
  const stepFill = document.getElementById('stepProgressFill');
  const stepLabel = document.getElementById('stepLabel');

  if (!isMultiStep) {
    stepBar.style.display = 'none';
    stepNav.style.display = 'none';
    return;
  }

  stepBar.style.display = 'flex';
  if (currentMode === 'preview') {
    stepNav.style.display = 'flex';
    document.getElementById('btnPrev').style.visibility = currentStep === 0 ? 'hidden' : '';
    document.getElementById('btnNext').textContent = currentStep === pages.length - 1 ? 'Submit →' : 'Next →';
    document.getElementById('btnNext').onclick = currentStep === pages.length - 1 ? submitPreviewForm : nextStep;
  } else {
    stepNav.style.display = 'none';
  }

  const pct = ((currentStep + 1) / pages.length) * 100;
  stepFill.style.width = pct + '%';
  stepLabel.textContent = `Step ${currentStep + 1} of ${pages.length}`;
}

function nextStep() {
  if (!validateCurrentPage()) return;
  const pages = getPages();
  if (currentStep < pages.length - 1) {
    currentStep++;
    renderCanvas();
    scrollCanvasTop();
  }
}

function prevStep() {
  if (currentStep > 0) {
    currentStep--;
    renderCanvas();
    scrollCanvasTop();
  }
}

function scrollCanvasTop() {
  document.getElementById('canvasWrap').scrollTo({ top: 0, behavior: 'smooth' });
}

/* ═══════════════════════════════════════════════════════
   MODE TOGGLE
═══════════════════════════════════════════════════════ */
function setMode(mode) {
  currentMode = mode;
  currentStep = 0;
  selectedId = null;

  document.getElementById('btnEdit').classList.toggle('active', mode === 'edit');
  document.getElementById('btnPreview').classList.toggle('active', mode === 'preview');
  document.getElementById('sidebar').style.opacity = mode === 'edit' ? '' : '0.4';
  document.getElementById('sidebar').style.pointerEvents = mode === 'edit' ? '' : 'none';
  document.getElementById('settingsPanel').style.opacity = mode === 'edit' ? '' : '0.4';
  document.getElementById('settingsPanel').style.pointerEvents = mode === 'edit' ? '' : 'none';
  document.getElementById('canvas').classList.toggle('preview-mode', mode === 'preview');

  const sizeBtns = document.getElementById('previewSizeBtns');
  sizeBtns.classList.toggle('visible', mode === 'preview');

  renderCanvas();

  if (mode === 'preview') {
    showSettingsEmpty();
    // Attach change listeners for conditional logic
    setTimeout(() => {
      document.querySelectorAll('#canvas .field-control input, #canvas .field-control select, #canvas .field-control textarea')
        .forEach(inp => inp.addEventListener('change', refreshConditions));
      refreshConditions();
    }, 0);
  }
}

/* ═══════════════════════════════════════════════════════
   PREVIEW SIZE
═══════════════════════════════════════════════════════ */
function setPreviewSize(size) {
  previewSize = size;
  const wrap = document.getElementById('canvasWrap');
  wrap.classList.remove('preview-tablet', 'preview-mobile');
  if (size === 'tablet') wrap.classList.add('preview-tablet');
  if (size === 'mobile') wrap.classList.add('preview-mobile');

  document.querySelectorAll('.size-btn').forEach((btn, i) => {
    btn.classList.toggle('active', ['desktop','tablet','mobile'][i] === size);
  });
}

/* ═══════════════════════════════════════════════════════
   FORM VALIDATION (preview mode)
═══════════════════════════════════════════════════════ */
function validateCurrentPage() {
  const pages = getPages();
  const pageFields = pages[currentStep] || [];
  return validateFields(pageFields);
}

function validateFields(fields) {
  let valid = true;

  fields.forEach(field => {
    if (['divider','heading','page-break'].includes(field.type)) return;

    // Skip hidden conditional fields
    const wrapper = document.querySelector(`.field-wrapper[data-id="${field.id}"]`);
    if (!wrapper || wrapper.style.display === 'none') return;

    const controlWrap = wrapper.querySelector('.field-control');
    if (!controlWrap) return;

    clearFieldError(controlWrap);

    const inp = controlWrap.querySelector('input:not([type=checkbox]):not([type=radio]), textarea, select');
    let value = '';
    if (inp) value = (inp.value || '').trim();

    // Required check
    if (field.required) {
      let isEmpty = !value;
      if (field.type === 'checkbox' || field.type === 'radio') {
        isEmpty = !controlWrap.querySelector('input:checked');
      }
      if (isEmpty) {
        showFieldError(controlWrap, 'This field is required');
        valid = false;
        return;
      }
    }

    if (!value) return;

    // Email validation
    if (field.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      showFieldError(controlWrap, 'Please enter a valid email address');
      valid = false; return;
    }

    // Min/max length or value
    if (field.validation) {
      const min = field.validation.min;
      const max = field.validation.max;
      if (field.type === 'number') {
        const num = Number(value);
        if (min !== '' && min !== undefined && num < Number(min)) {
          showFieldError(controlWrap, `Minimum value is ${min}`);
          valid = false; return;
        }
        if (max !== '' && max !== undefined && num > Number(max)) {
          showFieldError(controlWrap, `Maximum value is ${max}`);
          valid = false; return;
        }
      } else {
        if (min !== '' && min !== undefined && value.length < Number(min)) {
          showFieldError(controlWrap, `Minimum ${min} characters required`);
          valid = false; return;
        }
        if (max !== '' && max !== undefined && value.length > Number(max)) {
          showFieldError(controlWrap, `Maximum ${max} characters allowed`);
          valid = false; return;
        }
      }
    }
  });

  return valid;
}

function showFieldError(controlWrap, msg) {
  controlWrap.classList.add('has-error');
  const err = document.createElement('div');
  err.className = 'field-error';
  err.innerHTML = `<span>⚠</span> ${msg}`;
  controlWrap.appendChild(err);
  controlWrap.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function clearFieldError(controlWrap) {
  controlWrap.classList.remove('has-error');
  controlWrap.querySelectorAll('.field-error').forEach(e => e.remove());
}

/* ═══════════════════════════════════════════════════════
   SUBMIT PREVIEW FORM
═══════════════════════════════════════════════════════ */
function submitPreviewForm() {
  // Validate all visible fields
  const allVisible = formData.filter(f => {
    if (['divider','heading','page-break'].includes(f.type)) return false;
    const wrapper = document.querySelector(`.field-wrapper[data-id="${f.id}"]`);
    return wrapper && wrapper.style.display !== 'none';
  });

  if (!validateFields(allVisible)) return;

  // Collect values
  const response = {
    id: uid(),
    form: document.getElementById('formTitle').value || 'Untitled Form',
    submitted: new Date().toISOString(),
    fields: {}
  };

  formData.forEach(field => {
    if (['divider','heading','page-break'].includes(field.type)) return;
    const controlWrap = document.querySelector(`.field-control[data-id="${field.id}"]`);
    if (!controlWrap) return;

    let value = null;
    if (field.type === 'checkbox') {
      value = [...controlWrap.querySelectorAll('input:checked')].map(i => i.value);
    } else if (field.type === 'radio') {
      const checked = controlWrap.querySelector('input:checked');
      value = checked ? checked.value : '';
    } else {
      const inp = controlWrap.querySelector('input, textarea, select');
      value = inp ? inp.value : '';
    }

    response.fields[field.label || field.id] = value;
  });

  // Save to localStorage
  const responses = JSON.parse(localStorage.getItem('formcraft_responses') || '[]');
  responses.push(response);
  localStorage.setItem('formcraft_responses', JSON.stringify(responses));

  // Show success
  document.getElementById('submittedJSON').textContent = JSON.stringify(response.fields, null, 2);
  openModal('successModal');
}

/* ═══════════════════════════════════════════════════════
   SAVE / LOAD
═══════════════════════════════════════════════════════ */
function saveForm() {
  const data = {
    title: document.getElementById('formTitle').value,
    fields: formData,
    savedAt: new Date().toISOString()
  };
  localStorage.setItem('formcraft_form', JSON.stringify(data));
  toast('Form saved ✓', 'success');
}

function loadForm() {
  const raw = localStorage.getItem('formcraft_form');
  if (!raw) { toast('No saved form found', 'error'); return; }
  try {
    const data = JSON.parse(raw);
    formData = data.fields || [];
    document.getElementById('formTitle').value = data.title || 'Untitled Form';
    selectedId = null;
    currentStep = 0;
    renderCanvas();
    showSettingsEmpty();
    updateConditionFieldSelect();
    toast('Form loaded ✓', 'success');
  } catch (e) {
    toast('Failed to load form', 'error');
  }
}

function autoLoadForm() {
  const raw = localStorage.getItem('formcraft_form');
  if (raw) {
    try {
      const data = JSON.parse(raw);
      formData = data.fields || [];
      document.getElementById('formTitle').value = data.title || 'Untitled Form';
    } catch (e) { /* ignore */ }
  }
}

/* ═══════════════════════════════════════════════════════
   EXPORT
═══════════════════════════════════════════════════════ */
function exportJSON() {
  const data = {
    title: document.getElementById('formTitle').value,
    fields: formData,
    exportedAt: new Date().toISOString()
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${data.title.replace(/\s+/g, '_') || 'form'}.json`;
  a.click();
  URL.revokeObjectURL(url);
  toggleExportMenu();
  toast('JSON downloaded ✓', 'success');
}

function exportHTML() {
  const title = document.getElementById('formTitle').value || 'Form';

  let fields = formData.map(field => {
    if (field.type === 'divider') return `<hr style="border:none;border-top:1px solid #e2e8f0;margin:16px 0;">`;
    if (field.type === 'heading') return `<h2 style="font-family:sans-serif;font-size:18px;font-weight:700;margin:16px 0 8px;">${esc(field.label)}</h2>`;
    if (field.type === 'page-break') return `<!-- Page Break -->`;

    const req = field.required ? '<span style="color:#f43f5e">*</span>' : '';
    let control = '';

    if (field.type === 'text' || field.type === 'email' || field.type === 'number' || field.type === 'date') {
      control = `<input type="${field.type}" name="${field.id}" placeholder="${esc(field.placeholder || '')}" ${field.required ? 'required' : ''} style="width:100%;padding:8px 10px;border:1px solid #cbd5e1;border-radius:6px;font-size:14px;">`;
    } else if (field.type === 'textarea') {
      control = `<textarea name="${field.id}" placeholder="${esc(field.placeholder || '')}" ${field.required ? 'required' : ''} rows="3" style="width:100%;padding:8px 10px;border:1px solid #cbd5e1;border-radius:6px;font-size:14px;resize:vertical;"></textarea>`;
    } else if (field.type === 'dropdown') {
      const opts = (field.options || []).map(o => `<option value="${esc(o)}">${esc(o)}</option>`).join('');
      control = `<select name="${field.id}" ${field.required ? 'required' : ''} style="width:100%;padding:8px 10px;border:1px solid #cbd5e1;border-radius:6px;font-size:14px;"><option value="">Select…</option>${opts}</select>`;
    } else if (field.type === 'radio') {
      control = (field.options || []).map(o =>
        `<label style="display:flex;align-items:center;gap:8px;margin:4px 0;font-size:14px;"><input type="radio" name="${field.id}" value="${esc(o)}" ${field.required ? 'required' : ''}> ${esc(o)}</label>`
      ).join('');
    } else if (field.type === 'checkbox') {
      control = (field.options || []).map(o =>
        `<label style="display:flex;align-items:center;gap:8px;margin:4px 0;font-size:14px;"><input type="checkbox" name="${field.id}" value="${esc(o)}"> ${esc(o)}</label>`
      ).join('');
    }

    return `<div style="margin-bottom:16px;">
  <label style="display:block;font-family:sans-serif;font-size:13px;font-weight:500;margin-bottom:6px;">${esc(field.label)} ${req}</label>
  ${field.helpText ? `<p style="font-size:12px;color:#64748b;margin-bottom:6px;">${esc(field.helpText)}</p>` : ''}
  ${control}
</div>`;
  }).join('\n');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)}</title>
</head>
<body style="max-width:600px;margin:40px auto;padding:20px;font-family:system-ui,sans-serif;">
<h1 style="font-size:22px;font-weight:700;margin-bottom:24px;">${esc(title)}</h1>
<form id="generatedForm">
${fields}
<button type="submit" style="padding:10px 28px;background:#6366f1;color:#fff;border:none;border-radius:8px;font-size:14px;font-weight:600;cursor:pointer;">Submit</button>
</form>
</body>
</html>`;

  navigator.clipboard.writeText(html).then(() => {
    toast('HTML copied to clipboard ✓', 'success');
  }).catch(() => {
    // Fallback: download
    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `${title.replace(/\s+/g,'_')}.html`; a.click();
    URL.revokeObjectURL(url);
    toast('HTML downloaded ✓', 'success');
  });
  toggleExportMenu();
}

function esc(str) {
  return String(str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

/* ═══════════════════════════════════════════════════════
   RESPONSES VIEWER
═══════════════════════════════════════════════════════ */
function showResponses() {
  const responses = JSON.parse(localStorage.getItem('formcraft_responses') || '[]');
  const body = document.getElementById('responsesBody');
  body.innerHTML = '';

  if (!responses.length) {
    body.innerHTML = '<div class="no-responses">No responses yet. Submit the form in Preview mode.</div>';
  } else {
    responses.slice().reverse().forEach((resp, i) => {
      const card = document.createElement('div');
      card.className = 'response-card';
      const date = new Date(resp.submitted).toLocaleString();
      card.innerHTML = `
        <div class="response-card-header">
          <span>Response #${responses.length - i}</span>
          <span>${date}</span>
        </div>
        <div class="response-fields">
          ${Object.entries(resp.fields).map(([k,v]) =>
            `<div class="response-field"><strong>${esc(k)}:</strong> ${esc(Array.isArray(v) ? v.join(', ') : v)}</div>`
          ).join('')}
        </div>`;
      body.appendChild(card);
    });
  }

  openModal('responsesModal');
  toggleExportMenu();
}

function clearResponses() {
  localStorage.removeItem('formcraft_responses');
  showResponses();
  toast('Responses cleared');
}

/* ═══════════════════════════════════════════════════════
   THEME
═══════════════════════════════════════════════════════ */
function toggleTheme() {
  const html = document.documentElement;
  const isDark = html.getAttribute('data-theme') === 'dark';
  html.setAttribute('data-theme', isDark ? 'light' : 'dark');
}

function applyThemeColor(color) {
  document.documentElement.style.setProperty('--accent', color);
  // Generate glow from hex
  const r = parseInt(color.slice(1,3),16);
  const g = parseInt(color.slice(3,5),16);
  const b = parseInt(color.slice(5,7),16);
  document.documentElement.style.setProperty('--accent-glow', `rgba(${r},${g},${b},0.25)`);
  document.documentElement.style.setProperty('--accent-hover', lightenHex(color, 20));
}

function lightenHex(hex, amount) {
  let r = parseInt(hex.slice(1,3),16) + amount;
  let g = parseInt(hex.slice(3,5),16) + amount;
  let b = parseInt(hex.slice(5,7),16) + amount;
  r = Math.min(255,r); g = Math.min(255,g); b = Math.min(255,b);
  return `#${r.toString(16).padStart(2,'0')}${g.toString(16).padStart(2,'0')}${b.toString(16).padStart(2,'0')}`;
}

function applyFont(font) {
  document.documentElement.style.setProperty('--font-form', `'${font}', system-ui, sans-serif`);
}

function applyRadius(val) {
  document.documentElement.style.setProperty('--radius', `${val}px`);
}

/* ═══════════════════════════════════════════════════════
   MODALS & TOASTS
═══════════════════════════════════════════════════════ */
function openModal(id) {
  document.getElementById(id).classList.add('open');
}
function closeModal(id) {
  document.getElementById(id).classList.remove('open');
}

let toastTimer;
function toast(msg, type = '') {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = `toast show ${type}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.classList.remove('show'); }, 2500);
}

function toggleExportMenu() {
  document.getElementById('exportMenu').classList.toggle('open');
}

// Close export menu on outside click
document.addEventListener('click', e => {
  if (!e.target.closest('.export-dropdown')) {
    document.getElementById('exportMenu')?.classList.remove('open');
  }
});

// Keyboard shortcuts
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    document.querySelectorAll('.modal-overlay.open').forEach(m => m.classList.remove('open'));
    document.getElementById('exportMenu').classList.remove('open');
  }
  if ((e.metaKey || e.ctrlKey) && e.key === 's') {
    e.preventDefault();
    saveForm();
  }
  if ((e.metaKey || e.ctrlKey) && e.key === 'p') {
    e.preventDefault();
    setMode(currentMode === 'edit' ? 'preview' : 'edit');
  }
  if (e.key === 'Delete' || e.key === 'Backspace') {
    if (selectedId && document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'TEXTAREA') {
      deleteSelectedField();
    }
  }
});
