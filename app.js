/* ==========================================================================
   CarDesk US — Gas Receipt & MPG Tracker
   app.js (Part 3 of 3 — Production Application Engine)
   Features:
   - Non-blocking Splash Headlights -> Smooth Glide-Up Header Dock Animation
   - Vision AI Receipt OCR Hook (Gemini / OpenAI / Custom Proxy) + Demo Mode
   - 100% Deterministic JavaScript Math (Spend, Real MPG, Low-MPG Alert, IRS Tax)
   - LocalStorage Privacy Engine + 1-Click Edit/Delete + Excel-Ready CSV Export
   - Interactive Legal Modals, Animated KPI Counters & Neon Bar Visualizer
   ========================================================================== */

(() => {
  'use strict';

  /* ========================================================================
     1. EASY-TO-EDIT CONFIGURATION (ECOSYSTEM LINKS & IRS RATE)
     ======================================================================== */
  const CONFIG = {
    storageKeys: {
      logs: 'cardesk_gas_logs_v1',
      prefs: 'cardesk_gas_prefs_v1',
      ocr: 'cardesk_gas_ocr_v1'
    },
    irsMileageRate: 0.70,          // IRS standard mileage benchmark ($/mile)
    lowMpgDropThreshold: 0.15,     // Trigger alert if latest MPG drops >= 15% below avg
    splashHoldMs: 920,             // Headlights ON/OFF pulse duration
    splashGlideMs: 520,            // Smooth glide-up dock duration
    ecosystemLinks: {
      scam: 'https://scamcheck.cardeskus.com',
      obd: 'https://obd.cardeskus.com',
      ticket: 'https://ticket.cardeskus.com',
      vin: 'https://vin.cardeskus.com'
    }
  };

  /* Realistic US Gas Receipt Samples for 1-Click Demo Mode */
  const SAMPLE_RECEIPTS = [
    { station: 'Costco Gas #418', gallons: 12.842, total: 42.25, odoDelta: 368 },
    { station: 'Shell V-Power', gallons: 11.415, total: 44.40, odoDelta: 325 },
    { station: 'Chevron ExtraMile', gallons: 13.110, total: 49.69, odoDelta: 362 },
    { station: 'QuikTrip #912', gallons: 12.260, total: 39.11, odoDelta: 274 } // Lower MPG to showcase alert
  ];

  /* ========================================================================
     2. APPLICATION STATE & DOM REFERENCES
     ======================================================================== */
  const state = {
    logs: [],
    prefs: {
      gigMode: false,
      taxBracket: 0.25,
      chartMetric: 'spend' // 'spend' | 'mpg'
    },
    ocr: {
      provider: 'demo',    // 'demo' | 'gemini' | 'openai' | 'custom'
      apiKey: '',
      endpoint: ''
    },
    demoIndex: 0,
    kpiDisplayValues: {
      monthlySpend: 0,
      realMpg: 0,
      costPerMile: 0,
      taxSavings: 0
    }
  };

  const $ = (id) => document.getElementById(id);

  const dom = {
    // Splash & Header
    splashScreen: $('splash-screen'),
    splashLogoWrap: $('splash-logo-wrap'),
    headerLogoDock: $('header-logo-dock'),
    btnOcrSettings: $('btn-ocr-settings'),
    btnHeaderExport: $('btn-header-export'),

    // Capture / OCR Card
    ocrModePill: $('ocr-mode-pill'),
    dropzone: $('receipt-dropzone'),
    fileInput: $('receipt-file-input'),
    previewWrap: $('scan-preview-wrap'),
    previewImg: $('scan-preview-img'),
    btnClearPreview: $('btn-clear-preview'),
    scanStatus: $('scan-status'),
    btnSnapReceipt: $('btn-snap-receipt'),
    btnDemoReceipt: $('btn-demo-receipt'),

    // Quick Log / Edit Form
    formModeLabel: $('form-mode-label'),
    livePpgBadge: $('live-ppg-badge'),
    fuelForm: $('fuel-entry-form'),
    editEntryId: $('edit-entry-id'),
    inputDate: $('input-date'),
    inputStation: $('input-station'),
    inputGallons: $('input-gallons'),
    inputTotal: $('input-total'),
    inputOdometer: $('input-odometer'),
    inputBusinessTrip: $('input-business-trip'),
    btnSubmitEntry: $('btn-submit-entry'),
    btnCancelEdit: $('btn-cancel-edit'),

    // Dashboard & Gig Mode
    gigModeToggle: $('gig-mode-toggle'),
    gigSettingsBar: $('gig-settings-bar'),
    irsRateDisplay: $('irs-rate-display'),
    inputTaxBracket: $('input-tax-bracket'),

    // KPIs
    statMonthLabel: $('stat-month-label'),
    statMonthlySpend: $('stat-monthly-spend'),
    statAlltimeSpend: $('stat-alltime-spend'),
    mpgAlertBadge: $('mpg-alert-badge'),
    statRealMpg: $('stat-real-mpg'),
    statMpgSub: $('stat-mpg-sub'),
    statAvgPpg: $('stat-avg-ppg'),
    statCostMile: $('stat-cost-mile'),
    statMilesTracked: $('stat-miles-tracked'),
    statTaxBadge: $('stat-tax-badge'),
    statTaxSavings: $('stat-tax-savings'),
    statTaxMethod: $('stat-tax-method'),

    // Visual Chart
    chartSubtitle: $('chart-subtitle'),
    chartTabSpend: $('chart-tab-spend'),
    chartTabMpg: $('chart-tab-mpg'),
    visualChartBars: $('visual-chart-bars'),
    chartEmptyState: $('chart-empty-state'),

    // Ledger
    logCountBadge: $('log-count-badge'),
    btnExportCsv: $('btn-export-csv'),
    btnClearData: $('btn-clear-data'),
    fuelLogList: $('fuel-log-list'),
    logEmptyState: $('log-empty-state'),

    // Modals & OCR Config
    modalBackdrop: $('modal-backdrop'),
    ocrProvider: $('ocr-provider'),
    ocrKeyGroup: $('ocr-key-group'),
    ocrApiKey: $('ocr-api-key'),
    ocrEndpointGroup: $('ocr-endpoint-group'),
    ocrEndpoint: $('ocr-endpoint'),
    btnClearOcr: $('btn-clear-ocr'),
    btnSaveOcr: $('btn-save-ocr'),
    btnConfirmClearYes: $('btn-confirm-clear-yes'),

    // Toast
    toastContainer: $('toast-container')
  };

  /* ========================================================================
     3. INITIALIZATION
     ======================================================================== */
  function init() {
    loadStateFromStorage();
    applyEcosystemLinks();
    setDefaultDate();
    syncPrefsToUI();
    syncOcrUI();
    bindEvents();
    renderAll();
    runSplashAnimation();
  }

  /* ========================================================================
     4. SIGNATURE SPLASH-TO-HEADER GLIDE ANIMATION (~1.4s, NON-BLOCKING)
     ======================================================================== */
  function runSplashAnimation() {
    const splash = dom.splashScreen;
    const wrap = dom.splashLogoWrap;
    const dock = dom.headerLogoDock;
    if (!splash || !wrap || !dock) return;

    const prefersReducedMotion =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      splash.classList.add('is-hidden');
      return;
    }

    // Hold centered while headlights pulse ON/OFF and neon ring sweeps
    window.setTimeout(() => {
      const carSvg = wrap.querySelector('.splash-car-svg');
      const sourceRect = (carSvg || wrap).getBoundingClientRect();
      const targetRect = dock.getBoundingClientRect();

      const dx =
        targetRect.left + targetRect.width / 2 - (sourceRect.left + sourceRect.width / 2);
      const dy =
        targetRect.top + targetRect.height / 2 - (sourceRect.top + sourceRect.height / 2);
      const scale = Math.max(0.24, Math.min(0.6, targetRect.width / Math.max(1, sourceRect.width)));

      splash.classList.add('is-gliding');
      wrap.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(${scale})`;

      window.setTimeout(() => {
        splash.classList.add('is-hidden');
        dock.classList.add('just-docked');
        window.setTimeout(() => dock.classList.remove('just-docked'), 600);
      }, CONFIG.splashGlideMs);
    }, CONFIG.splashHoldMs);
  }

  /* ========================================================================
     5. STORAGE ENGINE (100% PRIVATE BROWSER LOCALSTORAGE)
     ======================================================================== */
  function loadStateFromStorage() {
    try {
      const savedLogs = localStorage.getItem(CONFIG.storageKeys.logs);
      if (savedLogs) {
        const parsed = JSON.parse(savedLogs);
        if (Array.isArray(parsed)) {
          state.logs = parsed.filter(isValidLogRecord);
        }
      }

      const savedPrefs = localStorage.getItem(CONFIG.storageKeys.prefs);
      if (savedPrefs) {
        const parsedPrefs = JSON.parse(savedPrefs);
        state.prefs = { ...state.prefs, ...parsedPrefs };
      }

      const savedOcr = localStorage.getItem(CONFIG.storageKeys.ocr);
      if (savedOcr) {
        const parsedOcr = JSON.parse(savedOcr);
        state.ocr = { ...state.ocr, ...parsedOcr };
      }
    } catch (err) {
      console.warn('LocalStorage unavailable or reset:', err);
    }
  }

  function saveLogs() {
    try {
      localStorage.setItem(CONFIG.storageKeys.logs, JSON.stringify(state.logs));
    } catch (err) {
      showToast('Browser storage full. Export CSV to back up your logs.', 'amber');
    }
  }

  function savePrefs() {
    try {
      localStorage.setItem(CONFIG.storageKeys.prefs, JSON.stringify(state.prefs));
    } catch (err) {
      /* ignore */
    }
  }

  function saveOcrConfig() {
    try {
      localStorage.setItem(CONFIG.storageKeys.ocr, JSON.stringify(state.ocr));
    } catch (err) {
      /* ignore */
    }
  }

  function isValidLogRecord(item) {
    return (
      item &&
      typeof item === 'object' &&
      typeof item.id === 'string' &&
      typeof item.date === 'string' &&
      Number.isFinite(Number(item.gallons)) &&
      Number.isFinite(Number(item.total))
    );
  }

  function applyEcosystemLinks() {
    document.querySelectorAll('[data-ecosystem-link]').forEach((anchor) => {
      const key = anchor.getAttribute('data-ecosystem-link');
      if (key && CONFIG.ecosystemLinks[key]) {
        anchor.setAttribute('href', CONFIG.ecosystemLinks[key]);
      }
    });
  }

  /* ========================================================================
     6. EVENT BINDINGS
     ======================================================================== */
  function bindEvents() {
    // Receipt Snap & Dropzone
    dom.btnSnapReceipt.addEventListener('click', () => dom.fileInput.click());
    dom.dropzone.addEventListener('click', (e) => {
      if (e.target !== dom.fileInput) dom.fileInput.click();
    });
    dom.dropzone.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        dom.fileInput.click();
      }
    });

    // Drag & Drop support on Desktop / iPad
    ['dragenter', 'dragover'].forEach((evt) => {
      dom.dropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        dom.dropzone.classList.add('is-dragover');
      });
    });
    ['dragleave', 'drop'].forEach((evt) => {
      dom.dropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        dom.dropzone.classList.remove('is-dragover');
      });
    });
    dom.dropzone.addEventListener('drop', (e) => {
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) handleReceiptFile(file);
    });

    dom.fileInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) handleReceiptFile(file);
      dom.fileInput.value = '';
    });

    dom.btnClearPreview.addEventListener('click', clearReceiptPreview);
    dom.btnDemoReceipt.addEventListener('click', runSampleReceiptScan);

    // Inline "Load 4 Sample Fill-Ups" button inside empty ledger
    document.querySelectorAll('.trigger-demo-inline').forEach((btn) => {
      btn.addEventListener('click', loadFourSampleFillUps);
    });

    // Live $/gal calculator as user types
    dom.inputGallons.addEventListener('input', updateLivePpgBadge);
    dom.inputTotal.addEventListener('input', updateLivePpgBadge);

    // Form Save / Update & Cancel Edit
    dom.fuelForm.addEventListener('submit', handleFormSubmit);
    dom.btnCancelEdit.addEventListener('click', resetFormToCreateMode);

    // Gig / Business Driver Toggle & Tax Bracket
    dom.gigModeToggle.addEventListener('change', () => {
      state.prefs.gigMode = dom.gigModeToggle.checked;
      dom.inputBusinessTrip.checked = state.prefs.gigMode;
      savePrefs();
      syncPrefsToUI();
      renderAll();
      showToast(
        state.prefs.gigMode
          ? 'Gig / Business IRS Tax Estimator enabled.'
          : 'Gig / Business Mode turned off.',
        state.prefs.gigMode ? 'magenta' : 'cyan'
      );
    });

    dom.inputTaxBracket.addEventListener('change', () => {
      state.prefs.taxBracket = parseFloat(dom.inputTaxBracket.value) || 0.25;
      savePrefs();
      renderAll();
    });

    // Chart Tabs (Spend vs Real MPG)
    dom.chartTabSpend.addEventListener('click', () => setChartMetric('spend'));
    dom.chartTabMpg.addEventListener('click', () => setChartMetric('mpg'));

    // CSV Export & Clear Local Data
    dom.btnExportCsv.addEventListener('click', exportCsvFile);
    dom.btnHeaderExport.addEventListener('click', exportCsvFile);
    dom.btnClearData.addEventListener('click', () => {
      if (state.logs.length === 0) {
        showToast('Your local fuel log is already empty.');
        return;
      }
      openModal('modal-confirm-clear');
    });

    dom.btnConfirmClearYes.addEventListener('click', () => {
      state.logs = [];
      saveLogs();
      resetFormToCreateMode();
      closeAllModals();
      renderAll();
      showToast('All local fuel logs erased from this browser.', 'amber');
    });

    // Ledger Delegated 1-Click Edit & Delete
    dom.fuelLogList.addEventListener('click', (e) => {
      const editBtn = e.target.closest('[data-edit-id]');
      if (editBtn) {
        startEditEntry(editBtn.getAttribute('data-edit-id'));
        return;
      }
      const deleteBtn = e.target.closest('[data-delete-id]');
      if (deleteBtn) {
        deleteEntry(deleteBtn.getAttribute('data-delete-id'));
      }
    });

    // OCR Settings Modal Controls
    dom.btnOcrSettings.addEventListener('click', () => {
      syncOcrUI();
      openModal('modal-ocr-settings');
    });

    dom.ocrProvider.addEventListener('change', toggleOcrModalFields);

    dom.btnSaveOcr.addEventListener('click', () => {
      const provider = dom.ocrProvider.value;
      const apiKey = dom.ocrApiKey.value.trim();
      const endpoint = dom.ocrEndpoint.value.trim();

      if ((provider === 'gemini' || provider === 'openai') && !apiKey) {
        showToast('Please paste an API key or switch to Demo Mode.', 'amber');
        return;
      }
      if (provider === 'custom' && !endpoint) {
        showToast('Please enter your custom OCR endpoint URL.', 'amber');
        return;
      }

      state.ocr = { provider, apiKey, endpoint };
      saveOcrConfig();
      syncOcrUI();
      closeAllModals();
      showToast(
        provider === 'demo'
          ? 'Switched to Built-in Instant Demo Mode.'
          : `Vision AI OCR configured (${provider.toUpperCase()}).`,
        'cyan'
      );
    });

    dom.btnClearOcr.addEventListener('click', () => {
      state.ocr = { provider: 'demo', apiKey: '', endpoint: '' };
      saveOcrConfig();
      syncOcrUI();
      closeAllModals();
      showToast('Reset to Built-in Instant Demo Mode.');
    });

    // Footer Legal Modals & Close Triggers
    document.querySelectorAll('[data-open-modal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        openModal(btn.getAttribute('data-open-modal'));
      });
    });

    document.querySelectorAll('.modal-close-btn').forEach((btn) => {
      btn.addEventListener('click', closeAllModals);
    });

    dom.modalBackdrop.addEventListener('click', (e) => {
      if (e.target === dom.modalBackdrop) closeAllModals();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !dom.modalBackdrop.classList.contains('hidden')) {
        closeAllModals();
      }
    });
  }

  /* ========================================================================
     7. VISION AI RECEIPT OCR + INSTANT DEMO RECEIPT ENGINE
     Vision AI ONLY extracts Date, Gallons, Total ($) & Station — zero math!
     ======================================================================== */
  async function handleReceiptFile(file) {
    if (!file.type || !file.type.startsWith('image/')) {
      setScanStatus('Please select a valid photo (JPG, PNG, WEBP, HEIC).', 'error');
      return;
    }

    try {
      const { dataUrl, base64, mimeType } = await compressImageToBase64(file, 1280, 0.82);
      showReceiptPreview(dataUrl, true);

      if (state.ocr.provider === 'demo') {
        setScanStatus('Demo Mode: Simulating Vision AI receipt extraction...', 'scanning');
        await wait(680);
        const extracted = buildSmartDemoExtraction();
        applyExtractedToForm(extracted);
        dom.previewWrap.classList.remove('is-scanning');
        setScanStatus(
          'Demo values filled! Tap any field to edit or connect a live Vision AI key in AI Scan Setup.',
          'success'
        );
        showToast('Receipt scanned (Demo Mode). Verify & tap Save!', 'magenta');
        return;
      }

      setScanStatus(`Scanning receipt via ${state.ocr.provider.toUpperCase()} Vision AI...`, 'scanning');
      const extracted = await callVisionOcrApi(base64, mimeType);
      applyExtractedToForm(extracted);
      dom.previewWrap.classList.remove('is-scanning');
      setScanStatus('Receipt extracted! Verify numbers below and tap Save Fill-Up Log.', 'success');
      showToast('Receipt data extracted cleanly!', 'cyan');
    } catch (err) {
      dom.previewWrap.classList.remove('is-scanning');
      setScanStatus(`Scan failed: ${err.message || 'Check AI setup or enter manually.'}`, 'error');
      showToast('Could not scan image. You can type values in 1 tap.', 'amber');
    }
  }

  async function runSampleReceiptScan() {
    const sample = buildSmartDemoExtraction();
    const syntheticImg = generateSampleReceiptImage(sample);
    showReceiptPreview(syntheticImg, true);
    setScanStatus('Scanning sample US gas pump receipt...', 'scanning');

    await wait(620);

    applyExtractedToForm(sample);
    dom.previewWrap.classList.remove('is-scanning');
    setScanStatus(
      `Extracted: ${sample.station} • ${sample.gallons.toFixed(3)} gal • $${sample.total.toFixed(2)} — tap Save!`,
      'success'
    );
    showToast('Sample receipt extracted! Tap "Save Fill-Up Log" to see live stats.', 'magenta');

    if (window.innerWidth < 768) {
      dom.fuelForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  function buildSmartDemoExtraction() {
    const template = SAMPLE_RECEIPTS[state.demoIndex % SAMPLE_RECEIPTS.length];
    state.demoIndex += 1;

    const latestOdo = getHighestOdometer();
    const suggestedOdo = latestOdo > 0 ? latestOdo + template.odoDelta : 54280;

    return {
      date: getTodayIsoDate(),
      station: template.station,
      gallons: template.gallons,
      total: template.total,
      odometer: suggestedOdo
    };
  }

  function loadFourSampleFillUps() {
    const today = new Date();
    let runningOdo = 53120;
    const offsetsDays = [24, 16, 8, 1];

    const demoEntries = SAMPLE_RECEIPTS.map((item, idx) => {
      if (idx > 0) runningOdo += item.odoDelta;
      const d = new Date(today);
      d.setDate(today.getDate() - offsetsDays[idx]);
      return {
        id: generateId(),
        date: formatIsoDate(d),
        station: item.station,
        gallons: item.gallons,
        total: item.total,
        odometer: runningOdo,
        isBusiness: idx !== 1, // 3 of 4 marked Gig/Business to showcase IRS estimate
        createdAt: Date.now() - (4 - idx) * 10000
      };
    });

    state.logs = [...demoEntries, ...state.logs];
    state.prefs.gigMode = true;
    saveLogs();
    savePrefs();
    syncPrefsToUI();
    renderAll();
    showToast('Loaded 4 realistic US fill-ups + Gig IRS preview!', 'magenta');
  }

  async function callVisionOcrApi(base64, mimeType) {
    const prompt =
      'Extract ONLY these 4 fields from this US gas pump receipt as strict JSON with no markdown or extra text: ' +
      '{"date":"YYYY-MM-DD","gallons":number,"total":number,"station":"string"}. ' +
      'Do NOT calculate MPG or taxes. If date is unreadable, return "". If station is unreadable, return "Gas Station".';

    let rawText = '';

    if (state.ocr.provider === 'gemini') {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(state.ocr.apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                { inline_data: { mime_type: mimeType, data: base64 } }
              ]
            }
          ],
          generationConfig: {
            temperature: 0,
            responseMimeType: 'application/json'
          }
        })
      });

      if (!res.ok) throw new Error(`Gemini API HTTP ${res.status}`);
      const data = await res.json();
      rawText =
        data &&
        data.candidates &&
        data.candidates[0] &&
        data.candidates[0].content &&
        data.candidates[0].content.parts &&
        data.candidates[0].content.parts[0] &&
        data.candidates[0].content.parts[0].text
          ? data.candidates[0].content.parts[0].text
          : '';
    } else if (state.ocr.provider === 'openai') {
      const url = state.ocr.endpoint || 'https://api.openai.com/v1/chat/completions';
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${state.ocr.apiKey}`
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          temperature: 0,
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: prompt },
                {
                  type: 'image_url',
                  image_url: { url: `data:${mimeType};base64,${base64}` }
                }
              ]
            }
          ]
        })
      });

      if (!res.ok) throw new Error(`Vision API HTTP ${res.status}`);
      const data = await res.json();
      rawText =
        data && data.choices && data.choices[0] && data.choices[0].message
          ? data.choices[0].message.content
          : '';
    } else if (state.ocr.provider === 'custom') {
      const headers = { 'Content-Type': 'application/json' };
      if (state.ocr.apiKey) headers.Authorization = `Bearer ${state.ocr.apiKey}`;
      const res = await fetch(state.ocr.endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({ imageBase64: base64, mimeType })
      });
      if (!res.ok) throw new Error(`Proxy HTTP ${res.status}`);
      const data = await res.json();
      return normalizeExtractedJson(data);
    }

    const cleaned = rawText.replace(/```json|```/gi, '').trim();
    const parsed = JSON.parse(cleaned);
    return normalizeExtractedJson(parsed);
  }

  function normalizeExtractedJson(obj) {
    const dateStr =
      typeof obj.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.date.trim())
        ? obj.date.trim()
        : getTodayIsoDate();
    const gallons = parseFloat(obj.gallons);
    const total = parseFloat(obj.total);
    const station =
      typeof obj.station === 'string' && obj.station.trim()
        ? obj.station.trim().slice(0, 40)
        : 'Gas Station';

    if (!Number.isFinite(gallons) || gallons <= 0 || !Number.isFinite(total) || total <= 0) {
      throw new Error('Could not read Gallons or Total ($) clearly.');
    }

    return {
      date: dateStr,
      gallons: Number(gallons.toFixed(3)),
      total: Number(total.toFixed(2)),
      station
    };
  }

  function applyExtractedToForm(data) {
    resetFormToCreateMode(false);
    dom.inputDate.value = data.date || getTodayIsoDate();
    dom.inputStation.value = data.station || '';
    dom.inputGallons.value = data.gallons ? Number(data.gallons).toFixed(3) : '';
    dom.inputTotal.value = data.total ? Number(data.total).toFixed(2) : '';
    if (data.odometer) {
      dom.inputOdometer.value = Math.round(data.odometer);
    }
    dom.inputBusinessTrip.checked = state.prefs.gigMode;
    updateLivePpgBadge();

    [dom.inputDate, dom.inputStation, dom.inputGallons, dom.inputTotal, dom.inputOdometer].forEach(
      (el) => {
        if (!el || !el.value) return;
        el.classList.remove('just-filled');
        void el.offsetWidth;
        el.classList.add('just-filled');
      }
    );
  }

  function showReceiptPreview(src, scanning) {
    dom.previewImg.src = src;
    dom.previewWrap.classList.remove('hidden');
    dom.previewWrap.classList.toggle('is-scanning', Boolean(scanning));
  }

  function clearReceiptPreview() {
    dom.previewImg.src = '';
    dom.previewWrap.classList.add('hidden');
    dom.previewWrap.classList.remove('is-scanning');
    setScanStatus('', '');
  }

  function setScanStatus(msg, tone) {
    dom.scanStatus.textContent = msg;
    dom.scanStatus.className = 'scan-status';
    if (tone) dom.scanStatus.classList.add(`is-${tone}`);
  }

  /* ========================================================================
     8. FORM CRUD (ADD, 1-CLICK EDIT, DELETE)
     ======================================================================== */
  function handleFormSubmit(e) {
    e.preventDefault();

    const date = dom.inputDate.value || getTodayIsoDate();
    const station = dom.inputStation.value.trim() || 'Gas Station';
    const gallons = parseFloat(dom.inputGallons.value);
    const total = parseFloat(dom.inputTotal.value);
    const odoRaw = dom.inputOdometer.value.trim();
    const odometer = odoRaw !== '' ? parseInt(odoRaw, 10) : null;
    const isBusiness = dom.inputBusinessTrip.checked;

    if (!Number.isFinite(gallons) || gallons <= 0) {
      showToast('Enter valid gallons pumped (e.g. 12.45).', 'amber');
      dom.inputGallons.focus();
      return;
    }

    if (!Number.isFinite(total) || total <= 0) {
      showToast('Enter valid total dollar amount paid.', 'amber');
      dom.inputTotal.focus();
      return;
    }

    if (odometer !== null && (!Number.isFinite(odometer) || odometer < 0)) {
      showToast('Enter a valid positive odometer reading.', 'amber');
      dom.inputOdometer.focus();
      return;
    }

    const editId = dom.editEntryId.value;

    if (editId) {
      const idx = state.logs.findIndex((item) => item.id === editId);
      if (idx !== -1) {
        state.logs[idx] = {
          ...state.logs[idx],
          date,
          station,
          gallons: Number(gallons.toFixed(3)),
          total: Number(total.toFixed(2)),
          odometer,
          isBusiness
        };
        saveLogs();
        resetFormToCreateMode();
        renderAll();
        showToast('Fill-up log updated!', 'cyan');
        return;
      }
    }

    const newLog = {
      id: generateId(),
      date,
      station,
      gallons: Number(gallons.toFixed(3)),
      total: Number(total.toFixed(2)),
      odometer,
      isBusiness,
      createdAt: Date.now()
    };

    state.logs.push(newLog);
    saveLogs();
    resetFormToCreateMode();
    clearReceiptPreview();
    renderAll();
    showToast(`Saved $${newLog.total.toFixed(2)} at ${newLog.station}!`, 'cyan');
  }

  function startEditEntry(id) {
    const entry = state.logs.find((item) => item.id === id);
    if (!entry) return;

    dom.editEntryId.value = entry.id;
    dom.inputDate.value = entry.date;
    dom.inputStation.value = entry.station;
    dom.inputGallons.value = entry.gallons;
    dom.inputTotal.value = entry.total;
    dom.inputOdometer.value = entry.odometer !== null && entry.odometer !== undefined ? entry.odometer : '';
    dom.inputBusinessTrip.checked = Boolean(entry.isBusiness);

    dom.formModeLabel.textContent = 'Editing Fill-Up Log';
    dom.btnSubmitEntry.querySelector('span').textContent = 'Update Fill-Up Log';
    dom.btnCancelEdit.classList.remove('hidden');
    updateLivePpgBadge();

    dom.fuelForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
    dom.inputTotal.focus();
  }

  function deleteEntry(id) {
    state.logs = state.logs.filter((item) => item.id !== id);
    if (dom.editEntryId.value === id) resetFormToCreateMode();
    saveLogs();
    renderAll();
    showToast('Fill-up log deleted.', 'amber');
  }

  function resetFormToCreateMode(clearFields = true) {
    dom.editEntryId.value = '';
    dom.formModeLabel.textContent = '2. Verify or Quick Log';
    dom.btnSubmitEntry.querySelector('span').textContent = 'Save Fill-Up Log';
    dom.btnCancelEdit.classList.add('hidden');

    if (clearFields) {
      dom.fuelForm.reset();
      setDefaultDate();
      dom.inputBusinessTrip.checked = state.prefs.gigMode;
    }
    updateLivePpgBadge();
  }

  function updateLivePpgBadge() {
    const gal = parseFloat(dom.inputGallons.value);
    const total = parseFloat(dom.inputTotal.value);
    if (Number.isFinite(gal) && gal > 0 && Number.isFinite(total) && total > 0) {
      dom.livePpgBadge.textContent = `$${(total / gal).toFixed(2)} / gal`;
    } else {
      dom.livePpgBadge.textContent = '$0.00 / gal';
    }
  }

  /* ========================================================================
     9. 100% FIXED JAVASCRIPT MATH ENGINE (NEVER LET AI DO MATH)
     ======================================================================== */
  function computeAnalytics() {
    // Sort chronologically ascending so odometer deltas are exact
    const chronological = [...state.logs].sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      if (a.odometer !== null && b.odometer !== null && a.odometer !== b.odometer) {
        return a.odometer - b.odometer;
      }
      return (a.createdAt || 0) - (b.createdAt || 0);
    });

    const now = new Date();
    const currentMonthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const currentMonthName = now.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });

    let monthlySpend = 0;
    let allTimeSpend = 0;
    let allTimeGallons = 0;
    let totalTrackedMiles = 0;
    let totalTrackedGallons = 0;
    let totalTrackedCost = 0;
    let businessFuelSpend = 0;
    let businessTrackedMiles = 0;

    let prevOdoLog = null;
    const mpgSegments = [];

    const enriched = chronological.map((log) => {
      const gallons = Number(log.gallons) || 0;
      const total = Number(log.total) || 0;
      const ppg = gallons > 0 ? total / gallons : 0;

      allTimeSpend += total;
      allTimeGallons += gallons;
      if (log.date && log.date.startsWith(currentMonthPrefix)) {
        monthlySpend += total;
      }
      if (log.isBusiness) {
        businessFuelSpend += total;
      }

      let milesDriven = null;
      let segmentMpg = null;
      let segmentCostPerMile = null;

      if (log.odometer !== null && log.odometer !== undefined && Number.isFinite(Number(log.odometer))) {
        const currentOdo = Number(log.odometer);
        if (prevOdoLog && currentOdo > prevOdoLog.odometer && gallons > 0) {
          milesDriven = currentOdo - prevOdoLog.odometer;
          segmentMpg = milesDriven / gallons;
          segmentCostPerMile = total / milesDriven;

          totalTrackedMiles += milesDriven;
          totalTrackedGallons += gallons;
          totalTrackedCost += total;
          mpgSegments.push({ id: log.id, mpg: segmentMpg, miles: milesDriven });

          if (log.isBusiness) {
            businessTrackedMiles += milesDriven;
          }
        }
        prevOdoLog = { odometer: currentOdo };
      }

      return {
        ...log,
        ppg,
        milesDriven,
        segmentMpg,
        segmentCostPerMile,
        isLowMpg: false
      };
    });

    const avgPpg = allTimeGallons > 0 ? allTimeSpend / allTimeGallons : 0;
    const avgMpg = totalTrackedGallons > 0 ? totalTrackedMiles / totalTrackedGallons : 0;
    const costPerMile = totalTrackedMiles > 0 ? totalTrackedCost / totalTrackedMiles : 0;

    // Detect unusual MPG drop on latest tracked fill-up vs prior average
    let lowMpgAlert = false;
    let latestMpg = null;

    if (mpgSegments.length > 0) {
      latestMpg = mpgSegments[mpgSegments.length - 1].mpg;

      if (mpgSegments.length >= 2) {
        const priorSegments = mpgSegments.slice(0, -1);
        const priorAvg =
          priorSegments.reduce((sum, seg) => sum + seg.mpg, 0) / priorSegments.length;

        if (priorAvg > 0 && latestMpg <= priorAvg * (1 - CONFIG.lowMpgDropThreshold)) {
          lowMpgAlert = true;
        }
      }
    }

    // Mark individual low-MPG items (>15% below overall average when >= 2 segments exist)
    if (mpgSegments.length >= 2 && avgMpg > 0) {
      enriched.forEach((item) => {
        if (item.segmentMpg !== null && item.segmentMpg <= avgMpg * (1 - CONFIG.lowMpgDropThreshold)) {
          item.isLowMpg = true;
        }
      });
    }

    // IRS Tax Deduction & Savings Estimate (Only active in Gig / Business Mode)
    const mileageDeduction = businessTrackedMiles * CONFIG.irsMileageRate;
    const actualFuelDeduction = businessFuelSpend;
    let bestDeduction = 0;
    let taxMethodLabel = 'Toggle Gig Mode to estimate';
    let taxBadgeText = 'Gig Mode Off';

    if (state.prefs.gigMode) {
      if (mileageDeduction > 0 && mileageDeduction >= actualFuelDeduction) {
        bestDeduction = mileageDeduction;
        taxBadgeText = 'IRS Mileage Est.';
        taxMethodLabel = `Est. $${mileageDeduction.toFixed(0)} write-off (${businessTrackedMiles.toLocaleString()} mi @ $${CONFIG.irsMileageRate.toFixed(2)})`;
      } else if (actualFuelDeduction > 0) {
        bestDeduction = actualFuelDeduction;
        taxBadgeText = 'Actual Fuel Est.';
        taxMethodLabel = `Est. $${actualFuelDeduction.toFixed(2)} business fuel logged`;
      } else {
        taxBadgeText = 'Gig Mode On';
        taxMethodLabel = 'Tag fill-ups as Gig / Business to estimate';
      }
    }

    const estimatedTaxSavings = bestDeduction * (Number(state.prefs.taxBracket) || 0.25);

    return {
      enrichedAsc: enriched,
      enrichedDesc: [...enriched].reverse(),
      currentMonthName,
      monthlySpend,
      allTimeSpend,
      avgPpg,
      avgMpg,
      latestMpg,
      lowMpgAlert,
      costPerMile,
      totalTrackedMiles,
      businessTrackedMiles,
      businessFuelSpend,
      bestDeduction,
      estimatedTaxSavings,
      taxBadgeText,
      taxMethodLabel
    };
  }

  /* ========================================================================
     10. RENDER DASHBOARD, ANIMATED COUNTERS, VISUAL BARS & LOG LEDGER
     ======================================================================== */
  function renderAll() {
    const metrics = computeAnalytics();
    renderKpis(metrics);
    renderVisualChart(metrics);
    renderFuelLedger(metrics);
  }

  function renderKpis(m) {
    dom.statMonthLabel.textContent = m.currentMonthName;
    animateCounter(
      dom.statMonthlySpend,
      'monthlySpend',
      m.monthlySpend,
      (v) => `$${v.toFixed(2)}`
    );
    dom.statAlltimeSpend.textContent = `$${m.allTimeSpend.toFixed(2)}`;

    // Real MPG + Low-MPG Alert
    if (m.avgMpg > 0) {
      animateCounter(dom.statRealMpg, 'realMpg', m.avgMpg, (v) => v.toFixed(1));
      dom.statMpgSub.textContent = m.latestMpg
        ? `Latest: ${m.latestMpg.toFixed(1)} MPG • Avg: ${m.avgMpg.toFixed(1)}`
        : `Rolling avg across tracked fills`;
    } else {
      state.kpiDisplayValues.realMpg = 0;
      dom.statRealMpg.textContent = '--.-';
      dom.statMpgSub.textContent = 'Add 2 odometer readings';
    }

    dom.mpgAlertBadge.classList.toggle('hidden', !m.lowMpgAlert);
    dom.mpgAlertBadge.classList.toggle('is-alert', m.lowMpgAlert);

    // Cost per Mile & Avg PPG
    dom.statAvgPpg.textContent = `$${m.avgPpg.toFixed(2)}/gal avg`;
    animateCounter(dom.statCostMile, 'costPerMile', m.costPerMile, (v) => `$${v.toFixed(2)}`);
    dom.statMilesTracked.textContent = `${m.totalTrackedMiles.toLocaleString()} tracked miles`;

    // Estimated IRS Tax Savings
    dom.statTaxBadge.textContent = m.taxBadgeText;
    dom.statTaxBadge.classList.toggle('is-active', state.prefs.gigMode);
    animateCounter(
      dom.statTaxSavings,
      'taxSavings',
      state.prefs.gigMode ? m.estimatedTaxSavings : 0,
      (v) => `$${v.toFixed(2)}`
    );
    dom.statTaxMethod.textContent = m.taxMethodLabel;
  }

  function animateCounter(el, key, target, formatter) {
    const startVal = state.kpiDisplayValues[key] || 0;
    const endVal = Number.isFinite(target) ? target : 0;

    if (Math.abs(endVal - startVal) < 0.005) {
      state.kpiDisplayValues[key] = endVal;
      el.textContent = formatter(endVal);
      return;
    }

    const duration = 380;
    const startTime = performance.now();

    function frame(now) {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = startVal + (endVal - startVal) * eased;
      el.textContent = formatter(current);

      if (progress < 1) {
        requestAnimationFrame(frame);
      } else {
        state.kpiDisplayValues[key] = endVal;
        el.textContent = formatter(endVal);
      }
    }

    requestAnimationFrame(frame);
  }

  function setChartMetric(metric) {
    state.prefs.chartMetric = metric;
    savePrefs();
    dom.chartTabSpend.classList.toggle('active', metric === 'spend');
    dom.chartTabSpend.setAttribute('aria-selected', String(metric === 'spend'));
    dom.chartTabMpg.classList.toggle('active', metric === 'mpg');
    dom.chartTabMpg.setAttribute('aria-selected', String(metric === 'mpg'));
    renderVisualChart(computeAnalytics());
  }

  function renderVisualChart(m) {
    const metric = state.prefs.chartMetric;
    const isMpg = metric === 'mpg';

    dom.chartSubtitle.textContent = isMpg
      ? 'Real-world MPG trend across odometer-tracked fill-ups'
      : 'Recent fill-up spend comparison ($ USD)';

    const sourceData = isMpg
      ? m.enrichedAsc.filter((item) => item.segmentMpg !== null).slice(-8)
      : m.enrichedAsc.slice(-8);

    if (sourceData.length === 0) {
      dom.visualChartBars.innerHTML = '';
      dom.visualChartBars.classList.add('hidden');
      dom.chartEmptyState.classList.remove('hidden');
      dom.chartEmptyState.innerHTML = isMpg
        ? 'Add odometer readings on at least <strong>2 fill-ups</strong> to unlock your Real MPG trend chart.'
        : 'Log your first gas receipt or tap <strong>Try Sample Receipt</strong> to visualize fuel spend &amp; real MPG trends.';
      return;
    }

    dom.visualChartBars.classList.remove('hidden');
    dom.chartEmptyState.classList.add('hidden');

    const values = sourceData.map((d) => (isMpg ? d.segmentMpg : d.total));
    const maxVal = Math.max(...values, 1);

    dom.visualChartBars.innerHTML = sourceData
      .map((item) => {
        const val = isMpg ? item.segmentMpg : item.total;
        const pct = Math.max(12, Math.round((val / maxVal) * 100));
        const label = isMpg ? `${val.toFixed(1)}` : `$${val.toFixed(0)}`;
        const fillClass = isMpg
          ? item.isLowMpg
            ? 'chart-bar-fill is-low'
            : 'chart-bar-fill is-mpg'
          : 'chart-bar-fill';

        return `
          <div class="chart-bar-col" title="${escapeHtml(item.station)} — ${formatShortDate(item.date)}">
            <span class="chart-bar-val">${label}</span>
            <div class="chart-bar-track">
              <div class="${fillClass}" style="height: ${pct}%"></div>
            </div>
            <span class="chart-bar-date">${formatShortDate(item.date)}</span>
          </div>
        `;
      })
      .join('');
  }

  function renderFuelLedger(m) {
    const count = m.enrichedDesc.length;
    dom.logCountBadge.textContent = `${count} ${count === 1 ? 'log' : 'logs'}`;

    if (count === 0) {
      dom.fuelLogList.innerHTML = '';
      dom.logEmptyState.classList.remove('hidden');
      return;
    }

    dom.logEmptyState.classList.add('hidden');

    dom.fuelLogList.innerHTML = m.enrichedDesc
      .map((item) => {
        const gigBadge = item.isBusiness
          ? '<span class="log-badge-gig">Gig / Tax</span>'
          : '';
        const mpgBadge =
          item.segmentMpg !== null
            ? `<span class="log-badge-mpg ${item.isLowMpg ? 'is-low' : ''}">${item.segmentMpg.toFixed(1)} MPG</span>`
            : '';
        const odoText =
          item.odometer !== null && item.odometer !== undefined
            ? ` &bull; Odo: ${Number(item.odometer).toLocaleString()} mi`
            : '';
        const cpmText =
          item.segmentCostPerMile !== null
            ? ` &bull; $${item.segmentCostPerMile.toFixed(2)}/mi`
            : '';

        return `
          <article class="log-item">
            <div class="log-item-main">
              <div class="log-item-top">
                <span class="log-station">${escapeHtml(item.station)}</span>
                <span class="log-date">${formatShortDate(item.date)}</span>
                ${mpgBadge}
                ${gigBadge}
              </div>
              <div class="log-sub-stats">
                ${item.gallons.toFixed(3)} gal @ $${item.ppg.toFixed(2)}/gal${odoText}${cpmText}
              </div>
            </div>

            <div class="log-item-stats">
              <span class="log-price">$${item.total.toFixed(2)}</span>
              <div class="log-item-actions">
                <button type="button" class="log-action-btn log-action-edit" data-edit-id="${escapeHtml(item.id)}">Edit</button>
                <button type="button" class="log-action-btn log-action-delete" data-delete-id="${escapeHtml(item.id)}" aria-label="Delete log">Del</button>
              </div>
            </div>
          </article>
        `;
      })
      .join('');
  }

  /* ========================================================================
     11. 1-CLICK CSV / EXCEL EXPORT (CPA & TAX-PREP READY)
     ======================================================================== */
  function exportCsvFile() {
    const m = computeAnalytics();
    if (m.enrichedAsc.length === 0) {
      showToast('Log at least one fill-up before exporting CSV.', 'amber');
      return;
    }

    const headers = [
      'Date',
      'Station',
      'Gallons',
      'Price_Per_Gallon_USD',
      'Total_Paid_USD',
      'Odometer_Miles',
      'Miles_Driven',
      'Real_MPG',
      'Cost_Per_Mile_USD',
      'Trip_Type',
      'Est_IRS_Mileage_WriteOff_USD'
    ];

    const rows = m.enrichedAsc.map((item) => {
      const estWriteOff =
        item.isBusiness && item.milesDriven
          ? (item.milesDriven * CONFIG.irsMileageRate).toFixed(2)
          : '';
      return [
        item.date,
        item.station,
        item.gallons.toFixed(3),
        item.ppg.toFixed(3),
        item.total.toFixed(2),
        item.odometer !== null && item.odometer !== undefined ? item.odometer : '',
        item.milesDriven !== null ? item.milesDriven : '',
        item.segmentMpg !== null ? item.segmentMpg.toFixed(2) : '',
        item.segmentCostPerMile !== null ? item.segmentCostPerMile.toFixed(3) : '',
        item.isBusiness ? 'Gig/Business' : 'Personal',
        estWriteOff
      ]
        .map(csvEscape)
        .join(',');
    });

    // Summary row for CPA convenience
    const summaryRow = [
      'TOTAL / AVG',
      `${m.enrichedAsc.length} Fill-Ups`,
      m.enrichedAsc.reduce((s, r) => s + r.gallons, 0).toFixed(3),
      m.avgPpg.toFixed(3),
      m.allTimeSpend.toFixed(2),
      '',
      m.totalTrackedMiles,
      m.avgMpg > 0 ? m.avgMpg.toFixed(2) : '',
      m.costPerMile > 0 ? m.costPerMile.toFixed(3) : '',
      `Gig Fuel: $${m.businessFuelSpend.toFixed(2)}`,
      m.bestDeduction > 0 ? m.bestDeduction.toFixed(2) : ''
    ]
      .map(csvEscape)
      .join(',');

    // UTF-8 BOM ensures clean display in Microsoft Excel & Google Sheets
    const csvContent = `\uFEFF${headers.join(',')}\n${rows.join('\n')}\n${summaryRow}\n`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = `CarDeskUS-Gas-Log-${getTodayIsoDate()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    showToast('Exported Excel-ready CSV backup!', 'cyan');
  }

  function csvEscape(val) {
    let str = String(val === null || val === undefined ? '' : val);
    // Neutralize Excel formula injection
    if (/^[=+\-@]/.test(str)) str = `'${str}`;
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  /* ========================================================================
     12. MODALS, UI SYNC & TOAST NOTIFICATIONS
     ======================================================================== */
  function syncPrefsToUI() {
    dom.gigModeToggle.checked = Boolean(state.prefs.gigMode);
    dom.inputBusinessTrip.checked = Boolean(state.prefs.gigMode);
    dom.gigSettingsBar.classList.toggle('hidden', !state.prefs.gigMode);
    dom.irsRateDisplay.textContent = `$${CONFIG.irsMileageRate.toFixed(2)}/mi`;
    dom.inputTaxBracket.value = String(state.prefs.taxBracket || 0.25);

    const metric = state.prefs.chartMetric || 'spend';
    dom.chartTabSpend.classList.toggle('active', metric === 'spend');
    dom.chartTabSpend.setAttribute('aria-selected', String(metric === 'spend'));
    dom.chartTabMpg.classList.toggle('active', metric === 'mpg');
    dom.chartTabMpg.setAttribute('aria-selected', String(metric === 'mpg'));
  }

  function syncOcrUI() {
    dom.ocrProvider.value = state.ocr.provider || 'demo';
    dom.ocrApiKey.value = state.ocr.apiKey || '';
    dom.ocrEndpoint.value = state.ocr.endpoint || '';
    toggleOcrModalFields();

    const isLive = state.ocr.provider !== 'demo';
    dom.ocrModePill.textContent = isLive ? `${state.ocr.provider.toUpperCase()} Live` : 'Demo Ready';
    dom.ocrModePill.classList.toggle('is-live', isLive);
  }

  function toggleOcrModalFields() {
    const provider = dom.ocrProvider.value;
    dom.ocrKeyGroup.classList.toggle('hidden', provider === 'demo');
    dom.ocrEndpointGroup.classList.toggle(
      'hidden',
      provider !== 'custom' && provider !== 'openai'
    );
  }

  function openModal(modalId) {
    const target = $(modalId);
    if (!target) return;
    dom.modalBackdrop.querySelectorAll('.modal-dialog').forEach((dlg) => {
      dlg.classList.add('hidden');
    });
    target.classList.remove('hidden');
    dom.modalBackdrop.classList.remove('hidden');
    dom.modalBackdrop.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  function closeAllModals() {
    dom.modalBackdrop.classList.add('hidden');
    dom.modalBackdrop.setAttribute('aria-hidden', 'true');
    dom.modalBackdrop.querySelectorAll('.modal-dialog').forEach((dlg) => {
      dlg.classList.add('hidden');
    });
    document.body.style.overflow = '';
  }

  function showToast(message, tone = 'cyan') {
    const toast = document.createElement('div');
    toast.className = `toast ${tone === 'magenta' ? 'toast-magenta' : tone === 'amber' ? 'toast-amber' : ''}`;
    toast.textContent = message;
    dom.toastContainer.appendChild(toast);

    window.setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(8px)';
      toast.style.transition = 'opacity 220ms ease, transform 220ms ease';
      window.setTimeout(() => toast.remove(), 240);
    }, 3200);
  }

  /* ========================================================================
     13. UTILITIES (DATE, IMAGE COMPRESSION, SYNTHETIC DEMO RECEIPT, ESCAPE)
     ======================================================================== */
  function setDefaultDate() {
    dom.inputDate.value = getTodayIsoDate();
  }

  function getTodayIsoDate() {
    return formatIsoDate(new Date());
  }

  function formatIsoDate(dateObj) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function formatShortDate(isoStr) {
    if (!isoStr) return '';
    const parts = isoStr.split('-');
    if (parts.length !== 3) return isoStr;
    const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  function getHighestOdometer() {
    return state.logs.reduce((max, item) => {
      const val = Number(item.odometer);
      return Number.isFinite(val) && val > max ? val : max;
    }, 0);
  }

  function generateId() {
    return `log_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function wait(ms) {
    return new Promise((resolve) => window.setTimeout(resolve, ms));
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function compressImageToBase64(file, maxDim, quality) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read file'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Unsupported image format'));
        img.onload = () => {
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            const ratio = Math.min(maxDim / width, maxDim / height);
            width = Math.round(width * ratio);
            height = Math.round(height * ratio);
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);

          const mimeType = 'image/jpeg';
          const dataUrl = canvas.toDataURL(mimeType, quality);
          const base64 = dataUrl.split(',')[1];
          resolve({ dataUrl, base64, mimeType });
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function generateSampleReceiptImage(sample) {
    const canvas = document.createElement('canvas');
    canvas.width = 520;
    canvas.height = 280;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#090f24';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Thermal receipt slip
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(80, 18, 360, 244);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(sample.station.toUpperCase(), 260, 54);

    ctx.font = '14px monospace';
    ctx.fillStyle = '#334155';
    ctx.fillText('PUMP #07  •  UNLEADED REGULAR', 260, 82);
    ctx.fillText('--------------------------------', 260, 106);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 16px monospace';
    ctx.fillText(`DATE:      ${sample.date}`, 110, 136);
    ctx.fillText(`GALLONS:   ${sample.gallons.toFixed(3)} GAL`, 110, 166);
    ctx.fillText(`PRICE/GAL: $${(sample.total / sample.gallons).toFixed(3)}`, 110, 196);

    ctx.font = 'bold 20px monospace';
    ctx.fillText(`TOTAL USD: $${sample.total.toFixed(2)}`, 110, 234);

    return canvas.toDataURL('image/png');
  }

  /* Boot App */
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
