'use strict';

/* =======================================================
   STORAGE MODULE
======================================================= */
const Storage = (() => {
  const BUDGETS_KEY  = 'oficinaPro_budgets';
  const SETTINGS_KEY = 'oficinaPro_settings';

  const getBudgets = () => {
    try {
      return JSON.parse(localStorage.getItem(BUDGETS_KEY) || '[]');
    } catch { return []; }
  };

  const saveBudgets = (budgets) => {
    localStorage.setItem(BUDGETS_KEY, JSON.stringify(budgets));
  };

  const upsertBudget = (budget) => {
    const budgets = getBudgets();
    const idx = budgets.findIndex(b => b.id === budget.id);
    if (idx >= 0) budgets[idx] = budget;
    else budgets.unshift(budget);
    saveBudgets(budgets);
  };

  const deleteBudget = (id) => {
    saveBudgets(getBudgets().filter(b => b.id !== id));
  };

  const getSettings = () => {
    try {
      return JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
    } catch { return {}; }
  };

  const saveSettings = (settings) => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  };

  return { getBudgets, saveBudgets, upsertBudget, deleteBudget, getSettings, saveSettings };
})();

/* =======================================================
   UTILITIES MODULE
======================================================= */
const Utils = (() => {
  /** Generate unique ID */
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  /** Format cents (integer) to BRL string: 1050 → "R$ 10,50" */
  const centsToReal = (cents) => {
    return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  };

  /** Parse currency string to cents: "10,50" → 1050 */
  const realToCents = (str) => {
    const clean = String(str).replace(/[^0-9,]/g, '').replace(',', '.');
    return Math.round(parseFloat(clean || 0) * 100);
  };

  /** Format date to pt-BR */
  const formatDate = (isoStr) => {
    const d = new Date(isoStr);
    return d.toLocaleDateString('pt-BR');
  };

  /** CPF mask: 12345678900 → 123.456.789-00 */
  const maskCpf = (v) => {
    v = v.replace(/\D/g, '');
    if (v.length <= 11) {
      v = v.replace(/(\d{3})(\d)/, '$1.$2');
      v = v.replace(/(\d{3})(\d)/, '$1.$2');
      v = v.replace(/(\d{3})(\d{1,2})$/, '$1-$2');
    } else {
      v = v.replace(/^(\d{2})(\d)/, '$1.$2');
      v = v.replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3');
      v = v.replace(/\.(\d{3})(\d)/, '.$1/$2');
      v = v.replace(/(\d{4})(\d)/, '$1-$2');
    }
    return v;
  };

  /** Phone mask: 11999999999 → (11) 99999-9999 */
  const maskPhone = (v) => {
    v = v.replace(/\D/g, '');
    v = v.replace(/^(\d{2})(\d)/, '($1) $2');
    v = v.replace(/(\d{5})(\d{4})$/, '$1-$2');
    return v;
  };

  return { uid, centsToReal, realToCents, formatDate, maskCpf, maskPhone };
})();

/* =======================================================
   TOAST MODULE
======================================================= */
const Toast = (() => {
  const container = document.getElementById('toastContainer');

  const svgCheck  = `<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;
  const svgTrash  = `<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/></svg>`;
  const svgInfo   = `<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>`;

  const show = (message, type = 'success', duration = 3000) => {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    const icon = type === 'success' ? svgCheck : type === 'error' ? svgTrash : svgInfo;
    toast.innerHTML = `${icon}<span>${message}</span>`;
    container.appendChild(toast);

    setTimeout(() => {
      toast.classList.add('out');
      toast.addEventListener('animationend', () => toast.remove());
    }, duration);
  };

  return { show };
})();

/* =======================================================
   UI MODULE
======================================================= */
const UI = (() => {
  /* ---- State ---- */
  let currentFilter = 'all';
  let searchQuery   = '';
  let pendingDeleteId = null;

  /* ---- DOM refs ---- */
  const budgetsGrid     = document.getElementById('budgetsGrid');
  const modalOverlay    = document.getElementById('modalOverlay');
  const modal           = document.getElementById('modal');
  const modalTitle      = document.getElementById('modalTitle');
  const editingIdInput  = document.getElementById('editingId');
  const itemsList       = document.getElementById('itemsList');
  const totalDisplay    = document.getElementById('totalDisplay');
  const confirmOverlay  = document.getElementById('confirmOverlay');
  const searchInput     = document.getElementById('searchInput');

  /* ---- Render Dashboard Cards ---- */
  const renderCards = () => {
    const budgets = Storage.getBudgets();
    let filtered = budgets;

    if (currentFilter !== 'all') {
      filtered = filtered.filter(b => b.status === currentFilter);
    }

    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      filtered = filtered.filter(b =>
        b.client.name.toLowerCase().includes(q) ||
        b.vehicle.plate.toLowerCase().includes(q)
      );
    }

    // Stats
    const totalCount   = budgets.length;
    const totalRevCents = budgets.reduce((sum, b) => sum + b.totalCents, 0);
    const pendingCount = budgets.filter(b => b.status === 'Pendente').length;
    const ticketCents  = totalCount ? Math.round(totalRevCents / totalCount) : 0;

    document.getElementById('stat-total').textContent   = totalCount;
    document.getElementById('stat-revenue').textContent = Utils.centsToReal(totalRevCents).replace('R$\u00a0', 'R$');
    document.getElementById('stat-pending').textContent = pendingCount;
    document.getElementById('stat-ticket').textContent  = Utils.centsToReal(ticketCents).replace('R$\u00a0', 'R$');

    // Cards
    if (filtered.length === 0) {
      budgetsGrid.innerHTML = `
        <div class="empty-state">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
          <h3>Nenhum orçamento encontrado</h3>
          <p>Clique em "Novo Orçamento" para começar</p>
        </div>`;
      return;
    }

    budgetsGrid.innerHTML = filtered.map(b => `
      <article class="budget-card" data-status="${b.status}" data-id="${b.id}">
        <div class="card-header">
          <div class="client-name">${escapeHtml(b.client.name)}</div>
          <span class="status-badge badge-${b.status}">${b.status}</span>
        </div>
        <div class="card-meta">
          <span class="meta-item">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="1" y="3" width="15" height="13"/><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>
            <span class="plate-badge">${escapeHtml(b.vehicle.plate)}</span>
          </span>
          <span class="meta-item">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
            ${Utils.formatDate(b.createdAt)}
          </span>
        </div>
        <div class="card-value">
          <div>
            <div class="value-label">Total</div>
            <div>
              <span class="value-currency">R$</span>
              <span class="value-amount">${(b.totalCents / 100).toLocaleString('pt-BR', {minimumFractionDigits:2})}</span>
            </div>
          </div>
        </div>
        <div class="card-divider"></div>
        <div class="card-actions">
          <button class="btn-action edit" onclick="UI.openEdit('${b.id}')">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
            Editar
          </button>
          <button class="btn-action delete" onclick="UI.confirmDelete('${b.id}')">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>
            Excluir
          </button>
          <button class="btn-action pdf" onclick="Logic.generatePdf('${b.id}')">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
            PDF
          </button>
        </div>
      </article>
    `).join('');
  };

  /* ---- Modal ---- */
  const openModal = (budget = null) => {
    clearForm();
    if (budget) {
      modalTitle.textContent = 'Editar Orçamento';
      editingIdInput.value = budget.id;
      fillForm(budget);
    } else {
      modalTitle.textContent = 'Novo Orçamento';
      editingIdInput.value = '';
      addItemRow(); // start with one empty row
    }
    modalOverlay.classList.add('open');
    document.body.style.overflow = 'hidden';
    setTimeout(() => document.getElementById('clientName').focus(), 300);
  };

  const closeModal = () => {
    modalOverlay.classList.remove('open');
    document.body.style.overflow = '';
  };

  const openEdit = (id) => {
    const budget = Storage.getBudgets().find(b => b.id === id);
    if (budget) openModal(budget);
  };

  /* ---- Form ---- */
  const clearForm = () => {
    ['clientName','clientCpf','clientPhone','clientEmail',
     'vehiclePlate','vehicleModel','vehicleYear','vehicleBrand','vehicleKm',
     'budgetNotes'].forEach(id => document.getElementById(id).value = '');
    document.getElementById('budgetStatus').value = 'Pendente';
    itemsList.innerHTML = '';
    updateTotal();
  };

  const fillForm = (b) => {
    document.getElementById('clientName').value   = b.client.name    || '';
    document.getElementById('clientCpf').value    = b.client.cpf     || '';
    document.getElementById('clientPhone').value  = b.client.phone   || '';
    document.getElementById('clientEmail').value  = b.client.email   || '';
    document.getElementById('vehiclePlate').value = b.vehicle.plate  || '';
    document.getElementById('vehicleModel').value = b.vehicle.model  || '';
    document.getElementById('vehicleYear').value  = b.vehicle.year   || '';
    document.getElementById('vehicleBrand').value = b.vehicle.brand  || '';
    document.getElementById('vehicleKm').value    = b.vehicle.km     || '';
    document.getElementById('budgetStatus').value = b.status         || 'Pendente';
    document.getElementById('budgetNotes').value  = b.notes          || '';

    itemsList.innerHTML = '';
    (b.items || []).forEach(item => addItemRow(item));
    updateTotal();
  };

  /* ---- Item rows ---- */
  const addItemRow = (item = null) => {
    const row = document.createElement('div');
    row.className = 'item-row';

    const descVal  = item ? item.description : '';
    const qtyVal   = item ? item.quantity    : '1';
    const unitCents = item ? item.unitCents  : 0;
    const unitStr  = unitCents ? (unitCents / 100).toFixed(2).replace('.', ',') : '';

    row.innerHTML = `
      <input type="text"   class="form-input item-desc"  placeholder="Descrição do serviço/peça" value="${escapeHtml(descVal)}" />
      <input type="number" class="form-input item-qty"   placeholder="1" min="0.01" step="0.01" value="${qtyVal}" />
      <input type="text"   class="form-input item-unit"  placeholder="0,00" value="${unitStr}" />
      <button class="btn-remove-item" title="Remover item">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
      </button>
    `;

    row.querySelector('.btn-remove-item').addEventListener('click', () => {
      row.remove();
      updateTotal();
    });

    row.querySelectorAll('.item-qty, .item-unit').forEach(inp => {
      inp.addEventListener('input', updateTotal);
    });

    // Currency mask on unit price
    const unitInput = row.querySelector('.item-unit');
    unitInput.addEventListener('blur', () => {
      const cents = Utils.realToCents(unitInput.value);
      unitInput.value = cents ? (cents / 100).toFixed(2).replace('.', ',') : '';
    });

    itemsList.appendChild(row);
    updateTotal();
  };

  const updateTotal = () => {
    let totalCents = 0;
    itemsList.querySelectorAll('.item-row').forEach(row => {
      const qty   = parseFloat(row.querySelector('.item-qty').value  || 0);
      const cents = Utils.realToCents(row.querySelector('.item-unit').value);
      totalCents += Math.round(qty * cents);
    });
    totalDisplay.textContent = Utils.centsToReal(totalCents);
    totalDisplay.dataset.cents = totalCents;
  };

  /* ---- Collect form data ---- */
  const collectFormData = () => {
    const items = [];
    itemsList.querySelectorAll('.item-row').forEach(row => {
      const desc  = row.querySelector('.item-desc').value.trim();
      const qty   = parseFloat(row.querySelector('.item-qty').value  || 0);
      const cents = Utils.realToCents(row.querySelector('.item-unit').value);
      if (desc || qty || cents) {
        items.push({ description: desc, quantity: qty, unitCents: cents, subtotalCents: Math.round(qty * cents) });
      }
    });

    const totalCents = parseInt(totalDisplay.dataset.cents || 0);

    return {
      id:         editingIdInput.value || Utils.uid(),
      createdAt:  editingIdInput.value
                    ? (Storage.getBudgets().find(b => b.id === editingIdInput.value)?.createdAt || new Date().toISOString())
                    : new Date().toISOString(),
      updatedAt:  new Date().toISOString(),
      status:     document.getElementById('budgetStatus').value,
      notes:      document.getElementById('budgetNotes').value.trim(),
      totalCents,
      client: {
        name:  document.getElementById('clientName').value.trim(),
        cpf:   document.getElementById('clientCpf').value.trim(),
        phone: document.getElementById('clientPhone').value.trim(),
        email: document.getElementById('clientEmail').value.trim(),
      },
      vehicle: {
        plate: document.getElementById('vehiclePlate').value.trim().toUpperCase(),
        model: document.getElementById('vehicleModel').value.trim(),
        year:  document.getElementById('vehicleYear').value.trim(),
        brand: document.getElementById('vehicleBrand').value.trim(),
        km:    document.getElementById('vehicleKm').value.trim(),
      },
      items,
    };
  };

  /* ---- Delete confirm ---- */
  const confirmDelete = (id) => {
    pendingDeleteId = id;
    confirmOverlay.classList.add('open');
  };

  const executeDelete = () => {
    if (!pendingDeleteId) return;
    Storage.deleteBudget(pendingDeleteId);
    pendingDeleteId = null;
    confirmOverlay.classList.remove('open');
    renderCards();
    Toast.show('Orçamento excluído com sucesso.', 'error');
  };

  /* ---- Reports ---- */
  const renderReports = () => {
    const budgets = Storage.getBudgets();
    const total   = budgets.length;
    const rev     = budgets.reduce((s, b) => s + b.totalCents, 0);
    const ticket  = total ? Math.round(rev / total) : 0;

    document.getElementById('rep-vehicles').textContent = total;
    document.getElementById('rep-revenue').textContent  = Utils.centsToReal(rev);
    document.getElementById('rep-ticket').textContent   = Utils.centsToReal(ticket);

    const statuses = ['Pendente','Aprovado','Finalizado','Cancelado'];
    const colors   = {
      Pendente:   'var(--status-pending)',
      Aprovado:   'var(--status-approved)',
      Finalizado: 'var(--status-done)',
      Cancelado:  'var(--status-canceled)',
    };

    const breakdown = document.getElementById('statusBreakdown');
    breakdown.innerHTML = statuses.map(s => {
      const count = budgets.filter(b => b.status === s).length;
      const pct   = total ? Math.round((count / total) * 100) : 0;
      return `
        <div class="status-row">
          <span class="status-row-label">${s}</span>
          <div class="status-bar-track">
            <div class="status-bar-fill" style="width:${pct}%; background:${colors[s]};"></div>
          </div>
          <span class="status-row-count">${count}</span>
        </div>
      `;
    }).join('');
  };

  /* ---- Settings ---- */
  const loadSettings = () => {
    const s = Storage.getSettings();
    document.getElementById('sName').value    = s.name    || '';
    document.getElementById('sCnpj').value    = s.cnpj    || '';
    document.getElementById('sPhone').value   = s.phone   || '';
    document.getElementById('sEmail').value   = s.email   || '';
    document.getElementById('sAddress').value = s.address || '';
    document.getElementById('sNotes').value   = s.notes   || '';
    document.getElementById('workshopNameDisplay').textContent = s.name || 'Minha Oficina';
  };

  /* ---- Navigation ---- */
  const navigateTo = (pageId) => {
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));
    document.getElementById(`page-${pageId}`).classList.add('active');
    document.querySelector(`[data-page="${pageId}"]`).classList.add('active');

    const titles = { dashboard: 'Painel de Orçamentos', reports: 'Relatórios', settings: 'Configurações da Oficina' };
    document.getElementById('topbarTitle').textContent = titles[pageId] || '';

    if (pageId === 'reports')  renderReports();
    if (pageId === 'settings') loadSettings();
  };

  /* ---- Helpers ---- */
  const escapeHtml = (str) => {
    return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  };

  /* ---- Init bindings ---- */
  const init = () => {
    // Nav
    document.querySelectorAll('.nav-link').forEach(btn => {
      btn.addEventListener('click', () => navigateTo(btn.dataset.page));
    });

    // New budget button
    document.getElementById('btnNewBudget').addEventListener('click', () => openModal());

    // Modal close
    document.getElementById('modalClose').addEventListener('click', closeModal);
    document.getElementById('modalCancelBtn').addEventListener('click', closeModal);
    modalOverlay.addEventListener('click', (e) => { if (e.target === modalOverlay) closeModal(); });

    // ESC key
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (confirmOverlay.classList.contains('open')) {
          confirmOverlay.classList.remove('open');
        } else {
          closeModal();
        }
      }
    });

    // Add item
    document.getElementById('btnAddItem').addEventListener('click', () => addItemRow());

    // Submit form
    document.getElementById('btnSubmitBudget').addEventListener('click', () => Logic.saveBudget());

    // Confirm delete
    document.getElementById('confirmDelete').addEventListener('click', executeDelete);
    document.getElementById('confirmCancel').addEventListener('click', () => {
      pendingDeleteId = null;
      confirmOverlay.classList.remove('open');
    });

    // Search
    searchInput.addEventListener('input', (e) => {
      searchQuery = e.target.value.trim();
      renderCards();
    });

    // Filter tabs
    document.getElementById('filterTabs').addEventListener('click', (e) => {
      const tab = e.target.closest('.filter-tab');
      if (!tab) return;
      document.querySelectorAll('.filter-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      currentFilter = tab.dataset.filter;
      renderCards();
    });

    // Input masks
    document.getElementById('clientCpf').addEventListener('input', function() {
      this.value = Utils.maskCpf(this.value);
    });
    document.getElementById('clientPhone').addEventListener('input', function() {
      this.value = Utils.maskPhone(this.value);
    });
    document.getElementById('vehiclePlate').addEventListener('input', function() {
      this.value = this.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 7);
      // Format: ABC1234 → ABC-1234
      if (this.value.length > 3) this.value = this.value.slice(0,3) + '-' + this.value.slice(3);
    });

    // Settings save
    document.getElementById('btnSaveSettings').addEventListener('click', () => Logic.saveSettings());

    // Date
    document.getElementById('currentDate').textContent = new Date().toLocaleDateString('pt-BR', {
      weekday: 'short', day: '2-digit', month: 'short', year: 'numeric'
    });

    // Initial render
    renderCards();
  };

  return { init, renderCards, openEdit, confirmDelete, openModal };
})();

/* =======================================================
   BUSINESS LOGIC MODULE
======================================================= */
const Logic = (() => {
  const saveBudget = () => {
    const budget = collectData();
    if (!budget.client.name) {
      Toast.show('Informe o nome do cliente.', 'error');
      document.getElementById('clientName').focus();
      return;
    }
    if (!budget.vehicle.plate) {
      Toast.show('Informe a placa do veículo.', 'error');
      document.getElementById('vehiclePlate').focus();
      return;
    }

    Storage.upsertBudget(budget);
    const isEdit = !!document.getElementById('editingId').value;
    closeModalHelper();
    UI.renderCards();
    Toast.show(isEdit ? 'Orçamento atualizado!' : 'Orçamento salvo com sucesso!', 'success');
  };

  const collectData = () => {
    // Re-use UI's collector through a shared approach
    const itemsList    = document.getElementById('itemsList');
    const totalDisplay = document.getElementById('totalDisplay');
    const items = [];

    itemsList.querySelectorAll('.item-row').forEach(row => {
      const desc  = row.querySelector('.item-desc').value.trim();
      const qty   = parseFloat(row.querySelector('.item-qty').value  || 0);
      const cents = parseCents(row.querySelector('.item-unit').value);
      if (desc || qty || cents) {
        items.push({ description: desc, quantity: qty, unitCents: cents, subtotalCents: Math.round(qty * cents) });
      }
    });

    const editingId = document.getElementById('editingId').value;
    const existing  = editingId ? Storage.getBudgets().find(b => b.id === editingId) : null;

    return {
      id:         editingId || uid(),
      createdAt:  existing?.createdAt || new Date().toISOString(),
      updatedAt:  new Date().toISOString(),
      status:     document.getElementById('budgetStatus').value,
      notes:      document.getElementById('budgetNotes').value.trim(),
      totalCents: parseInt(totalDisplay.dataset.cents || 0),
      client: {
        name:  document.getElementById('clientName').value.trim(),
        cpf:   document.getElementById('clientCpf').value.trim(),
        phone: document.getElementById('clientPhone').value.trim(),
        email: document.getElementById('clientEmail').value.trim(),
      },
      vehicle: {
        plate: document.getElementById('vehiclePlate').value.trim().toUpperCase(),
        model: document.getElementById('vehicleModel').value.trim(),
        year:  document.getElementById('vehicleYear').value.trim(),
        brand: document.getElementById('vehicleBrand').value.trim(),
        km:    document.getElementById('vehicleKm').value.trim(),
      },
      items,
    };
  };

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const parseCents = (str) => {
    const clean = String(str).replace(/[^0-9,]/g, '').replace(',', '.');
    return Math.round(parseFloat(clean || 0) * 100);
  };

  const closeModalHelper = () => {
    document.getElementById('modalOverlay').classList.remove('open');
    document.body.style.overflow = '';
  };

  /* ---- PDF Generation ---- */
  const generatePdf = (id) => {
    const budget   = Storage.getBudgets().find(b => b.id === id);
    if (!budget) return;

    const settings = Storage.getSettings();
    const template = document.getElementById('pdfTemplate');
    const workshopName = settings.name    || 'Oficina Mecânica';
    const workshopAddr = settings.address || '';
    const workshopPhone= settings.phone   || '';
    const workshopNotes= settings.notes   || 'Garantia de 90 dias em peças e mão de obra.';

    const docNum = budget.id.toUpperCase().slice(-6);
    const dateStr = new Date(budget.createdAt).toLocaleDateString('pt-BR');

    const itemsRows = (budget.items || []).map((item, i) => `
      <tr>
        <td>${i + 1}</td>
        <td>${item.description}</td>
        <td>${item.quantity}</td>
        <td class="text-right">${(item.unitCents / 100).toLocaleString('pt-BR', {style:'currency',currency:'BRL'})}</td>
        <td class="text-right">${(item.subtotalCents / 100).toLocaleString('pt-BR', {style:'currency',currency:'BRL'})}</td>
      </tr>
    `).join('');

    template.innerHTML = `
      <div class="pdf-header">
        <div class="pdf-logo-area">
          <h1>Oficina<span>PRO</span></h1>
          <p>${workshopName}</p>
          ${workshopAddr  ? `<p>${workshopAddr}</p>`  : ''}
          ${workshopPhone ? `<p>Tel: ${workshopPhone}</p>` : ''}
        </div>
        <div class="pdf-doc-info">
          <h2>ORÇAMENTO</h2>
          <p><strong>Nº:</strong> #${docNum}</p>
          <p><strong>Data:</strong> ${dateStr}</p>
          <p><strong>Status:</strong> ${budget.status}</p>
        </div>
      </div>

      <div class="pdf-section-title">Dados do Cliente</div>
      <div class="pdf-info-grid" style="margin-bottom:6mm;">
        <div class="pdf-info-item"><label>Nome</label><span>${budget.client.name}</span></div>
        <div class="pdf-info-item"><label>CPF/CNPJ</label><span>${budget.client.cpf || '—'}</span></div>
        <div class="pdf-info-item"><label>Telefone</label><span>${budget.client.phone || '—'}</span></div>
        <div class="pdf-info-item"><label>E-mail</label><span>${budget.client.email || '—'}</span></div>
      </div>

      <div class="pdf-section-title">Dados do Veículo</div>
      <div class="pdf-info-grid" style="margin-bottom:8mm;">
        <div class="pdf-info-item"><label>Placa</label><span>${budget.vehicle.plate}</span></div>
        <div class="pdf-info-item"><label>Modelo</label><span>${budget.vehicle.brand ? budget.vehicle.brand + ' ' : ''}${budget.vehicle.model || '—'}</span></div>
        <div class="pdf-info-item"><label>Ano</label><span>${budget.vehicle.year || '—'}</span></div>
        <div class="pdf-info-item"><label>KM</label><span>${budget.vehicle.km || '—'}</span></div>
      </div>

      <div class="pdf-section-title">Peças e Serviços</div>
      <table class="pdf-items-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Descrição</th>
            <th>Qtd</th>
            <th class="text-right">Valor Unit.</th>
            <th class="text-right">Subtotal</th>
          </tr>
        </thead>
        <tbody>
          ${itemsRows}
          <tr class="pdf-total-row">
            <td colspan="4" style="text-align:right; letter-spacing:0.1em; text-transform:uppercase;">TOTAL</td>
            <td class="text-right highlight">${(budget.totalCents / 100).toLocaleString('pt-BR', {style:'currency',currency:'BRL'})}</td>
          </tr>
        </tbody>
      </table>

      ${budget.notes || workshopNotes ? `
        <div class="pdf-section-title">Observações</div>
        <p style="font-size:9pt; color:#555; line-height:1.5; margin-bottom:8mm;">${budget.notes || workshopNotes}</p>
      ` : ''}

      <div class="pdf-signature-area">
        <div class="pdf-signature-box">
          <br/><br/><br/>
          Assinatura do Cliente<br/>
          ${budget.client.name}
        </div>
        <div class="pdf-signature-box">
          <br/><br/><br/>
          Responsável pela Oficina<br/>
          ${workshopName}
        </div>
      </div>

      <div class="pdf-footer">
        Documento gerado em ${new Date().toLocaleString('pt-BR')} · OficinaPRO Sistema de Gestão
      </div>
    `;

    Toast.show('Gerando PDF, aguarde…', 'info', 2000);

    const opt = {
      margin:      0,
      filename:    `Orcamento_${budget.vehicle.plate}_${docNum}.pdf`,
      image:       { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true, letterRendering: true },
      jsPDF:       { unit: 'mm', format: 'a4', orientation: 'portrait' },
    };

    html2pdf().set(opt).from(template).save().then(() => {
      Toast.show('PDF gerado com sucesso!', 'success');
    });
  };

  /* ---- Save Settings ---- */
  const saveSettings = () => {
    const settings = {
      name:    document.getElementById('sName').value.trim(),
      cnpj:    document.getElementById('sCnpj').value.trim(),
      phone:   document.getElementById('sPhone').value.trim(),
      email:   document.getElementById('sEmail').value.trim(),
      address: document.getElementById('sAddress').value.trim(),
      notes:   document.getElementById('sNotes').value.trim(),
    };
    Storage.saveSettings(settings);
    document.getElementById('workshopNameDisplay').textContent = settings.name || 'Minha Oficina';
    Toast.show('Configurações salvas!', 'success');
  };

  return { saveBudget, generatePdf, saveSettings };
})();

/* SEED DATA (demo if empty)*/
const seedDemoData = () => {
  if (Storage.getBudgets().length > 0) return;

  const demos = [
    {
      id: 'demo1', createdAt: new Date(Date.now() - 86400000 * 2).toISOString(), updatedAt: new Date().toISOString(),
      status: 'Aprovado', notes: 'Cliente aprovou por telefone.', totalCents: 85000,
      client: { name: 'Carlos Eduardo Lima', cpf: '123.456.789-00', phone: '(11) 98765-4321', email: 'carlos@email.com' },
      vehicle: { plate: 'ABC-1234', model: 'Civic EXL', brand: 'Honda', year: '2022', km: '32.000' },
      items: [
        { description: 'Troca de óleo motor 5W30', quantity: 1, unitCents: 12000, subtotalCents: 12000 },
        { description: 'Filtro de óleo',           quantity: 1, unitCents:  3500, subtotalCents:  3500 },
        { description: 'Pastilha de freio dianteira',quantity: 4, unitCents:  4500, subtotalCents: 18000 },
        { description: 'Mão de obra geral',        quantity: 1, unitCents: 51500, subtotalCents: 51500 },
      ],
    },
    {
      id: 'demo2', createdAt: new Date(Date.now() - 86400000 * 5).toISOString(), updatedAt: new Date().toISOString(),
      status: 'Finalizado', notes: '', totalCents: 320000,
      client: { name: 'Fernanda Souza', cpf: '987.654.321-00', phone: '(11) 91234-5678', email: 'fernanda@email.com' },
      vehicle: { plate: 'XYZ-5678', model: 'Corolla XEI', brand: 'Toyota', year: '2020', km: '58.000' },
      items: [
        { description: 'Revisão completa 60.000 km', quantity: 1, unitCents: 180000, subtotalCents: 180000 },
        { description: 'Correia dentada + tensor',   quantity: 1, unitCents:  85000, subtotalCents:  85000 },
        { description: 'Fluido de freio DOT4',       quantity: 1, unitCents:  55000, subtotalCents:  55000 },
      ],
    },
    {
      id: 'demo3', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
      status: 'Pendente', notes: 'Aguardando aprovação do cliente.', totalCents: 45000,
      client: { name: 'Roberto Almeida', cpf: '456.789.123-00', phone: '(11) 97777-8888', email: '' },
      vehicle: { plate: 'DEF-9012', model: 'Gol G5', brand: 'VW', year: '2015', km: '105.000' },
      items: [
        { description: 'Amortecedor traseiro par', quantity: 2, unitCents: 15000, subtotalCents: 30000 },
        { description: 'Instalação',               quantity: 1, unitCents: 15000, subtotalCents: 15000 },
      ],
    },
  ];

  Storage.saveBudgets(demos);
};

/* BOOT*/
document.addEventListener('DOMContentLoaded', () => {
  seedDemoData();
  UI.init();
});

// Expose for inline onclick attributes
window.UI = UI;
window.Logic = Logic;