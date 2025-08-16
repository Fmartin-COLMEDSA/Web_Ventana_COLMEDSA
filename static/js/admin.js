// Admin panel JS - COLMEDSA
// UX/UI simple: login con JWT, listado, crear/editar/eliminar cursos.
// Backend: FastAPI en /admin/*

(function(){
  'use strict';

  const root = document.getElementById('admin-root');
  // Última lista cargada, usada para validación de shortname
  let lastCursos = [];
  const API = {
    login: (u,p) => fetch(`/admin/login?username=${encodeURIComponent(u)}&password=${encodeURIComponent(p)}`, { method: 'POST'}).then(r=>r.ok?r.json():r.json().then(e=>Promise.reject(e))),
    list: (tok) => fetch('/admin/cursos', { headers: authHeader(tok) }).then(r=>r.ok?r.json():Promise.reject(r)),
    get: (tok, id) => fetch(`/admin/cursos/${id}`, { headers: authHeader(tok) }).then(r=>r.ok?r.json():r.json().then(e=>Promise.reject(e))),
    create: (tok, fd) => fetch('/admin/cursos', { method:'POST', headers: bearerOnly(tok), body: fd }).then(r=>r.ok?r.json():r.json().then(e=>Promise.reject(e))),
    update: (tok, id, fd) => fetch(`/admin/cursos/${id}`, { method:'PUT', headers: bearerOnly(tok), body: fd }).then(r=>r.ok?r.json():r.json().then(e=>Promise.reject(e))),
    remove: (tok, id) => fetch(`/admin/cursos/${id}`, { method:'DELETE', headers: authHeader(tok) }).then(r=> r.ok ? {} : r.json().then(e=>Promise.reject(e))),
    listInscriptos: (tok, cursoId) => fetch(`/admin/cursos/${cursoId}/inscriptos`, { headers: authHeader(tok) }).then(async r=>{
      if (r.ok) return r.json();
      try{ const j = await r.json(); throw j; }catch{ const t = await r.text(); throw { detail: t || r.statusText, status: r.status }; }
    }),
    desinscribir: (tok, cursoId, dni) => fetch(`/admin/cursos/${cursoId}/inscriptos/${encodeURIComponent(dni)}`, { method:'DELETE', headers: authHeader(tok) }).then(async r=>{
      if (r.ok) return r.json();
      try{ const j = await r.json(); throw j; }catch{ const t = await r.text(); throw { detail: t || r.statusText, status: r.status }; }
    }),
  };

  function authHeader(token){
    return { 'Authorization': `Bearer ${token}` };
  }

  function formatDDMMYY(iso){
    const s = String(iso||'').slice(0,10); // YYYY-MM-DD
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return '';
    const [y,m,d] = s.split('-');
    return `${d}/${m}/${y.slice(2)}`;
  }
  function bearerOnly(token){
    // Para multipart/form-data no seteamos Content-Type manualmente
    return { 'Authorization': `Bearer ${token}` };
  }

  function setToken(t){ sessionStorage.setItem('adm_token', t); }
  function getToken(){ return sessionStorage.getItem('adm_token') || ''; }
  function clearToken(){ sessionStorage.removeItem('adm_token'); }

  function el(tag, opts={}){
    const n = document.createElement(tag);
    if (opts.class) n.className = opts.class;
    if (opts.text) n.textContent = opts.text;
    if (opts.html) n.innerHTML = opts.html;
    if (opts.attrs) Object.entries(opts.attrs).forEach(([k,v])=>n.setAttribute(k,v));
    if (opts.children) opts.children.forEach(c=> n.appendChild(c));
    return n;
  }

  function render(){
    const token = getToken();
    if (!token){
      renderLogin();
    } else {
      renderDashboard(token);
    }
  }

  function renderLogin(){
    root.innerHTML = '';
    const card = el('div',{class:'card-admin login-card'});
    const h = el('h2',{class:'admin-title', text:'Administración de Cursos'});
    const msg = el('div',{class:'form-msg', attrs:{id:'loginMsg'}});
    const form = el('form');
    form.innerHTML = `
      <div class="form-grid">
        <div class="full">
          <label class="label" for="admUser">Usuario</label>
          <input class="input" id="admUser" required />
        </div>
        <div class="full">
          <label class="label" for="admPass">Contraseña</label>
          <div class="input-wrap">
            <input class="input" id="admPass" type="password" required />
            <button type="button" class="input-toggle" id="admPassToggle" aria-label="Mostrar contraseña" aria-pressed="false" title="Mostrar contraseña">
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7"/>
                <circle cx="12" cy="12" r="3"/>
              </svg>
            </button>
          </div>
        </div>
      </div>
      <div class="form-actions-right" style="margin-top:12px">
        <button class="btn primary" type="submit">Ingresar</button>
      </div>`;
    form.addEventListener('submit', async (ev)=>{
      ev.preventDefault();
      msg.textContent = 'Ingresando...';
      msg.style.color = '#374151';
      const u = document.getElementById('admUser').value.trim();
      const p = document.getElementById('admPass').value;
      try{
        const res = await API.login(u,p);
        setToken(res.access_token);
        render();
      }catch(e){
        msg.textContent = e?.detail || 'Error de autenticación';
        msg.style.color = '#b91c1c';
      }
    });
    // Mostrar/ocultar contraseña
    setTimeout(()=>{
      const pass = document.getElementById('admPass');
      const tog = document.getElementById('admPassToggle');
      if (pass && tog){
        const eye = '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7"/><circle cx="12" cy="12" r="3"/></svg>';
        const eyeOff = '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7"/><circle cx="12" cy="12" r="3"/><line x1="4" y1="4" x2="20" y2="20"/></svg>';
        tog.addEventListener('click', ()=>{
          const showing = pass.type === 'text';
          pass.type = showing ? 'password' : 'text';
          const nowShowing = !showing;
          tog.setAttribute('aria-pressed', String(nowShowing));
          tog.setAttribute('aria-label', nowShowing ? 'Ocultar contraseña' : 'Mostrar contraseña');
          tog.title = nowShowing ? 'Ocultar contraseña' : 'Mostrar contraseña';
          tog.innerHTML = nowShowing ? eyeOff : eye;
        });
      }
    }, 0);
    card.append(h,msg,form);
    root.append(card);
  }

  function renderDashboard(token){
    root.innerHTML = '';

    const header = el('div',{class:'admin-header'});
    header.append(
      el('h2',{class:'admin-title', text:'Cursos'}),
      el('div',{class:'admin-actions', children:[
        el('button',{class:'btn', text:'Cerrar sesión', attrs:{id:'btnLogout'}}),
        el('button',{class:'btn primary', text:'Nuevo curso', attrs:{id:'btnNew'}}),
      ]})
    );

    const box = el('div',{class:'card-admin'});
    const msg = el('div',{class:'form-msg', attrs:{id:'admMsg'}});
    // Fila de búsqueda
    const searchWrap = el('div');
    searchWrap.innerHTML = `
      <div class="form-grid" style="margin:8px 0 4px 0">
        <div class="full">
          <div class="input-wrap">
            <input class="input" id="admSearch" placeholder="Buscar por título, módulo o shortname..." />
            <span id="admGhost" class="input-ghost" aria-hidden="true"></span>
            <span id="admMeasure" class="input-measure" aria-hidden="true"></span>
          </div>
        </div>
      </div>`;
    const tableWrap = el('div');
    tableWrap.innerHTML = `
      <div class="admin-table">
        <div class="admin-row header">
          <div>Título</div>
          <div class="hide-sm">Módulo</div>
          <div>Fecha</div>
          <div>Modalidad</div>
          <div class="hide-sm col-short">Shortname</div>
          <div>Inscripción</div>
        </div>
        <div id="rowsCursos"></div>
      </div>`;

    const formWrap = el('div',{attrs:{id:'formWrap'}});

    root.append(header, box);
    box.append(msg, formWrap, searchWrap, tableWrap);

    document.getElementById('btnLogout').onclick = ()=>{ clearToken(); render(); };
    document.getElementById('btnNew').onclick = ()=> renderForm(token, formWrap, null);
    const searchInput = document.getElementById('admSearch');
    const onInput = debounce(()=>{ applyFilter(); updateGhost(); }, 120);
    searchInput.addEventListener('input', onInput);
    searchInput.addEventListener('focus', ()=> updateGhost());
    searchInput.addEventListener('keydown', (ev)=> handleInlineComplete(ev));

    loadList(token);
  }

  async function loadList(token){
    const tbody = document.getElementById('rowsCursos');
    const msg = document.getElementById('admMsg');
    tbody.innerHTML = '';
    msg.textContent = 'Cargando cursos...';
    try{
      const cursos = await API.list(token);
      lastCursos = Array.isArray(cursos) ? cursos : [];
      msg.textContent = lastCursos.length ? '' : 'No hay cursos';
      buildSearchIndexAdmin();
      buildSuggestionsAdmin();
      applyFilter();
      updateGhost();
    }catch(e){
      msg.textContent = 'Error cargando cursos';
      msg.style.color = '#b91c1c';
    }
  }

  function getSearchQuery(){
    const i = document.getElementById('admSearch');
    return (i && i.value ? i.value : '').trim().toLowerCase();
  }

  // --- Búsqueda inteligente (admin) ---
  let _adminIndex = [];
  let _adminSuggest = [];
  let _topSuggestion = '';

  function normalize(str){
    return (str||'')
      .toLowerCase()
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu,'')
      .replace(/\s+/g,' ')
      .trim();
  }

  const STOP_ES = new Set(['de','la','y','a','en','el','los','las','para','del','por','con','un','una','uno','al','o','u','se','que']);
  function tokenize(str){
    return normalize(str).split(' ').filter(w=> w && !STOP_ES.has(w));
  }

  function buildSearchIndexAdmin(){
    _adminIndex = lastCursos.map((c,idx)=>{
      const f = {
        titulo: tokenize(c.titulo||''),
        modulo: tokenize(c.modulo||''),
        shortname: tokenize(c.shortname||''),
        modalidad: tokenize(c.modalidad||''),
        fecha: tokenize((c.fecha||'').slice(0,10))
      };
      return { idx, f };
    });
  }

  function scoreCourse(qTokens, rec){
    if (!qTokens.length) return 0;
    const weights = { shortname:2.0, titulo:1.5, modulo:1.2, modalidad:1.0, fecha:0.8 };
    let score = 0;
    for(const qt of qTokens){
      for(const key of Object.keys(rec.f)){
        const tokens = rec.f[key];
        const w = weights[key]||1;
        for(const tk of tokens){
          if (tk === qt) score += 5*w;
          else if (tk.startsWith(qt)) score += 3*w;
          else if (tk.includes(qt)) score += 1*w;
        }
      }
    }
    // Bonus por múltiples coincidencias
    if (qTokens.length > 1) score += (qTokens.length-1)*2;
    return score;
  }

  function applyFilter(){
    const q = getSearchQuery();
    const tbody = document.getElementById('rowsCursos');
    const msg = document.getElementById('admMsg');
    if (!tbody) return;
    tbody.innerHTML = '';
    if (!q){
      lastCursos.forEach(c=> tbody.appendChild(rowCurso(c)));
      msg.textContent = '';
      return;
    }
    const qTokens = tokenize(q);
    const scored = _adminIndex.map(rec=> ({ idx: rec.idx, s: scoreCourse(qTokens, rec) }))
      .filter(x=> x.s>0)
      .sort((a,b)=> b.s-a.s)
      .map(x=> lastCursos[x.idx]);
    scored.forEach(c=> tbody.appendChild(rowCurso(c)));
    if (lastCursos.length && !scored.length){
      msg.textContent = 'Sin resultados para la búsqueda';
      msg.style.color = '#374151';
    } else {
      msg.textContent = '';
    }
  }

  function buildSuggestionsAdmin(){
    const map = new Map();
    for (const c of lastCursos){
      const put = (w, type)=>{
        const k = normalize(w);
        if (!k || STOP_ES.has(k)) return;
        const v = map.get(k) || { w:k, n:0, type };
        v.n += 1; v.type = type || v.type; map.set(k,v);
      };
      tokenize(c.titulo||'').forEach(w=> put(w,'t'));
      tokenize(c.modulo||'').forEach(w=> put(w,'m'));
      tokenize(c.modalidad||'').forEach(w=> put(w,'o'));
      if (c.shortname) put(c.shortname,'s');
    }
    _adminSuggest = Array.from(map.values());
  }
  function topSuggestionFor(q){
    if (!q) return '';
    const items = _adminSuggest
      .filter(it=> it.w.startsWith(q))
      .sort((a,b)=>{
        const ap = (a.type==='s') ? 2 : 0;
        const bp = (b.type==='s') ? 2 : 0;
        if (bp!==ap) return bp-ap;
        if (b.n!==a.n) return b.n-a.n;
        return a.w.localeCompare(b.w);
      });
    return items.length ? items[0].w : '';
  }

  function updateGhost(){
    const input = document.getElementById('admSearch');
    const ghost = document.getElementById('admGhost');
    const measure = document.getElementById('admMeasure');
    if (!input || !ghost || !measure) return;
    const val = normalize(input.value||'');
    const sug = topSuggestionFor(val);
    _topSuggestion = sug || '';
    if (!val || !sug || sug.length<=val.length){ ghost.textContent=''; return; }
    const completion = sug.slice(val.length);
    measure.textContent = input.value; // medir con el texto tal cual (mantiene mayúsculas si el usuario las usa)
    const padLeft = parseInt(getComputedStyle(input).paddingLeft||'10',10);
    const left = padLeft + measure.offsetWidth;
    ghost.style.left = left + 'px';
    ghost.textContent = completion;
  }

  function handleInlineComplete(ev){
    if ((ev.key==='Tab' || ev.key==='ArrowRight') && _topSuggestion){
      const input = document.getElementById('admSearch');
      if (input){
        ev.preventDefault();
        input.value = _topSuggestion;
        applyFilter();
        updateGhost();
      }
    }
  }

  function debounce(fn, ms){
    let t; return (...args)=>{ clearTimeout(t); t=setTimeout(()=>fn(...args), ms); };
  }

  function rowCurso(c){
    const wrap = el('div');
    const row = el('div',{class:'admin-row', children:[
      el('div',{text:c.titulo || ''}),
      el('div',{class:'hide-sm', text:c.modulo || ''}),
      el('div',{text: formatDDMMYY(c.fecha)}),
      el('div',{text:c.modalidad || ''}),
      el('div',{class:'hide-sm col-short', text:c.shortname || ''}),
      el('div',{children:[
        (()=>{ const wrapInsc = el('div',{class:'insc-cell'});
          const badge = el('span',{class: c.inscripcion_habilitada? 'badge-on':'badge-off', text: c.inscripcion_habilitada? 'Habilitada':'Cerrada'});
          const btn = el('button',{class:'btn btn-inscriptos', text:'Ver inscriptos'});
          btn.title = 'Ver inscriptos';
          btn.setAttribute('data-id', c.id);
          btn.setAttribute('aria-label','Ver inscriptos');
          wrapInsc.append(badge, btn);
          return wrapInsc; })(),
      ]}),
    ]});
    const actions = el('div',{class:'row-actions', children:[
      el('button',{class:'btn', text:'Editar', attrs:{'data-id':c.id}}),
      el('button',{class:'btn', text:'Eliminar', attrs:{'data-id':c.id}}),
    ]});
    wrap.append(row, actions);

    const btnVer = row.querySelector('.btn-inscriptos');
    const btnEdit = actions.querySelectorAll('button')[0];
    const btnDel = actions.querySelectorAll('button')[1];
    if (btnVer){ btnVer.onclick = ()=> openInscriptosModal(c); }
    if (btnEdit){
      btnEdit.onclick = async ()=> {
        const token = getToken();
        const formWrap = document.getElementById('formWrap');
        let toEdit = c;
        if (!("shortname" in c) || !c.shortname){
          try { toEdit = await API.get(token, c.id); }
          catch(e){ /* seguimos con c si falla */ }
        }
        renderForm(token, formWrap, toEdit);
        window.scrollTo({top:0, behavior:'smooth'});
      };
    }
    if (btnDel){ btnDel.onclick = ()=> onDelete(c); }

    return wrap;
  }

  // ===== Modal de inscriptos =====
  function openInscriptosModal(curso){
    const token = getToken();
    const overlay = el('div',{attrs:{role:'dialog','aria-modal':'true'}});
    overlay.style.position = 'fixed';
    overlay.style.inset = '0';
    overlay.style.background = 'rgba(0,0,0,0.55)';
    overlay.style.display = 'flex';
    overlay.style.alignItems = 'center';
    overlay.style.justifyContent = 'center';
    overlay.style.zIndex = '1000';

    const modal = el('div',{class:'card-admin'});
    modal.style.width = 'min(900px, 92vw)';
    modal.style.maxHeight = '80vh';
    modal.style.overflow = 'hidden';

    modal.innerHTML = `
      <div class="admin-header" style="margin-bottom:8px">
        <h3 class="admin-title" style="margin:0">Inscriptos - ${escapeHtml(curso.titulo||'')}</h3>
        <div class="admin-actions">
          <button class="btn" id="btnExportCsv" title="Exportar la lista visible a CSV">Exportar CSV</button>
          <button class="btn" id="btnCloseInsc">Cerrar</button>
        </div>
      </div>
      <div class="form-grid" style="margin-bottom:8px">
        <div class="full">
          <div class="input-wrap">
            <input class="input" id="inscSearch" placeholder="Buscar por DNI, apellido, nombre o email..." />
          </div>
        </div>
      </div>
      <div id="inscMsg" class="form-msg" style="margin-bottom:6px"></div>
      <div id="inscList" style="overflow:auto; max-height:60vh; border:2px solid var(--border); border-radius:8px"></div>
    `;

    overlay.appendChild(modal);
    document.body.appendChild(overlay);

    function close(){ document.body.removeChild(overlay); }
    modal.querySelector('#btnCloseInsc').onclick = close;

    const msg = modal.querySelector('#inscMsg');
    const list = modal.querySelector('#inscList');
    const search = modal.querySelector('#inscSearch');
    let data = [];
    let currentShown = [];

    function renderList(items){
      currentShown = items.slice();
      list.innerHTML = '';
      if (!items.length){
        list.innerHTML = '<div style="padding:12px;color:#6b7280">Sin inscriptos</div>';
        return;
      }
      const ul = el('ul');
      ul.style.listStyle = 'none';
      ul.style.margin = '0';
      ul.style.padding = '0';
      for(const it of items){
        const li = el('li');
        li.style.display = 'flex';
        li.style.alignItems = 'center';
        li.style.justifyContent = 'space-between';
        li.style.padding = '10px 12px';
        li.style.borderBottom = '1px solid var(--border)';
        const left = el('div',{html: `
          <div style="font-weight:600;color:#111827">${escapeHtml(it.apellido)}, ${escapeHtml(it.nombre)} <span style="font-weight:400;color:#6b7280">(${escapeHtml(it.dni)})</span></div>
          <div style="color:#374151;font-size:13px">${escapeHtml(it.email||'')}</div>
        `});
        const right = el('div',{children:[
          (()=>{ const b=el('button',{class:'btn', text:'Desinscribir'}); b.style.background='#ffe4e6'; b.style.borderColor='#fecdd3'; b.style.color='#b91c1c'; b.onclick = ()=> onDesinscribir(it); return b; })(),
        ]});
        li.append(left,right);
        ul.appendChild(li);
      }
      list.appendChild(ul);
    }

    function filter(){
      const q = (search.value||'').trim().toLowerCase();
      if (!q){ renderList(data); return; }
      const norm = (s)=> (s||'').toLowerCase();
      const tokens = q.split(/\s+/).filter(Boolean);
      const matched = data.filter(it=> tokens.every(t=>
        norm(it.dni).includes(t) || norm(it.apellido).includes(t) || norm(it.nombre).includes(t) || norm(it.email).includes(t)
      ));
      renderList(matched);
    }
    const doFilter = debounce(filter, 120);
    search.addEventListener('input', doFilter);

    function exportCsv(){
      const rows = (currentShown.length ? currentShown : data).map(it=>({
        DNI: it.dni||'',
        Apellido: it.apellido||'',
        Nombre: it.nombre||'',
        Email: it.email||'',
        Rol: it.rol||''
      }));
      const headers = ['DNI','Apellido','Nombre','Email','Rol'];
      const esc = (v)=>{
        const s = String(v==null?'':v);
        // Escapar comillas dobles y envolver en comillas si contiene separadores o saltos
        const needs = /[",\n]/.test(s);
        const qq = s.replaceAll('"','""');
        return needs ? `"${qq}"` : qq;
      };
      const csv = [headers.join(','), ...rows.map(r=> headers.map(h=> esc(r[h])).join(','))].join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const fname = `inscriptos_${(curso.shortname||'curso').replace(/[^a-z0-9_-]+/gi,'_')}.csv`;
      a.href = url; a.download = fname; document.body.appendChild(a); a.click();
      setTimeout(()=>{ URL.revokeObjectURL(url); document.body.removeChild(a); }, 0);
    }
    const btnCsv = modal.querySelector('#btnExportCsv');
    if (btnCsv) btnCsv.onclick = exportCsv;

    async function onDesinscribir(it){
      if (!confirm(`¿Desinscribir a ${it.apellido}, ${it.nombre} (${it.dni})?`)) return;
      try{
        const res = await API.desinscribir(token, curso.id, it.dni);
        // quitar del arreglo si fue ok
        data = data.filter(x=> x.dni !== it.dni);
        filter();
        msg.textContent = res?.mensaje || 'Desinscripción realizada';
        msg.style.color = '#065f46';
      }catch(e){
        msg.textContent = e?.detail || 'No se pudo desinscribir';
        msg.style.color = '#b91c1c';
      }
    }

    // Cargar datos
    (async()=>{
      msg.textContent = 'Cargando inscriptos...';
      msg.style.color = '#374151';
      try{
        const res = await API.listInscriptos(token, curso.id);
        data = res?.inscriptos || [];
        msg.textContent = `${data.length} inscripto${data.length!==1?'s':''}`;
        msg.style.color = '#374151';
        renderList(data);
      }catch(e){
        // Mostrar información más útil al usuario y loguear para depuración
        const status = e?.status || e?.statusCode || null;
        const detail = e?.detail || e?.message || '';
        if (status === 401) {
          msg.textContent = 'Sesión expirada o inválida. Volvé a iniciar sesión.';
        } else if (detail) {
          msg.textContent = `Error cargando inscriptos${status?` (HTTP ${status})`:''}: ${detail}`;
        } else {
          msg.textContent = `Error cargando inscriptos${status?` (HTTP ${status})`:''}`;
        }
        msg.style.color = '#b91c1c';
        try{ console.error('Error listInscriptos', { status, e }); }catch{}
      }
    })();
  }

  function renderForm(token, wrap, curso){
    wrap.innerHTML = '';
    const isEdit = !!curso;
    const title = el('h3',{class:'admin-title', text: isEdit? 'Editar curso' : 'Nuevo curso'});
    const form = el('form', {attrs:{id:'cursoForm'}});
    form.innerHTML = `
      <div class="form-grid">
        <div class="full">
          <label class="label" for="fTitulo">Título *</label>
          <input class="input" id="fTitulo" required value="${curso? escapeHtml(curso.titulo):''}">
        </div>
        <div>
          <label class="label" for="fModulo">Módulo</label>
          <input class="input" id="fModulo" value="${curso? escapeHtml(curso.modulo||''):''}">
        </div>
        <div>
          <label class="label" for="fFecha">Fecha *</label>
          <input class="input" id="fFecha" type="date" value="${curso? (curso.fecha||'').slice(0,10):''}" required>
        </div>
        <div>
          <label class="label" for="fModalidad">Modalidad *</label>
          <select class="input" id="fModalidad" required>
            ${opt('Presencial', curso?.modalidad)}
            ${opt('Virtual', curso?.modalidad)}
            ${opt('Presencial y Virtual', curso?.modalidad)}
          </select>
        </div>
        <div>
          <label class="label" for="fLugar">Lugar</label>
          <input class="input" id="fLugar" value="${curso? escapeHtml(curso.lugar||''):''}">
        </div>
        <div>
          <label class="label" for="fDireccion">Dirección</label>
          <input class="input" id="fDireccion" value="${curso? escapeHtml(curso.direccion||''):''}">
        </div>
        <div>
          <label class="label" for="fShort">Shortname *</label>
          <input class="input" id="fShort" required value="${curso? escapeHtml(curso.shortname || ''):''}" placeholder="ej: cardio2025-mod1">
          <small id="fShortHelp" class="help" style="display:block;color:#6b7280;margin-top:4px"></small>
        </div>
        <div>
          <label class="label" for="fInscrip">Inscripción habilitada</label>
          <div class="check-wrap">
            <input type="checkbox" id="fInscrip" class="check-lg" ${curso? (curso.inscripcion_habilitada? 'checked':'') : 'checked'}>
            <span id="lblInscrip" class="help" style="margin-top:0"></span>
          </div>
        </div>
        <div>
          <label class="label" for="fAficheUrl">Afiche URL</label>
          <input class="input" id="fAficheUrl" placeholder="https://..." value="${curso? escapeHtml(curso.afiche_url||''):''}">
          ${ curso? '<button type="button" class="btn link" id="btnClearAfiche">Quitar afiche</button>' : ''}
        </div>
        <div>
          <label class="label" for="fAficheFile">Afiche archivo (jpg/png/webp)</label>
          <input id="fAficheFile" type="file" accept="image/*">
        </div>
        ${ curso && curso.afiche_url ? `
        <div class="full">
          <label class="label">Afiche actual</label>
          <div class="preview">
            ${ isImageUrl(curso.afiche_url) ? `<img src="${escapeAttr(curso.afiche_url)}" alt="Afiche actual" style="max-height:120px;border-radius:8px;border:1px solid var(--border)"/>` : `<a href="${escapeAttr(curso.afiche_url)}" target="_blank" rel="noopener" class="btn link">Abrir afiche</a>` }
            <a href="${escapeAttr(curso.afiche_url)}" target="_blank" rel="noopener" class="btn" style="margin-left:8px">Ver en pestaña nueva</a>
          </div>
        </div>` : ''}
        <div>
          <label class="label" for="fProgUrl">Programa URL</label>
          <input class="input" id="fProgUrl" placeholder="https://..." value="${curso? escapeHtml(curso.programa_url||''):''}">
          ${ curso? '<button type="button" class="btn link" id="btnClearProg">Quitar programa</button>' : ''}
        </div>
        <div>
          <label class="label" for="fProgFile">Programa archivo (PDF)</label>
          <input id="fProgFile" type="file" accept="application/pdf">
        </div>
        ${ curso && curso.programa_url ? `
        <div class="full">
          <label class="label">Programa actual</label>
          <div class="preview">
            <a href="${escapeAttr(curso.programa_url)}" target="_blank" rel="noopener" class="btn">Abrir programa</a>
          </div>
        </div>` : ''}
      </div>
      <div class="form-actions-right" style="margin-top:12px">
        ${ isEdit ? '<button type="button" class="btn" id="btnCancelEdit">Cancelar</button>' : ''}
        <button class="btn primary" type="submit">${ isEdit? 'Guardar cambios':'Crear curso'}</button>
      </div>
    `;

    const msg = el('div',{class:'form-msg'});

    form.addEventListener('submit', async (ev)=>{
      ev.preventDefault();
      msg.textContent = isEdit? 'Guardando...' : 'Creando...';
      msg.style.color = '#374151';
      try{
        const fd = new FormData();
        if (isEdit){
          // En edición, enviar solo cambios relevantes
          const changed = diffCurso(curso, collectForm());
          Object.entries(changed.fields).forEach(([k,v])=>{
            if (v === '__EMPTY__') fd.append(k, '');
            else fd.append(k, v);
          });
          if (changed.afiche_file) fd.append('afiche_file', changed.afiche_file);
          if (changed.programa_file) fd.append('programa_file', changed.programa_file);
          await API.update(getToken(), curso.id, fd);
        } else {
          const data = collectForm();
          // Requeridos
          fd.append('titulo', data.titulo);
          fd.append('fecha', data.fecha);
          fd.append('modalidad', data.modalidad);
          fd.append('shortname', data.shortname);
          // Opcionales
          if (data.modulo) fd.append('modulo', data.modulo);
          if (data.lugar) fd.append('lugar', data.lugar);
          if (data.direccion) fd.append('direccion', data.direccion);
          fd.append('inscripcion_habilitada', data.inscripcion_habilitada ? 'true' : 'false');
          if (data.afiche_url) fd.append('afiche_url', data.afiche_url);
          if (data.programa_url) fd.append('programa_url', data.programa_url);
          if (data.afiche_file) fd.append('afiche_file', data.afiche_file);
          if (data.programa_file) fd.append('programa_file', data.programa_file);
          await API.create(getToken(), fd);
        }
        msg.textContent = 'Listo';
        msg.style.color = '#065f46';
        wrap.innerHTML = '';
        loadList(getToken());
      }catch(e){
        msg.textContent = e?.detail || 'Error al guardar';
        msg.style.color = '#b91c1c';
      }
    });

    if (curso){
      const btnCancel = form.querySelector('#btnCancelEdit');
      if (btnCancel) btnCancel.onclick = ()=>{ wrap.innerHTML = ''; };
      const btnClearA = form.querySelector('#btnClearAfiche');
      if (btnClearA) btnClearA.onclick = ()=> { form.querySelector('#fAficheUrl').value=''; form.dataset.clearAfiche='1'; };
      const btnClearP = form.querySelector('#btnClearProg');
      if (btnClearP) btnClearP.onclick = ()=> { form.querySelector('#fProgUrl').value=''; form.dataset.clearProg='1'; };
      // Avisar si no vino shortname (probable backend sin reiniciar)
      if (!('shortname' in curso)){
        const help = form.querySelector('#fShortHelp');
        if (help) help.textContent = 'Nota: no se recibió shortname desde el servidor. Si no se prellena, reinicia el servidor para aplicar los cambios.';
      }
    }

    // Validación en vivo de shortname
    const inputShort = form.querySelector('#fShort');
    const submitBtn = form.querySelector('button[type="submit"]');
    const helpShort = form.querySelector('#fShortHelp');
    const currentId = curso ? curso.id : null;

    // Estado legible de inscripción habilitada
    const chkIns = form.querySelector('#fInscrip');
    const lblIns = form.querySelector('#lblInscrip');
    function updateInsLabel(){ if(lblIns) lblIns.textContent = chkIns?.checked ? 'Habilitada' : 'Cerrada'; }
    if(chkIns){ chkIns.addEventListener('change', updateInsLabel); updateInsLabel(); }

    function validateShortname(){
      const val = (inputShort.value || '').trim();
      // Formato básico: letras, números, guiones y guion bajo
      const okFormat = /^[a-zA-Z0-9_-]{2,50}$/.test(val);
      let conflict = false;
      if (val){
        const lower = val.toLowerCase();
        for (const it of lastCursos){
          if (String(it?.id) === String(currentId)) continue; // permitir el propio
          const sn = (it?.shortname || '').toLowerCase();
          if (sn && sn === lower){ conflict = true; break; }
        }
      }
      let msgText = '';
      let color = '#6b7280';
      if (!val){
        msgText = 'Requerido. 2–50 caracteres: letras, números, - y _';
      } else if (!okFormat){
        msgText = 'Formato inválido. Usa solo letras, números, - y _ (2–50).';
        color = '#b91c1c';
      } else if (conflict){
        msgText = 'Este shortname ya está en uso.';
        color = '#b91c1c';
      } else {
        msgText = 'Disponible.';
        color = '#065f46';
      }
      if (helpShort){ helpShort.textContent = msgText; helpShort.style.color = color; }
      if (submitBtn){ submitBtn.disabled = (!val || !okFormat || conflict); }
    }
    if (inputShort){
      inputShort.addEventListener('input', validateShortname);
      // Validar al iniciar
      validateShortname();
    }

    wrap.append(title, form, msg);

    function collectForm(){
      return {
        titulo: document.getElementById('fTitulo').value.trim(),
        modulo: document.getElementById('fModulo').value.trim(),
        fecha: document.getElementById('fFecha').value,
        modalidad: document.getElementById('fModalidad').value,
        lugar: document.getElementById('fLugar').value.trim(),
        direccion: document.getElementById('fDireccion').value.trim(),
        shortname: document.getElementById('fShort').value.trim(),
        inscripcion_habilitada: document.getElementById('fInscrip').checked,
        afiche_url: document.getElementById('fAficheUrl').value.trim(),
        afiche_file: document.getElementById('fAficheFile').files[0] || null,
        programa_url: document.getElementById('fProgUrl').value.trim(),
        programa_file: document.getElementById('fProgFile').files[0] || null,
        clear_afiche: form.dataset.clearAfiche === '1',
        clear_programa: form.dataset.clearProg === '1',
      };
    }

    function diffCurso(orig, now){
      const fields = {};
      if (now.titulo && now.titulo !== (orig.titulo||'')) fields['titulo'] = now.titulo;
      if (now.modulo !== (orig.modulo||'')) fields['modulo'] = now.modulo; // puede ser '' para vaciar
      if (now.fecha && now.fecha !== (orig.fecha||'').slice(0,10)) fields['fecha'] = now.fecha;
      if (now.modalidad && now.modalidad !== (orig.modalidad||'')) fields['modalidad'] = now.modalidad;
      if (now.lugar !== (orig.lugar||'')) fields['lugar'] = now.lugar;
      if (now.direccion !== (orig.direccion||'')) fields['direccion'] = now.direccion;
      if (now.shortname && now.shortname !== (orig.shortname||'')) fields['shortname'] = now.shortname;
      if (now.inscripcion_habilitada !== !!orig.inscripcion_habilitada) fields['inscripcion_habilitada'] = String(now.inscripcion_habilitada);

      if (now.clear_afiche) fields['afiche_url'] = '__EMPTY__';
      else if (now.afiche_url !== (orig.afiche_url||'')) fields['afiche_url'] = now.afiche_url; // url nueva o ''
      if (now.clear_programa) fields['programa_url'] = '__EMPTY__';
      else if (now.programa_url !== (orig.programa_url||'')) fields['programa_url'] = now.programa_url;

      return {
        fields,
        afiche_file: now.afiche_file,
        programa_file: now.programa_file,
      };
    }
  }

  async function onDelete(curso){
    if (!confirm(`¿Eliminar el curso "${curso.titulo}"?\nEsto eliminará también archivos locales.`)) return;
    const msg = document.getElementById('admMsg');
    try{
      await API.remove(getToken(), curso.id);
      msg.textContent = 'Curso eliminado';
      msg.style.color = '#065f46';
      loadList(getToken());
    }catch(e){
      msg.textContent = e?.detail || 'No se pudo eliminar';
      msg.style.color = '#b91c1c';
    }
  }

  function opt(val, current){
    const sel = (current === val) ? 'selected' : '';
    return `<option value="${escapeHtml(val)}" ${sel}>${escapeHtml(val)}</option>`;
  }

  function escapeHtml(str){
    return String(str||'').replace(/[&<>"]/g, s=>({
      '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'
    })[s]||s);
  }

  function escapeAttr(str){
    // más estricta para atributos/URLs
    return String(str||'').replace(/["'<>&\s]/g, '_');
  }

  function isImageUrl(url){
    const u = (url||'').toLowerCase();
    return u.endsWith('.jpg') || u.endsWith('.jpeg') || u.endsWith('.png') || u.endsWith('.webp') || u.endsWith('.gif');
  }

  // Init
  document.addEventListener('DOMContentLoaded', render);
})();
