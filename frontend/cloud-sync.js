const config = Object.freeze({
  url: 'https://gsuacnbifczkejubiodj.supabase.co',
  publishableKey: 'sb_publishable_zPHr27yAPBjQsWvpYTkMGg_hw1WCUsm',
});
const SESSION_KEY = 'allen-cloud-session';
const TABLE = 'account_snapshots';

function readSession() {
  try { return JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null'); }
  catch { return null; }
}
function writeSession(value) {
  if (value) sessionStorage.setItem(SESSION_KEY, JSON.stringify(value));
  else sessionStorage.removeItem(SESSION_KEY);
}

async function responseData(response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data.msg || data.message || data.error_description || data.error || 'No se pudo completar la solicitud a la cuenta en la nube.';
    throw new Error(String(message).slice(0, 240));
  }
  return data;
}

export class CloudSync {
  #session = readSession();

  get email() { return this.#session?.user?.email || ''; }
  get signedIn() { return Boolean(this.#session?.access_token && this.#session?.user?.id); }

  async #auth(path, body) {
    const response = await fetch(`${config.url}/auth/v1/${path}`, {
      method: 'POST',
      headers: { apikey: config.publishableKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return responseData(response);
  }

  #acceptSession(value) {
    if (value?.access_token && value?.user?.id) {
      if (!value.expires_at && value.expires_in) value.expires_at = Math.floor(Date.now() / 1000) + value.expires_in;
      this.#session = value;
      writeSession(value);
      return true;
    }
    this.#session = null;
    writeSession(null);
    return false;
  }

  async signUp(email, password) {
    const result = await this.#auth(`signup?redirect_to=${encodeURIComponent(location.origin)}`, { email, password });
    return this.#acceptSession(result) ? 'Cuenta creada e iniciada.' : 'Revisa tu correo y confirma la cuenta; luego inicia sesión aquí.';
  }

  async handleAuthRedirect() {
    const fragment = new URLSearchParams(location.hash.replace(/^#/, ''));
    const accessToken = fragment.get('access_token');
    const refreshToken = fragment.get('refresh_token');
    if (!accessToken || !refreshToken) return false;
    const response = await fetch(`${config.url}/auth/v1/user`, {
      headers: { apikey: config.publishableKey, Authorization: `Bearer ${accessToken}` },
    });
    const user = await responseData(response);
    this.#acceptSession({
      access_token: accessToken,
      refresh_token: refreshToken,
      expires_in: Number(fragment.get('expires_in')) || 3600,
      user,
    });
    history.replaceState(null, '', location.pathname + location.search);
    return this.signedIn;
  }

  async getAccessToken() {
    if (!this.signedIn) return null;
    const expiresAt = Number(this.#session.expires_at || 0);
    if (expiresAt && expiresAt < Math.floor(Date.now() / 1000) + 30) await this.#refresh();
    return this.#session?.access_token || null;
  }

  async signIn(email, password) {
    const result = await this.#auth('token?grant_type=password', { email, password });
    if (!this.#acceptSession(result)) throw new Error('No recibimos una sesión válida. Inténtalo otra vez.');
    return `Sesión iniciada: ${this.email}`;
  }

  async signOut() {
    if (this.#session?.access_token) {
      await fetch(`${config.url}/auth/v1/logout`, {
        method: 'POST',
        headers: { apikey: config.publishableKey, Authorization: `Bearer ${this.#session.access_token}` },
      }).catch(() => {});
    }
    this.#acceptSession(null);
  }

  async #refresh() {
    const refreshToken = this.#session?.refresh_token;
    if (!refreshToken) { this.#acceptSession(null); throw new Error('La sesión venció. Inicia sesión otra vez.'); }
    const result = await this.#auth('token?grant_type=refresh_token', { refresh_token: refreshToken });
    if (!this.#acceptSession(result)) throw new Error('La sesión venció. Inicia sesión otra vez.');
  }

  async #rest(path, init = {}, retry = true) {
    if (!this.signedIn) throw new Error('Inicia sesión para usar la copia en la nube.');
    const response = await fetch(`${config.url}/rest/v1/${path}`, {
      ...init,
      headers: {
        apikey: config.publishableKey,
        Authorization: `Bearer ${this.#session.access_token}`,
        'Content-Type': 'application/json',
        ...init.headers,
      },
    });
    if (response.status === 401 && retry && this.#session.refresh_token) {
      await this.#refresh();
      return this.#rest(path, init, false);
    }
    return responseData(response);
  }

  async saveEncryptedBackup(envelope) {
    const snapshot = { format: 'allen-encrypted-backup', version: 1, envelope };
    await this.#rest(`${TABLE}?on_conflict=user_id`, {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ user_id: this.#session.user.id, snapshot, updated_at: new Date().toISOString() }),
    });
  }

  async getEncryptedBackup() {
    const rows = await this.#rest(`${TABLE}?select=snapshot,updated_at&user_id=eq.${encodeURIComponent(this.#session.user.id)}&limit=1`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    const row = Array.isArray(rows) ? rows[0] : null;
    if (!row) return null;
    if (row.snapshot?.format !== 'allen-encrypted-backup' || row.snapshot?.version !== 1 || !row.snapshot?.envelope) {
      throw new Error('La copia en la nube no tiene un formato reconocido. No se modificó la copia local.');
    }
    return row;
  }
}

export const cloudSync = new CloudSync();
