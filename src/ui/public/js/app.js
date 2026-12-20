// Chart.js theme (set once, shared by all chart instances)
const chartPalette = ['#58a6ff','#3fb950','#d29922','#bc8cff','#f85149','#39d353','#79c0ff','#d2a8ff','#ffa657','#ff7b72'];
const chartTooltip = { backgroundColor: '#161b22', borderColor: '#30363d', borderWidth: 1, titleColor: '#e1e4e8', bodyColor: '#8b949e', padding: 10 };
if (typeof Chart !== 'undefined') {
  Chart.defaults.color = '#8b949e';
  Chart.defaults.borderColor = '#21262d';
}

function app() {
  return {
    tab: 'overview',
    tabs: [
      { id: 'overview', label: 'Overview' },
      { id: 'cleanup', label: 'Cleanup' },
      { id: 'sync', label: 'Sync' },
      { id: 'webhooks', label: 'Webhooks' },
      { id: 'statistics', label: 'Statistics' },
      { id: 'config', label: 'Settings' },
      { id: 'logs', label: 'Logs', badge: 'Live' },
    ],

    // State
    status: { connected: false, dryRun: false, schedule: '0 2 * * *', timezone: 'UTC', totalCategories: 0, enabledCategories: 0, totalChannels: 0 },
    stats: { lastRun: null, history: [] },
    editConfig: { categories: {}, discord: {}, logging: {}, webhooks: {}, gotify: {}, display: {}, scheduleEnabled: true, rules: [] },
    configDirty: false,

    // Credential masking - server sends this sentinel for fields with a saved
    // value. On load we strip it from editConfig and remember which fields had
    // saved values via credentialSaved. On save, empty + saved => sentinel back
    // (server keeps existing); empty + not saved => actual empty (clears).
    credMask: '__credential_unchanged__',
    credentialSaved: { 'webhooks.cleanup': false, 'webhooks.info': false, 'gotify.token': false },

    // Rule editor modal state. `scope` is 'global' or 'category'.
    // `scopeName` is the category name when scope='category', ignored otherwise.
    // `editIdx` is the index into the rules array when editing (null when adding).
    runRuleModal: {
      show: false,
      scope: 'global',
      scopeName: '',
      ruleIdx: null,
      ruleDescription: '',
      ruleAction: 'delete',
      busy: false,
      error: '',
    },
    ruleModal: {
      show: false,
      scope: 'category',
      scopeName: '',
      editIdx: null,
      rule: null,
      scopeMode: 'all',          // 'all' | 'only' | 'except'
      activeTab: 'edit',          // 'edit' | 'help'
      conflict: null,             // populated by detectRuleConflicts on save attempt
    },
    conditionTypes: [
      { value: 'word',       label: 'Word',       placeholder: 'e.g. spam',                          hint: 'Plain text matched anywhere in the message or embed.' },
      { value: 'regex',      label: 'Regex',      placeholder: 'e.g. (?i)foo\\d+',                   hint: 'Regular expression matched against message text and embed text.' },
      { value: 'url',        label: 'URL',        placeholder: 'leave blank for any URL',            hint: 'Regex matched against URLs in the message. Empty value matches any URL.' },
      { value: 'user',       label: 'User ID',    placeholder: '17-digit Discord ID',                hint: 'Right-click the user in Discord -> Copy User ID.' },
      { value: 'bot',        label: 'Any bot',    placeholder: '(no value needed)',                  hint: 'Matches every message posted by a bot or webhook.' },
      { value: 'pinned',     label: 'Pinned',     placeholder: '(no value needed)',                  hint: 'Matches messages that are pinned in the channel.' },
      { value: 'attachment', label: 'Attachment', placeholder: 'leave blank for any, or filename regex', hint: 'Matches messages with files attached. Add a regex to filter by filename (e.g. \\.exe$).' },
      { value: 'image',      label: 'Image',      placeholder: '(no value needed)',                  hint: 'Matches messages with an image attached or an embedded image.' },
      { value: 'mention',    label: 'Mention',    placeholder: 'blank, "everyone", "here", or user/role ID', hint: 'Matches messages that ping someone. Empty = any mention. Use "everyone" or "here" for broadcast, or a user/role ID for a specific target.' },
      { value: 'reply',      label: 'Reply',      placeholder: '(no value needed)',                  hint: 'Matches messages that are replies to another message.' },
    ],
    configSection: 'cleanup',
    // Display preferences - persisted per-browser via localStorage, not config.yaml.
    uiScale: localStorage.getItem('purgebot-ui-scale') || '1',
    // Security section state
    apiKey: '',
    apiKeyVisible: false,
    rotateKeyModal: { show: false, currentPassword: '', error: '', busy: false },
    changePasswordModal: { show: false, currentPassword: '', newPassword: '', confirmPassword: '', error: '', busy: false },
    webhookTesting: null,
    gotifyTesting: false,
    retentionMenu: null, // 'catName-idx' key of open dropdown
    retentionCustom: '',
    sortModal: { show: false, mode: 'both', included: [], results: null, running: false },
    settingsExpand: { discord: false, gotify: false, permissions: false, webhookDiscovery: false, sorting: false },
    permCheck: null,
    permChecking: false,
    openCategories: [],
    syncRunning: false,
    syncResults: null,
    webhooksData: null,
    webhooksLoading: false,
    webhooksError: null,
    webhooksExpanded: [],
    webhooksShowUrls: false,
    showCategoryList: false,
    categoryRunning: {},
    categoryResults: {},
    detailsExpanded: {}, // keyed by "category/channel" - whether the attribution list is open
    scheduleEdit: { schedule: '' },

    // Cleanup tab
    cleanupCategory: '',
    cleanupResults: null,
    cleanupRunning: false,
    cleanupCancelling: false,
    cleanupCurrentChannel: null,
    cleanupChannelProgress: null,
    cleanupDryRun: null,
    cleanupStartTime: null,
    cleanupElapsed: null,
    cleanupTimer: null,
    cleanupLastRun: '',
    cleanupMode: 'dryrun',
    cleanupExpanded: true,
    historyExpanded: null,

    // Mass edit retention
    massEditOpen: false,
    massEditDays: '',
    massEditSelected: {},

    // Logs
    logLines: [],
    logSeq: 0,
    logFilter: 'All',
    logSearch: '',
    logDate: '',
    logFiles: [],
    sseSource: null,
    sseConnected: false,

    // Statistics
    statsView: 'lastRun',

    // Recovery
    recoveryFiles: [],
    recoverRunning: null,

    // Purge All modal
    purgeAllModal: { show: false, category: '', channel: '', channelId: null, confirmed: false, running: false, done: false, webhooks: [], duplicates: null },

    // Toast
    toast: '',
    toastType: 'success',
    toastTimer: null,

    // URL routing. Hash format:
    //   #overview, #cleanup, #sync, #webhooks, #statistics, #logs
    //   #settings/<section>   (section = cleanup|notifications|schedule|tools|display|general|security|support)
    // Lets you open a section in a new tab, use browser back/forward, and
    // share/bookmark a specific page. State <-> URL is two-way: tab + sub-tab
    // changes write the hash, hashchange events (back/forward, direct edit)
    // read it back.
    knownConfigSections: ['cleanup', 'notifications', 'schedule', 'tools', 'display', 'general', 'security', 'support'],
    hashFromState() {
      if (this.tab === 'config') {
        return '#settings/' + (this.configSection || 'cleanup');
      }
      return '#' + this.tab;
    },
    applyHashState() {
      const raw = (window.location.hash || '').replace(/^#/, '');
      if (!raw) { this.tab = 'overview'; return; }
      const [first, second] = raw.split('/');
      if (first === 'settings') {
        this.tab = 'config';
        if (second && this.knownConfigSections.includes(second)) this.configSection = second;
      } else if (this.tabs.find(t => t.id === first)) {
        this.tab = first;
      }
      // Canonicalise the URL right away (e.g. bare "#settings" gets normalised
      // to "#settings/cleanup"). Use replaceState so the partial form isn't
      // left as a back-button entry that would loop right back to the same
      // canonical state.
      this.syncUrlHash(true);
    },
    syncUrlHash(replace = false) {
      const target = this.hashFromState();
      if (window.location.hash === target) return;
      history[replace ? 'replaceState' : 'pushState'](null, '', target);
    },
    async init() {
      // Fetch CSRF token first so any subsequent state-changing call has it.
      await this.refreshCsrfToken();
      await Promise.all([this.loadStatus(), this.loadStats(), this.loadConfig(), this.loadRecoveryFiles(), this.loadAuthStatus()]);
      // Land on the section the URL points at (deep-link, bookmark, refresh,
      // back/forward). Hashchange listener wires browser navigation; $watch
      // pushes new history entries on tab + sub-tab clicks.
      this.applyHashState();
      window.addEventListener('hashchange', () => this.applyHashState());
      this.$watch('tab', () => this.syncUrlHash());
      this.$watch('configSection', () => this.syncUrlHash());
      // Warn before page navigation when there are unsaved changes. Browsers
      // intentionally ignore the custom string and show their own dialog, but
      // setting preventDefault + returnValue is the documented contract for
      // triggering it.
      window.addEventListener('beforeunload', (e) => {
        if (this.configDirty) {
          e.preventDefault();
          e.returnValue = '';
        }
      });
      // Show last run results in Cleanup tab (survives page refresh)
      // Don't load stale lastRun if a cleanup is currently active - progress events will build it
      if (this.stats.lastRun && !this.status.cleanupRunning) {
        this.cleanupResults = this.stats.lastRun;
        this.cleanupLastRun = this.stats.lastRun.timestamp || '';
      }
      this.scheduleEdit = { schedule: this.status.schedule || '0 2 * * *' };
      this.connectSSE();
      this.loadLogs();
      // Poll status every 10s
      setInterval(() => this.loadStatus(), 10000);
      // Poll stats every 30s, update charts if on statistics tab
      setInterval(() => {
        this.loadStats().then(() => {
          if (this.tab === 'statistics') this.updateStatsCharts();
        });
      }, 30000);
      // Chart lifecycle: init when switching to statistics, destroy when leaving
      this.$watch('tab', (newTab, oldTab) => {
        this.retentionMenu = null;
        if (oldTab === 'statistics') this.destroyStatsCharts();
        if (newTab === 'statistics') this.$nextTick(() => this.initStatsCharts());
        if (newTab === 'webhooks' && !this.webhooksData && !this.webhooksLoading) this.loadWebhooks();
      });
      // Redirect away from webhooks tab if discovery is toggled off + clear stale data
      this.$watch('editConfig.webhooks.discovery', (val) => {
        if (!val) {
          if (this.tab === 'webhooks') this.tab = 'overview';
          this.webhooksData = null;
          this.webhooksExpanded = [];
        }
      });
    },

    // --- API helpers ---
    // CSRF token fetched on init + refreshed on 403; sent with every
    // state-changing request via X-CSRF-Token header.
    csrfToken: '',
    authStatus: { authenticated: false, user: null, requirement: '', firstRun: false, trustedBypass: false, hasCreds: false },
    setUIScale(value) {
      this.uiScale = value;
      localStorage.setItem('purgebot-ui-scale', value);
      // Chromium-original `zoom` property. Firefox 126+ ships it too.
      // Setting `zoom: 1` is a no-op; only larger values inflate content.
      if (CSS.supports('zoom', '1')) {
        document.documentElement.style.zoom = value === '1' ? '' : value;
      }
    },
    async loadAuthStatus() {
      try {
        const r = await fetch('/api/auth/me', { credentials: 'same-origin' });
        if (r.ok) this.authStatus = await r.json();
      } catch (_) {}
    },
    async refreshCsrfToken() {
      try {
        const r = await fetch('/api/auth/csrf', { credentials: 'same-origin' });
        if (r.ok) {
          const j = await r.json();
          this.csrfToken = j.token || '';
          return true;
        }
      } catch (_) {}
      // Surface the failure so the user understands subsequent save errors.
      if (typeof this.showToast === 'function') {
        this.showToast('Session token fetch failed - reload the page if saves error out.', 'error');
      }
      return false;
    },
    apiHeaders() {
      return { 'Content-Type': 'application/json', 'X-CSRF-Token': this.csrfToken };
    },
    async logout() {
      try {
        await fetch('/api/auth/logout', { method: 'POST', headers: this.apiHeaders(), credentials: 'same-origin' });
      } catch (_) {}
      window.location.href = '/login';
    },
    // --- API key + password management ---
    async loadApiKey() {
      if (!this.authStatus.authenticated) return;
      try {
        const r = await fetch('/api/auth/api-key', { credentials: 'same-origin' });
        if (r.ok) {
          const j = await r.json();
          this.apiKey = j.apiKey || '';
        } else {
          this.apiKey = '';
          this.showToast('Could not load API key (' + r.status + ')', 'error');
        }
      } catch (err) {
        this.apiKey = '';
        this.showToast('Could not load API key: ' + err.message, 'error');
      }
    },
    async copyApiKey() {
      if (!this.apiKey) return;
      // Try the modern clipboard API first (only available on HTTPS + localhost).
      try {
        await navigator.clipboard.writeText(this.apiKey);
        this.showToast('API key copied to clipboard');
        return;
      } catch (_) {}
      // HTTP-context fallback: temporary textarea + document.execCommand('copy').
      // Deprecated but still supported by every browser as of 2026.
      try {
        const ta = document.createElement('textarea');
        ta.value = this.apiKey;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        ta.style.top = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        ta.setSelectionRange(0, this.apiKey.length);
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        if (ok) {
          this.showToast('API key copied to clipboard');
          return;
        }
      } catch (_) {}
      this.showToast('Copy failed - click Show and copy the key manually', 'error');
    },
    openRotateKeyModal() {
      this.rotateKeyModal = { show: true, currentPassword: '', error: '', busy: false };
    },
    closeRotateKeyModal() {
      this.rotateKeyModal.show = false;
    },
    async confirmRotateKey() {
      const m = this.rotateKeyModal;
      m.error = '';
      if (!m.currentPassword) { m.error = 'Enter your current password'; return; }
      m.busy = true;
      try {
        const r = await fetch('/api/auth/api-key/rotate', {
          method: 'POST',
          headers: this.apiHeaders(),
          credentials: 'same-origin',
          body: JSON.stringify({ currentPassword: m.currentPassword }),
        });
        const data = await r.json();
        if (r.ok) {
          this.apiKey = data.apiKey;
          this.apiKeyVisible = true;
          this.showToast('API key rotated. Update any clients using the old key.');
          this.closeRotateKeyModal();
        } else {
          m.error = data.error || 'Rotate failed';
        }
      } catch (err) {
        m.error = 'Network error: ' + err.message;
      } finally {
        m.busy = false;
      }
    },
    openChangePasswordModal() {
      this.changePasswordModal = { show: true, currentPassword: '', newPassword: '', confirmPassword: '', error: '', busy: false };
    },
    closeChangePasswordModal() {
      this.changePasswordModal.show = false;
    },
    async confirmChangePassword() {
      const m = this.changePasswordModal;
      m.error = '';
      if (!m.currentPassword) { m.error = 'Enter your current password'; return; }
      if (!m.newPassword) { m.error = 'Enter a new password'; return; }
      if (m.newPassword !== m.confirmPassword) { m.error = 'New password and confirmation do not match'; return; }
      m.busy = true;
      try {
        const r = await fetch('/api/auth/change-password', {
          method: 'POST',
          headers: this.apiHeaders(),
          credentials: 'same-origin',
          body: JSON.stringify({ currentPassword: m.currentPassword, newPassword: m.newPassword }),
        });
        const data = await r.json();
        if (r.ok) {
          this.showToast('Password changed.');
          this.closeChangePasswordModal();
        } else {
          m.error = data.error || 'Change failed';
        }
      } catch (err) {
        m.error = 'Network error: ' + err.message;
      } finally {
        m.busy = false;
      }
    },

    // --- API calls ---
    async loadStatus() {
      try {
        const r = await fetch('/api/stats/status');
        if (r.ok) {
          this.status = await r.json();
          // Sync local running/cancelling state with server (survives page refresh)
          if (this.status.cleanupRunning) {
            this.cleanupRunning = true;
            if (!this.cleanupTimer) {
              this.cleanupResults = null;
              this.startCleanupTimer(this.status.cleanupStartTime);
            }
            if (this.status.cleanupCancelling) this.cleanupCancelling = true;
          } else if (this.cleanupRunning) {
            // Server says done but we still think it's running - reset
            this.cleanupRunning = false; this.stopCleanupTimer();
            this.cleanupCancelling = false;
            this.cleanupCurrentChannel = null; this.cleanupChannelProgress = null; this.cleanupDryRun = null;
            // Clear stuck categoryRunning flags (SSE disconnect fallback)
            if (Object.keys(this.categoryRunning).length > 0) this.categoryRunning = {};
          }
        }
      } catch {}
    },
    async loadStats() {
      try {
        const r = await fetch('/api/stats');
        if (r.ok) this.stats = await r.json();
      } catch {}
    },
    async loadConfig() {
      try {
        const r = await fetch('/api/config');
        if (r.ok) {
          const cfg = await r.json();
          cfg.discord = cfg.discord || {};
          cfg.logging = cfg.logging || {};
          cfg.webhooks = cfg.webhooks || {};
          cfg.webhooks.cleanupColor = cfg.webhooks.cleanupColor || '#238636';
          cfg.webhooks.infoColor = cfg.webhooks.infoColor || '#f39c12';
          cfg.webhooks.discovery = !!cfg.webhooks.discovery;
          cfg.gotify = cfg.gotify || {};
          cfg.gotify.enabled = !!cfg.gotify.enabled;
          cfg.gotify.priorityWarning = cfg.gotify.priorityWarning !== false;
          cfg.gotify.warningValue = cfg.gotify.warningValue ?? 5;
          cfg.gotify.priorityInfo = cfg.gotify.priorityInfo !== false;
          cfg.gotify.infoValue = cfg.gotify.infoValue ?? 3;
          cfg.scheduleEnabled = cfg.scheduleEnabled !== false;
          cfg.display = cfg.display || {};
          cfg.display.timeFormat = cfg.display.timeFormat || '24h';
          cfg.sortEnabled = !!cfg.sortEnabled;
          cfg.sortAfterCleanup = !!cfg.sortAfterCleanup;
          cfg.sortIncludeVoice = !!cfg.sortIncludeVoice;
          cfg.sortInclude = cfg.sortInclude || {};
          cfg.sortPinned = cfg.sortPinned || {};
          cfg.webhookDiscoveryOnSchedule = !!cfg.webhookDiscoveryOnSchedule;
          // Detect masked credentials, remember which were saved, then clear
          // the sentinel so inputs show empty + placeholder instead of literal.
          this.credentialSaved = {
            'webhooks.cleanup': cfg.webhooks.cleanup === this.credMask,
            'webhooks.info': cfg.webhooks.info === this.credMask,
            'gotify.token': cfg.gotify.token === this.credMask,
          };
          if (cfg.webhooks.cleanup === this.credMask) cfg.webhooks.cleanup = '';
          if (cfg.webhooks.info === this.credMask) cfg.webhooks.info = '';
          if (cfg.gotify.token === this.credMask) cfg.gotify.token = '';
          this.editConfig = cfg;
          this.configDirty = false;
        }
      } catch {}
    },
    // Restore the mask sentinel for any credential field that was previously
    // saved and remains empty - signals "no change" to the server. If the
    // user explicitly cleared the saved state (via the Remove button), the
    // field passes through as empty and the server treats it as a clear.
    buildConfigSavePayload() {
      const payload = JSON.parse(JSON.stringify(this.editConfig));
      const fields = [
        ['webhooks', 'cleanup'],
        ['webhooks', 'info'],
        ['gotify', 'token'],
      ];
      for (const [parent, child] of fields) {
        const key = `${parent}.${child}`;
        if (this.credentialSaved[key] && payload[parent] && (payload[parent][child] === '' || payload[parent][child] === undefined)) {
          payload[parent][child] = this.credMask;
        }
      }
      return payload;
    },
    // Resolve the value to send to a test endpoint: user-typed value if any,
    // mask sentinel if the field still represents a stored credential, empty
    // string otherwise.
    credValueForRequest(parent, child) {
      const live = this.editConfig?.[parent]?.[child];
      if (live) return live;
      if (this.credentialSaved[`${parent}.${child}`]) return this.credMask;
      return '';
    },
    // Mark a saved credential as deliberately removed - next save will clear
    // it on the server. Also wipes any user input that hasn't been saved yet.
    clearSavedCredential(parent, child) {
      this.credentialSaved[`${parent}.${child}`] = false;
      if (this.editConfig?.[parent]) this.editConfig[parent][child] = '';
      this.configDirty = true;
    },
    async saveConfig() {
      try {
        const r = await fetch('/api/config', {
          method: 'PUT',
          headers: this.apiHeaders(),
          body: JSON.stringify(this.buildConfigSavePayload()),
        });
        if (r.ok) {
          this.configDirty = false;
          this.showToast('Configuration saved');
          await this.loadStatus();
          // Sync schedule editor if schedule or timezone changed
          this.scheduleEdit.schedule = this.editConfig.schedule || '0 2 * * *';
        } else {
          const data = await r.json();
          this.showToast(data.error || 'Save failed', 'error');
        }
      } catch (err) {
        this.showToast('Save failed: ' + err.message, 'error');
      }
    },
    async testWebhook(type) {
      const url = this.credValueForRequest('webhooks', type);
      if (!url) return;
      this.webhookTesting = type;
      try {
        const r = await fetch('/api/config/test-webhook', {
          method: 'POST',
          headers: this.apiHeaders(),
          body: JSON.stringify({ type, url }),
        });
        const data = await r.json();
        if (r.ok) {
          this.showToast(`Test message sent to ${type} webhook`);
        } else {
          this.showToast(data.error || 'Webhook test failed', 'error');
        }
      } catch (err) {
        this.showToast('Webhook test failed: ' + err.message, 'error');
      } finally {
        this.webhookTesting = null;
      }
    },
    async testGotify() {
      const url = this.editConfig.gotify?.url;
      const token = this.credValueForRequest('gotify', 'token');
      if (!url || !token) return;
      this.gotifyTesting = true;
      try {
        const r = await fetch('/api/config/test-gotify', {
          method: 'POST',
          headers: this.apiHeaders(),
          body: JSON.stringify({ url, token }),
        });
        const data = await r.json();
        if (r.ok) {
          this.showToast('Test message sent to Gotify');
        } else {
          this.showToast(data.error || 'Gotify test failed', 'error');
        }
      } catch (err) {
        this.showToast('Gotify test failed: ' + err.message, 'error');
      } finally {
        this.gotifyTesting = false;
      }
    },
    async checkPerms() {
      this.permChecking = true;
      try {
        const r = await fetch('/api/cleanup/permissions');
        if (r.ok) {
          this.permCheck = await r.json();
        } else {
          this.showToast('Failed to check permissions', 'error');
        }
      } catch {
        this.showToast('Failed to check permissions', 'error');
      }
      this.permChecking = false;
    },
    async loadWebhooks() {
      this.webhooksLoading = true;
      this.webhooksError = null;
      try {
        const r = await fetch('/api/webhooks');
        if (r.ok) {
          this.webhooksData = await r.json();
          // Auto-expand all categories on first load
          this.webhooksExpanded = this.webhooksData.categories.map((_, i) => i);
          this.showToast(`Found ${this.webhooksData.total} webhook${this.webhooksData.total !== 1 ? 's' : ''}`);
        } else {
          const data = await r.json().catch(() => ({}));
          this.webhooksError = data.error || `Failed to fetch webhooks (HTTP ${r.status})`;
        }
      } catch (err) {
        this.webhooksError = 'Failed to fetch webhooks: ' + err.message;
      } finally {
        this.webhooksLoading = false;
      }
    },
    exportWebhooksYaml() {
      if (!this.webhooksData) return;
      let yaml = '';
      for (const cat of this.webhooksData.categories) {
        yaml += cat.category + ':\n';
        for (const ch of cat.channels) {
          for (const wh of ch.webhooks) {
            const label = ch.webhooks.length > 1 ? ch.name + ' (' + wh.name + ')' : ch.name;
            yaml += '  ' + label + ': ' + wh.url + '\n';
          }
        }
        yaml += '\n';
      }
      const blob = new Blob([yaml.trimEnd() + '\n'], { type: 'text/yaml' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'webhooks.yml';
      a.click();
      URL.revokeObjectURL(a.href);
      this.showToast('Exported webhooks.yml');
    },
    async copyWebhookUrl(url, name) {
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(url);
        } else {
          // Fallback for HTTP contexts
          const ta = document.createElement('textarea');
          ta.value = url;
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          document.body.removeChild(ta);
        }
        this.showToast(`Copied URL for "${name}"`);
      } catch {
        this.showToast('Failed to copy URL', 'error');
      }
    },
    async runCleanup() {
      this.cleanupRunning = true;
      this.cleanupResults = null;
      this.cleanupCurrentChannel = null; this.cleanupChannelProgress = null; this.cleanupDryRun = null;
      this.startCleanupTimer();
      try {
        const endpoint = this.cleanupMode === 'live' ? '/api/cleanup/run' : '/api/cleanup/dryrun';
        const body = this.cleanupCategory ? { category: this.cleanupCategory } : {};
        const r = await fetch(endpoint, {
          method: 'POST',
          headers: this.apiHeaders(),
          body: JSON.stringify(body),
        });
        if (r.ok) {
          const label = this.cleanupMode === 'live' ? 'Cleanup' : 'Dry-run';
          this.showToast(`${label} started`);
          // Results arrive via SSE cleanup-complete event - no polling needed
        } else {
          const data = await r.json();
          this.showToast(data.error || 'Failed', 'error');
          this.cleanupRunning = false; this.stopCleanupTimer();
        }
      } catch (err) {
        this.showToast('Failed: ' + err.message, 'error');
        this.cleanupRunning = false; this.stopCleanupTimer();
      }
    },
    async cancelCleanup() {
      this.cleanupCancelling = true;
      try {
        const r = await fetch('/api/cleanup/cancel', { method: 'POST', headers: this.apiHeaders() });
        if (r.ok) {
          this.showToast('Stopping cleanup...');
        } else {
          const data = await r.json();
          this.showToast(data.error || 'Stop failed', 'error');
          this.cleanupCancelling = false;
        }
      } catch (err) {
        this.showToast('Stop failed: ' + err.message, 'error');
        this.cleanupCancelling = false;
      }
    },
    startCleanupTimer(serverStartTime) {
      this.cleanupStartTime = serverStartTime || Date.now();
      this.cleanupElapsed = Date.now() - this.cleanupStartTime;
      if (this.cleanupTimer) clearInterval(this.cleanupTimer);
      this.cleanupTimer = setInterval(() => { this.cleanupElapsed = Date.now() - this.cleanupStartTime; }, 1000);
    },
    stopCleanupTimer() {
      if (this.cleanupTimer) { clearInterval(this.cleanupTimer); this.cleanupTimer = null; }
      this.cleanupElapsed = null;
    },
    async syncChannels() {
      this.syncRunning = true;
      try {
        const r = await fetch('/api/cleanup/sync', { method: 'POST', headers: this.apiHeaders() });
        const data = await r.json();
        if (r.ok) {
          this.syncResults = data;
          const msg = data.changes > 0
            ? `Sync complete: ${data.categories} categories, ${data.channels} channels (${data.changes} changes)`
            : `Sync complete: ${data.categories} categories, ${data.channels} channels - no changes`;
          this.showToast(msg);
          await this.loadConfig();
          await this.loadStatus();
        } else {
          this.showToast(data.error || 'Sync failed', 'error');
        }
      } catch (err) {
        this.showToast('Sync failed: ' + err.message, 'error');
      } finally {
        this.syncRunning = false;
      }
    },
    async runCategory(catName) {
      try {
        const endpoint = this.status.dryRun ? '/api/cleanup/dryrun' : '/api/cleanup/run';
        const r = await fetch(endpoint, {
          method: 'POST',
          headers: this.apiHeaders(),
          body: JSON.stringify({ category: catName }),
        });
        const data = await r.json();
        if (r.ok) {
          // Clear previous results, set running
          const cleared = { ...this.categoryResults }; delete cleared[catName]; this.categoryResults = cleared;
          this.categoryRunning = { ...this.categoryRunning, [catName]: true };
          this.cleanupRunning = true;
          this.startCleanupTimer();
          if (!this.openCategories.includes(catName)) this.openCategories.push(catName);
          this.showToast(`${this.status.dryRun ? 'Dry-run' : 'Cleanup'} started for ${catName}`);
        } else {
          this.showToast(data.error || 'Failed', 'error');
          this.cleanupRunning = false; this.stopCleanupTimer();
        }
      } catch (err) {
        this.showToast('Failed: ' + err.message, 'error');
        this.cleanupRunning = false; this.stopCleanupTimer();
      }
    },
    async runChannel(catName, chName) {
      try {
        const endpoint = this.status.dryRun ? '/api/cleanup/dryrun' : '/api/cleanup/run';
        const r = await fetch(endpoint, {
          method: 'POST',
          headers: this.apiHeaders(),
          body: JSON.stringify({ category: catName, channel: chName }),
        });
        const data = await r.json();
        if (r.ok) {
          const cleared = { ...this.categoryResults }; delete cleared[catName]; this.categoryResults = cleared;
          this.categoryRunning = { ...this.categoryRunning, [catName]: true };
          this.cleanupRunning = true;
          this.startCleanupTimer();
          if (!this.openCategories.includes(catName)) this.openCategories.push(catName);
          this.showToast(`${this.status.dryRun ? 'Dry-run' : 'Cleanup'} started for #${chName}`);
        } else {
          this.showToast(data.error || 'Failed', 'error');
          this.cleanupRunning = false; this.stopCleanupTimer();
        }
      } catch (err) {
        this.showToast('Failed: ' + err.message, 'error');
        this.cleanupRunning = false; this.stopCleanupTimer();
      }
    },
    // Per-category/channel run results now arrive via SSE cleanup-complete event
    async saveSchedule() {
      try {
        const r = await fetch('/api/config/global', {
          method: 'PATCH',
          headers: this.apiHeaders(),
          body: JSON.stringify({ schedule: this.scheduleEdit.schedule }),
        });
        if (r.ok) {
          this.showToast('Schedule saved');
          await this.loadStatus();
          this.editConfig.schedule = this.scheduleEdit.schedule;
        } else {
          const data = await r.json();
          this.showToast(data.error || 'Save failed', 'error');
        }
      } catch (err) {
        this.showToast('Save failed: ' + err.message, 'error');
      }
    },

    // --- Logs ---
    async loadLogs() {
      try {
        const params = new URLSearchParams();
        if (this.logDate) params.set('date', this.logDate);
        params.set('limit', '500');
        const r = await fetch('/api/logs?' + params);
        if (r.ok) {
          const data = await r.json();
          this.logFiles = data.files || [];
          // Parse log lines into objects with stable IDs
          this.logSeq = 0;
          this.logLines = data.lines.map(line => ({ ...this.parseLogLine(line), _id: ++this.logSeq }));
        }
      } catch {}
    },
    connectSSE() {
      if (this.sseSource) { this.sseSource.close(); this.sseSource = null; }
      this.sseSource = new EventSource('/api/logs/stream');
      this.sseSource.onopen = () => { this.sseConnected = true; this._sseRetries = 0; };
      this.sseSource.onerror = () => {
        this.sseConnected = false;
        // EventSource auto-reconnects, but if it keeps failing, reconnect with backoff
        this._sseRetries = (this._sseRetries || 0) + 1;
        if (this._sseRetries >= 5) {
          this.sseSource.close();
          const delay = Math.min(30000, 2000 * this._sseRetries);
          setTimeout(() => this.connectSSE(), delay);
        }
      };
      // Listen for cleanup-progress event - incremental results per channel
      this.sseSource.addEventListener('cleanup-progress', (e) => {
        try {
          const data = JSON.parse(e.data);
          if (!data.channel) {
            // Scanning event - update current channel indicator
            this.cleanupCurrentChannel = data.currentChannel || null;
            this.cleanupChannelProgress = data.channelIndex && data.channelCount ? `${data.channelIndex}/${data.channelCount}` : null;
            if (data.dryRun !== undefined) this.cleanupDryRun = data.dryRun;
            // Create category entry immediately so it appears in live view
            if (data.category) {
              if (!this.cleanupResults) {
                this.cleanupResults = { totalProcessed: 0, totalPurged: 0, totalErrors: 0, dryRun: data.dryRun, categories: {} };
              }
              if (!this.cleanupResults.categories[data.category]) {
                this.cleanupResults.categories[data.category] = { processed: 0, purged: 0, errors: 0, channels: [] };
                this.cleanupResults = { ...this.cleanupResults };
              }
            }
          } else {
            // Channel result - build up cleanupResults incrementally
            if (!this.cleanupResults) {
              this.cleanupResults = { totalProcessed: 0, totalPurged: 0, totalErrors: 0, dryRun: data.dryRun, categories: {} };
            }
            if (!this.cleanupResults.categories[data.category]) {
              this.cleanupResults.categories[data.category] = { processed: 0, purged: 0, errors: 0, channels: [] };
            }
            const cat = this.cleanupResults.categories[data.category];
            cat.channels.push(data.channel);
            cat.processed = cat.channels.length;
            cat.purged = cat.channels.reduce((sum, ch) => sum + (ch.purged || 0), 0);
            cat.errors = cat.channels.filter(ch => ch.error).length;
            this.cleanupResults.totalProcessed = data.totalProcessed;
            this.cleanupResults.totalPurged = data.totalPurged;
            this.cleanupResults.totalErrors = data.totalErrors;
            // Force reactivity
            this.cleanupResults = { ...this.cleanupResults };
          }
        } catch (err) { console.warn('SSE cleanup-progress parse error:', err); }
      });
      // Listen for cleanup-complete event - handles both Cleanup tab and per-category runs
      this.sseSource.addEventListener('cleanup-complete', (e) => {
        try {
          const stats = JSON.parse(e.data);
          // Update Cleanup tab - authoritative final data replaces progressive state
          this.cleanupResults = stats;
          this.cleanupLastRun = new Date().toISOString();
          this.cleanupRunning = false; this.stopCleanupTimer();
          this.cleanupCancelling = false;
          this.cleanupCurrentChannel = null; this.cleanupChannelProgress = null; this.cleanupDryRun = null;
          // Update per-category results in Overview tab
          if (stats.categories) {
            for (const [catName, catData] of Object.entries(stats.categories)) {
              if (this.categoryRunning[catName]) {
                this.categoryResults = { ...this.categoryResults, [catName]: {
                  ...catData, dryRun: stats.dryRun, duration: stats.duration,
                }};
                const updated = { ...this.categoryRunning }; delete updated[catName]; this.categoryRunning = updated;
              }
            }
          }
          this.loadStats();
          this.loadStatus();
        } catch (err) { console.warn('SSE cleanup-complete parse error:', err); }
      });
      this.sseSource.onmessage = (e) => {
        try {
          const data = JSON.parse(e.data);
          if (data.type === 'connected') return;
          data._id = ++this.logSeq;
          this.logLines.push(data);
          // Keep max 1000 lines
          if (this.logLines.length > 1000) this.logLines.splice(0, this.logLines.length - 1000);
        } catch {}
      };
    },
    parseLogLine(line) {
      const m = line.match(/^\[(.+?)\]\s+\[(\w+)\]\s+(.*)$/);
      if (m) return { timestamp: m[1], level: m[2], message: m[3] };
      return { message: line };
    },
    get filteredLogs() {
      const filtered = this.logLines.filter(l => {
        if (this.logFilter !== 'All' && l.level !== this.logFilter) return false;
        if (this.logSearch && !(l.message || '').toLowerCase().includes(this.logSearch.toLowerCase())) return false;
        return true;
      });
      return [...filtered].reverse();
    },

    // --- Statistics ---
    get statsHighestRun() {
      const liveRuns = (this.stats.history || []).filter(h => !h.dryRun && h.purged > 0);
      if (liveRuns.length === 0) return { purged: 0, date: '' };
      const best = liveRuns.reduce((a, b) => a.purged > b.purged ? a : b);
      return { purged: best.purged, date: new Date(best.timestamp).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) };
    },
    get statsErrorRate() {
      if (!this.stats.lifetime?.totalRuns) return 0;
      return this.stats.lifetime.totalErrors / this.stats.lifetime.totalRuns;
    },
    get statsBreakdownEmpty() {
      const bd = this.getBreakdownData();
      return bd.catData.length === 0 && bd.chData.length === 0;
    },
    getBreakdownData() {
      if (this.statsView === 'allTime') {
        const catEntries = Object.entries(this.stats.categoryTotals || {}).filter(([,v]) => v > 0).sort((a,b) => b[1] - a[1]);
        const chEntries = Object.entries(this.stats.channelTotals || {}).filter(([,v]) => v > 0).sort((a,b) => b[1] - a[1]).slice(0, 10);
        return {
          catLabels: catEntries.map(e => e[0]), catData: catEntries.map(e => e[1]),
          chLabels: chEntries.map(e => '#' + e[0].split('/').pop()), chData: chEntries.map(e => e[1]),
          barColor: '#3fb950',
        };
      }
      // Last run - from lastLiveRun.categories (excludes dry-runs)
      const cats = this.stats.lastLiveRun?.categories || {};
      const catEntries = Object.entries(cats).map(([name, d]) => [name, d.purged || 0]).filter(([,v]) => v > 0).sort((a,b) => b[1] - a[1]);
      const chAll = [];
      for (const [, catData] of Object.entries(cats)) {
        for (const ch of catData.channels || []) {
          if (ch.purged > 0) chAll.push(['#' + ch.name, ch.purged]);
        }
      }
      chAll.sort((a,b) => b[1] - a[1]);
      const chTop = chAll.slice(0, 10);
      return {
        catLabels: catEntries.map(e => e[0]), catData: catEntries.map(e => e[1]),
        chLabels: chTop.map(e => e[0]), chData: chTop.map(e => e[1]),
        barColor: '#58a6ff',
      };
    },
    initStatsCharts() {
      // Init can be queued twice (fast tab switches, back/forward), and
      // Chart.js refuses a canvas that still has a chart. Start clean.
      this.destroyStatsCharts();
      if (!this.stats.history || this.stats.history.length === 0) return;

      // Timeline - live runs only, chronological
      const liveHistory = [...(this.stats.history || [])].filter(h => !h.dryRun).reverse();
      const tlLabels = liveHistory.map(h => new Date(h.timestamp).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }));
      const tlPurged = liveHistory.map(h => h.purged);
      const tlErrors = liveHistory.map(h => h.errors);
      const tlEl = document.getElementById('timelineChart');
      if (tlEl) {
        window._statsTimelineChart = new Chart(tlEl, {
          type: 'line',
          data: {
            labels: tlLabels,
            datasets: [
              { label: 'Deleted', data: tlPurged, borderColor: '#58a6ff', backgroundColor: 'rgba(88,166,255,0.08)', fill: true, tension: 0.4, pointRadius: 0, pointHoverRadius: 5, pointBackgroundColor: '#58a6ff', borderWidth: 2 },
              { label: 'Errors', data: tlErrors, borderColor: '#f85149', fill: false, tension: 0.4, pointRadius: 0, pointHoverRadius: 4, pointBackgroundColor: '#f85149', borderWidth: 1.5 },
            ],
          },
          options: {
            responsive: true, maintainAspectRatio: false,
            interaction: { intersect: false, mode: 'index' },
            plugins: { legend: { position: 'top', align: 'end', labels: { boxWidth: 12, padding: 16, usePointStyle: true } }, tooltip: chartTooltip },
            scales: { x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkipPadding: 20 } }, y: { beginAtZero: true, grid: { color: '#21262d' } } },
          },
        });
      }

      // Breakdown charts
      const bd = this.getBreakdownData();
      const catEl = document.getElementById('categoryChart');
      if (catEl) {
        window._statsCategoryChart = new Chart(catEl, {
          type: 'doughnut',
          data: {
            labels: bd.catLabels,
            datasets: [{ data: bd.catData, backgroundColor: chartPalette.slice(0, bd.catLabels.length), borderColor: '#161b22', borderWidth: 2 }],
          },
          options: {
            responsive: true, maintainAspectRatio: false, cutout: '55%',
            plugins: {
              legend: { position: 'right', labels: { boxWidth: 10, padding: 10, usePointStyle: true } },
              tooltip: { ...chartTooltip, callbacks: { label: (ctx) => ` ${ctx.label}: ${ctx.parsed.toLocaleString()} messages` } },
            },
          },
        });
      }
      const chEl = document.getElementById('topChannelsChart');
      if (chEl) {
        window._statsChannelsChart = new Chart(chEl, {
          type: 'bar',
          data: {
            labels: bd.chLabels,
            datasets: [{ label: 'Messages deleted', data: bd.chData, backgroundColor: bd.barColor, hoverBackgroundColor: '#79c0ff', borderRadius: 3, barThickness: 22 }],
          },
          options: {
            indexAxis: 'y', responsive: true, maintainAspectRatio: false,
            plugins: { legend: { display: false }, tooltip: chartTooltip },
            scales: {
              x: { beginAtZero: true, grid: { color: '#21262d' } },
              y: { grid: { display: false }, ticks: { font: { family: "'SF Mono', Monaco, monospace", size: 11 } } },
            },
          },
        });
      }
    },
    destroyStatsCharts() {
      if (window._statsTimelineChart) { window._statsTimelineChart.destroy(); window._statsTimelineChart = null; }
      if (window._statsCategoryChart) { window._statsCategoryChart.destroy(); window._statsCategoryChart = null; }
      if (window._statsChannelsChart) { window._statsChannelsChart.destroy(); window._statsChannelsChart = null; }
      // Also catch a chart on the canvas that lost its window reference.
      for (const id of ['timelineChart', 'categoryChart', 'topChannelsChart']) {
        const el = document.getElementById(id);
        const orphan = el && typeof Chart !== 'undefined' ? Chart.getChart(el) : null;
        if (orphan) orphan.destroy();
      }
    },
    updateBreakdownCharts() {
      const bd = this.getBreakdownData();
      if (window._statsCategoryChart) {
        window._statsCategoryChart.data.labels = bd.catLabels;
        window._statsCategoryChart.data.datasets[0].data = bd.catData;
        window._statsCategoryChart.data.datasets[0].backgroundColor = chartPalette.slice(0, bd.catLabels.length);
        window._statsCategoryChart.update();
      }
      if (window._statsChannelsChart) {
        window._statsChannelsChart.data.labels = bd.chLabels;
        window._statsChannelsChart.data.datasets[0].data = bd.chData;
        window._statsChannelsChart.data.datasets[0].backgroundColor = bd.barColor;
        window._statsChannelsChart.update();
      }
    },
    updateStatsCharts() {
      // If charts don't exist yet (first data arrived while on this tab), initialize them
      if (!window._statsTimelineChart) { this.initStatsCharts(); return; }
      const liveHistory = [...(this.stats.history || [])].filter(h => !h.dryRun).reverse();
      window._statsTimelineChart.data.labels = liveHistory.map(h => new Date(h.timestamp).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }));
      window._statsTimelineChart.data.datasets[0].data = liveHistory.map(h => h.purged);
      window._statsTimelineChart.data.datasets[1].data = liveHistory.map(h => h.errors);
      window._statsTimelineChart.update();
      this.updateBreakdownCharts();
    },

    // --- Config helpers ---
    toggleCategory(name) {
      const idx = this.openCategories.indexOf(name);
      if (idx >= 0) this.openCategories.splice(idx, 1);
      else this.openCategories.push(name);
    },
    channelName(ch) {
      if (typeof ch === 'string') return ch;
      if (typeof ch === 'object' && ch !== null) return Object.keys(ch)[0];
      return '';
    },
    retentionMenuPos: '',
    openRetentionMenu(catName, idx, event, ch) {
      const key = catName + '-' + idx;
      if (this.retentionMenu === key) { this.retentionMenu = null; return; }
      // Position dropdown near the button using fixed positioning
      const rect = event.currentTarget.getBoundingClientRect();
      const menuHeight = 130; // approximate height of dropdown
      const fitsBelow = rect.bottom + menuHeight + 8 < window.innerHeight;
      const top = fitsBelow ? rect.bottom + 4 : rect.top - menuHeight - 4;
      this.retentionMenuPos = `top:${top}px;left:${Math.min(rect.left, window.innerWidth - 200)}px`;
      this.retentionCustom = (typeof ch === 'object' && ch !== null && Object.values(ch)[0] > 0) ? Object.values(ch)[0] : '';
      this.retentionMenu = key;
    },
    retentionBtnText(ch, cat) {
      const eff = this.channelEffectiveRetention(ch, cat);
      if (eff === -1) return 'Skipped';
      const deleteOld = cat.deleteOld !== false;
      return this.retentionEffect(eff, deleteOld);
    },
    applyRetentionCustom(catName, idx) {
      const val = parseInt(this.retentionCustom, 10);
      if (!isNaN(val) && val >= 0) {
        this.setChannelOverride(catName, idx, String(val));
        this.retentionMenu = null;
      }
    },
    setChannelOverride(catName, idx, value) {
      const cat = this.editConfig.categories[catName];
      if (!cat || !cat._channels) return;
      const ch = cat._channels[idx];
      const name = this.channelName(ch);
      if (value === '' || value === null || value === undefined) {
        // Remove override - make it a plain string
        cat._channels.splice(idx, 1, name);
      } else {
        const parsed = parseInt(value, 10);
        if (isNaN(parsed)) return;
        cat._channels.splice(idx, 1, { [name]: parsed });
      }
      this.configDirty = true;
    },
    // --- Rules editor ---
    blankRule() {
      return {
        action: 'delete',
        conditions: [{ type: 'word', value: '', caseInsensitive: true }],
        note: '',
      };
    },
    conditionRequiresValue(type) {
      return !['bot', 'pinned', 'image', 'reply', 'url', 'attachment', 'mention'].includes(type);
    },
    conditionAcceptsValue(type) {
      return !['bot', 'pinned', 'image', 'reply'].includes(type);
    },
    conditionSupportsCase(type) {
      // Regex-driven types honour the Aa toggle. user/mention are literal,
      // word is always case-insensitive by default with toggle to override.
      return ['word', 'regex', 'url', 'attachment'].includes(type);
    },
    conditionPlaceholder(type) {
      const t = this.conditionTypes.find(x => x.value === type);
      return t ? t.placeholder : '';
    },
    conditionTypeLabel(type) {
      const t = this.conditionTypes.find(x => x.value === type);
      return t ? t.label : type;
    },
    addConditionToModal() {
      if (!this.ruleModal.rule) return;
      this.ruleModal.rule.conditions.push({ type: 'word', value: '', caseInsensitive: true });
    },
    removeConditionFromModal(idx) {
      if (!this.ruleModal.rule) return;
      if (this.ruleModal.rule.conditions.length <= 1) return;
      this.ruleModal.rule.conditions.splice(idx, 1);
    },
    openNewRuleModal(scope, scopeName) {
      this.ruleModal = {
        show: true,
        scope,
        scopeName: scopeName || '',
        editIdx: null,
        rule: this.blankRule(),
        scopeMode: 'all',
        activeTab: 'edit',
        conflict: null,
      };
    },
    openRunRuleModal(scope, scopeName, idx) {
      const list = scope === 'global'
        ? (this.editConfig.rules || [])
        : ((this.editConfig.categories[scopeName] || {}).rules || []);
      const rule = list[idx];
      if (!rule) return;
      this.runRuleModal = {
        show: true,
        scope,
        scopeName: scopeName || '',
        ruleIdx: idx,
        ruleDescription: this.describeRule(rule),
        ruleAction: rule.action || 'delete',
        busy: false,
        error: '',
      };
    },
    closeRunRuleModal() {
      this.runRuleModal.show = false;
    },
    async confirmRunRule(dryRun) {
      const m = this.runRuleModal;
      m.error = '';
      m.busy = true;
      try {
        const r = await fetch('/api/cleanup/run-rule', {
          method: 'POST',
          headers: this.apiHeaders(),
          credentials: 'same-origin',
          body: JSON.stringify({
            scope: m.scope,
            categoryName: m.scope === 'category' ? m.scopeName : null,
            ruleIdx: m.ruleIdx,
            dryRun,
          }),
        });
        const data = await r.json();
        if (r.ok) {
          const where = m.scope === 'global' ? 'global' : m.scopeName;
          this.showToast(`${dryRun ? 'Dry run' : 'Live run'} started on ${where}. See cleanup results.`);
          this.tab = 'cleanup';
          this.closeRunRuleModal();
        } else {
          m.error = data.error || 'Run failed';
        }
      } catch (err) {
        m.error = 'Network error: ' + err.message;
      } finally {
        m.busy = false;
      }
    },
    openEditRuleModal(scope, scopeName, idx) {
      const list = scope === 'global'
        ? (this.editConfig.rules || [])
        : ((this.editConfig.categories[scopeName] || {}).rules || []);
      const src = list[idx];
      if (!src) return;
      const clone = JSON.parse(JSON.stringify(src));
      if (!Array.isArray(clone.conditions) || clone.conditions.length === 0) {
        clone.conditions = [{ type: 'word', value: '', caseInsensitive: true }];
      }
      let scopeMode = 'all';
      const allowKey = scope === 'global' ? 'categories' : 'channels';
      const excludeKey = scope === 'global' ? 'excludeCategories' : 'excludeChannels';
      if (Array.isArray(clone[allowKey]) && clone[allowKey].length > 0) {
        scopeMode = 'only';
      } else if (Array.isArray(clone[excludeKey]) && clone[excludeKey].length > 0) {
        scopeMode = 'except';
      }
      this.ruleModal = {
        show: true,
        scope,
        scopeName: scopeName || '',
        editIdx: idx,
        rule: clone,
        scopeMode,
        activeTab: 'edit',
        conflict: null,
      };
    },
    closeRuleModal() {
      this.ruleModal.show = false;
      this.ruleModal.rule = null;
      this.ruleModal.conflict = null;
    },
    ruleModalChannelOptions() {
      if (this.ruleModal.scope !== 'category') return [];
      const cat = this.editConfig.categories[this.ruleModal.scopeName];
      if (!cat || !Array.isArray(cat._channels)) return [];
      return cat._channels.map(c => typeof c === 'string' ? c : Object.keys(c)[0]).filter(Boolean);
    },
    ruleModalCategoryOptions() {
      return Object.keys(this.editConfig.categories || {}).sort();
    },
    ruleModalScopeList() {
      return this.ruleModal.scope === 'global'
        ? this.ruleModalCategoryOptions()
        : this.ruleModalChannelOptions();
    },
    ruleModalScopeFieldName() {
      const m = this.ruleModal.scopeMode;
      const isGlobal = this.ruleModal.scope === 'global';
      if (m === 'only')   return isGlobal ? 'categories'         : 'channels';
      if (m === 'except') return isGlobal ? 'excludeCategories'  : 'excludeChannels';
      return null;
    },
    ruleModalScopeNames() {
      const k = this.ruleModalScopeFieldName();
      if (!k) return [];
      const list = this.ruleModal.rule?.[k];
      return Array.isArray(list) ? list : [];
    },
    toggleRuleModalScopeName(name) {
      const k = this.ruleModalScopeFieldName();
      if (!k || !this.ruleModal.rule) return;
      if (!Array.isArray(this.ruleModal.rule[k])) this.ruleModal.rule[k] = [];
      const list = this.ruleModal.rule[k];
      const idx = list.indexOf(name);
      if (idx >= 0) list.splice(idx, 1);
      else list.push(name);
    },
    setRuleModalScopeMode(mode) {
      // Clean the other field when switching modes so we don't accidentally
      // persist a stale exclude list when the rule moved to 'only'.
      if (!this.ruleModal.rule) return;
      const isGlobal = this.ruleModal.scope === 'global';
      const allowKey   = isGlobal ? 'categories'        : 'channels';
      const excludeKey = isGlobal ? 'excludeCategories' : 'excludeChannels';
      if (mode === 'all')    { delete this.ruleModal.rule[allowKey]; delete this.ruleModal.rule[excludeKey]; }
      if (mode === 'only')   { delete this.ruleModal.rule[excludeKey]; if (!Array.isArray(this.ruleModal.rule[allowKey])) this.ruleModal.rule[allowKey] = []; }
      if (mode === 'except') { delete this.ruleModal.rule[allowKey];   if (!Array.isArray(this.ruleModal.rule[excludeKey])) this.ruleModal.rule[excludeKey] = []; }
      this.ruleModal.scopeMode = mode;
    },
    ruleModalCanSave() {
      const r = this.ruleModal.rule;
      if (!r || (r.action !== 'keep' && r.action !== 'delete')) return false;
      if (!Array.isArray(r.conditions) || r.conditions.length === 0) return false;
      for (const c of r.conditions) {
        if (!c || !c.type) return false;
        if (this.conditionRequiresValue(c.type) && (!c.value || !c.value.length)) return false;
      }
      if (this.ruleModal.scopeMode === 'only' && this.ruleModalScopeNames().length === 0) return false;
      return true;
    },
    saveRuleModal() {
      const r = this.ruleModal.rule;
      if (!this.ruleModalCanSave()) return;
      // Strip empty value fields for valueless types so the YAML stays clean
      for (const c of r.conditions) {
        if (!this.conditionAcceptsValue(c.type)) delete c.value;
        if (!this.conditionSupportsCase(c.type)) delete c.caseInsensitive;
        // 'and' is the default join, no need to persist it explicitly.
        if (c.join === 'and') delete c.join;
      }
      // The first condition's join is ignored at runtime; drop it for cleanliness.
      if (r.conditions[0]) delete r.conditions[0].join;
      if (typeof r.note === 'string' && r.note.trim() === '') delete r.note;
      const targetList = this.ruleModal.scope === 'global'
        ? (this.editConfig.rules = Array.isArray(this.editConfig.rules) ? this.editConfig.rules : [])
        : ((this.editConfig.categories[this.ruleModal.scopeName].rules = Array.isArray(this.editConfig.categories[this.ruleModal.scopeName].rules) ? this.editConfig.categories[this.ruleModal.scopeName].rules : []));
      if (this.ruleModal.editIdx === null) {
        targetList.push(r);
      } else {
        targetList.splice(this.ruleModal.editIdx, 1, r);
      }
      this.configDirty = true;
      this.closeRuleModal();
      // Auto-persist rule edits so the user doesn't have to do two saves
      // (modal Save + main Save). Failure shows a toast; the rule stays in
      // editConfig and the main Save button remains available for retry.
      this.saveConfig();
    },
    removeRule(scope, scopeName, idx) {
      const list = scope === 'global'
        ? (this.editConfig.rules || [])
        : ((this.editConfig.categories[scopeName] || {}).rules || []);
      if (idx < 0 || idx >= list.length) return;
      list.splice(idx, 1);
      this.configDirty = true;
      // Same reasoning - removing a rule should take effect right away.
      this.saveConfig();
    },
    // Human-readable summary of a rule for the listing - mirrors describeRule
    // on the backend so the same rule reads the same way in the log and the UI.
    // Groups conditions by the AND/OR join field, then renders the groups with
    // OR between them. Single-group rules render their AND chain inline.
    describeRule(rule) {
      if (!rule) return '(unknown rule)';
      if (rule.note) return rule.note;
      const describeC = c => {
        switch (c.type) {
          case 'bot':        return 'any bot';
          case 'pinned':     return 'pinned';
          case 'user':       return `user ${c.value}`;
          case 'url':        return c.value ? `URL matching /${c.value}/` : 'any URL';
          case 'word':       return `word "${c.value}"`;
          case 'regex':      return `text matching /${c.value}/`;
          case 'attachment': return c.value ? `attachment named /${c.value}/` : 'any attachment';
          case 'image':      return 'an image';
          case 'mention':    return c.value ? `mention of ${c.value}` : 'any mention';
          case 'reply':      return 'a reply';
          default:           return c.type;
        }
      };
      const groups = [];
      let current = [];
      for (const c of (rule.conditions || [])) {
        if (current.length === 0) current.push(c);
        else if (c.join === 'or') { groups.push(current); current = [c]; }
        else current.push(c);
      }
      if (current.length > 0) groups.push(current);
      const describeGroup = g => g.length === 1 ? describeC(g[0]) : `(${g.map(describeC).join(' AND ')})`;
      return groups.length === 1 ? describeGroup(groups[0]) : groups.map(describeGroup).join(' OR ');
    },
    ruleScopeSummary(rule, scope) {
      if (scope === 'global') {
        if (Array.isArray(rule.categories) && rule.categories.length > 0) {
          return `Only ${rule.categories.length} categor${rule.categories.length === 1 ? 'y' : 'ies'}`;
        }
        if (Array.isArray(rule.excludeCategories) && rule.excludeCategories.length > 0) {
          return `All except ${rule.excludeCategories.length}`;
        }
        return 'Everywhere';
      }
      if (Array.isArray(rule.channels) && rule.channels.length > 0) {
        return rule.channels.length === 1
          ? `Only #${rule.channels[0]}`
          : `Only ${rule.channels.length} channels`;
      }
      if (Array.isArray(rule.excludeChannels) && rule.excludeChannels.length > 0) {
        return rule.excludeChannels.length === 1
          ? `All except #${rule.excludeChannels[0]}`
          : `All except ${rule.excludeChannels.length}`;
      }
      return 'All channels';
    },
    setCategoryDefault(catName, value) {
      const cat = this.editConfig.categories[catName];
      if (!cat) return;
      if (value === '' || value === null || value === undefined) {
        delete cat.default;
      } else {
        const parsed = parseInt(value, 10);
        if (isNaN(parsed)) return;
        cat.default = parsed;
      }
      this.configDirty = true;
    },
    // --- Mass edit retention ---
    get massEditCatNames() {
      return Object.keys(this.editConfig.categories || {}).sort((a, b) => a.localeCompare(b));
    },
    get massEditSelectedCount() {
      return Object.values(this.massEditSelected).filter(Boolean).length;
    },
    get massEditAllSelected() {
      const names = this.massEditCatNames;
      return names.length > 0 && names.every(n => this.massEditSelected[n]);
    },
    massEditToggleAll() {
      const allSelected = this.massEditAllSelected;
      for (const name of this.massEditCatNames) {
        this.massEditSelected[name] = !allSelected;
      }
    },
    massEditApply() {
      const parsed = parseInt(this.massEditDays, 10);
      if (isNaN(parsed)) return;
      const selected = this.massEditCatNames.filter(n => this.massEditSelected[n]);
      if (selected.length === 0) return;
      for (const name of selected) {
        this.editConfig.categories[name].default = parsed;
      }
      this.configDirty = true;
      this.showToast(`Set ${parsed === -1 ? 'never delete' : parsed + ' day' + (parsed !== 1 ? 's' : '')} retention on ${selected.length} categor${selected.length === 1 ? 'y' : 'ies'}`);
      this.massEditOpen = false;
      this.massEditDays = '';
      this.massEditSelected = {};
    },
    massEditReset() {
      this.massEditOpen = false;
      this.massEditDays = '';
      this.massEditSelected = {};
    },
    // --- Sort ---
    toggleCatSort(catName) {
      if (!this.editConfig.sortInclude) this.editConfig.sortInclude = {};
      this.editConfig.sortInclude[catName] = !this.editConfig.sortInclude[catName];
      this.configDirty = true;
    },
    openSortModal() {
      // Collect included categories, filtering out stale entries for deleted categories
      const knownCats = new Set(Object.keys(this.editConfig.categories || {}));
      const included = Object.entries(this.editConfig.sortInclude || {})
        .filter(([name, v]) => v && knownCats.has(name)).map(([name]) => name);
      this.sortModal = { show: true, mode: 'both', included, results: null, running: false };
    },
    async sortDryRun() {
      const m = this.sortModal;
      const skipCategories = this.getSortSkipList();
      m.running = true;
      m.results = null;
      try {
        const res = await fetch('/api/cleanup/sort', {
          method: 'POST',
          headers: this.apiHeaders(),
          body: JSON.stringify({ mode: m.mode, dryRun: true, skipCategories, includeVoice: !!this.editConfig.sortIncludeVoice, pinnedPositions: this.editConfig.sortPinned || {} })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Sort failed');
        m.results = data;
      } catch (err) {
        this.showToast(err.message, 'error');
      } finally {
        m.running = false;
      }
    },
    async sortExecute() {
      const m = this.sortModal;
      const skipCategories = this.getSortSkipList();
      m.running = true;
      try {
        const res = await fetch('/api/cleanup/sort', {
          method: 'POST',
          headers: this.apiHeaders(),
          body: JSON.stringify({ mode: m.mode, dryRun: false, skipCategories, includeVoice: !!this.editConfig.sortIncludeVoice, pinnedPositions: this.editConfig.sortPinned || {} })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Sort failed');
        m.results = data;
        this.showToast(`Sorted ${data.totalMoves} items`);
      } catch (err) {
        this.showToast(err.message, 'error');
      } finally {
        m.running = false;
      }
    },
    getSortSkipList() {
      // All categories NOT in sortInclude are skipped
      const allCats = Object.keys(this.editConfig.categories || {});
      const included = this.editConfig.sortInclude || {};
      return allCats.filter(name => !included[name]);
    },
    countOverrides(cat) {
      if (!cat._channels || !Array.isArray(cat._channels)) return 0;
      return cat._channels.filter(ch => typeof ch === 'object' && ch !== null).length;
    },
    channelEffectiveRetention(ch, cat) {
      if (typeof ch === 'object' && ch !== null) return Object.values(ch)[0];
      return cat.default ?? this.editConfig.globalDefault;
    },
    retentionLabel(days) {
      if (days === -1) return 'never';
      if (days === 0) return '0d';
      return days + 'd';
    },
    // Shows the effective delete range based on retention + deleteOld
    retentionEffect(days, deleteOld) {
      if (days === -1) return 'never';
      if (deleteOld !== false) return '>' + days + 'd';
      if (days >= 14) return '-'; // nothing happens: all deletable msgs are >14d but deleteOld is off
      return days + '–14d';
    },

    // --- Computed ---
    get visibleTabs() {
      return this.tabs.filter(t => {
        if (t.id === 'webhooks') return this.editConfig.webhooks?.discovery === true;
        return true;
      });
    },
    get topChannels() {
      if (!this.stats.lastRun?.categories) return [];
      const all = [];
      for (const [catName, catData] of Object.entries(this.stats.lastRun.categories)) {
        for (const ch of catData.channels || []) {
          if (ch.purged > 0) all.push({ ...ch, category: catName });
        }
      }
      return all.sort((a, b) => b.purged - a.purged).slice(0, 5);
    },
    get cronOpts() {
      return { use24HourTimeFormat: this.editConfig.display?.timeFormat !== '12h' };
    },
    get nextRunDisplay() {
      try {
        const desc = cronstrue.toString(this.status.schedule || '0 2 * * *', this.cronOpts);
        const timeMatch = desc.match(/at (\d{1,2}:\d{2}(?:\s*[AP]M)?)/i);
        return timeMatch ? timeMatch[1] : desc;
      } catch { return '-'; }
    },
    get scheduleHumanPreview() {
      try {
        return cronstrue.toString(this.scheduleEdit.schedule || '0 2 * * *', this.cronOpts);
      } catch { return 'Invalid cron expression'; }
    },

    // --- Utilities ---
    formatDuration(ms) {
      if (!ms) return '-';
      if (ms < 1000) return ms + 'ms';
      const s = Math.round(ms / 1000);
      if (s < 60) return s + 's';
      return Math.floor(s / 60) + 'm ' + (s % 60) + 's';
    },
    formatDate(iso) {
      if (!iso) return '';
      const d = new Date(iso);
      const is12h = this.editConfig.display?.timeFormat === '12h';
      const timePart = d.toLocaleTimeString(is12h ? 'en-US' : 'en-GB', { hour: '2-digit', minute: '2-digit', hour12: is12h });
      return d.toLocaleDateString('en-GB', { month: 'short', day: 'numeric' }) + ' ' + timePart;
    },
    showToast(msg, type = 'success') {
      this.toast = msg;
      this.toastType = type;
      clearTimeout(this.toastTimer);
      this.toastTimer = setTimeout(() => { this.toast = ''; }, 3000);
    },
    async loadRecoveryFiles() {
      try {
        const res = await fetch('/api/cleanup/recovery');
        if (res.ok) this.recoveryFiles = await res.json();
      } catch {}
    },
    async executeRecover(file, name) {
      this.recoverRunning = file;
      try {
        const res = await fetch('/api/cleanup/recover', {
          method: 'POST',
          headers: this.apiHeaders(),
          body: JSON.stringify({ file }),
        });
        const data = await res.json();
        if (!res.ok) {
          this.showToast(data.error || 'Recovery failed', 'error');
          return;
        }
        this.showToast(`#${name} recovered successfully`);
        await this.loadRecoveryFiles();
        this.syncChannels();
      } catch (err) {
        this.showToast('Recovery failed: ' + err.message, 'error');
      } finally {
        this.recoverRunning = null;
      }
    },
    isDuplicateChannel(cat, ch) {
      const name = this.channelName(ch);
      return (cat._channels || []).filter(c => this.channelName(c) === name).length > 1;
    },
    async openPurgeAll(category, channel) {
      this.purgeAllModal = { show: true, category, channel, channelId: null, confirmed: false, running: false, done: false, webhooks: [], duplicates: null };
      try {
        const res = await fetch('/api/cleanup/resolve-channels?category=' + encodeURIComponent(category));
        if (res.ok) {
          const channels = await res.json();
          const matches = channels.filter(c => c.name === channel);
          if (matches.length === 1) {
            this.purgeAllModal.channelId = matches[0].id;
          } else if (matches.length > 1) {
            this.purgeAllModal.duplicates = matches;
          }
        }
      } catch {}
    },
    async executePurgeAll() {
      if (!this.purgeAllModal.confirmed) return;
      this.purgeAllModal.running = true;
      this.purgeAllModal.done = false;
      try {
        const res = await fetch('/api/cleanup/purge-all', {
          method: 'POST',
          headers: this.apiHeaders(),
          body: JSON.stringify({ category: this.purgeAllModal.category, channel: this.purgeAllModal.channel, channelId: this.purgeAllModal.channelId }),
        });
        const data = await res.json();
        if (!res.ok) {
          this.purgeAllModal.running = false;
          this.purgeAllModal.show = false;
          this.showToast(data.error || 'Purge All failed', 'error');
          this.loadRecoveryFiles();
          return;
        }
        this.purgeAllModal.running = false;
        this.purgeAllModal.done = true;
        this.purgeAllModal.webhooks = data.webhooks || [];
        this.syncChannels();
        this.loadRecoveryFiles();
      } catch (err) {
        this.purgeAllModal.running = false;
        this.purgeAllModal.show = false;
        this.showToast('Purge All failed: ' + err.message, 'error');
        this.loadRecoveryFiles();
      }
    },
  };
}
