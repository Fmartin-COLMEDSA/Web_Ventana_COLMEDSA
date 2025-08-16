// Front para catálogo de cursos COLMEDSA
// - Consume GET /cursos
// - Renderiza tarjetas
// - Filtros simples por texto y modalidad

(function(){
  const estado = document.getElementById('estado');
  const grid = document.getElementById('cursosGrid');
  const txtBuscar = document.getElementById('txtBuscar');
  const selModalidad = document.getElementById('selModalidad');
  const anioSpan = document.getElementById('anio');
  const resultCount = document.getElementById('resultCount');
  const siteHeader = document.querySelector('.site-header');
  const clearFiltersTop = document.getElementById('clearFiltersTop');
  const navToggle = document.getElementById('navToggle');
  const topNav = document.getElementById('topNav');
  // Modal elementos
  const imgModal = document.getElementById('imgModal');
  const imgModalImg = document.getElementById('imgModalImg');
  const imgModalClose = document.getElementById('imgModalClose');
  const imgModalBackdrop = document.getElementById('imgModalBackdrop');
  const imgViewport = document.getElementById('imgViewport');
  const zoomInBtn = document.getElementById('zoomIn');
  const zoomOutBtn = document.getElementById('zoomOut');
  const zoomResetBtn = document.getElementById('zoomReset');
  // Modal inscripción elementos
  const insModal = document.getElementById('insModal');
  const insModalClose = document.getElementById('insModalClose');
  const insModalBackdrop = document.getElementById('insModalBackdrop');
  const insForm = document.getElementById('insForm');
  const insCursoId = document.getElementById('insCursoId');
  const insDni = document.getElementById('insDni');
  const insFirst = document.getElementById('insFirst');
  const insLast = document.getElementById('insLast');
  const insEmail = document.getElementById('insEmail');
  const insCancel = document.getElementById('insCancel');
  const insMsg = document.getElementById('insMsg');
  // Modal alerta elementos
  const alertModal = document.getElementById('alertModal');
  const alertBackdrop = document.getElementById('alertBackdrop');
  const alertTitle = document.getElementById('alertTitle');
  const alertText = document.getElementById('alertText');
  const alertOk = document.getElementById('alertOk');
  if (anioSpan) anioSpan.textContent = new Date().getFullYear();

  let dataCursos = [];
  let dataFiltrada = [];
  // Búsqueda inteligente (índice y sugerencias)
  let _pubIndex = [];
  let _pubSuggest = [];
  let _topSuggestion = '';

  // Gestionar foco para modales
  let lastFocused = null;
  function getFocusable(container){
    if(!container) return [];
    return Array.from(container.querySelectorAll('a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])'))
      .filter(el => !el.hasAttribute('disabled') && !el.getAttribute('aria-disabled') && el.offsetParent !== null);
  }

  // Reduce el font-size del título hasta que quepa en maxLines o llegue a minFont
  function autoFitTitle(el, { maxLines = 3, minFont = 20 } = {}){
    const cs = window.getComputedStyle(el);
    function pxToNum(v){ return parseFloat(String(v||'').replace('px','')) || 0; }
    let fontSize = pxToNum(cs.fontSize);
    const lineHeight = pxToNum(cs.lineHeight) || fontSize * 1.3;
    const maxHeight = lineHeight * maxLines + 2; // tolerancia
    // Intento: si sobrepasa, ir bajando de a 1px hasta minFont
    let guard = 0;
    while(el.scrollHeight > maxHeight && fontSize > minFont && guard < 20){
      fontSize -= 1;
      el.style.fontSize = fontSize + 'px';
      guard++;
    }
  }
  function trapFocus(modal){
    const focusables = getFocusable(modal);
    if(focusables.length === 0) return () => {};
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    function onKey(e){
      if(e.key !== 'Tab') return;
      if(e.shiftKey && document.activeElement === first){
        e.preventDefault(); last.focus();
      }else if(!e.shiftKey && document.activeElement === last){
        e.preventDefault(); first.focus();
      }
    }
    modal.addEventListener('keydown', onKey);
    return () => modal.removeEventListener('keydown', onKey);
  }
  let releaseInsTrap = () => {};
  let releaseAlertTrap = () => {};

  function showEstado(msg, isError){
    if(!estado) return;
    estado.style.display = 'flex';
    estado.innerHTML = isError
      ? `<span style="color:#b02024;font-weight:600">${msg}</span>`
      : `<div class="spinner" aria-hidden="true"></div><span>${msg}</span>`;
  }

  function renderSkeletons(count = 6){
    if(!grid) return;
    grid.innerHTML = '';
    for(let i=0;i<count;i++){
      const sk = document.createElement('article');
      sk.className = 'skeleton';
      sk.innerHTML = `
        <div class="skeleton-thumb"></div>
        <div class="skeleton-body">
          <div class="skeleton-badge"></div>
          <div class="skeleton-line w80"></div>
          <div class="skeleton-line w60"></div>
          <div class="skeleton-actions">
            <div class="skeleton-btn"></div>
            <div class="skeleton-btn"></div>
          </div>
        </div>`;
      grid.appendChild(sk);
    }
  }

  function isImageUrl(url){
    if(!url || typeof url !== 'string') return false;
    const u = url.split('?')[0].toLowerCase();
    return u.endsWith('.jpg') || u.endsWith('.jpeg') || u.endsWith('.png') || u.endsWith('.webp') || u.endsWith('.gif');
  }

  // Preparar atributos de imagen: width/height para evitar CLS, sizes y srcset por convención
  function buildImgAttrs(src, altText){
    const width = 640; const height = 360; // relación aproximada 16:9
    const sizes = '(min-width: 900px) 33vw, (min-width: 600px) 50vw, 100vw';
    const alt = `Afiche ${escapeHtml(altText || '')}`;
    // Convención de variantes: nombre-320w.ext y nombre-640w.ext
    // Si no existe esa convención aún en el backend, el navegador ignorará srcset si no resuelve.
    let srcset = '';
    const m = src.match(/^(.*)(\.[a-zA-Z0-9]+)$/);
    if(m){
      const base = m[1]; const ext = m[2];
      const v320 = `${base}-320w${ext}`;
      const v640 = `${base}-640w${ext}`;
      srcset = `${v320} 320w, ${v640} 640w`;
    }
    const common = `loading="lazy" decoding="async" width="${width}" height="${height}" sizes="${sizes}"`;
    const attrs = srcset ? `${common} srcset="${srcset}"` : common;
    return { src, alt, attrs };
  }

  function openImgModal(src){
    if(!imgModal || !imgModalImg) return;
    imgModal.classList.remove('hidden');
    imgModal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    // Cargar y ajustar a viewport (fit)
    imgModalImg.onload = ()=>{
      fitImageToViewport();
      applyTransform();
    };
    imgModalImg.src = src;
  }

  function closeImgModal(){
    if(!imgModal || !imgModalImg) return;
    imgModal.classList.add('hidden');
    imgModal.setAttribute('aria-hidden', 'true');
    imgModalImg.removeAttribute('src');
    document.body.style.overflow = '';
  }

  // Listeners de modal
  imgModalClose?.addEventListener('click', closeImgModal);
  imgModalBackdrop?.addEventListener('click', closeImgModal);
  document.addEventListener('keydown', (e)=>{
    if(e.key === 'Escape') closeImgModal();
  });

  function openInsModal(cursoId){
    if(!insModal) return;
    insCursoId.value = String(cursoId);
    insMsg.textContent = '';
    insForm?.reset?.();
    insCursoId.value = String(cursoId); // reponer tras reset
    insModal.classList.remove('hidden');
    insModal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    lastFocused = document.activeElement;
    releaseInsTrap();
    releaseInsTrap = trapFocus(insModal);
    insDni?.focus();
  }
  function closeInsModal(){
    if(!insModal) return;
    insModal.classList.add('hidden');
    insModal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    releaseInsTrap();
    if(lastFocused && typeof lastFocused.focus === 'function'){
      lastFocused.focus();
    }
  }
  insModalClose?.addEventListener('click', closeInsModal);
  insModalBackdrop?.addEventListener('click', closeInsModal);
  insCancel?.addEventListener('click', closeInsModal);
  document.addEventListener('keydown', (e)=>{
    if(e.key === 'Escape') closeInsModal();
  });

  // Modal de alerta reutilizable
  function openAlert(title, text, type='success'){
    if(!alertModal) return;
    if(alertTitle) alertTitle.textContent = title || 'Mensaje';
    if(alertText) alertText.textContent = text || '';
    // variantes visuales
    alertModal.classList.remove('alert--success','alert--warning','alert--error');
    if(type) alertModal.classList.add(`alert--${type}`);
    alertModal.classList.remove('hidden');
    alertModal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    lastFocused = document.activeElement;
    releaseAlertTrap();
    releaseAlertTrap = trapFocus(alertModal);
    alertOk?.focus();
  }
  function closeAlert(){
    if(!alertModal) return;
    alertModal.classList.add('hidden');
    alertModal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    releaseAlertTrap();
    if(lastFocused && typeof lastFocused.focus === 'function'){
      lastFocused.focus();
    }
  }
  alertOk?.addEventListener('click', closeAlert);
  alertBackdrop?.addEventListener('click', closeAlert);
  document.addEventListener('keydown', (e)=>{
    if(e.key === 'Escape') closeAlert();
  });

  // ---- Zoom & Pan ----
  let isPanning = false;
  let startX = 0, startY = 0;
  let translateX = 0, translateY = 0;
  let originX = 0, originY = 0; // punto de origen para zoom relativo
  let currentScale = 1;
  let baseScale = 1; // escala de ajuste inicial (fit)
  let minScale = 0.8; // dinámico = baseScale * 0.8
  const MAX_SCALE = 6;

  function getViewportSize(){
    const rect = imgViewport.getBoundingClientRect();
    return { vw: rect.width, vh: rect.height };
  }

  function fitImageToViewport(){
    if(!imgModalImg || !imgViewport) return;
    const { vw, vh } = getViewportSize();
    const iw = imgModalImg.naturalWidth || 1;
    const ih = imgModalImg.naturalHeight || 1;
    const scale = Math.min(vw / iw, vh / ih);
    baseScale = scale;
    currentScale = scale;
    minScale = baseScale * 0.8; // permitir reducir hasta 80% del ajuste inicial
    translateX = 0;
    translateY = 0;
  }

  function getBounds(){
    if(!imgModalImg || !imgViewport) return { maxX: 0, maxY: 0 };
    const { vw, vh } = getViewportSize();
    const iw = imgModalImg.naturalWidth || 1;
    const ih = imgModalImg.naturalHeight || 1;
    const W = iw * currentScale;
    const H = ih * currentScale;
    const maxX = Math.max(0, (W - vw) / 2);
    const maxY = Math.max(0, (H - vh) / 2);
    return { maxX, maxY };
  }

  function applyTransform(){
    if(!imgModalImg) return;
    // Limitar paneo para no perder imagen
    const { maxX, maxY } = getBounds();
    translateX = clamp(translateX, -maxX, maxX);
    translateY = clamp(translateY, -maxY, maxY);
    imgModalImg.style.transform = `translate(${translateX}px, ${translateY}px) scale(${currentScale})`;
    if(zoomResetBtn){
      const pct = Math.round((currentScale / baseScale) * 100);
      zoomResetBtn.textContent = `${pct}%`;
    }
  }

  function clamp(val, min, max){
    return Math.max(min, Math.min(max, val));
  }

  function zoomAt(factor, clientX, clientY){
    const rect = imgViewport.getBoundingClientRect();
    const x = clientX - rect.left - rect.width/2;
    const y = clientY - rect.top - rect.height/2;
    const newScale = clamp(currentScale * factor, minScale, MAX_SCALE);
    const scaleDelta = newScale / currentScale;
    // Mantener el punto bajo el cursor
    translateX = (translateX - x) * scaleDelta + x;
    translateY = (translateY - y) * scaleDelta + y;
    currentScale = newScale;
    applyTransform();
  }

  // Rueda del mouse para zoom
  imgViewport?.addEventListener('wheel', (e)=>{
    e.preventDefault();
    // rueda con pasos suaves
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    zoomAt(factor, e.clientX, e.clientY);
  }, { passive: false });

  // Arrastre para paneo
  imgViewport?.addEventListener('mousedown', (e)=>{
    e.preventDefault();
    isPanning = true;
    startX = e.clientX - translateX;
    startY = e.clientY - translateY;
    imgViewport.classList.add('panning');
  });
  window.addEventListener('mousemove', (e)=>{
    if(!isPanning) return;
    translateX = e.clientX - startX;
    translateY = e.clientY - startY;
    applyTransform();
  });
  window.addEventListener('mouseup', ()=>{
    isPanning = false;
    imgViewport?.classList.remove('panning');
  });

  // Controles
  zoomInBtn?.addEventListener('click', ()=>{
    const rect = imgViewport.getBoundingClientRect();
    // in = 125% (equivalente a 1/0.8)
    zoomAt(1.25, rect.left + rect.width/2, rect.top + rect.height/2);
  });
  zoomOutBtn?.addEventListener('click', ()=>{
    const rect = imgViewport.getBoundingClientRect();
    // out = 80%
    zoomAt(0.8, rect.left + rect.width/2, rect.top + rect.height/2);
  });
  zoomResetBtn?.addEventListener('click', ()=>{
    fitImageToViewport();
    applyTransform();
  });

  function hideEstado(){
    if(!estado) return;
    estado.style.display = 'none';
  }

  function renderCursos(items){
    grid.innerHTML = '';
    if(!items || items.length === 0){
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.innerHTML = `
        <h4>Sin resultados</h4>
        <p>No encontramos cursos que coincidan con tu búsqueda o filtros.</p>
        <button id="clearFilters" class="btn">Limpiar filtros</button>`;
      grid.appendChild(empty);
      const clearBtn = empty.querySelector('#clearFilters');
      clearBtn?.addEventListener('click', ()=>{
        if(txtBuscar) txtBuscar.value = '';
        if(selModalidad) selModalidad.value = '';
        aplicarFiltros();
      });
      if(resultCount) resultCount.textContent = '0 resultados';
      return;
    }
    if(resultCount) resultCount.textContent = `${items.length} resultado${items.length!==1?'s':''}`;
    for(const c of items){
      const fechaStr = c.fecha ? formatLongDate(c.fecha) : '';
      const card = document.createElement('article');
      card.className = 'card';
      const thumbHtml = (c.afiche_url && isImageUrl(c.afiche_url))
        ? (()=>{ const img = buildImgAttrs(c.afiche_url, c.titulo); return `<div class="thumb-wrap"><img class="afiche-thumb" src="${img.src}" ${img.attrs} alt="${img.alt}"></div>`; })()
        : '';
      const moduloHtml = c.modulo ? `<div class="subtitle">${escapeHtml(c.modulo)}</div>` : '';
      card.innerHTML = `
        ${thumbHtml}
        <div class="card-body">
          <span class="badge">${c.modalidad || 'Curso'}</span>
          <h3>${escapeHtml(c.titulo || 'Curso')}</h3>
          ${moduloHtml}
          <div class="meta">
            ${fechaStr ? `
            <div class="meta-item">
              <span class="meta-label">Fecha:</span>
              <span>${fechaStr}</span>
            </div>` : ''}
            ${c.lugar ? `
            <div class="meta-item">
              <span class="meta-label">Lugar:</span>
              <span>${escapeHtml(c.lugar)}</span>
            </div>` : ''}
          </div>
          <div class="actions">
            ${c.programa_url ? `<a class="btn link" href="${c.programa_url}" target="_blank" rel="noopener">Programa</a>` : ''}
            ${c.afiche_url ? `<a class="btn link" href="${c.afiche_url}" target="_blank" rel="noopener">Afiche</a>` : ''}
            <button class="btn primary" ${c.inscripcion_habilitada ? '' : 'disabled aria-disabled="true"'} data-curso-id="${c.id}">Inscribirme</button>
          </div>
        </div>`;
      grid.appendChild(card);

      // Bind click a miniatura si existe
      const img = card.querySelector('.afiche-thumb');
      if(img){
        img.addEventListener('click', ()=> openImgModal(c.afiche_url));
      }
      // Autoajuste de título (reduce tamaño si excede líneas permitidas)
      const titleEl = card.querySelector('h3');
      if(titleEl){
        autoFitTitle(titleEl, { maxLines: 3, minFont: 20 });
      }
      // Bind Inscribirme
      const btnIns = card.querySelector('button.btn.primary');
      if(btnIns && !btnIns.disabled){
        btnIns.addEventListener('click', ()=>{
          const cid = Number(btnIns.getAttribute('data-curso-id'));
          openInsModal(cid);
        });
      }
    }
  }

  function escapeHtml(str){
    return String(str).replace(/[&<>"']/g, s => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[s]));
  }

  function formatDDMMYY(iso){
    const s = String(iso||'').slice(0,10); // YYYY-MM-DD
    if(!/^\d{4}-\d{2}-\d{2}$/.test(s)) return '';
    const [y,m,d] = s.split('-');
    return `${d}/${m}/${y.slice(2)}`;
  }

  function formatLongDate(iso){
    const s = String(iso||'').slice(0,10);
    if(!/^\d{4}-\d{2}-\d{2}$/.test(s)) return '';
    const d = new Date(s + 'T00:00:00');
    let out = d.toLocaleDateString('es-AR', { day:'numeric', month:'long', year:'numeric' });
    // Capitalizar la primera letra del mes: "11 de diciembre de 2025" => "11 de Diciembre de 2025"
    out = out.replace(/ de ([a-záéíóúñ]+) de /i, (m, mon)=> ` de ${mon.charAt(0).toUpperCase()}${mon.slice(1)} de `);
    return out;
  }

  // --- Helpers de búsqueda inteligente (normalizar/tokenizar) ---
  const STOP_ES = new Set(['a','al','algo','algunas','algunos','ante','antes','como','con','contra','cual','cuando','de','del','desde','donde','dos','el','ella','ellas','ellos','en','entre','era','erais','eran','eras','eres','es','esa','esas','ese','eso','esos','esta','estaba','estabais','estaban','estabas','estad','estada','estadas','estado','estados','estamos','estando','estar','estaremos','estará','estarán','estarás','estaré','estaréis','estaría','estaríais','estaríamos','estarían','estarías','estas','este','estemos','esto','estos','estoy','estuve','estuviera','estuvierais','estuvieran','estuvieras','estuvieron','estuviese','estuvieseis','estuviesen','estuvieses','estuvimos','estuviste','estuvisteis','estuvo','fue','fueron','fui','fuimos','guia','habida','habidas','habido','habidos','habiendo','habremos','habrá','habrán','habrás','habré','habréis','habría','habríais','habríamos','habrían','habrías','han','has','hasta','hay','haya','hayamos','hayan','hayas','he','hemos','hube','hubiera','hubierais','hubieran','hubieras','hubieron','hubiese','hubieseis','hubiesen','hubieses','hubimos','hubiste','hubisteis','hubo','la','las','le','les','lo','los','mas','me','mi','mis','mucho','muy','nada','ni','no','nos','nosotras','nosotros','nuestra','nuestras','nuestro','nuestros','o','otra','otras','otro','otros','para','pero','poco','por','porque','que','se','sea','seamos','sean','seas','será','serán','serás','seré','seréis','sería','seríais','seríamos','serían','serías','si','sin','sobre','sois','solamente','solo','somos','soy','su','sus','también','teneis','tenemos','tengo','ti','tiene','tienen','tienes','todo','tu','tus','un','una','uno','unos','y','ya']);
  function normalize(str){
    return (str||'')
      .toLowerCase()
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu,'')
      .replace(/\s+/g,' ')
      .trim();
  }
  function tokenize(str){
    return normalize(str).split(' ').filter(t=> t && !STOP_ES.has(t));
  }

  function buildSearchIndex(){
    _pubIndex = dataCursos.map(c=>{
      const ti = normalize(c.titulo||'');
      const mo = normalize(c.modulo||'');
      const md = normalize(c.modalidad||'');
      const fe = normalize(c.fecha||'');
      const tokens = new Set([...tokenize(ti), ...tokenize(mo), ...tokenize(md)]);
      return { c, ti, mo, md, fe, tokens };
    });
  }

  function scoreCourse(item, qTokens){
    if (!qTokens.length) return 0;
    const fields = [
      {v:item.ti, w:2},
      {v:item.mo, w:1.2},
      {v:item.md, w:1},
      {v:item.fe, w:0.5},
    ];
    let score = 0;
    for(const t of qTokens){
      for(const f of fields){
        if(!f.v) continue;
        if(f.v === t) score += 5 * f.w;
        else if(f.v.startsWith(t)) score += 3 * f.w;
        else if(f.v.includes(t)) score += 1 * f.w;
      }
    }
    if(qTokens.length > 1) score += 0.5; // pequeño bonus por múltiples tokens
    return score;
  }

  function buildSuggestions(){
    const map = new Map();
    const put = (w,type)=>{
      const k = normalize(w);
      if(!k || STOP_ES.has(k)) return;
      const v = map.get(k) || { w:k, n:0, type };
      v.n += 1; v.type = type || v.type; map.set(k,v);
    };
    for(const c of dataCursos){
      tokenize(c.titulo||'').forEach(w=> put(w,'t'));
      tokenize(c.modulo||'').forEach(w=> put(w,'m'));
      tokenize(c.modalidad||'').forEach(w=> put(w,'o'));
    }
    _pubSuggest = Array.from(map.values());
  }

  function topSuggestionFor(q){
    if(!q) return '';
    const items = _pubSuggest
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

  function setupInlineSuggest(){
    if(!txtBuscar || txtBuscar.closest('.input-wrap')) return;
    const wrap = document.createElement('div');
    wrap.className = 'input-wrap';
    const ghost = document.createElement('span'); ghost.id = 'pubGhost'; ghost.className='input-ghost'; ghost.setAttribute('aria-hidden','true');
    const measure = document.createElement('span'); measure.id = 'pubMeasure'; measure.className='input-measure'; measure.setAttribute('aria-hidden','true');
    const parent = txtBuscar.parentElement;
    parent.insertBefore(wrap, txtBuscar);
    wrap.appendChild(txtBuscar);
    wrap.appendChild(ghost);
    wrap.appendChild(measure);
  }

  function updateGhost(){
    const input = txtBuscar;
    const ghost = document.getElementById('pubGhost');
    const measure = document.getElementById('pubMeasure');
    if(!input || !ghost || !measure) return;
    const val = normalize(input.value||'');
    const sug = topSuggestionFor(val);
    _topSuggestion = sug || '';
    if(!val || !sug || sug.length<=val.length){ ghost.textContent=''; return; }
    const completion = sug.slice(val.length);
    measure.textContent = input.value; // medir ancho del texto real tipeado
    const padLeft = parseInt(getComputedStyle(input).paddingLeft||'10',10);
    const left = padLeft + measure.offsetWidth;
    ghost.style.left = left + 'px';
    ghost.textContent = completion;
  }

  function handleInlineComplete(ev){
    if((ev.key==='Tab' || ev.key==='ArrowRight') && _topSuggestion){
      if(txtBuscar){
        ev.preventDefault();
        txtBuscar.value = _topSuggestion;
        aplicarFiltros();
        updateGhost();
      }
    }
  }

  function aplicarFiltros(){
    const raw = (txtBuscar?.value || '').trim();
    const q = normalize(raw);
    const qTokens = tokenize(q);
    const mod = selModalidad?.value || '';
    if(!qTokens.length){
      dataFiltrada = dataCursos.filter(c=> !mod || (c.modalidad===mod));
    }else{
      dataFiltrada = _pubIndex
        .map(it=> ({ c: it.c, s: scoreCourse(it, qTokens) }))
        .filter(x=> x.s > 0)
        .sort((a,b)=> b.s - a.s)
        .map(x=> x.c)
        .filter(c=> !mod || (c.modalidad===mod));
    }
    renderCursos(dataFiltrada);
  }

  function debounce(fn, delay){
    let t; return function(...args){
      clearTimeout(t); t = setTimeout(()=> fn.apply(this, args), delay);
    };
  }

  async function fetchCursosWithRetry(maxAttempts = 3, baseDelay = 800){
    let lastErr;
    for(let attempt=1; attempt<=maxAttempts; attempt++){
      try{
        const res = await fetch('/cursos');
        if(!res.ok) throw new Error('HTTP '+res.status);
        return await res.json();
      }catch(err){
        lastErr = err;
        if(attempt < maxAttempts){
          const delay = Math.round(baseDelay * Math.pow(2, attempt-1));
          const seconds = Math.ceil(delay/1000);
          showEstado(`Error al cargar. Reintentando en ${seconds}s... (intento ${attempt+1} de ${maxAttempts})`, true);
          await new Promise(r => setTimeout(r, delay));
        }
      }
    }
    throw lastErr || new Error('Fallo de red');
  }

  async function cargarCursos(){
    try{
      showEstado('Cargando cursos...');
      renderSkeletons();
      const json = await fetchCursosWithRetry(3, 900);
      // Ordenar por fecha ascendente si está
      dataCursos = [...json].sort((a,b)=>{
        const A = a.fecha || ''; const B = b.fecha || '';
        return A.localeCompare(B);
      });
      hideEstado();
      buildSearchIndex();
      buildSuggestions();
      aplicarFiltros();
      updateGhost();
    }catch(err){
      console.error('Error cargando cursos', err);
      showEstado('No se pudieron cargar los cursos. Intenta más tarde.', true);
      // Mostrar bloque de error con reintento
      if(grid){
        grid.innerHTML = '';
        const error = document.createElement('div');
        error.className = 'empty-state';
        error.setAttribute('role','status');
        error.setAttribute('aria-live','polite');
        error.innerHTML = `
          <h4>Error al cargar</h4>
          <p>Ocurrió un problema al obtener el catálogo. Verifica tu conexión e intenta nuevamente.</p>
          <button id=\"retryLoad\" class=\"btn\">Reintentar</button>`;
        grid.appendChild(error);
        const btn = error.querySelector('#retryLoad');
        btn?.addEventListener('click', async ()=>{
          btn.setAttribute('disabled','true');
          btn.textContent = 'Reintentando...';
          await cargarCursos();
        });
      }
      if(resultCount) resultCount.textContent = '';
    }
  }

  // Eventos de filtro
  setupInlineSuggest();
  const aplicarFiltrosDebounced = debounce(()=>{ aplicarFiltros(); updateGhost(); }, 160);
  txtBuscar?.addEventListener('input', aplicarFiltrosDebounced);
  txtBuscar?.addEventListener('keydown', handleInlineComplete);
  selModalidad?.addEventListener('change', aplicarFiltros);
  clearFiltersTop?.addEventListener('click', ()=>{
    if(txtBuscar) txtBuscar.value = '';
    if(selModalidad) selModalidad.value = '';
    aplicarFiltros();
  });

  // Init
  cargarCursos();

  // Sombra del header al scrollear
  function onScroll(){
    if(!siteHeader) return;
    if(window.scrollY > 2){
      siteHeader.classList.add('scrolled');
    }else{
      siteHeader.classList.remove('scrolled');
    }
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // Toggle menú móvil
  navToggle?.addEventListener('click', ()=>{
    const expanded = navToggle.getAttribute('aria-expanded') === 'true';
    navToggle.setAttribute('aria-expanded', String(!expanded));
    siteHeader?.classList.toggle('open');
  });

  // Cierre automático al hacer clic en un enlace del menú
  if(topNav){
    topNav.addEventListener('click', (e)=>{
      const a = e.target.closest('a');
      if(!a) return;
      if(window.matchMedia('(max-width: 900px)').matches || siteHeader?.classList.contains('needs-toggle')){
        siteHeader?.classList.remove('open');
        navToggle?.setAttribute('aria-expanded','false');
      }
    });
  }

  // Detección dinámica: mostrar hamburguesa solo si no entra el menú
  function needsToggle(){
    if(!siteHeader) return false;
    const headerInner = siteHeader.querySelector('.header-inner');
    const brand = siteHeader.querySelector('.brand');
    const nav = topNav;
    if(!headerInner || !brand || !nav) return false;
    // margen mínimo deseado entre bloques
    const minGap = 24;
    const available = headerInner.clientWidth;
    const occupied = brand.getBoundingClientRect().width + nav.getBoundingClientRect().width + minGap;
    return occupied > available;
  }
  function applyToggleState(){
    if(!siteHeader) return;
    const must = needsToggle();
    if(must){
      siteHeader.classList.add('needs-toggle');
    }else{
      siteHeader.classList.remove('needs-toggle','open');
      navToggle?.setAttribute('aria-expanded','false');
    }
  }
  window.addEventListener('resize', ()=>{
    // Esperar a que el layout estabilice
    window.requestAnimationFrame(()=>{
      applyToggleState();
      refitAllTitles();
    });
  });
  // Inicializar
  applyToggleState();
  refitAllTitles();

  function refitAllTitles(){
    document.querySelectorAll('.card h3').forEach(h=>{
      h.style.fontSize = '';
      autoFitTitle(h, { maxLines: 3, minFont: 20 });
    });
  }

  // Cerrar menú al hacer clic fuera del panel y del botón
  document.addEventListener('click', (e)=>{
    if(!siteHeader || !topNav) return;
    const isOpen = siteHeader.classList.contains('open');
    const needs = siteHeader.classList.contains('needs-toggle');
    if(!(isOpen && needs)) return;
    const t = e.target;
    if(t.closest('#topNav') || t.closest('#navToggle')) return;
    siteHeader.classList.remove('open');
    navToggle?.setAttribute('aria-expanded','false');
  });

  // Submit inscripción
  insForm?.addEventListener('submit', async (e)=>{
    e.preventDefault();
    try{
      insMsg.style.color = '#6b7280';
      insMsg.textContent = 'Enviando...';
      const dniClean = String(insDni.value||'').replace(/\D+/g, '');
      if(dniClean.length < 7 || dniClean.length > 12){
        insMsg.style.color = '#b91c1c';
        insMsg.textContent = 'DNI inválido. Debe contener entre 7 y 12 dígitos';
        return;
      }
      const payload = {
        curso_id: Number(insCursoId.value),
        dni: dniClean,
        firstname: (insFirst.value||'').trim(),
        lastname: (insLast.value||'').trim(),
        email: (insEmail.value||'').trim(),
      };
      const res = await fetch('/inscripcion_por_id', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const json = await res.json();
      if(!res.ok){
        throw new Error(json?.detail || 'Error al inscribir');
      }
      if(json.status === 'ok'){
        insMsg.style.color = '#065f46';
        insMsg.textContent = 'Inscripción exitosa';
        closeInsModal();
        openAlert('Inscripción', '¡Inscripción exitosa!', 'success');
      }else if(json.status === 'ya_inscripto'){
        insMsg.style.color = '#92400e';
        insMsg.textContent = 'Ya estabas inscripto';
        closeInsModal();
        openAlert('Inscripción', 'Ya estabas inscripto en este curso.', 'warning');
      }else{
        insMsg.style.color = '#b91c1c';
        insMsg.textContent = json?.mensaje || 'No se pudo completar la inscripción';
        openAlert('Error', json?.mensaje || 'No se pudo completar la inscripción', 'error');
      }
    }catch(err){
      insMsg.style.color = '#b91c1c';
      insMsg.textContent = err.message || 'Error inesperado';
      openAlert('Error', err.message || 'Error inesperado', 'error');
    }
  });
})();
