// Облачная синхронизация «Хруст» через Supabase (защищена PIN-кодом на уровне Postgres RPC)
(() => {
  const SUPABASE_URL = 'https://btzgkuaudcutqaazcakr.supabase.co';
  const SUPABASE_ANON_KEY =
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJ0emdrdWF1ZGN1dHFhYXpjYWtyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcwMzgyOTgsImV4cCI6MjExMjYxNDI5OH0.hv-vf1jPR4hH0K3sS28UYT3Jxy1tyvWIX3NII1ZUemQ';
  const VAULT_KEY = 'main';
  const PIN_STORAGE_KEY = 'hrust_cloud_pin_v1';

  async function callRpc(fnName, args = {}) {
    const resp = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fnName}`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(args)
    });
    if (!resp.ok) {
      const txt = await resp.text().catch(() => '');
      throw new Error(txt || `Supabase HTTP ${resp.status}`);
    }
    return resp.json();
  }

  window.HrustCloud = {
    getSavedPin() {
      try {
        return (localStorage.getItem(PIN_STORAGE_KEY) || '').trim();
      } catch {
        return '';
      }
    },
    setSavedPin(pin) {
      try {
        const clean = String(pin || '').trim();
        if (clean) localStorage.setItem(PIN_STORAGE_KEY, clean);
        else localStorage.removeItem(PIN_STORAGE_KEY);
      } catch {}
    },
    clearPin() {
      this.setSavedPin('');
    },
    async getStatus() {
      return callRpc('hrust_status', { p_vault_key: VAULT_KEY });
    },
    async unlock(pin, initialState = null) {
      return callRpc('hrust_unlock', {
        p_vault_key: VAULT_KEY,
        p_pin: String(pin || '').trim(),
        p_initial_state: initialState
      });
    },
    async push(pin, rev, state, force = false) {
      return callRpc('hrust_push', {
        p_vault_key: VAULT_KEY,
        p_pin: String(pin || '').trim(),
        p_rev: Number(rev) || Date.now(),
        p_state: state,
        p_force: Boolean(force)
      });
    },
    async changePin(oldPin, newPin) {
      return callRpc('hrust_change_pin', {
        p_vault_key: VAULT_KEY,
        p_old_pin: String(oldPin || '').trim(),
        p_new_pin: String(newPin || '').trim()
      });
    }
  };
})();
