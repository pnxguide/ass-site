/* ASS sign-in and member registration, shared by the Studios page and the Pinboard.
   Everyone signs in with Discord. The server (output/api, a Cloudflare Worker at /api/) checks the Discord token,
   keeps the one shared member directory, and knows the class list (api/src/roster.js) and the staff.
   The first time, an enrolled student enters their Student ID, which binds their Discord account to their name.
   This browser keeps only the server's signed session and a copy of the member list for the forms. */
(() => {
  const KEY = 'ass-session-v3', MCACHE = 'ass-members-cache-v1';
  try { ['ass-members-v1', 'ass-members-v2', 'ass-members-v3', 'ass-session-v1', 'ass-session-v2'].forEach(k => localStorage.removeItem(k)); } catch (e) {}

  /* The Discord application (discord.com/developers/applications → OAuth2). The client ID is public.
     Add every page origin's /auth/ as a redirect, e.g. https://ass.pnx.guide/auth/ and http://localhost:8770/auth/ */
  const DISCORD_CLIENT_ID = '1581197589733310527';
  const REDIRECT = location.origin + '/auth/';
  const API = location.hostname === 'localhost' ? 'http://localhost:8787/api' : '/api';
  const OAUTH = 'ass-oauth-v1';   // sessionStorage: {state, back} while the browser is away at Discord
  const read = k => { try { return JSON.parse(localStorage.getItem(k)) || null; } catch (e) { return null; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const raw = () => { const s = read(KEY); return s && s.exp * 1000 > Date.now() ? s : null; };   // {session, exp, me}
  const set = s => write(KEY, s);
  const clear = () => { try { localStorage.removeItem(KEY); } catch (e) {} };

  /* Talk to the server with the session. A 401 means the session is over: sign out here too. */
  const api = async (path, opts = {}) => {
    const s = raw();
    const r = await fetch(API + path, {...opts, headers: {'Content-Type': 'application/json', ...(s ? {Authorization: 'Bearer ' + s.session} : {}), ...opts.headers}});
    const j = await r.json().catch(() => ({error: 'The server did not answer. Try again.'}));
    if (r.status === 401 && s) clear();
    if (!r.ok) throw new Error(j.error || 'Something went wrong. Try again.');
    return j;
  };

  /* The member directory, copied from the server: [{id, name, discord}] of registered students. */
  const members = () => read(MCACHE)?.members || [];
  const member = id => (id && members().find(m => m.id === id)) || null;
  const total = () => read(MCACHE)?.total || 0;

  /* The signed-in person: staff, or a student once they are a registered member. */
  const get = () => {
    const me = raw()?.me; if (!me) return null;
    if (me.staff) return me;
    return me.id ? {...me, discord: me.username} : null;
  };

  /* Fetch the latest me and member list. Pages can wait for ASSAuth.ready, or listen for the 'ass-auth' event. */
  const refresh = async () => {
    if (!raw()) return;
    try {
      const [me, dir] = await Promise.all([api('/me'), api('/members')]);
      const s = raw(); if (s) set({...s, me});
      write(MCACHE, dir);
    } catch (e) {}
    window.dispatchEvent(new Event('ass-auth'));
  };

  /* Go to Discord. It sends the browser back to /auth/ with a token in the URL fragment (implicit grant). */
  const toDiscord = () => {
    const state = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
    sessionStorage.setItem(OAUTH, JSON.stringify({state, back: location.href}));
    const q = new URLSearchParams({client_id: DISCORD_CLIENT_ID, response_type: 'token', redirect_uri: REDIRECT, scope: 'identify', state, prompt: 'consent'});
    location.assign('https://discord.com/oauth2/authorize?' + q);
  };

  /* Back from Discord (on /auth/): check the state, have the server check the token and start a session, return to the page. */
  const finish = async () => {
    const p = new URLSearchParams(location.hash.slice(1) || location.search.slice(1));
    let pend = null; try { pend = JSON.parse(sessionStorage.getItem(OAUTH)); } catch (e) {}
    sessionStorage.removeItem(OAUTH);
    history.replaceState(null, '', location.pathname);   // the token leaves the address bar
    const back = pend?.back && new URL(pend.back).origin === location.origin ? pend.back : '/register/';
    if (p.get('error')) return {back, error: p.get('error') === 'access_denied' ? 'You cancelled Discord sign-in.' : 'Discord sign-in failed: ' + p.get('error')};
    if (!pend || !p.get('access_token') || p.get('state') !== pend.state) return {back, error: 'That sign-in link is stale. Try again.'};
    try {
      const {session, exp, me} = await api('/session', {method: 'POST', body: JSON.stringify({access_token: p.get('access_token')})});
      set({session, exp, me});
      return {back};
    } catch (e) { return {back, error: e.message}; }
  };

  const css = `
.auth-shade{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;padding:16px;background:rgba(15,17,21,.38);
  backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);opacity:0;transition:opacity .25s ease}
.auth-shade.solid{background:var(--auth-page)}
.auth-shade.show{opacity:1}
.auth-card{--a-bg:#FFFFFF;--a-fg:#111318;--a-muted:#5E636E;--a-rule:#D9DCE2;--a-accent:#1D4ED8;--a-err:#C8313A;
  width:min(400px,100%);background:var(--a-bg);color:var(--a-fg);border-radius:16px;padding:28px 26px 22px;display:grid;gap:14px;
  box-shadow:0 24px 60px rgba(15,17,21,.22),0 2px 6px rgba(15,17,21,.08);font:400 1rem/1.5 "Instrument Sans",system-ui,sans-serif;
  transform:translateY(8px) scale(.98);transition:transform .3s cubic-bezier(.2,.8,.2,1)}
.auth-shade.show .auth-card{transform:none}
.auth-card img{width:44px;height:44px}
.auth-card h2{margin:0;font-family:Fraunces,Georgia,serif;font-size:1.5rem;line-height:1.2;font-weight:700;letter-spacing:-.01em}
.auth-card p{margin:0}
.auth-card .why{color:var(--a-muted)}
.auth-card label{display:grid;gap:6px;font-size:.9rem;font-weight:600}
.auth-card label[hidden]{display:none}
.auth-card input{font:inherit;font-size:1rem;padding:11px 12px;border:1px solid var(--a-rule);border-radius:10px;background:transparent;color:var(--a-fg)}
.auth-card input::placeholder{color:var(--a-muted);opacity:.55}
.auth-card input:focus{outline:2px solid var(--a-accent);outline-offset:1px;border-color:transparent}
.auth-card .err{color:var(--a-err);font-size:.9rem;min-height:1.35em}
.auth-card .row{display:flex;gap:10px;justify-content:flex-end;align-items:center;flex-wrap:wrap}
.auth-card button{font:inherit;font-weight:600;border:0;border-radius:10px;padding:11px 18px;cursor:pointer}
.auth-card .go{background:var(--a-accent);color:#fff}
.auth-card .go:hover{filter:brightness(1.08)}
.auth-card .cancel{background:transparent;color:var(--a-muted)}
.auth-card .cancel:hover{color:var(--a-fg)}
.auth-card .bound{display:flex;justify-content:space-between;gap:10px;align-items:baseline;font-size:.9rem;padding:10px 12px;border-radius:10px;background:color-mix(in srgb,var(--a-accent) 8%,transparent)}
.auth-card .bound b{font-variant-numeric:tabular-nums;letter-spacing:.04em}
.auth-card .hint{font-size:.82rem;font-weight:400;color:var(--a-muted)}
.auth-card .discord{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;background:#5865F2;color:#fff;padding:12px 18px}
.auth-card .discord:hover{background:#4752C4}
.auth-card .discord svg{width:22px;height:17px;fill:currentColor}
.auth-card .who{display:flex;align-items:center;gap:10px;font-size:.9rem;padding:10px 12px;border-radius:10px;background:color-mix(in srgb,#5865F2 10%,transparent)}
.auth-card .who img{width:28px;height:28px;border-radius:50%}
.auth-card .who b{font-weight:600}
.auth-card .who span{color:var(--a-muted)}
.auth-card .note{font-size:.82rem;color:var(--a-muted);border-top:1px solid var(--a-rule);padding-top:12px}
:root{--auth-page:#F3F4F6}
@media (prefers-color-scheme:dark){
  :root{--auth-page:#0C0E12}
  .auth-card{--a-bg:#171A20;--a-fg:#ECEDEF;--a-muted:#9AA0AB;--a-rule:#2C3038;--a-accent:#7C9BFF;--a-err:#FF7B83}
  .auth-card .go{color:#0F1115}
}
@media (prefers-reduced-motion:reduce){.auth-shade,.auth-card{transition:none}}`;

  /* Show the sign-in card. opts: {why, solid, cancel, root} → resolves with the session, or null if cancelled. */
  const ask = (opts = {}) => new Promise(done => {
    if (!document.getElementById('auth-css')) {
      const st = document.createElement('style'); st.id = 'auth-css'; st.textContent = css; document.head.appendChild(st);
    }
    const root = opts.root || '../';
    const shade = document.createElement('div');
    shade.className = 'auth-shade' + (opts.solid ? ' solid' : '');
    const esc = t => String(t).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const LOGO = '<svg viewBox="0 0 127.14 96.36" aria-hidden="true"><path d="M107.7 8.07A105.15 105.15 0 0 0 81.47 0a72.06 72.06 0 0 0-3.36 6.83 97.68 97.68 0 0 0-29.11 0A72.37 72.37 0 0 0 45.64 0a105.89 105.89 0 0 0-26.25 8.09C2.79 32.65-1.71 56.6.54 80.21a105.73 105.73 0 0 0 32.17 16.15 77.7 77.7 0 0 0 6.89-11.11 68.42 68.42 0 0 1-10.85-5.18c.91-.66 1.8-1.34 2.66-2a75.57 75.57 0 0 0 64.32 0c.87.71 1.76 1.39 2.66 2a68.68 68.68 0 0 1-10.87 5.19 77 77 0 0 0 6.89 11.1 105.25 105.25 0 0 0 32.19-16.14c2.64-27.38-4.51-51.11-18.9-72.15ZM42.45 65.69C36.18 65.69 31 60 31 53s5-12.74 11.43-12.74S54 46 53.89 53s-5.05 12.69-11.44 12.69Zm42.24 0C78.41 65.69 73.25 60 73.25 53s5-12.74 11.44-12.74S96.23 46 96.12 53s-5.04 12.69-11.43 12.69Z"/></svg>';
    const signIn = `
      <form class="auth-card" role="dialog" aria-modal="true" aria-labelledby="auth-h" novalidate>
        <img src="${root}favicon.svg" alt="">
        <h2 id="auth-h">Sign in</h2>
        <p class="why">${opts.why || 'Sign in with your Discord account to continue.'}</p>
        <button class="discord">${LOGO}Sign in with Discord</button>
        <p class="err" aria-live="polite">${esc(opts.error || '')}</p>
        ${opts.cancel === false ? '' : '<div class="row"><button type="button" class="cancel">Cancel</button></div>'}
        <p class="note">Use the Discord account you use for the class server. We only read your Discord username and ID.</p>
      </form>`;
    const register = s => `
      <form class="auth-card" role="dialog" aria-modal="true" aria-labelledby="auth-h" novalidate>
        <img src="${root}favicon.svg" alt="">
        <h2 id="auth-h">Register as a member</h2>
        <p class="why">Do this once. Your studio picks you from the member list when it registers, so your Discord account needs to be bound to your Student ID first.</p>
        <p class="who">${s.avatar ? `<img src="${esc(s.avatar)}" alt="">` : ''}<b>${esc(s.display)}</b><span>@${esc(s.username)}</span></p>
        <label>Student ID<input name="sid" type="text" inputmode="numeric" autocomplete="off" placeholder="66070123" maxlength="8" required></label>
        <label class="fullname" hidden>Full name<input name="fullname" type="text" autocomplete="name" placeholder="First and last name, in English" maxlength="80"></label>
        <p class="err" aria-live="polite"></p>
        <div class="row"><button type="button" class="cancel">${opts.cancel === false ? 'Use another Discord account' : 'Cancel'}</button><button class="go">Register</button></div>
        <p class="note">Your name comes from the class list for 05696609. If it is wrong, tell Guide or Nueng. Each Student ID can be bound to one Discord account only.</p>
      </form>`;
    document.body.appendChild(shade);
    requestAnimationFrame(() => shade.classList.add('show'));
    const close = s => {
      shade.classList.remove('show');
      document.removeEventListener('keydown', onKey, true);
      setTimeout(() => shade.remove(), 260);
      done(s);
    };
    const onKey = e => { if (e.key === 'Escape' && opts.cancel !== false) { e.stopPropagation(); close(null); } };
    document.addEventListener('keydown', onKey, true);
    const show = (html, onSubmit) => {
      shade.innerHTML = html;
      const form = shade.querySelector('form'), err = form.querySelector('.err');
      setTimeout(() => form.querySelector('input, .discord').focus(), 60);
      form.addEventListener('submit', e => { e.preventDefault(); onSubmit(form, (msg, el) => { err.style.color = ''; err.textContent = msg; el.focus(); }); });
      return form;
    };
    const toSignIn = () => {
      show(signIn, (form, fail) => {
        if (!DISCORD_CLIENT_ID) return fail('Discord sign-in is not set up yet. Tell Guide or Nueng.', form.querySelector('.discord'));
        toDiscord();
      }).querySelector('.cancel')?.addEventListener('click', () => close(null));
    };
    const toRegister = s => {
      const form = show(register(s), async (form, fail) => {
        const sid = form.sid.value.trim();
        if (!/^\d{8}$/.test(sid)) return fail('Your Student ID is 8 digits, like 66070123.', form.sid);
        const go = form.querySelector('.go'), nameRow = form.querySelector('.fullname'); go.disabled = true;
        try {
          // The class list has no name for a few late additions: they type it themselves.
          const entry = await api('/roster/' + sid).catch(() => null);
          nameRow.hidden = !entry?.needsName;
          const fullName = form.fullname.value.trim();
          if (entry?.needsName && !/\S\s+\S/.test(fullName)) { go.disabled = false; return fail('Type your first and last name in English letters.', form.fullname); }
          const me = await api('/register', {method: 'POST', body: JSON.stringify(entry?.needsName ? {studentId: sid, fullName} : {studentId: sid})});
          const cur = raw(); if (cur) set({...cur, me});
          await refresh();
          close(get());
        } catch (e) { go.disabled = false; fail(e.message, nameRow.hidden ? form.sid : form.fullname); }
      });
      // Show whose name the typed ID belongs to, so nobody binds a classmate's ID by a typo.
      const err = form.querySelector('.err');
      form.sid.addEventListener('input', async () => {
        const v = form.sid.value.trim(), nameRow = form.querySelector('.fullname'); nameRow.hidden = true; err.style.color = ''; err.textContent = '';
        if (!/^\d{8}$/.test(v)) return;
        const entry = await api('/roster/' + v).catch(() => null), n = entry?.name;
        if (form.sid.value.trim() !== v) return;
        nameRow.hidden = !entry?.needsName;
        if (n) { err.style.color = 'var(--a-muted)'; err.textContent = `This is ${n}.`; }
      });
      form.querySelector('.cancel').addEventListener('click', () => { if (opts.cancel === false) { clear(); toSignIn(); } else close(null); });
    };
    // Signed in with Discord but not registered yet: go straight to registration.
    const pending = raw()?.me;
    if (pending && !pending.staff && !pending.id) return toRegister(pending);
    toSignIn();
  });

  /* The /auth/ page calls this when Discord sends the browser back. */
  const callback = async () => {
    const {back, error} = await finish().catch(() => ({back: '/register/', error: 'Could not reach the server. Try again.'}));
    if (error) sessionStorage.setItem(OAUTH + '-error', error);
    location.replace(back);
  };
  /* A page that sent the browser to Discord shows any error from the trip when it next asks. */
  const lastError = () => { const e = sessionStorage.getItem(OAUTH + '-error'); sessionStorage.removeItem(OAUTH + '-error'); return e; };
  const askWithError = (opts = {}) => ask({...opts, error: opts.error || lastError()});

  const ready = refresh();
  window.ASSAuth = {get, ask: askWithError, signOut: clear, members, member, total, callback, ready, refresh, api};
})();
