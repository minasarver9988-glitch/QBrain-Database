/**
 * SMS Database Pro - Renderer Controller
 */

const state = {
  activeTab: 'dashboard',
  filters: {
    panel: 'ALL',
    service: 'ALL',
    platform: 'ALL',
    country: 'ALL',
    language: 'ALL',
    accountType: 'ALL',
    timeWindowSeconds: 60,
    search: ''
  },
  pollerRunning: true
};

const PROVIDER_DEFAULTS = {
  ivasms: 'https://www.ivasms.com/api/v1',
  mbcs: 'https://mbcs-ms.com',
  barqsms: 'https://api.barqsms.org/agent-api/v1',
  fluxsms: 'https://fluxsms.org/api/sms',
  tempnumbers: 'https://tempnumbers.net/api/v1',
  custom: 'https://'
};

const FLAG_SVGS = {
  US: `<svg class="flag-svg" viewBox="0 0 24 16"><rect width="24" height="16" fill="#b22234"/><path d="M0 2h24M0 5h24M0 8h24M0 11h24M0 14h24" stroke="#fff" stroke-width="1.2"/><rect width="10" height="8.5" fill="#3c3b6e"/></svg>`,
  UK: `<svg class="flag-svg" viewBox="0 0 24 16"><rect width="24" height="16" fill="#012169"/><path d="M0 0L24 16M24 0L0 16" stroke="#fff" stroke-width="2.5"/><path d="M0 0L24 16M24 0L0 16" stroke="#c8102e" stroke-width="1.2"/><path d="M12 0v16M0 8h24" stroke="#fff" stroke-width="4"/><path d="M12 0v16M0 8h24" stroke="#c8102e" stroke-width="2.4"/></svg>`,
  SD: `<svg class="flag-svg" viewBox="0 0 24 16"><rect width="24" height="5.3" y="0" fill="#d21034"/><rect width="24" height="5.4" y="5.3" fill="#fff"/><rect width="24" height="5.3" y="10.7" fill="#000"/><polygon points="0,0 10,8 0,16" fill="#007229"/></svg>`,
  BD: `<svg class="flag-svg" viewBox="0 0 24 16"><rect width="24" height="16" fill="#006a4e"/><circle cx="10.5" cy="8" r="4.5" fill="#f42a41"/></svg>`,
  IN: `<svg class="flag-svg" viewBox="0 0 24 16"><rect width="24" height="5.3" y="0" fill="#ff9933"/><rect width="24" height="5.4" y="5.3" fill="#fff"/><rect width="24" height="5.3" y="10.7" fill="#138808"/><circle cx="12" cy="8" r="2" fill="#000080"/></svg>`,
  ID: `<svg class="flag-svg" viewBox="0 0 24 16"><rect width="24" height="8" y="0" fill="#ce1126"/><rect width="24" height="8" y="8" fill="#fff"/></svg>`,
  PK: `<svg class="flag-svg" viewBox="0 0 24 16"><rect width="24" height="16" fill="#01411c"/><rect width="6" height="16" fill="#fff"/><circle cx="15.5" cy="8" r="4" fill="#fff"/><circle cx="16.8" cy="7.3" r="3.4" fill="#01411c"/></svg>`,
  SA: `<svg class="flag-svg" viewBox="0 0 24 16"><rect width="24" height="16" fill="#006c35"/><rect x="5" y="10.5" width="14" height="1.5" fill="#fff"/></svg>`,
  EG: `<svg class="flag-svg" viewBox="0 0 24 16"><rect width="24" height="5.3" y="0" fill="#ce1126"/><rect width="24" height="5.4" y="5.3" fill="#fff"/><rect width="24" height="5.3" y="10.7" fill="#000"/><circle cx="12" cy="8" r="1.5" fill="#c09300"/></svg>`,
  FR: `<svg class="flag-svg" viewBox="0 0 24 16"><rect width="8" height="16" x="0" fill="#0055a4"/><rect width="8" height="16" x="8" fill="#fff"/><rect width="8" height="16" x="16" fill="#ef4135"/></svg>`,
  ES: `<svg class="flag-svg" viewBox="0 0 24 16"><rect width="24" height="4" y="0" fill="#aa151b"/><rect width="24" height="8" y="4" fill="#f1bf00"/><rect width="24" height="4" y="12" fill="#aa151b"/></svg>`,
  PT: `<svg class="flag-svg" viewBox="0 0 24 16"><rect width="9" height="16" x="0" fill="#006600"/><rect width="15" height="16" x="9" fill="#ff0000"/><circle cx="9" cy="8" r="3" fill="#ffff00"/></svg>`,
  BR: `<svg class="flag-svg" viewBox="0 0 24 16"><rect width="24" height="16" fill="#009c3b"/><polygon points="12,2 21,8 12,14 3,8" fill="#ffdf00"/><circle cx="12" cy="8" r="3" fill="#002776"/></svg>`,
  DE: `<svg class="flag-svg" viewBox="0 0 24 16"><rect width="24" height="5.3" y="0" fill="#000"/><rect width="24" height="5.4" y="5.3" fill="#dd0000"/><rect width="24" height="5.3" y="10.7" fill="#ffce00"/></svg>`,
  IT: `<svg class="flag-svg" viewBox="0 0 24 16"><rect width="8" height="16" x="0" fill="#009246"/><rect width="8" height="16" x="8" fill="#fff"/><rect width="8" height="16" x="16" fill="#ce2b37"/></svg>`,
  RU: `<svg class="flag-svg" viewBox="0 0 24 16"><rect width="24" height="5.3" y="0" fill="#fff"/><rect width="24" height="5.4" y="5.3" fill="#0039a6"/><rect width="24" height="5.3" y="10.7" fill="#d52b1e"/></svg>`,
  TR: `<svg class="flag-svg" viewBox="0 0 24 16"><rect width="24" height="16" fill="#e30a17"/><circle cx="10" cy="8" r="4" fill="#fff"/><circle cx="11.3" cy="8" r="3.2" fill="#e30a17"/></svg>`,
  NG: `<svg class="flag-svg" viewBox="0 0 24 16"><rect width="8" height="16" x="0" fill="#008751"/><rect width="8" height="16" x="8" fill="#fff"/><rect width="8" height="16" x="16" fill="#008751"/></svg>`,
  CA: `<svg class="flag-svg" viewBox="0 0 24 16"><rect width="6" height="16" x="0" fill="#ff0000"/><rect width="12" height="16" x="6" fill="#fff"/><rect width="6" height="16" x="18" fill="#ff0000"/><circle cx="12" cy="8" r="2.5" fill="#ff0000"/></svg>`,
  BJ: `<svg class="flag-svg" viewBox="0 0 24 16"><rect width="9" height="16" x="0" fill="#008751"/><rect width="15" height="8" x="9" y="0" fill="#fcd116"/><rect width="15" height="8" x="9" y="8" fill="#e8112d"/></svg>`,
  MW: `<svg class="flag-svg" viewBox="0 0 24 16"><rect width="24" height="5.3" y="0" fill="#000"/><rect width="24" height="5.4" y="5.3" fill="#ce1126"/><rect width="24" height="5.3" y="10.7" fill="#339e35"/></svg>`,
  KG: `<svg class="flag-svg" viewBox="0 0 24 16"><rect width="24" height="16" fill="#e8112d"/><circle cx="12" cy="8" r="3.5" fill="#ffef00"/></svg>`,
  PA: `<svg class="flag-svg" viewBox="0 0 24 16"><rect width="12" height="8" x="0" y="0" fill="#fff"/><rect width="12" height="8" x="12" y="0" fill="#d21034"/><rect width="12" height="8" x="0" y="8" fill="#005293"/><rect width="12" height="8" x="12" y="8" fill="#fff"/></svg>`,
  SL: `<svg class="flag-svg" viewBox="0 0 24 16"><rect width="24" height="5.3" y="0" fill="#1eb53a"/><rect width="24" height="5.4" y="5.3" fill="#fff"/><rect width="24" height="5.3" y="10.7" fill="#0072c6"/></svg>`,
  TJ: `<svg class="flag-svg" viewBox="0 0 24 16"><rect width="24" height="4.5" y="0" fill="#cc0000"/><rect width="24" height="7" y="4.5" fill="#fff"/><rect width="24" height="4.5" y="11.5" fill="#006600"/></svg>`,
  SV: `<svg class="flag-svg" viewBox="0 0 24 16"><rect width="24" height="5.3" y="0" fill="#0f47af"/><rect width="24" height="5.4" y="5.3" fill="#fff"/><rect width="24" height="5.3" y="10.7" fill="#0f47af"/></svg>`,
  BO: `<svg class="flag-svg" viewBox="0 0 24 16"><rect width="24" height="5.3" y="0" fill="#d52b1e"/><rect width="24" height="5.4" y="5.3" fill="#f9e300"/><rect width="24" height="5.3" y="10.7" fill="#007934"/></svg>`,
  VN: `<svg class="flag-svg" viewBox="0 0 24 16"><rect width="24" height="16" fill="#da251d"/><polygon points="12,3.5 13.4,7.5 17.5,7.5 14.2,9.8 15.4,13.8 12,11.4 8.6,13.8 9.8,9.8 6.5,7.5 10.6,7.5" fill="#ffff00"/></svg>`,
  MM: `<svg class="flag-svg" viewBox="0 0 24 16"><rect width="24" height="5.3" y="0" fill="#fecb00"/><rect width="24" height="5.4" y="5.3" fill="#34b233"/><rect width="24" height="5.3" y="10.7" fill="#ea2839"/></svg>`,
  NP: `<svg class="flag-svg" viewBox="0 0 24 16"><rect width="24" height="16" fill="#0b0f19"/><polygon points="2,1 14,8 2,8 14,15 2,15" fill="#dc143c" stroke="#003893" stroke-width="1"/></svg>`,
  UA: `<svg class="flag-svg" viewBox="0 0 24 16"><rect width="24" height="8" y="0" fill="#0057b7"/><rect width="24" height="8" y="8" fill="#ffd700"/></svg>`,
  DZ: `<svg class="flag-svg" viewBox="0 0 24 16"><rect width="12" height="16" x="0" fill="#006233"/><rect width="12" height="16" x="12" fill="#fff"/><circle cx="12" cy="8" r="3.5" fill="#d21034"/></svg>`,
  MA: `<svg class="flag-svg" viewBox="0 0 24 16"><rect width="24" height="16" fill="#c1272d"/><circle cx="12" cy="8" r="3" fill="none" stroke="#006233" stroke-width="1.3"/></svg>`,
  AE: `<svg class="flag-svg" viewBox="0 0 24 16"><rect width="6" height="16" x="0" fill="#ff0000"/><rect width="18" height="5.3" x="6" y="0" fill="#00732f"/><rect width="18" height="5.4" x="6" y="5.3" fill="#fff"/><rect width="18" height="5.3" x="6" y="10.7" fill="#000"/></svg>`,
  VE: `<svg class="flag-svg" viewBox="0 0 24 16"><rect width="24" height="5.3" y="0" fill="#ffcc00"/><rect width="24" height="5.4" y="5.3" fill="#00247d"/><rect width="24" height="5.3" y="10.7" fill="#cf142b"/></svg>`,
  NL: `<svg class="flag-svg" viewBox="0 0 24 16"><rect width="24" height="5.3" y="0" fill="#ae1c28"/><rect width="24" height="5.4" y="5.3" fill="#fff"/><rect width="24" height="5.3" y="10.7" fill="#21468b"/></svg>`,
  PL: `<svg class="flag-svg" viewBox="0 0 24 16"><rect width="24" height="8" y="0" fill="#fff"/><rect width="24" height="8" y="8" fill="#dc143c"/></svg>`,
  AZ: `<svg class="flag-svg" viewBox="0 0 24 16"><rect width="24" height="5.3" y="0" fill="#00b5e2"/><rect width="24" height="5.4" y="5.3" fill="#ef3340"/><rect width="24" height="5.3" y="10.7" fill="#509e2f"/><circle cx="12" cy="8" r="2" fill="#fff"/></svg>`,
  CD: `<svg class="flag-svg" viewBox="0 0 24 16"><rect width="24" height="16" fill="#007fff"/><path d="M0 13L24 1" stroke="#f7d618" stroke-width="3.2"/><path d="M0 13L24 1" stroke="#ce1021" stroke-width="1.8"/></svg>`
};

function renderFlag(iso) {
  const code = String(iso || 'UN').toUpperCase();
  if (FLAG_SVGS[code]) return FLAG_SVGS[code];
  return `<span style="display:inline-block;padding:1px 4px;font-size:9px;border-radius:3px;background:rgba(0,229,255,0.18);color:#00e5ff;font-weight:700;">${escapeHtml(code)}</span>`;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 1600);
}

function formatTime(epochMs) {
  const d = new Date(Number(epochMs));
  return d.toLocaleTimeString([], { hour12: true, hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function formatWindowLabel(sec) {
  if (!sec || sec <= 0) return 'WINDOW: ALL TIME';
  if (sec < 60) return `WINDOW: LAST ${sec} SECOND${sec > 1 ? 'S' : ''}`;
  if (sec < 3600) {
    const m = Math.round(sec / 60);
    return `WINDOW: LAST ${m} MINUTE${m > 1 ? 'S' : ''}`;
  }
  const h = Math.round(sec / 3600);
  return `WINDOW: LAST ${h} HOUR${h > 1 ? 'S' : ''}`;
}

function copyToClipboard(text, label = 'Copied') {
  window.smsDb.copyText(text);
  showToast(`${label}: ${text}`);
}

// ── Window Controls ─────────────────────────────────────────────────────────
document.getElementById('minBtn').addEventListener('click', () => window.smsDb.minimize());
document.getElementById('maxBtn').addEventListener('click', () => window.smsDb.maximize());
document.getElementById('closeBtn').addEventListener('click', () => window.smsDb.close());

// ── Tabs ────────────────────────────────────────────────────────────────────
document.querySelectorAll('.nav-tab').forEach(btn => {
  btn.addEventListener('click', () => {
    const tab = btn.dataset.tab;
    state.activeTab = tab;
    document.querySelectorAll('.nav-tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(`tab-${tab}`).classList.add('active');
    refreshDashboard();
    if (tab === 'panels') loadPanels();
  });
});

// ── Poller Toggle ───────────────────────────────────────────────────────────
const pollerToggleBtn = document.getElementById('pollerToggleBtn');
pollerToggleBtn.addEventListener('click', async () => {
  if (state.pollerRunning) {
    await window.smsDb.stopPoller();
    state.pollerRunning = false;
  } else {
    await window.smsDb.startPoller();
    state.pollerRunning = true;
  }
  updatePollerBadge();
});

function updatePollerBadge() {
  const txt = document.getElementById('pollerToggleText');
  const gaugeSt = document.getElementById('gaugeStatusLabel');
  if (state.pollerRunning) {
    pollerToggleBtn.classList.remove('paused');
    txt.textContent = 'LIVE SYNC ACTIVE';
    gaugeSt.textContent = 'LIVE SYNC';
    gaugeSt.style.color = '#10b981';
  } else {
    pollerToggleBtn.classList.add('paused');
    txt.textContent = 'SYNC PAUSED';
    gaugeSt.textContent = 'PAUSED';
    gaugeSt.style.color = '#f59e0b';
  }
}

// ── Filters ─────────────────────────────────────────────────────────────────
function bindFilter(id, key) {
  document.getElementById(id).addEventListener('change', (e) => {
    state.filters[key] = e.target.value;
    refreshDashboard();
  });
}

bindFilter('filterPanel', 'panel');
bindFilter('filterService', 'service');
bindFilter('filterPlatform', 'platform');
bindFilter('filterCountry', 'country');
bindFilter('filterLanguage', 'language');

let searchTimer = null;
document.getElementById('searchInput').addEventListener('input', (e) => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    state.filters.search = e.target.value;
    refreshDashboard();
  }, 180);
});

document.querySelectorAll('#accountTypePills .mini-pill').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#accountTypePills .mini-pill').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    state.filters.accountType = btn.dataset.acct;
    refreshDashboard();
  });
});

document.querySelectorAll('#timePresets .time-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#timePresets .time-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    state.filters.timeWindowSeconds = Number(btn.dataset.sec);
    refreshDashboard();
  });
});

document.getElementById('applyCustomTimeBtn').addEventListener('click', () => {
  const val = Number(document.getElementById('customTimeVal').value);
  const unit = Number(document.getElementById('customTimeUnit').value);
  if (!val || val <= 0) {
    showToast('Enter a valid number');
    return;
  }
  document.querySelectorAll('#timePresets .time-btn').forEach(b => b.classList.remove('active'));
  state.filters.timeWindowSeconds = val * unit;
  refreshDashboard();
});

document.getElementById('resetFiltersBtn').addEventListener('click', () => {
  state.filters = {
    panel: 'ALL',
    service: 'ALL',
    platform: 'ALL',
    country: 'ALL',
    language: 'ALL',
    accountType: 'ALL',
    timeWindowSeconds: 60,
    search: ''
  };
  document.getElementById('searchInput').value = '';
  document.getElementById('filterPanel').value = 'ALL';
  document.getElementById('filterService').value = 'ALL';
  document.getElementById('filterPlatform').value = 'ALL';
  document.getElementById('filterCountry').value = 'ALL';
  document.getElementById('filterLanguage').value = 'ALL';
  document.querySelectorAll('#accountTypePills .mini-pill').forEach(b => {
    b.classList.toggle('active', b.dataset.acct === 'ALL');
  });
  document.querySelectorAll('#timePresets .time-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.sec === '60');
  });
  refreshDashboard();
});

document.getElementById('refreshDashBtn').addEventListener('click', () => refreshDashboard());

// ── Dashboard Render ────────────────────────────────────────────────────────
function syncSelectOptions(selectId, items, currentVal, defaultLabel) {
  const el = document.getElementById(selectId);
  const existing = new Set(Array.from(el.options).map(o => o.value));
  for (const item of items) {
    const val = typeof item === 'object' ? item.iso : item;
    const label = typeof item === 'object' ? `${item.name} [${item.iso}]` : item;
    if (!existing.has(val)) {
      const opt = document.createElement('option');
      opt.value = val;
      opt.textContent = label;
      el.appendChild(opt);
    }
  }
  if (Array.from(el.options).some(o => o.value === currentVal)) {
    el.value = currentVal;
  } else {
    el.options[0].textContent = defaultLabel;
    el.value = 'ALL';
  }
}

let _isRefreshing = false;
let _refreshPending = false;
let _throttleTimer = null;

function scheduleRefresh() {
  if (_throttleTimer) {
    _refreshPending = true;
    return;
  }
  refreshDashboard();
  _throttleTimer = setTimeout(() => {
    _throttleTimer = null;
    if (_refreshPending) {
      _refreshPending = false;
      refreshDashboard();
    }
  }, 800);
}

async function refreshDashboard() {
  if (_isRefreshing) {
    _refreshPending = true;
    return;
  }
  _isRefreshing = true;
  try {
    const limit = state.activeTab === 'stream' ? 200 : 10;
    const data = await window.smsDb.getDashboard({ ...state.filters, limit });

  // Sync dynamic filter dropdowns
  syncSelectOptions('filterPanel', data.filterOptions.panels, state.filters.panel, 'All Panels');
  syncSelectOptions('filterCountry', data.filterOptions.countries, state.filters.country, 'All Countries');
  syncSelectOptions('filterLanguage', data.filterOptions.languages, state.filters.language, 'All Languages');

  // Gauge
  document.getElementById('gaugeTotalHits').textContent = data.totalHits;
  document.getElementById('gaugeRateVal').textContent = data.hitsPerMinute;
  document.getElementById('allTimeTotal').textContent = data.allTimeTotal;
  document.getElementById('visWindowLabel').textContent = formatWindowLabel(state.filters.timeWindowSeconds);

  const maxArc = 703;
  const pct = Math.min(data.totalHits / 100, 1);
  document.getElementById('gaugeArc').style.strokeDashoffset = Math.round(maxArc - pct * (maxArc * 0.75));

  // Active Filter Badge
  const activeCount = ['panel', 'service', 'platform', 'country', 'language', 'accountType', 'search']
    .filter(k => state.filters[k] && state.filters[k] !== 'ALL').length;
  document.getElementById('activeFilterBadge').textContent = activeCount > 0 ? `${activeCount} ACTIVE FILTERS` : 'ALL FILTERS';

  // #1 Top Country Spotlight
  const top1 = data.topCountries[0];
  const topCombo = data.combinations[0];
  if (top1) {
    document.getElementById('spotlightCountry').innerHTML = `${renderFlag(top1.country_iso)} <span>${escapeHtml(top1.country_name)} [${escapeHtml(top1.country_iso)}]</span>`;
    document.getElementById('spotlightHits').textContent = `${top1.hits} HITS`;
    document.getElementById('spotlightMeta').textContent = topCombo
      ? `${topCombo.language} • ${topCombo.platform} • ${topCombo.panel_name}`
      : `New: ${top1.new_count} | Forget: ${top1.forget_count}`;
  } else {
    document.getElementById('spotlightCountry').innerHTML = `${renderFlag('UN')} <span>No hits in window</span>`;
    document.getElementById('spotlightHits').textContent = '0 HITS';
    document.getElementById('spotlightMeta').textContent = 'Enable your SMS panels in SMS PANELS tab';
  }

  // Top Hit Range 3D Spotlight
  const topRange = data.topRange;
  if (topRange) {
    document.getElementById('topRangeName').innerHTML = `${renderFlag(topRange.country_iso)} <span>${escapeHtml(topRange.range_name)}</span>`;
    document.getElementById('topRangeMeta').textContent = `${topRange.hits} HITS • ${topRange.panel_name}`;
  } else {
    document.getElementById('topRangeName').textContent = 'Waiting for range data...';
    document.getElementById('topRangeMeta').textContent = '—';
  }

  // Top 10 Countries Bar Visualizer
  const barsEl = document.getElementById('top10Bars');
  if (data.topCountries.length === 0) {
    barsEl.innerHTML = `<div class="empty-hint">No OTPs received in this time window yet.</div>`;
  } else {
    const maxHits = Math.max(...data.topCountries.map(c => c.hits), 1);
    const barColors = [
      'linear-gradient(180deg, #00e5ff, #0284c7)',
      'linear-gradient(180deg, #10b981, #047857)',
      'linear-gradient(180deg, #d946ef, #7e22ce)',
      'linear-gradient(180deg, #f59e0b, #b45309)',
      'linear-gradient(180deg, #38bdf8, #0369a1)'
    ];
    barsEl.innerHTML = data.topCountries.map((c, idx) => {
      const hPct = Math.max(Math.round((c.hits / maxHits) * 100), 12);
      const grad = barColors[idx % barColors.length];
      return `
        <div class="bar-col" data-iso="${escapeHtml(c.country_iso)}" title="${escapeHtml(c.country_name)}: ${c.hits} hits (New: ${c.new_count}, Forget: ${c.forget_count})">
          <span class="bar-count">${c.hits}</span>
          <div class="bar-track">
            <div class="bar-fill" style="height:${hPct}%;background:${grad};"></div>
          </div>
          <div class="bar-label">${renderFlag(c.country_iso)} <span>${escapeHtml(c.country_iso)}</span></div>
        </div>
      `;
    }).join('');

    barsEl.querySelectorAll('.bar-col').forEach(col => {
      col.addEventListener('click', () => {
        state.filters.country = col.dataset.iso;
        document.getElementById('filterCountry').value = col.dataset.iso;
        refreshDashboard();
      });
    });
  }

  // Top 10 OTP Stream Table (Dashboard)
  renderOtpRows('dashOtpTbody', data.recentOtps.slice(0, 10), false);

  // Full OTP Stream Table
  if (state.activeTab === 'stream') {
    renderOtpRows('fullOtpTbody', data.recentOtps, true);
  }

  // Matrix Table
  if (state.activeTab === 'matrix') {
    const mBody = document.getElementById('matrixTbody');
    if (data.combinations.length === 0) {
      mBody.innerHTML = `<tr><td colspan="8" class="empty-cell">No data in selected window.</td></tr>`;
    } else {
      mBody.innerHTML = data.combinations.map(r => `
        <tr>
          <td>${renderFlag(r.country_iso)} ${escapeHtml(r.country_name)} [${escapeHtml(r.country_iso)}]</td>
          <td style="color:#fbbf24;font-weight:600;">${escapeHtml(r.range_name || '-')}</td>
          <td>${escapeHtml(r.language)}</td>
          <td>${escapeHtml(r.service)}</td>
          <td><strong>${escapeHtml(r.platform)}</strong></td>
          <td><span class="otp-badge ${r.account_type === 'New Account' ? 'otp-new' : 'otp-forget'}">${escapeHtml(r.account_type)}</span></td>
          <td>${escapeHtml(r.panel_name)}</td>
          <td><strong style="color:#00e5ff;">${r.hits}</strong></td>
        </tr>
      `).join('');
    }
  }
  } finally {
    _isRefreshing = false;
  }
}

function renderOtpRows(tbodyId, rows, includeRaw) {
  const tbody = document.getElementById(tbodyId);
  if (!rows || rows.length === 0) {
    tbody.innerHTML = `<tr><td colspan="${includeRaw ? 9 : 8}" class="empty-cell">Waiting for live OTPs from enabled panels...</td></tr>`;
    return;
  }

  tbody.innerHTML = rows.map(r => {
    const isNew = r.account_type === 'New Account';
    const badgeClass = isNew ? 'otp-new' : 'otp-forget';
    const shortType = isNew ? '5D NEW' : `${r.otp_digits}D FORGET`;
    return `
      <tr>
        <td>${formatTime(r.received_at)}</td>
        <td><strong>${escapeHtml(r.panel_name)}</strong></td>
        <td>${renderFlag(r.country_iso)} ${escapeHtml(r.country_name)} [${escapeHtml(r.country_iso)}]</td>
        <td style="color:#fbbf24;font-size:11px;font-weight:600;">${escapeHtml(r.range_name || '-')}</td>
        <td class="copyable" data-copy="${escapeHtml(r.number)}">${escapeHtml(r.number)}</td>
        <td>${escapeHtml(r.service)} • <strong>${escapeHtml(r.platform)}</strong></td>
        <td>${escapeHtml(r.language)}</td>
        <td>
          <span class="otp-badge ${badgeClass} copyable" data-copy="${escapeHtml(r.otp_code)}">
            <span>${escapeHtml(r.otp_code)}</span>
            <span class="acct-tag">${shortType}</span>
          </span>
        </td>
        ${includeRaw ? `<td style="max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${escapeHtml(r.raw_message)}">${escapeHtml(r.raw_message)}</td>` : ''}
      </tr>
    `;
  }).join('');

  tbody.querySelectorAll('.copyable').forEach(el => {
    el.addEventListener('click', () => copyToClipboard(el.dataset.copy));
  });
}

// ── Panels Tab ──────────────────────────────────────────────────────────────
document.getElementById('panelProvider').addEventListener('change', (e) => {
  if (!document.getElementById('editPanelId').value) {
    document.getElementById('panelBaseUrl').value = PROVIDER_DEFAULTS[e.target.value] || '';
  }
});

document.getElementById('panelForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const editId = document.getElementById('editPanelId').value;
  const payload = {
    name: document.getElementById('panelName').value,
    provider_type: document.getElementById('panelProvider').value,
    base_url: document.getElementById('panelBaseUrl').value,
    poll_interval_ms: Number(document.getElementById('panelInterval').value) || 3000,
    api_key: document.getElementById('panelApiKey').value,
    session_token: document.getElementById('panelSession').value,
    custom_endpoint: document.getElementById('panelCustomEp').value,
    enabled: 1
  };

  if (editId) {
    await window.smsDb.updatePanel(Number(editId), payload);
    showToast('Panel updated');
  } else {
    await window.smsDb.addPanel(payload);
    showToast('Panel added & polling started');
  }
  resetPanelForm();
  loadPanels();
});

document.getElementById('cancelEditPanelBtn').addEventListener('click', resetPanelForm);

function resetPanelForm() {
  document.getElementById('editPanelId').value = '';
  document.getElementById('panelForm').reset();
  document.getElementById('panelFormTitle').textContent = 'ADD NEW SMS PANEL';
  document.getElementById('cancelEditPanelBtn').style.display = 'none';
  document.getElementById('panelBaseUrl').value = PROVIDER_DEFAULTS.ivasms;
}

async function loadPanels() {
  const panels = await window.smsDb.listPanels();
  const onlineCount = panels.filter(p => p.enabled && p.last_status === 'online').length;
  const enabledCount = panels.filter(p => p.enabled).length;
  document.getElementById('panelsOnlinePill').textContent = `PANELS: ${onlineCount}/${enabledCount} ONLINE`;

  const listEl = document.getElementById('panelsList');
  listEl.innerHTML = panels.map(p => {
    const statusColor = p.last_status === 'online' ? '#10b981' : (p.last_status === 'error' ? '#ff3b5c' : '#7f8ea3');
    return `
      <div class="panel-item">
        <div class="panel-item-info">
          <h4>${escapeHtml(p.name)} <span style="font-size:10px;color:${statusColor};">[${escapeHtml(p.last_status.toUpperCase())}]</span></h4>
          <p>${escapeHtml(p.base_url)} • Fetched: ${p.total_fetched}${p.last_error ? ` • <span style="color:#ff6b81;">${escapeHtml(p.last_error)}</span>` : ''}</p>
        </div>
        <div class="panel-item-actions">
          <button class="mini-pill ${p.enabled ? 'active' : ''}" data-action="toggle" data-id="${p.id}" data-enabled="${p.enabled}">${p.enabled ? 'ON' : 'OFF'}</button>
          <button class="mini-pill" data-action="poll" data-id="${p.id}">POLL</button>
          <button class="mini-pill" data-action="edit" data-id="${p.id}">EDIT</button>
          <button class="mini-pill" style="border-color:#ff3b5c;color:#ff6b81;" data-action="del" data-id="${p.id}">DEL</button>
        </div>
      </div>
    `;
  }).join('');

  listEl.querySelectorAll('button').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = Number(btn.dataset.id);
      const act = btn.dataset.action;
      if (act === 'toggle') {
        await window.smsDb.updatePanel(id, { enabled: btn.dataset.enabled === '1' ? 0 : 1 });
        loadPanels();
      } else if (act === 'poll') {
        const res = await window.smsDb.pollPanelNow(id);
        showToast(res.ok ? `Fetched ${res.fetched}, New: ${res.inserted}` : `Poll: ${res.error || res.reason}`);
        loadPanels();
        refreshDashboard();
      } else if (act === 'edit') {
        const p = panels.find(x => x.id === id);
        if (!p) return;
        document.getElementById('editPanelId').value = p.id;
        document.getElementById('panelName').value = p.name;
        document.getElementById('panelProvider').value = p.provider_type;
        document.getElementById('panelBaseUrl').value = p.base_url;
        document.getElementById('panelInterval').value = p.poll_interval_ms;
        document.getElementById('panelApiKey').value = p.api_key;
        document.getElementById('panelSession').value = p.session_token;
        document.getElementById('panelCustomEp').value = p.custom_endpoint;
        document.getElementById('panelFormTitle').textContent = `EDIT PANEL: ${p.name}`;
        document.getElementById('cancelEditPanelBtn').style.display = 'inline-block';
      } else if (act === 'del') {
        await window.smsDb.deletePanel(id);
        loadPanels();
      }
    });
  });
}

document.getElementById('clearDbBtn').addEventListener('click', async () => {
  await window.smsDb.clearRecords();
  showToast('Database cleared');
  refreshDashboard();
});

// ── Multi-Panel World Live Traffic Feeds ────────────────────────────────────
function renderLiveFeeds(statuses) {
  if (!statuses) return;
  const list = Object.values(statuses);
  const liveCount = list.filter(f => f.running && f.connected).length;
  const totalCap = list.reduce((acc, f) => acc + (f.totalReceived || 0), 0);

  const topBtn = document.getElementById('ivaLiveTopBtn');
  if (liveCount > 0) {
    topBtn.textContent = `WORLD FEEDS: ${liveCount}/${list.length} LIVE (${totalCap})`;
    topBtn.className = 'status-pill pill-emerald';
  } else if (list.some(f => f.running)) {
    topBtn.textContent = `WORLD FEEDS: CONNECTING`;
    topBtn.className = 'status-pill pill-cyan';
  } else {
    topBtn.textContent = 'WORLD FEEDS: OFF';
    topBtn.className = 'status-pill pill-cyan';
  }

  const grid = document.getElementById('liveFeedsGrid');
  if (!grid) return;
  grid.innerHTML = list.map(f => {
    const color = f.connected ? '#4fd1c5' : (f.lastStatus === 'login_required' ? '#fbbf24' : '#8aa3b8');
    return `
      <div class="panel-item">
        <div class="panel-item-info">
          <h4>${escapeHtml(f.label)} <span style="font-size:10px;color:${color};">[${escapeHtml(f.lastStatus.toUpperCase())}]</span></h4>
          <p>Captured: <strong>${f.totalReceived}</strong></p>
        </div>
        <div class="panel-item-actions">
          <button class="mini-pill" data-lf-act="open" data-lf-key="${f.key}">OPEN / LOGIN</button>
          <button class="mini-pill ${f.running ? 'active' : ''}" data-lf-act="start" data-lf-key="${f.key}">START</button>
          <button class="mini-pill" style="border-color:#ff3b5c;color:#ff6b81;" data-lf-act="stop" data-lf-key="${f.key}">STOP</button>
        </div>
      </div>
    `;
  }).join('');

  grid.querySelectorAll('button').forEach(btn => {
    btn.addEventListener('click', async () => {
      const key = btn.dataset.lfKey;
      const act = btn.dataset.lfAct;
      let st = null;
      if (act === 'open') st = await window.smsDb.openLiveFeedWindow(key);
      else if (act === 'start') st = await window.smsDb.startLiveFeed(key);
      else if (act === 'stop') st = await window.smsDb.stopLiveFeed(key);
      if (st) renderLiveFeeds(st);
    });
  });
}

document.getElementById('ivaLiveTopBtn').addEventListener('click', () => {
  // Switch to SMS PANELS tab so user can manage all 4 Live Traffic feeds
  document.querySelector('.nav-tab[data-tab="panels"]').click();
});

// ── Live IPC Listeners ──────────────────────────────────────────────────────
window.smsDb.onNewOtps(() => {
  if (window.worldGlobe) window.worldGlobe.triggerPing();
  scheduleRefresh();
});
window.smsDb.onPanelUpdated(() => loadPanels());
window.smsDb.onPollerStatus((st) => {
  state.pollerRunning = st.running;
  updatePollerBadge();
});
window.smsDb.onLiveFeedsStatus((st) => renderLiveFeeds(st));

// Initial Load + 2s window refresh
document.getElementById('panelBaseUrl').value = PROVIDER_DEFAULTS.ivasms;
window.smsDb.getLiveFeedsStatus().then(renderLiveFeeds);
loadPanels();
refreshDashboard();
setInterval(() => {
  if (state.pollerRunning && state.filters.timeWindowSeconds > 0) {
    refreshDashboard();
  }
}, 2000);
