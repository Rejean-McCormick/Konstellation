<script>
  import CurrentNativeView from './CurrentNativeView.svelte';
  import {currentUI} from '../lib/current-ui.mjs';
  import { onMount, tick } from 'svelte';
  import { installAccessibility } from '../lib/koa-accessibility.mjs';
  import { c1UI, isEnglishFallback, lightOrigin, localeResume, verifiedResume } from '../lib/c1-ui.mjs';
  import KnowledgeCard from './KnowledgeCard.svelte';
  import Communication from './Communication.svelte';
  import KompilerPanel from './KompilerPanel.svelte';
  import MyKristals from './MyKristals.svelte';
  import { technicalReaderView } from '../lib/reader-presentation.mjs';
  import { publicKristalsLabel } from '../lib/public-kristals-ui.mjs';
  import Astrolabe from './Astrolabe.svelte';
  import { uiFinish as ui, localizedRecipeLabel, assertionStatusLabel, localizedCapabilityLabel } from '../lib/i18n-finish.mjs';
  import { LOCALES, LANGUAGE_NAMES, normalizeLocale, localizedLabel, localizedEntityLabel, hasLocalizedLabel } from '../lib/i18n.mjs';
  import QueryTree from './QueryTree.svelte';
  import { readableCode, readableStatus } from '../lib/semantic-display.mjs';
  import ConstellationView from './ConstellationView.svelte';
  import InterKristal from './InterKristal.svelte';
  import AdaptiveProjectionView from './AdaptiveProjectionView.svelte';
  let boot = null,
    query = null,
    lensId = '',
    view = 'list',
    result = null,
    facets = {},
    busy = true,
    error = '',
    notice = '',
    selected = null,
    detail = null,
    detailBusy = false,
    navigationPlan = null,
    navigationRecipe = 'catalogue',
    navigationPinned = false,
    authToken = '',
    loggingIn = false,
    authRequired = false,
    kristal = '',
    kristalSelectable = false,
    selectionRequired = false,
    kristals = [],
    switchingKristal = false,
    fleetEnabled = false,
    fleetView = false,
    fleetItems = [],
    fleetError = '';
  let search = '',
    history = [],
    future = [],
    saved = [],
    saveName = '',
    showSaved = false,
    showQuery = false,
    showSource = false,
    epochFrom = '',
    epochTo = '',
    queryController,
    detailController,
    navigationController,
    revision = 0,
    currentCursor = null;
  let jsonInput = '',
    importInput,
    libraryFile,
    selectedIds = [],
    constellationPath = [],
    satelliteLimit = 8;
  let locale = 'en';
  // Browser language is a presentation preference, not a knowledge locale admission.
  function supportedUiLocale(value, allowed) {
    if (typeof value !== 'string') return null;
    const tag=value.trim().toLowerCase();
    if (!/^[a-z]{2,3}(?:-[a-z0-9]{1,8})*$/.test(tag)) return null;
    return allowed.includes(tag) ? tag : allowed.includes(tag.split('-')[0]) ? tag.split('-')[0] : null;
  }
  function resolveBrowserUi(requested, saved, browserLanguages, browserLanguage, allowed) {
    const preferences=[requested,saved,...(Array.isArray(browserLanguages)?browserLanguages:[]),browserLanguage];
    for(const value of preferences) { const locale=supportedUiLocale(value,allowed); if(locale) return locale; }
    return 'en';
  }
  let c1Private=false, currentMode=false;
  $: currentCopy=currentUI(locale);
  function storeCurrent(){if(currentMode){const u=new URL(location.href);u.searchParams.set('k',kristal);historyReplace(u);}}
  function historyReplace(u){window.history.replaceState(window.history.state,'',u.toString());}
  const loadCurrentArtifact=(i,offset)=>api('current/artifact?index='+i+'&offset='+offset);
  let currentLight=null;
  let c1FiltersOpen=false;
  const meshWords={fr:['Voisinages paginés · recherche dans tout MESH · filtres globaux indisponibles','Assertions documentées','Précédente','Suivante','Validation initiale MESH : lecture et contrôle des sources en cours.'],en:['Paged neighborhoods · search across MESH · global filters unavailable','Documented assertions','Previous','Next','Initial MESH validation: reading and checking sources.'],es:['Entornos paginados · búsqueda en todo MESH · filtros globales no disponibles','Afirmaciones documentadas','Anterior','Siguiente','Validación inicial de MESH: lectura y control de fuentes.'],it:['Vicinati paginati · ricerca in tutto MESH · filtri globali non disponibili','Asserzioni documentate','Precedente','Successiva','Validazione iniziale MESH: lettura e verifica delle fonti.'],fi:['Sivutetut naapurustot · haku koko MESHistä · yleiset suodattimet eivät ole käytössä','Dokumentoidut väitteet','Edellinen','Seuraava','MESHin ensimmäinen validointi: lähteiden luku ja tarkistus.'],de:['Seitennachbarschaften · Suche in ganz MESH · globale Filter nicht verfügbar','Dokumentierte Aussagen','Zurück','Weiter','Erste MESH-Validierung: Quellen lesen und prüfen.']};
  $: meshText=meshWords[locale]||meshWords.en;
  $: meshMode=c1Private&&boot?.c1?.paged===true;
  const meshSearchApi=(q,offset,signal)=>api('c1/mesh/search',{q,offset,context:query.context},signal);
  async function inspectMesh(id,offset=0){
    detailController?.abort();const controller=new AbortController();detailController=controller;selected=id;detail=null;detailBusy=true;
    try{const value=await api('entity',{id,context:query.context,meshOffset:offset},controller.signal);if(detailController===controller&&selected===id)detail=value;}
    catch(e){if(e.name!=='AbortError'&&detailController===controller)error=e.message;}
    finally{if(detailController===controller)detailBusy=false;}
  }
  const c1GraphText={
    fr:{open:'Explorer le graphe',sample:'Point de départ : entités de cette page. Choisis un concept pour afficher ses relations documentées.',detail:'Fiche et sources'},
    en:{open:'Explore the graph',sample:'Starting point: entities on this page. Choose a concept to see its documented relationships.',detail:'Details and sources'},
    es:{open:'Explorar el grafo',sample:'Punto de partida: entidades de esta página. Elige un concepto para ver sus relaciones documentadas.',detail:'Ficha y fuentes'},
    it:{open:'Esplora il grafo',sample:'Punto di partenza: entità di questa pagina. Scegli un concetto per vedere le sue relazioni documentate.',detail:'Scheda e fonti'},
    fi:{open:'Tutki graafia',sample:'Lähtökohta: tämän sivun entiteetit. Valitse käsite nähdäksesi sen dokumentoidut suhteet.',detail:'Tiedot ja lähteet'},
    de:{open:'Graph erkunden',sample:'Ausgangspunkt: Entitäten auf dieser Seite. Wähle einen Begriff, um seine dokumentierten Beziehungen zu sehen.',detail:'Details und Quellen'}
  };
  $: graphText=c1GraphText[locale] || c1GraphText.en;
  $: graphFocus=constellationPath.at(-1);

  const c1Locales=['fr','en','es','it','fi','de'];
  $: routedKristal=c1Private&&kristal?`${kristal}:${locale}`:kristal;
  function chooseLocale(value){
    if(c1Private&&!c1Locales.includes(value))return;
    if(value===locale)return;
    setLocale(value);
    // A deliberate selection supersedes an explicit URL preference on reload.
    const nextUrl=new URL(window.location.href);
    nextUrl.searchParams.set('ui',locale);
    if(c1Private){
      if(currentMode)nextUrl.searchParams.set('k',kristal);
      const graph=boot?.c1?.source?.graph_sha256, focus=graphFocus?.focus;
      // Local language change is not an external KU3 link. Persist only the
      // position, never a query context, label, authority or cursor.
      for(const k of ['ku3_dataset','ku3_focus','ku3_graph','ku3_locale'])nextUrl.searchParams.delete(k);
      try{
        sessionStorage.removeItem('konstellation.c1.locale-resume');
        if(!boot?.c1?.paged&&/^[a-f0-9]{64}$/.test(graph||'')&&focus?.kind==='entity'&&/^KQ[1-9][0-9]*$/.test(focus.id)&&!graphFocus.groupId&&kristal)
          sessionStorage.setItem('konstellation.c1.locale-resume',JSON.stringify({dataset:kristal,graph,id:focus.id,locale}));
      }catch{}
    }
    window.history.replaceState(window.history.state,'',nextUrl.toString());
    // A private runtime is pinned to one display locale. Reopen the same
    // dataset with a new context; no stale query/cursor crosses the boundary.
    if(c1Private)location.reload();
  }
  let technicalOpen = false, technicalContext = '';
  $: technicalView = technicalReaderView(boot, query?.selection?.entityType);
  $: nextTechnicalContext = JSON.stringify([kristal, query?.context, query?.selection?.entityType, boot?.principal]);
  $: if (nextTechnicalContext !== technicalContext) {
    technicalContext = nextTechnicalContext;
    technicalOpen = false;
  }
  $: if (fleetView) technicalOpen = false;

  function setLocale(value, remember = true) {
    locale = normalizeLocale(value);
    if (typeof document !== 'undefined') document.documentElement.lang = locale;
    if(remember) { try { localStorage.setItem('konstellation.locale.v1', locale); } catch {} }
  }
  const typeLabels = {};
  function humanizeType(value) {
    const text = String(value || '')
      .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .replace(/[_:./-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return text ? text.charAt(0).toUpperCase() + text.slice(1) : '';
  }
  function typeLabel(type) {
    return localizedLabel(typeLabels[type] || boot?.presentation?.typeLabels?.[type] || boot?.structuralProfile?.entityTypeLabels?.[type], locale) || humanizeType(type);
  }
  const capabilityLabels = {
    temporal: 'temporel', hierarchy: 'hiérarchique', dependency: 'dépendances', sequence: 'séquentiel',
    stateMachine: 'états', conditionalTransition: 'transitions', causal: 'causal', cycle: 'cyclique',
    proof: 'preuves', argumentation: 'argumentatif', multidimensional: 'multidimensionnel',
    multiScale: 'multi-échelle', multiplex: 'multiplexe', spatial: 'spatial', quantitative: 'quantitatif',
    provenance: 'provenance', evidential: 'preuves/sources', versioned: 'versionné', resourceAllocation: 'ressources',
  };
  function capabilityLabel(id) {
    return capabilityLabels[id] || humanizeType(id).toLowerCase();
  }
  const statusLabels = {
    sourced: 'Sourcée',
    validated: 'Validée',
    disputed: 'Contestée',
    hypothesis: 'Hypothèse',
    claimed: 'Déclarée',
    reviewed: 'Révisée',
    rejected: 'Rejetée',
    retracted: 'Rétractée',
    superseded: 'Remplacée',
    unspecified: 'Non précisé',
  };
  $: relations = boot?.registry?.relations || [];
  $: lens = boot?.lenses?.find((l) => l.id === lensId);
  $: featuredEntries = (boot?.presentation?.featuredTypes || []).map((type) => {
    const entryLens = boot?.lenses?.find((item) => item.rootType === type);
    if (!entryLens || technicalReaderView(boot, type)) return null;
    return { type, id: entryLens.id, title: localizedLabel(entryLens.label, locale),
      count: (boot?.entities || []).filter((entity) => entity.type === type).length };
  }).filter(Boolean);
  $: currentFacets =
    lens && query && lens.rootType === query.selection.entityType
      ? lens.facets
      : relations
          .filter((r) => r.domain.includes(query?.selection.entityType))
          .map((r) => ({
            relation: r.id,
            widget: r.valueKind === 'interval' ? 'year-range' : 'entity-picker',
          }));
  // Hide uninformative empty facets, but preserve active filters and any facets
  // for which counters have not yet loaded or are unavailable.
  $: visibleFacets = currentFacets.filter(facet => {
    if (facet.relation.startsWith('v9:node_kind') &&
        !query?.selection?.filters?.some(f => f.relation === facet.relation)) return false;
    const data = facets[facet.relation];
    return !data || !data.available || data.present > 0 ||
      Boolean(query?.selection?.filters?.some(f => f.relation === facet.relation));
  });
  $: hiddenEmptyFacets = currentFacets.length - visibleFacets.length;
  function normalizeSearch(value) {
    return String(value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[_–—-]+/g, ' ')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  function personKey(entity) {
    return entity?.type === 'person' ? normalizeSearch(entity.label) : '';
  }
  $: duplicatePersonLabels = (boot?.entities || []).reduce((counts, entity) => {
    const key = personKey(entity);
    if (key) counts[key] = (counts[key] || 0) + 1;
    return counts;
  }, {});
  function displayEntityLabel(entity, counts = duplicatePersonLabels) {
    if (!entity) return '';
    const duplicated = entity.type === 'person' && counts[personKey(entity)] > 1;
    const label = localizedEntityLabel(entity, locale);
    return duplicated && entity.disambiguation
      ? `${label} — ${entity.disambiguation}`
      : label;
  }
  function entityTypeLabel(entity) {
    return typeLabel(entity?.type) || entity?.type;
  }
  function catalogScore(entity, rawQuery, counts = duplicatePersonLabels) {
    const q = normalizeSearch(rawQuery);
    if (!q) return 0;
    const label = normalizeSearch(entity.label);
    const localized = normalizeSearch(localizedEntityLabel(entity, locale));
    const display = normalizeSearch(displayEntityLabel(entity, counts));
    const aliases = (entity.aliases || []).map(normalizeSearch);
    const description = normalizeSearch(entity.description);
    if (label === q || localized === q) return 160;
    if (aliases.some((alias) => alias === q)) return 150;
    if (display.includes(q)) return 125;
    if (label.startsWith(q) || localized.startsWith(q)) return 115;
    if (label.includes(q) || localized.includes(q)) return 105;
    if (aliases.some((alias) => alias.includes(q))) return 95;
    if (description.includes(q)) return 65;
    return 0;
  }
  $: labelMap = locale ? Object.fromEntries((boot?.entities || []).map((e) => [e.id, displayEntityLabel(e, duplicatePersonLabels)])) : {};
  $: entityMap = Object.fromEntries((boot?.entities || []).map((e) => [e.id, e]));
  $: catalogRanked = search.trim() && locale
    ? (boot?.entities || [])
        .map((entity) => ({ entity, score: catalogScore(entity, search, duplicatePersonLabels) }))
        .filter((item) => item.score > 0)
        .sort((a, b) =>
          b.score - a.score ||
          displayEntityLabel(a.entity, duplicatePersonLabels).localeCompare(displayEntityLabel(b.entity, duplicatePersonLabels), 'fr') ||
          a.entity.id.localeCompare(b.entity.id),
        )
    : [];
  $: catalogMatchTotal = catalogRanked.length;
  $: catalogMatches = catalogRanked.slice(0, 12);
  $: rows = (result?.rows || []).filter((row) => {
    if (!search.trim()) return true;
    const entity = entityMap[row.entityId];
    return catalogScore(entity || { id: row.entityId, label: labelMap[row.entityId] || row.entityId }, search, duplicatePersonLabels) > 0;
  });
  $: pivots = relations.filter(
    (r) =>
      r.domain.includes(query?.selection.entityType) &&
      r.valueKind === 'entity' &&
      boot?.capabilities?.relations?.[r.id]?.available !== false,
  );
  $: omitted =
    query?.selection.filters.filter((f) => !currentFacets.some((x) => x.relation === f.relation)) ||
    [];
  $: activeCount = countFilters(query?.selection);
  $: if (query) jsonInput = JSON.stringify(query, null, 2);
  $: policy = boot?.policies?.find((p) => p.ref === query?.context.readerPolicyRef);
  $: currentNavigationView = navigationPlan?.views?.find((item) => item.id === navigationRecipe) || null;
  $: navigationCapabilities = Object.entries(navigationPlan?.profile?.affordances || {})
    .sort((a, b) => b[1].score - a[1].score)
    .slice(0, 4);
  function countFilters(s) {
    return s
      ? s.filters.length +
          (s.ids ? 1 : 0) +
          s.links.reduce((n, l) => n + 1 + countFilters(l.target), 0)
      : 0;
  }
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const isOpaqueRef = (value) => /^sha256:[0-9a-f]{64}$/i.test(String(value || ''));
  const sourceTitle = (sid) => {
    const title = detail?.sources?.find((s) => s.id === sid)?.title;
    if (title) return title;
    return isOpaqueRef(sid) ? 'Source documentée' : sid;
  };
  async function api(path, body, signal) {
    const headers = body === undefined ? {} : { 'Content-Type': 'application/json' };
    if (authToken) headers.Authorization = `Bearer ${authToken}`;
    if (kristal) headers['X-Konstellation-Kristal'] = c1Private?`${kristal}:${locale}`:kristal;
    const r = await fetch('/api/' + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
    const j = await r.json();
    if (!r.ok) { const e = Error(j.error?.message || 'La requête a échoué.'); e.status = r.status; e.code = j.error?.code; throw e; }
    return j;
  }
  async function signIn() {
    if (loggingIn || !authToken.trim()) return;
    loggingIn = true;
    error = '';
    try {
      const response = await fetch('/api/session', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: authToken.trim() }),
      });
      if (!response.ok) {
        const reason = await response.json();
        throw Error(reason?.error?.message || 'Connexion refusée.');
      }
      // The server now owns the persistent session in a secure HttpOnly cookie.
      sessionStorage.removeItem('konstellation.auth.token');
      authToken = '';
      location.reload();
    } catch (cause) { error = cause.message; }
    finally { loggingIn = false; }
  }
  async function signOut() {
    try {
      const response = await fetch('/api/session', { method: 'DELETE', credentials: 'same-origin' });
      if (!response.ok) throw Error('La déconnexion a échoué.');
      sessionStorage.removeItem('konstellation.auth.token');
      authToken = '';
      location.reload();
    } catch (cause) { error = cause.message; }
  }
  async function bootstrapForPolicy(readerPolicyRef) {
    const suffix = readerPolicyRef ? `?readerPolicyRef=${encodeURIComponent(readerPolicyRef)}` : '';
    return api(`bootstrap${suffix}`);
  }
  async function refreshBootstrap(readerPolicyRef) {
    const nextBoot = await bootstrapForPolicy(readerPolicyRef);
    boot = nextBoot;
    return nextBoot;
  }
  function initializeExploration(nextBoot) {
    if(nextBoot.currentNative){
      boot=nextBoot;query=null;result=null;facets={};selected=null;detail=null;selectedIds=[];history=[];future=[];search='';constellationPath=[];navigationPlan=null;busy=false;return;
    }
    const preferredLens = nextBoot.lenses.find(l => !technicalReaderView(nextBoot, l.rootType)) || nextBoot.lenses[0];
    const nextLensId = preferredLens?.id || `type:${nextBoot.registry.entityTypes[0]}`;
    const firstLens = nextBoot.lenses.find((l) => l.id === nextLensId);
    const entityType = firstLens?.rootType || nextBoot.registry.entityTypes[0];
    if (!entityType) throw Error('Ce Kristal ne contient aucun type exploratoire visible.');
    boot = nextBoot;
    lensId = nextLensId;
    query = {
      schemaVersion: '0.2',
      context: nextBoot.context,
      selection: { entityType, filters: [], links: [] },
      order: 'entity_id_asc',
      pageSize:
        boot.policies.find((p) => p.ref === boot.context.readerPolicyRef)?.defaultPageSize || 24,
    };
    result = null;
    facets = {};
    history = [];
    future = [];
    search = '';
    selected = null;
    detail = null;
    selectedIds = [];
    constellationPath = [];
    navigationPlan = null;
    navigationRecipe = c1Private ? 'constellation' : 'catalogue';
    navigationPinned = c1Private;
    if(c1Private){
      view='constellation'; c1FiltersOpen=false;
      const entry=nextBoot.entities.find(e=>e.id===nextBoot.c1?.entrypoint?.id);
      if(entry)constellationPath=[{focus:{kind:'entity',id:entry.id},groupId:null,label:entry.label}];
    }
    currentCursor = null;
    syncDates();
  }
  async function changeKristal(next, referenceTarget=null) {
    if (!kristalSelectable || !next || next === kristal || switchingKristal) return;
    const target = kristals.find((item) => item.id === next && item.available);
    if (!target) throw Error('Ce Kristal n’est pas disponible dans la collection.');
    const previous = kristal;
    queryController?.abort();
    detailController?.abort();
    navigationController?.abort();
    revision++;
    switchingKristal = true;
    busy = true;
    error = '';
    notice = '';
    kristal = next;
    try {
      const nextBoot = await api('bootstrap');
      let targetReference=null;
      if(referenceTarget){
        const checked=await api('c1/reference',{context:nextBoot.context,id:referenceTarget.local_id});
        targetReference=checked.reference;
        if(!targetReference||!['dataset','namespace_id','graph_id','local_id','external_id','mapping_id','mapping_status','relation'].every(k=>targetReference[k]===referenceTarget[k]))throw Error('Référence de destination modifiée / Target reference changed.');
      }
      initializeExploration(nextBoot);
      try { localStorage.setItem(currentMode?'konstellation.current.kristal.v1':c1Private?'konstellation.c1.kristal.v1':'konstellation.kristal.v1', kristal); } catch {}
      storeCurrent();
      if(!nextBoot.currentNative)await run();
      if(targetReference&&!error){
        closeC1GraphDetail();
        constellationPath=[{focus:{kind:'entity',id:targetReference.local_id},groupId:null,label:targetReference.label}];
        view='constellation';navigationRecipe='constellation';navigationPinned=true;
      }
      notice = currentMode?'':`Kristal « ${target.label} » chargé.`;
    } catch (e) {
      kristal = previous;
      error = e.message;
      busy = false;
    } finally {
      switchingKristal = false;
    }
  }
  async function openFleetKristal(readerId) {
    if (!kristalSelectable) return;
    if (readerId !== kristal) await changeKristal(readerId);
    if (kristal === readerId && !error) fleetView = false;
  }
  const FACET_BATCH_SIZE = 32;
  async function loadFacets(queryValue, relationIds, signal) {
    const ids = [...new Set((relationIds || []).filter(Boolean))];
    const merged = {};
    for (let i = 0; i < ids.length; i += FACET_BATCH_SIZE) {
      const relations = ids.slice(i, i + FACET_BATCH_SIZE);
      Object.assign(merged, await api('facets', { query: queryValue, relations }, signal));
    }
    return merged;
  }
  function rendererView(rendererId) {
    if (rendererId === 'table') return 'table';
    if (rendererId === 'constellation') return 'constellation';
    if (rendererId === 'list') return 'list';
    return 'adaptive';
  }
  function applyNavigationRecipe(recipe, pin = true) {
    if (!recipe) return;
    navigationRecipe = recipe.id;
    navigationPinned = pin;
    view = rendererView(recipe.rendererId || recipe.renderer);
    if (view === 'constellation' && selected && !constellationPath.length)
      constellationPath = [{ focus: { kind: 'entity', id: selected }, groupId: null, label: labelMap[selected] || selected }];
  }
  function fallbackAdaptive() {
    const currentRendererId = currentNavigationView?.rendererId;
    const renderer = boot?.navigation?.rendererCatalog?.find((item) => item.id === currentRendererId);
    const fallbackRendererId = renderer?.accessibilityFallback || 'table';
    const fallbackView =
      navigationPlan?.views?.find((item) => item.rendererId === fallbackRendererId) ||
      navigationPlan?.views?.find((item) => item.id === 'table') ||
      navigationPlan?.views?.find((item) => item.id === 'catalogue');
    if (fallbackView) applyNavigationRecipe(fallbackView, true);
    else view = fallbackRendererId === 'list' ? 'list' : 'table';
  }
  async function loadNavigationPlan(queryValue = query, selectedValue = selected) {
    navigationController?.abort();
    navigationController = new AbortController();
    const signal = navigationController.signal;
    try {
      const nextPlan = await api('navigation/plan', {
        query: queryValue,
        lensRef: lensId,
        selectedEntityId: selectedValue || null,
        resultSize: !selectedValue && result?.total?.kind === 'exact' ? result.total.value : null,
      }, signal);
      navigationPlan = nextPlan;
      const current = nextPlan.views.find((item) => item.id === navigationRecipe);
      const chosen = current || nextPlan.views.find((item) => item.id === nextPlan.primaryRecipeId) || nextPlan.views[0];
      applyNavigationRecipe(chosen, navigationPinned && !!current);
    } catch (e) {
      if (e.name !== 'AbortError') {
        navigationPlan = {
          views: [
            { id: 'catalogue', label: 'Liste', rendererId: 'list', icon: '▤', reason: 'Vue générique' },
            { id: 'table', label: 'Tableau', rendererId: 'table', icon: '▦', reason: 'Vue générique' },
            { id: 'constellation', label: 'Constellation', rendererId: 'constellation', icon: '◈', reason: 'Vue générique' },
          ],
          primaryRecipeId: 'catalogue',
          profile: { affordances: {} },
        };
      }
    }
  }
  function state() {
    return {
      schemaVersion: '1.0',
      ...(kristal ? { kristalRef: kristal } : {}),
      query: clone(query),
      lensRef: lensId,
      readerPolicyRef: query.context.readerPolicyRef,
      focus: selected ? { kind: 'entity', id: selected } : null,
      navigation: { recipeId: navigationRecipe, mode: navigationPinned ? 'pinned' : 'adaptive' },
      history: { openQuery: showQuery, constellationPath: clone(constellationPath), satelliteLimit },
    };
  }
  function syncDates() {
    const f = query.selection.filters.find((f) => f.op === 'overlaps');
    epochFrom = f?.interval.from ?? '';
    epochTo = f?.interval.to ?? '';
  }
  function resetDetail() {
    selected = null;
    detail = null;
    detailController?.abort();
    selectedIds = [];
  }
  async function run(cursor = null) {
    if(boot?.c1?.paged){busy=false;return;}
    queryController?.abort();
    queryController = new AbortController();
    const signal = queryController.signal,
      current = ++revision;
    busy = true;
    currentCursor = cursor;
    error = '';
    await tick();
    if (current !== revision) return;
    const ids = currentFacets.map((f) => f.relation);
    try {
      const data = await api('query', { query, cursor }, signal);
      if (current !== revision) return;
      result = data;
      if (!cursor) {
        try {
          const f = await loadFacets(query, ids, signal);
          if (current === revision) facets = f;
        } catch (e) {
          if (e.name !== 'AbortError' && current === revision) {
            facets = {};
            notice = 'Résultats disponibles. Compteurs indisponibles : ' + e.message;
          }
        }
      }
      if (current === revision) await loadNavigationPlan(query, selected);
    } catch (e) {
      if (e.name !== 'AbortError' && current === revision) {
        error = e.message;
        result = null;
        facets = {};
      }
    } finally {
      if (current === revision) busy = false;
    }
  }
  async function commit(next, options = {}) {
    history = [...history.slice(-99), options.historyState || state()];
    future = [];
    query = next;
    result = null;
    if (options.lens) lensId = options.lens;
    resetDetail();
    constellationPath = [];
    search = '';
    facets = {};
    syncDates();
    await run();
  }
  async function restore(input, record = true) {
    const previousKristal = kristal;
    const previousBoot = boot;
    const previousState = record && query ? state() : null;
    const targetKristal = input?.kristalRef;
    try {
      if (targetKristal && targetKristal !== kristal) {
        const target = kristals.find((item) => item.id === targetKristal && item.available);
        if (!target) throw Error(`Le Kristal « ${targetKristal} » de cette exploration n’est pas disponible.`);
        kristal = targetKristal;
        boot = await api('bootstrap');
      }
      const validation = await api('validate-state', input);
      const s = validation.state || input;
      if (record) {
        history = [...history.slice(-99), previousState || state()];
        future = [];
      }
      if (kristal !== previousKristal) {
        try { localStorage.setItem(currentMode?'konstellation.current.kristal.v1':c1Private?'konstellation.c1.kristal.v1':'konstellation.kristal.v1', kristal); } catch {}
      }
    if (!boot || boot.context?.readerPolicyRef !== s.query?.context?.readerPolicyRef)
      await refreshBootstrap(s.query?.context?.readerPolicyRef);
    query = clone(s.query);
    lensId = boot?.lenses.some((item) => item.id === s.lensRef && item.rootType === query.selection.entityType)
      ? s.lensRef
      : boot?.lenses?.find((item) => item.rootType === query.selection.entityType)?.id || `type:${query.selection.entityType}`;
    navigationRecipe = s.navigation?.recipeId || 'catalogue';
    navigationPinned = s.navigation?.mode === 'pinned';
    view = navigationRecipe === 'constellation' ? 'constellation' : navigationRecipe === 'table' ? 'table' : navigationRecipe === 'catalogue' ? 'list' : 'adaptive';
    constellationPath = clone(s.history?.constellationPath || []);
    satelliteLimit = s.history?.satelliteLimit || 8;
    showQuery = Boolean(s.history?.openQuery);
    resetDetail();
    syncDates();
    await run();
      if (s.focus?.kind === 'entity' && s.focus.id) await inspect(s.focus.id);
    } catch (e) {
      kristal = previousKristal;
      boot = previousBoot;
      throw e;
    }
  }
  async function undo() {
    if (!history.length) return;
    const prev = history.at(-1);
    future = [...future, state()];
    history = history.slice(0, -1);
    await restore(prev, false);
  }
  async function redo() {
    if (!future.length) return;
    const next = future.at(-1);
    history = [...history, state()];
    future = future.slice(0, -1);
    await restore(next, false);
  }
  async function changeLens(id) {
    const nextLens = boot?.lenses?.find((l) => l.id === id);
    // Lenses can disappear after a Reader Policy change. Never dereference a
    // stale or forged perspective; preserve the current selection and context.
    if (!nextLens || !query) {
      notice = 'Perspective indisponible pour cette politique de lecture.';
      return;
    }
    if (nextLens.rootType !== query.selection.entityType) {
      notice =
        'Cette perspective ouvre une nouvelle sélection de ' +
        (typeLabel(nextLens.rootType) || nextLens.rootType).toLowerCase() +
        '. Votre parcours reste accessible avec Retour.';
      const next = clone(query);
      next.selection = { entityType: nextLens.rootType, filters: [], links: [] };
      await commit(next, { lens: id });
    } else {
      history = [...history.slice(-99), state()];
      future = [];
      lensId = id;
      constellationPath = [];
      navigationPinned = false;
      await run();
    }
  }
  async function changePolicy(ref) {
    const previousState = state();
    const nextBoot = await refreshBootstrap(ref);
    const next = clone(query);
    next.context = clone(nextBoot.context);
    next.pageSize = Math.min(
      next.pageSize,
      nextBoot.policies.find((p) => p.ref === ref)?.maxPageSize || 100,
    );
    if (!nextBoot.registry.entityTypes.includes(next.selection.entityType)) {
      const fallbackLens = nextBoot.lenses.find(l => !technicalReaderView(nextBoot, l.rootType)) || nextBoot.lenses[0];
      const fallbackType = fallbackLens?.rootType || nextBoot.registry.entityTypes[0];
      if (!fallbackType) throw Error('Aucun type visible pour cette politique de lecture.');
      next.selection = { entityType: fallbackType, filters: [], links: [] };
      lensId = fallbackLens?.id || `type:${fallbackType}`;
      notice = 'La sélection précédente n’est pas visible avec cette politique. Konstellation a ouvert le premier espace disponible.';
    } else if (!nextBoot.lenses.some((item) => item.id === lensId && item.rootType === next.selection.entityType)) {
      lensId = nextBoot.lenses.find((item) => item.rootType === next.selection.entityType)?.id || `type:${next.selection.entityType}`;
    }
    await commit(next, { historyState: previousState });
  }
  function relation(id) {
    return relations.find((r) => r.id === id);
  }
  function openConstellation() {
    const recipe = navigationPlan?.views?.find((item) => item.id === 'constellation') || { id: 'constellation', rendererId: 'constellation' };
    applyNavigationRecipe(recipe, true);
  }
  async function scrollToGraph() {
    await tick();
    document.getElementById('c1-graph-actions')?.scrollIntoView({behavior:'smooth',block:'start'});
  }
  function closeC1GraphDetail() {
    detailController?.abort();
    selected=null;
    detail=null;
    detailBusy=false;
  }
  async function focusC1Graph(id) {
    if (!entityMap[id]) return;
    closeC1GraphDetail();
    c1FiltersOpen=false;
    constellationPath=[{focus:{kind:'entity',id},groupId:null,label:labelMap[id]||id}];
    openConstellation();
    await scrollToGraph();
  }
  async function openC1Graph() {
    c1FiltersOpen=false;
    if(selected && (graphFocus?.focus?.id!==selected || graphFocus?.groupId)) return focusC1Graph(selected);
    closeC1GraphDetail();
    openConstellation();
    await scrollToGraph();
  }
  async function openReferenceTarget(target){
    if(!c1Private||switchingKristal||busy||target.dataset===kristal)return;
    await changeKristal(target.dataset,target);
    if(!error)await scrollToGraph();
  }
  function filterFor(id) {
    return query.selection.filters.find((f) => f.relation === id);
  }
  async function setFilter(id, filter) {
    const next = clone(query);
    next.selection.filters = next.selection.filters.filter((f) => f.relation !== id);
    if (filter) next.selection.filters.push(filter);
    await commit(next);
  }
  async function toggleValue(id, value) {
    const old = filterFor(id);
    const values = old?.values ? clone(old.values) : [];
    const kind = relation(id).valueKind;
    const term = kind === 'entity' ? { kind, id: value } : { kind, value };
    const key = JSON.stringify(term),
      at = values.findIndex((v) => JSON.stringify(v) === key);
    if (at >= 0) values.splice(at, 1);
    else values.push(term);
    await setFilter(
      id,
      values.length ? { relation: id, op: old?.op === 'none_of' ? 'none_of' : 'in', values } : null,
    );
  }
  async function changeOperator(id, op) {
    const old = filterFor(id);
    if (!op) return setFilter(id, null);
    if (op === 'exists' || op === 'missing_in_view') return setFilter(id, { relation: id, op });
    if (old?.values?.length) return setFilter(id, { relation: id, op, values: old.values });
    notice = 'Choisissez d’abord une valeur pour ce filtre.';
  }
  async function applyYears(id) {
    if (epochFrom === '' || epochTo === '') {
      notice = 'Renseignez les deux bornes de la période.';
      return;
    }
    await setFilter(id, {
      relation: id,
      op: 'overlaps',
      interval: {
        from: Number(epochFrom),
        to: Number(epochTo),
        calendar: 'proleptic-gregorian-astronomical',
      },
      match: 'definite',
    });
  }
  async function pivot(id, ids = null) {
    const r = relation(id);
    if (!r.inverseOf) {
      notice = 'Ce pivot requiert une relation inverse déclarée.';
      return;
    }
    const next = clone(query);
    const target = ids
      ? { entityType: r.domain[0], ids, filters: [], links: [] }
      : clone(query.selection);
    next.selection = {
      entityType: r.range,
      filters: [],
      links: [{ relation: r.inverseOf, target }],
    };
    const nextLens = boot.lenses.find((l) => l.rootType === r.range)?.id || 'type:' + r.range;
    showQuery = true;
    await commit(next, { lens: nextLens });
  }
  async function navigateFromAstrolabe(entity) {
    if (!entity?.id || !entity?.type) return;
    if(boot?.c1?.paged){closeC1GraphDetail();constellationPath=[{focus:{kind:'entity',id:entity.id},groupId:null,label:entity.label}];await scrollToGraph();return;}
    const next = clone(query);
    next.selection = { entityType: entity.type, ids: [entity.id], filters: [], links: [] };
    const nextLens = boot.lenses.find((l) => l.rootType === entity.type)?.id || 'type:' + entity.type;
    view = c1Private ? 'constellation' : 'list';
    navigationRecipe = c1Private ? 'constellation' : 'catalogue';
    navigationPinned = c1Private;
    showQuery = false;
    await commit(next, { lens: nextLens });
    if(c1Private){ await focusC1Graph(entity.id); return; }
    await tick();
    document.querySelector('.workspace')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function inspect(id) {
    detailController?.abort();
    detailController = new AbortController();
    selected = id;
    detail = null;
    detailBusy = true;
    try {
      const value = await api('entity', { id, context: query.context }, detailController.signal);
      if (selected === id) {
        detail = value;
        await loadNavigationPlan(query, id);
      }
    } catch (e) {
      if (e.name !== 'AbortError') error = e.message;
    } finally {
      if (selected === id) detailBusy = false;
    }
  }
  function remember() {
    if(c1Private)return;
    try {
      const name = saveName.trim() || 'Exploration du ' + new Date().toLocaleDateString('fr');
      saved = [{ id: crypto.randomUUID(), name, state: state() }, ...saved].slice(0, 40);
      localStorage.setItem('konstellation.saved.v1', JSON.stringify(saved));
      saveName = '';
      notice = 'Exploration enregistrée dans ce navigateur.';
    } catch {
      error = 'Le stockage local est indisponible. Utilisez Exporter.';
    }
  }
  function removeSaved(id) {
    saved = saved.filter((s) => s.id !== id);
    try {
      localStorage.setItem('konstellation.saved.v1', JSON.stringify(saved));
    } catch {
      error = 'Impossible de mettre à jour le stockage local.';
    }
  }
  function download() {
    if(c1Private)return;
    const blob = new Blob([JSON.stringify(state(), null, 2)], { type: 'application/json' }),
      url = URL.createObjectURL(blob),
      a = document.createElement('a');
    a.href = url;
    a.download = 'konstellation-exploration.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function importFile(e) {
    if(c1Private)return;
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      if (file.size > 65536) throw Error('Fichier limité à 64 Kio.');
      await restore(JSON.parse(await file.text()));
      notice = 'Exploration restaurée.';
    } catch (e) {
      error = e.message;
    }
    e.target.value = '';
  }
  async function share() {
    if(c1Private)return;
    try {
      const bytes = new TextEncoder().encode(JSON.stringify(state()));
      const value = btoa(String.fromCharCode(...bytes));
      if (value.length > 12000)
        throw Error('Exploration trop longue pour un lien. Utilisez Exporter.');
      const url = location.origin + location.pathname + '#exploration=' + encodeURIComponent(value);
      await navigator.clipboard.writeText(url);
      notice = 'Lien copié. Le Kristal sélectionné est conservé dans l’exploration.';
    } catch (e) {
      error = e.message;
    }
  }
  async function editQuery() {
    try {
      const next = JSON.parse(jsonInput);
      const s = state();
      s.query = next;
      await api('validate-state', s);
      await commit(next);
      notice = 'Requête validée et exécutée.';
    } catch (e) {
      error = e.message;
    }
  }
  function filterSummary(f) {
    const r = localizedLabel(relation(f.relation)?.label, locale) || f.relation;
    if (f.interval) return `${r} : ${f.interval.from}–${f.interval.to}`;
    if (f.values)
      return `${r} ${f.op === 'none_of' ? 'exclut' : ':'} ${f.values.map((v) => labelMap[v.id] || v.value || v.id).join(', ')}`;
    return r + ' · ' + (f.op === 'exists' ? 'renseigné' : 'absent de la vue');
  }
  function humanValue(a) {
    if (relation(a.relation)?.valueKind === 'interval') {
      const v = a.value;
      return `${v.startMin ?? '?'}–${v.endMax ?? '?'}`;
    }
    return labelMap[a.value] || String(a.value);
  }
  const scopeLabels = { domain: 'Domaine', subdomain: 'Sous-domaine', language: 'Langue', time_window: 'Période documentaire' };
  function qualifierLabel(q) {
    return q?.predicate?.label || readableCode(q?.predicate?.external_id || 'Qualificatif');
  }
  function qualifierValue(q) {
    const value = q?.object?.value;
    if (value && typeof value === 'object') return value.label || readableCode(value.external_id || value.id || JSON.stringify(value));
    return readableStatus(value ?? '—');
  }
  function pick(id) {
    selectedIds = selectedIds.includes(id)
      ? selectedIds.filter((x) => x !== id)
      : [...selectedIds, id];
  }
  function errorGuard(fn) {
    return async (...args) => {
      try {
        await fn(...args);
      } catch (e) {
        error = e.message;
      }
    };
  }
  // The Astrolabe target does not exist before authentication, and may be
  // hidden while the optional local fleet view is active. Reveal it first.
  async function openAstrolabe(event) {
    event.preventDefault();
    if (!boot || !query) return;
    fleetView = false;
    await tick();
    const target = document.getElementById('astrolabe');
    target?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    target?.querySelector('input[data-testid="astrolabe-search"]')?.focus({ preventScroll: true });
  }
  onMount(installAccessibility);
  onMount(() => {
    let alive = true;
    let savedLocale=null;
    try { savedLocale=localStorage.getItem('konstellation.locale.v1'); } catch {}
    const requestedLocale=new URLSearchParams(window.location.search).get('ui');
    const initialLocale=allowed=>resolveBrowserUi(requestedLocale,savedLocale,navigator.languages,navigator.language,allowed);
    setLocale(initialLocale(LOCALES),false);
    (async () => {
      try {
        authToken = sessionStorage.getItem('konstellation.auth.token') || '';
        const collection = await api('kristals?ui='+initialLocale(c1Locales));
        currentMode=collection.currentFederation===true;
        c1Private=collection.c1Private===true;
        currentLight=c1Private?lightOrigin(collection.currentLight):null;
        if(c1Private)setLocale(initialLocale(c1Locales),false);
        kristalSelectable = Boolean(collection.selectable);
        selectionRequired = Boolean(collection.requiresSelection);
        kristals = Array.isArray(collection.items) ? collection.items : [];
        const ku3Params = new URLSearchParams(location.search);
        const ku3Id = ku3Params.get('ku3_focus') || '';
        const ku3Dataset = ku3Params.get('ku3_dataset') || '';
        const ku3Graph = ku3Params.get('ku3_graph') || '';
        const ku3Locale = ku3Params.get('ku3_locale') || '';
        const ku3Target = c1Private && !currentMode && ['127.0.0.1','localhost'].includes(location.hostname) &&
          /^KQ[1-9][0-9]*$/.test(ku3Id) && /^[a-f0-9]{64}$/.test(ku3Graph) &&
          c1Locales.includes(ku3Locale) && kristals.some(item=>item.id===ku3Dataset && item.available);
        if(ku3Target){setLocale(supportedUiLocale(requestedLocale,c1Locales)||ku3Locale,false);selectionRequired=false;}

        if (kristalSelectable) {
          let remembered = '';
          try { remembered = localStorage.getItem(currentMode?'konstellation.current.kristal.v1':c1Private?'konstellation.c1.kristal.v1':'konstellation.kristal.v1') || ''; } catch {}
          if(currentMode&&ku3Params.has('k'))remembered=ku3Params.get('k');
          kristal = selectionRequired ? '' : kristals.some((item) => item.id === remembered && item.available)
            ? remembered
            : collection.current || collection.defaultKristal || kristals.find((item) => item.available)?.id || '';
        }
        let resume=null;
        try{resume=JSON.parse(sessionStorage.getItem('konstellation.c1.locale-resume')||'null');sessionStorage.removeItem('konstellation.c1.locale-resume');}catch{}
        const resumeTarget=c1Private&&!ku3Target&&(!currentMode||resume?.dataset===kristal)&&localeResume(resume,locale,kristals);
        if(ku3Target)kristal=ku3Dataset;
        else if(resumeTarget){kristal=resume.dataset;selectionRequired=false;}
        // Neutral local selection works even when an optional Manager fleet export is missing.
        // Only explicitly configured, readable entries from /api/kristals are shown.
        if (selectionRequired) {
          fleetEnabled = true;
          fleetView = true;
          fleetItems = kristals.map((item) => ({
            key: `reader:${item.id}`, id: item.id, title: item.label,
            source: 'local_v10_reader', availability: item.available ? 'available' : 'unavailable',
            readiness: 'unknown', verification: 'checked_on_open', viewKind: 'local_v10_derived',
            openable: Boolean(item.available), ...(item.available ? { readerId: item.id } : {}),
            ...(item.stateRef ? { stateRef: item.stateRef } : {}),
          }));
        }
        boot = await api('bootstrap');
        if (!alive) return;
        // Preview navigation is an optional authenticated, local-only surface.
        // Missing/blocked sources do not prevent the existing Explorer from starting.
        if(!c1Private)try {
          const fleet = await api('fleet');
          if (fleet?.format === 'konstellation.fleet-view/0.1' && Array.isArray(fleet.items)) {
            fleetEnabled = true;
            fleetItems = fleet.items;
            fleetView = selectionRequired || !location.hash.startsWith('#exploration=');
          }
        } catch (e) {
          if (e.status !== 404) fleetError = 'My Kristals is unavailable: ' + e.message;
        }
        if (!selectionRequired) initializeExploration(boot);
        try {
          const v = JSON.parse(localStorage.getItem('konstellation.saved.v1') || '[]');
          saved = Array.isArray(v)
            ? v.filter((x) => typeof x.name === 'string' && x.state).slice(0, 40)
            : [];
        } catch {
          saved = [];
        }
        if (!c1Private && !selectionRequired && location.hash.startsWith('#exploration=')) {
          try {
            const encoded = decodeURIComponent(location.hash.slice(13));
            if (encoded.length > 16000) throw Error('Lien trop long.');
            const data = JSON.parse(
              new TextDecoder().decode(Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0))),
            );
            await restore(data, false);
          } catch (e) {
            const message = 'Lien non restauré : ' + e.message;
            await run();
            error = message;
          }
        } else if (!selectionRequired && !boot?.currentNative) await run();
        else busy = false;
        if(currentMode)storeCurrent();
        if(resumeTarget&&!error&&query?.context){
          await tick();
          if(verifiedResume(resume,boot)&&entityMap[resume.id])await focusC1Graph(resume.id);
          else notice=c1UI(locale).positionRefused;
        }
        if(ku3Target && !error && query?.context){
          try {
            // Existing authenticated API verifies dataset, exact graph and local identity.
            const card=await api('c1/knowledge',{context:query.context,id:ku3Id});
            if(card?.id!==ku3Id || card.graph_sha256!==ku3Graph || card.publication_authorized!==false)throw Error('KU3 scope');
            fleetView=false;
            if(boot?.c1?.paged){
              const hits=await meshSearchApi(ku3Id,0);
              const match=hits.entities?.find(x=>x.id===ku3Id);
              if(!match)throw Error('KU3 mesh identity');
              await navigateFromAstrolabe(match);
            }else{
              await tick();
              if(!entityMap[ku3Id])throw Error('KU3 identity');
              await focusC1Graph(ku3Id);
            }
            const clean=new URL(location.href);
            for(const k of ['ku3_dataset','ku3_focus','ku3_graph','ku3_locale'])clean.searchParams.delete(k);
            window.history.replaceState(null,'',clean);
          }catch(e){error=({"de":"Das Suchziel konnte nicht geprüft werden.","en":"The search destination could not be verified.","es":"No se pudo verificar el destino de búsqueda.","fi":"Hakukohdetta ei voitu varmistaa.","fr":"La destination de recherche n’a pas pu être vérifiée.","it":"Impossibile verificare la destinazione della ricerca."})[locale];}
        }
      } catch (e) {
        authRequired = e.status === 401;
        error = authRequired ? '' : e.message;
        busy = false;
      }
    })();
    return () => {
      alive = false;
      queryController?.abort();
      detailController?.abort();
      navigationController?.abort();
    };
  });
</script>

<svelte:head><title>Konstellation — {ui(locale,'explorer')}</title></svelte:head>
<div class="app-shell">
  <header class="topbar">
    <div class="brand">
      <a href="http://127.0.0.1:47653/" target="_blank" rel="noopener noreferrer" aria-label={locale === 'fr' ? 'Ouvrir Wormhole' : 'Open Wormhole'} title={locale === 'fr' ? 'Ouvrir Wormhole' : 'Open Wormhole'}><img src="/brand-logo.svg" alt="" class="brand-logo" aria-hidden="true" /></a>
      <a href="/">Konstellation<small>{ui(locale,'brandTagline')}</small></a>
    </div>
    <nav aria-label="Navigation principale">
      {#if fleetEnabled}<button class:active={fleetView} aria-pressed={fleetView} on:click={() => (fleetView = true)}>{locale === 'fr' ? 'Mes Kristals' : 'My Kristals'}</button>{#if !selectionRequired || kristal}<button class:active={!fleetView} aria-pressed={!fleetView} on:click={() => (fleetView = false)}>Explorer</button>{/if}{:else}<a class="active" href="/" aria-current="page">Explorer</a>{/if}{#if currentLight}<a href={currentLight+'?ui='+locale}>{c1UI(locale).federation}</a>{/if}{#if !c1Private}<a href="/kristals-publics/index.html">✦ {publicKristalsLabel(locale)}</a>{/if}{#if boot?.v11Available}<a href="/v11">Diagnostic V11</a>{/if}{#if boot && query && !fleetView && !technicalView && (!selectionRequired || kristal)}<a href="#astrolabe" on:click={openAstrolabe}>Astrolabe</a>{/if}{#if !c1Private}<button
        class:active={showSaved}
        aria-expanded={showSaved}
        on:click={() => (showSaved = !showSaved)}
        >{ui(locale,'saved')} <span class="nav-count">{saved.length}</span></button>{/if}
      <button aria-expanded={showSource} on:click={() => (showSource = !showSource)}>{ui(locale,'about')}</button>
    </nav>
    <label class="language-switch" for="konstellation-language">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18M5 7.5h14M5 16.5h14"/></svg>
      <strong lang="en">Language</strong>
      <select id="konstellation-language" aria-label={'Language · '+ui(locale,'language')} value={locale} disabled={switchingKristal || busy} on:change={(e) => chooseLocale(e.currentTarget.value)}>
        {#each (c1Private?c1Locales:LOCALES) as language}<option lang={language} value={language}>{LANGUAGE_NAMES[language]}</option>{/each}
      </select>
    </label>
    <span class="local-indicator"><i></i> {boot?.principal ? ui(locale,'connected') : (authRequired ? ui(locale,'private') : ui(locale,'loading'))}{#if boot?.principal && boot.principal.id !== 'local-user'} <button class="logout-link" type="button" on:click={signOut}>{ui(locale,'logout')}</button>{/if}</span>
  </header>
  {#if (!boot || (!query && !boot.currentNative)) && !(fleetEnabled && fleetView)}<main class="loading-screen">
      <div class="brand-mark"><img src="/brand-logo.svg" alt="Konstellation" class="loading-logo" /></div>
      <h1>{ui(locale,'introTitle')}</h1>
      {#if authRequired}
        <p>{ui(locale,'authRequired')}</p>
         <form class="auth-form" on:submit|preventDefault={signIn}>
          <label>{ui(locale,'authToken')}<input type="password" bind:value={authToken} autocomplete="current-password" required /></label>
          <button class="button primary" type="submit" disabled={loggingIn}>{loggingIn ? ui(locale,'signingIn') : ui(locale,'login')}</button>
           <small>{ui(locale,'rememberLogin')}</small>
           {#if error}<p role="alert">{error}</p>{/if}
        </form>
      {:else}
        <p role={error ? 'alert' : 'status'}>{error || (c1Private&&kristal==='mesh-mesh-001'?meshText[4]:ui(locale,'loading'))}</p>
        {#if error}<button on:click={() => location.reload()}>Réessayer</button>{/if}
      {/if}
    </main>
  {:else}
    <main>
      {#if fleetError}<div role="status" class="alert notice">{fleetError}</div>{/if}
      {#if fleetView && error}<div role="alert" class="alert error">{error}</div>{/if}
      {#if fleetEnabled}<MyKristals {locale} bind:aboutOpen={showSource} visible={fleetView} items={fleetItems} opening={switchingKristal} hasCurrent={Boolean(kristal)} onOpen={openFleetKristal} onExploreCurrent={() => (fleetView = false)} />{/if}
      {#if currentMode}
        <section class="context-bar current-fleet" aria-label={currentCopy.fleet}>
          <label><span class="context-icon">✦</span><span><small>{currentCopy.fleet} · {kristals.length} Kristals</small>
            <select aria-label={currentCopy.choose} value={kristal} disabled={switchingKristal||busy} on:change={e=>changeKristal(e.currentTarget.value)}>
              {#each kristals as item}<option value={item.id}>{item.label}</option>{/each}
            </select></span></label>
        </section>
      {/if}
      {#if boot?.currentNative}
        <h1>{boot.title}</h1>
        <p>{currentCopy.policy}</p>
        {#if error}<p role="alert">{error}</p>{/if}
        {#key routedKristal}<CurrentNativeView data={boot.currentNative} {locale} load={loadCurrentArtifact}/>{/key}
      {/if}
      {#if boot && query}<div hidden={fleetEnabled && fleetView}>
      {#if !currentMode}<section class="intro">
        <div>
          <div class="eyebrow">{ui(locale,'introEyebrow')} <span> / </span> {kristals.find(item => item.id === kristal)?.label || boot.title}</div>
          <h1>{technicalView ? (locale === 'fr' ? 'Structure du Kristal' : 'Kristal structure') : ui(locale,'introTitle')}<span>.</span></h1>
          <p>{technicalView ? (locale === 'fr' ? 'Cette perspective décrit la structure technique du Kristal, pas les connaissances de son domaine.' : 'This perspective describes the technical structure of the Kristal, not its domain knowledge.') : ui(locale,'introDescription')}</p>
        </div>
        {#if !c1Private && (!technicalView || technicalOpen)}<div class="intro-actions">
          <button class="button subtle-button" on:click={share}>{'↗ ' + ui(locale,'share')}</button><button
            class="button primary"
            on:click={() => (showSaved = true)}>{'＋ ' + ui(locale,'save')}</button
          >
        </div>{/if}
      </section>{/if}
      {#if !currentMode && !technicalView && featuredEntries.length}<section class="reader-guide" aria-label="Parcours du Kristal">
        <div class="reader-guide-heading"><div><span class="eyebrow">EXPLORER LE KRISTAL</span>
          <h2>{ui(locale,'guideTitle')}</h2></div>
          <p>{ui(locale,'guideDescription')}</p>
        </div>
        <div class="reader-guide-grid">
          {#each featuredEntries as entry}
            <button class:active={query.selection.entityType === entry.type} class="reader-guide-card"
              aria-pressed={query.selection.entityType === entry.type}
              on:click={errorGuard(() => changeLens(entry.id))}>
              <span class="reader-guide-count">{entry.count.toLocaleString('fr-CA')}</span>
              <strong>{entry.title}</strong>
              <span class="reader-guide-action">{ui(locale,'guideExplore')} →</span>
            </button>
          {/each}
        </div>
      </section>{/if}
      {#if !technicalView && !switchingKristal}{#key routedKristal}<Astrolabe {locale} entities={boot.entities.filter(entity => !technicalReaderView(boot, entity.type))} typeLabels={boot?.presentation?.typeLabels || {}} preferredType={boot.lenses.find(l => !technicalReaderView(boot,l.rootType))?.rootType || ''} corpusTitle={boot.title} graphFirst={c1Private} onRemoteSearch={meshMode?meshSearchApi:null} onNavigate={errorGuard(navigateFromAstrolabe)} />{/key}{/if}
      {#if c1Private&&!currentMode}<div class="language-fallback" role="note">{c1UI(locale).corpus} · {boot.c1?.identity_count} / {boot.c1?.assertion_count}</div>{/if}
      {#if boot.readingNotice && (!technicalView || technicalOpen)}<div class="demo-banner" role="note">
          <span class="tiny-star">✦</span><strong>{boot.readingNotice.heading}</strong><span>{boot.readingNotice.text}</span>
        </div>{/if}
      {#if boot.synthetic}<div class="demo-banner">
          <span class="tiny-star">✦</span><strong>{ui(locale,'demo')}</strong><span
            >{ui(locale,'demoDescription')}</span
          >
        </div>{/if}
      {#if !currentMode && locale !== 'fr'}<div class="language-fallback" role="status">
        <span>{ui(locale,'readingFallback')}</span>
        <details><summary>{locale === 'fr' ? 'Détails linguistiques' : 'Language details'}</summary><small>diK · 14 · NOT_PROVEN_FOR_ALL_14</small></details>
      </div>{/if}
      {#if error}<div role="alert" class="alert error">
          <span>{error}</span><button aria-label={ui(locale,'closeError')} on:click={() => (error = '')}
            >×</button
          >
        </div>{/if}
      {#if notice}<div role="status" class="alert notice">
          <span>{notice}</span><button
            aria-label={ui(locale,'closeNotice')}
            on:click={() => (notice = '')}>×</button
          >
        </div>{/if}
      {#if showSource}<section class="utility-panel">
          <div>
            <h2>{ui(locale,'aboutCorpusTitle')}</h2>
            <p>{boot.description}</p>
            <p>
              {ui(locale,'aboutCorpusBody')}
            </p>
            <p>
              Adaptateur : {boot.capabilities.packAdapter}. Communication : {boot.communication
                ?.available
                ? 'service disponible'
                : boot.communication?.reason || 'non configurée'}.
              {#each boot.policies.filter((p) => p.available === false) as p}<br />{p.label} : {p.reasons.join(
                  ' ',
                )}{/each}
            </p>
          </div>
          <button
            class="close"
            aria-label={ui(locale,'close')}
            on:click={() => (showSource = false)}>×</button
          >
        </section>{/if}
      {#if showSaved && !c1Private}<section class="utility-panel saved-panel">
          <div class="saved-header">
            <h2>{ui(locale,'saved')}</h2>
            <p>{ui(locale,'savedHelp')}</p>
            <div class="save-form">
              <input
                aria-label={ui(locale,'savedName')}
                placeholder={ui(locale,'savedNamePlaceholder')}
                bind:value={saveName}
              /><button class="button primary" on:click={remember}>{ui(locale,'savedHere')}</button><button
                class="button"
                on:click={download}>{ui(locale,'exportJson')}</button
              ><button class="button" on:click={() => importInput.click()}>{ui(locale,'import')}</button><input
                hidden
                type="file"
                accept=".json,application/json"
                bind:this={importInput}
                on:change={importFile}
              />
            </div>
          </div>
          <button
            class="close"
            aria-label={ui(locale,'close')}
            on:click={() => (showSaved = false)}>×</button
          >
          <div class="saved-list">
            {#each saved as item}<div>
                <button on:click={errorGuard(() => restore(item.state))}
                  >{item.name}<small
                    >{typeLabel(item.state.query?.selection?.entityType) || 'Exploration'}</small
                  ></button
                ><button aria-label={'Supprimer ' + item.name} on:click={() => removeSaved(item.id)}
                  >×</button
                >
              </div>{:else}<p class="subtle">{ui(locale,'savedEmpty')}</p>{/each}
          </div>
        </section>{/if}
      <section class="context-bar" aria-label="Contexte de lecture">
        {#if kristalSelectable&&!currentMode}<label
          ><span class="context-icon">✦</span><span
            ><small>{currentLight?c1UI(locale).historical:'KRISTAL'}</small><select
              aria-label="Kristal"
              value={kristal}
              disabled={switchingKristal || busy}
              on:change={(e) => changeKristal(e.target.value)}
              >{#each kristals as item}<option value={item.id} disabled={!item.available}
                  >{item.label}{item.available ? '' : ' — indisponible'}</option
                >{/each}</select
            ></span
          ></label
        >{/if}<label
          ><span class="context-icon">◈</span><span
            ><small>{ui(locale,'perspective')}</small><select
              aria-label="Perspective"
              disabled={meshMode||switchingKristal}
              value={lensId}
              on:change={(e) => changeLens(e.target.value)}
              >{#if !boot.lenses.some((l) => l.id === lensId)}<option value={lensId}
                  >{typeLabel(query.selection.entityType)}</option
                >{/if}{#each boot.lenses.filter(l => !technicalReaderView(boot,l.rootType)) as l}<option value={l.id}>{localizedLabel(l.label,locale)}</option>{/each}
                {#if boot.lenses.some(l => technicalReaderView(boot,l.rootType))}<optgroup label={locale === 'fr' ? 'Structure technique' : 'Technical structure'}>{#each boot.lenses.filter(l => technicalReaderView(boot,l.rootType)) as l}<option value={l.id}>{localizedLabel(l.label,locale)}</option>{/each}</optgroup>{/if}</select
            ></span
          ></label
        ><label
          ><span class="context-icon">◉</span><span
            ><small>{ui(locale,'policy')}</small><select
              aria-label="Politique de lecture"
              disabled={meshMode||switchingKristal}
              value={query.context.readerPolicyRef}
              on:change={(e) => changePolicy(e.target.value)}
              >{#each boot.policies as p}<option value={p.ref} disabled={p.available === false}
                  >{p.label}{p.available === false ? ' — indisponible' : ''}</option
                >{/each}</select
            ></span
          ></label
        >
        <div class="context-end">
          <span>{meshMode ? boot.c1.entity_count : technicalView ? boot.entities.filter(e => technicalReaderView(boot,e.type)).length : boot.entities.filter(e => !technicalReaderView(boot,e.type)).length} {ui(locale,'catalog')}</span>{#if showSource}<span class="version-pill">{ui(locale,'pinned')}</span>{/if}
        </div>
      </section>
      {#if switchingKristal}<p role="status">{kristal==='mesh-mesh-001'?meshText[4]:ui(locale,'loading')}</p>
      {:else if meshMode}
        <section id="c1-graph-actions" class="c1-graph-actions"><span>{meshText[0]}</span>{#if graphFocus?.focus?.kind==='entity'}<button class="button" on:click={()=>inspectMesh(graphFocus.focus.id)}>{graphText.detail} ↗</button>{/if}</section>
        {#if graphFocus?.focus?.kind==='entity' && !graphFocus.groupId}
          {#key `${routedKristal}:${graphFocus.focus.id}`}
            <InterKristal {locale} disabled={busy||switchingKristal} lookup={(signal)=>api('c1/reference-targets',{context:query.context,id:graphFocus.focus.id},signal)} openTarget={openReferenceTarget}/>
          {/key}
        {/if}
        <div class="workspace c1-wide"><section class="results-panel">
          <ConstellationView {locale} rows={boot.entities.map(e=>({entityId:e.id}))} labels={labelMap} entities={entityMap} rootLabel={boot.title} context={query.context} lensRef={lensId} bind:path={constellationPath} privateGraph={true} meshPaged={true} bind:limit={satelliteLimit} onPathChange={closeC1GraphDetail} {authToken} kristal={routedKristal}/>
          {#if selected}<section class="utility-panel" aria-label={graphText.detail}><div><h2>{detail?.entity?.label||graphFocus?.label||graphText.detail}</h2><button class="button" on:click={closeC1GraphDetail}>× {ui(locale,'close')}</button>
            {#if detailBusy}<p role="status">{ui(locale,'loading')}</p>{:else if detail}<p>{meshText[1]} : {detail.meshPage.total ? detail.meshPage.offset+1 : 0}–{Math.min(detail.meshPage.offset+detail.meshPage.limit,detail.meshPage.total)} / {detail.meshPage.total}</p>
              {#each detail.assertions as a}<div class="assertion-card"><p><strong>{detail.entityLabels?.[a.payload.subject]||detail.entity.label}</strong> → {detail.relationLabels?.[a.payload.relation]||ui(locale,'entity')} → <strong>{a.payload.c1NativeAssertion?.object?.kind==='entity' ? (detail.entityLabels?.[a.payload.value]||ui(locale,'entity')) : String(a.payload.value)}</strong></p><p>{a.payload.sourceRefs.map(id=>detail.sources.find(s=>s.id===id)?.title||id).join(' · ')}</p><details><summary>V11 · KA / KP / KS</summary><pre>{JSON.stringify(a.payload.c1NativeAssertion,null,2)}</pre></details></div>{:else}<p>{ui(locale,'noVisibleAssertion')}</p>{/each}
              <details><summary>IDs · KQ / Q</summary><p>{detail.entity.description}</p></details>
              <div class="constellation-footer"><button class="button" disabled={!detail.meshPage.offset} on:click={()=>inspectMesh(selected,Math.max(0,detail.meshPage.offset-detail.meshPage.limit))}>← {meshText[2]}</button><button class="button" disabled={detail.meshPage.offset+detail.meshPage.limit>=detail.meshPage.total} on:click={()=>inspectMesh(selected,detail.meshPage.offset+detail.meshPage.limit)}>{meshText[3]} →</button></div>
            {/if}</div></section>{/if}
        </section></div>
      {:else}
      {#if technicalView}<section class="technical-reader-notice" data-technical-view="true" aria-label={locale === 'fr' ? 'Vue technique' : 'Technical view'}>
        <div><h2>{locale === 'fr' ? 'Exploration des connaissances non disponible dans cette perspective' : 'Knowledge exploration is unavailable in this perspective'}</h2>
          <p>{locale === 'fr' ? 'Le lecteur expose ici des états, des artefacts ou des métadonnées. Choisissez une autre perspective si elle est disponible, ou un autre Kristal. Koreograph ne transforme pas ces éléments en connaissances du domaine.' : 'This reader exposes states, artifacts or metadata here. Choose another perspective if available, or another Kristal. Koreograph does not turn these elements into domain knowledge.'}</p></div>
        <button class="button" aria-expanded={technicalOpen} on:click={() => technicalOpen = !technicalOpen}>{technicalOpen ? (locale === 'fr' ? 'Masquer la structure technique' : 'Hide technical structure') : (locale === 'fr' ? 'Examiner la structure technique' : 'Inspect technical structure')}</button>
      </section>{/if}
      {#if !switchingKristal && (!technicalView || technicalOpen)}
      {#if !currentMode}<Communication
        uiLocale={locale}
        {query}
        cursor={currentCursor}
        entityId={selected}
        capabilities={boot.communication}
        disabled={busy || !!error}
        {authToken}
        kristal={routedKristal}
      />{/if}
      {#if showSource && !c1Private}<KompilerPanel {authToken} />{/if}
      {#if c1Private}<div id="c1-graph-actions" class="c1-graph-actions">
        <button class="button primary" data-testid="c1-open-graph" aria-pressed={view==='constellation'} disabled={busy || !result} on:click={errorGuard(openC1Graph)}>◈ {graphText.open}</button>
        <button class="button" data-testid="c1-toggle-filters" aria-expanded={c1FiltersOpen} on:click={() => c1FiltersOpen=!c1FiltersOpen}>{ui(locale,'refine')} {c1FiltersOpen?'▴':'▾'}</button>
        {#if view==='constellation' && graphFocus?.focus?.kind==='entity' && !graphFocus.groupId}
          <button class="button" data-testid="c1-graph-detail" on:click={() => inspect(graphFocus.focus.id)}>{graphText.detail} ↗</button>
        {/if}
      </div>{/if}
      {#if c1Private && !currentMode && view==='constellation'}
        {#if graphFocus?.focus?.kind==='entity' && !graphFocus.groupId}
          {#key `${routedKristal}:${graphFocus.focus.id}`}
            <InterKristal {locale} disabled={busy||switchingKristal} lookup={(signal)=>api('c1/reference-targets',{context:query.context,id:graphFocus.focus.id},signal)} openTarget={openReferenceTarget}/>
          {/key}
        {/if}
      {/if}
      <div class="workspace" class:c1-wide={c1Private&&!c1FiltersOpen}>
        {#if !c1Private || c1FiltersOpen}<aside class="filters-panel" aria-label="Filtres">
          <div class="panel-heading">
            <h2>{ui(locale,'refine')}</h2>
            <button
              class="text-button"
              on:click={() => {
                const next = clone(query);
                next.selection = { entityType: query.selection.entityType, filters: [], links: [] };
                commit(next);
              }}>{ui(locale,'reset')}</button
            >
          </div>
          <p class="panel-caption">{ui(locale,'filtersDepend')}</p>{#if hiddenEmptyFacets > 0}<p class="hint">{hiddenEmptyFacets} {ui(locale,'hiddenFilters')}</p>{/if}
          {#each visibleFacets as facet}
            {@const r = relation(facet.relation)}{@const f = filterFor(
              facet.relation,
            )}{@const data = facets[facet.relation]}
            <section class="facet">
              <div class="facet-title">
                <h3>{localizedLabel(r.label,locale)}</h3>
                {#if f}<button
                    class="clear-facet"
                    aria-label={ui(locale,'clear') + ' ' + localizedLabel(r.label,locale)}
                    on:click={() => setFilter(r.id, null)}>×</button
                  >{:else}<span>⌄</span>{/if}
              </div>
              {#if boot.capabilities?.relations?.[r.id]?.available === false}<p class="hint">
                  {boot.capabilities.relations[r.id].reason}
                </p>
              {:else if r.valueKind === 'interval'}<p class="hint">
                  {ui(locale,'periodHint')}
                </p>
                <div class="year-inputs">
                  <label
                    >{ui(locale,'fromYear')}<input
                      type="number"
                      aria-label={ui(locale,'fromYearAria')}
                      bind:value={epochFrom}
                      placeholder="300"
                    /></label
                  ><span>—</span><label
                    >{ui(locale,'toYear')}<input
                      type="number"
                      aria-label={ui(locale,'toYearAria')}
                      bind:value={epochTo}
                      placeholder="500"
                    /></label
                  >
                </div>
                <button class="apply-period" on:click={() => applyYears(r.id)}
                  >{ui(locale,'applyPeriod')} →</button
                >
              {:else}<select
                  class="operator"
                  aria-label={ui(locale,'operator') + ' ' + localizedLabel(r.label,locale)}
                  value={f?.op || ''}
                  on:change={(e) => changeOperator(r.id, e.target.value)}
                  ><option value="">{ui(locale,'allValues')}</option
                  >{#if r.operators.includes('in')}<option value="in"
                      >{ui(locale,'matchValue')}</option
                    ><option value="none_of">{ui(locale,'excludeValue')}</option>{/if}<option value="exists"
                    >{ui(locale,'relationExists')}</option
                  ><option value="missing_in_view">{ui(locale,'relationMissing')}</option></select
                >
                <div class="facet-values">
                  {#each data?.values?.slice(0, 100) || [] as option}{@const checked =
                      f?.values?.some((v) => (v.id ?? v.value) === option.value)}<label
                      class:checked
                      ><input
                        type="checkbox"
                        {checked}
                        on:change={() => toggleValue(r.id, option.value)}
                      /><span class:lexical-fallback={c1Private&&isEnglishFallback(labelMap[option.value],locale)}>{labelMap[option.value] || option.value}</span><small
                        >{option.count}</small
                      ></label
                    >{:else}<p class="hint">
                      {busy ? ui(locale,'facetLoading') : ui(locale,'facetEmpty')}
                    </p>{/each}
                </div>
              {/if}
              {#if data?.available}<div class="facet-footer">
                  <span>{data.present} {ui(locale,'present')}</span><span>{data.missing} {ui(locale,'missing')}</span
                  >
                </div>{/if}
            </section>
          {/each}
          <div class="filter-note">
            <span>◎</span>
            <p>
              {ui(locale,'filterNote')}
            </p>
          </div>
        </aside>{/if}
        <section class="results-panel" aria-label="Résultats">
          <div class="journey-toolbar">
            <div class="history-controls">
              <button
                aria-label={ui(locale,'undo')}
                disabled={!history.length || busy}
                on:click={errorGuard(undo)}>←</button
              ><button
                aria-label={ui(locale,'redo')}
                disabled={!future.length || busy}
                on:click={errorGuard(redo)}>→</button
              >
            </div>
            <div class="breadcrumb">
              <span>{ui(locale,'explorer')}</span><span>/</span><strong
                >{typeLabel(query.selection.entityType) || query.selection.entityType}</strong
              >{#if query.selection.links.length}<span class="pivot-tag"
                  >via {query.selection.links.length} relation</span
                >{/if}
            </div>
            <button
              class="text-button"
              on:click={() => {
                showQuery = !showQuery;
                jsonInput = JSON.stringify(query, null, 2);
              }}>{showQuery ? ui(locale,'hideQuery') : ui(locale,'viewQuery')} ↗</button
            >
          </div>
          {#if showQuery}<div class="query-panel">
              <div class="eyebrow">{ui(locale,'yourPath')}</div>
              <QueryTree {locale} selection={query.selection} registry={relations} labels={labelMap} />
              <details>
                <summary>{ui(locale,'queryInspect')}</summary><textarea
                  aria-label="QuerySpec JSON"
                  value={jsonInput || JSON.stringify(query, null, 2)}
                  on:input={(e) => (jsonInput = e.target.value)}
                  spellcheck="false"></textarea><button class="button" on:click={editQuery}
                  >{ui(locale,'queryRun')}</button
                >
              </details>
            </div>{/if}
          {#if activeCount}<div class="active-filters">
              {#if query.selection.ids}<span class="filter-chip"
                  >{query.selection.ids.length} identités sélectionnées</span
                >{/if}{#each query.selection.filters as f}<button
                  class="filter-chip"
                  on:click={() => setFilter(f.relation, null)}
                  >{filterSummary(f)} <span>×</span></button
                >{/each}{#each query.selection.links as link}<span class="filter-chip linked"
                  >↳ {localizedLabel(relation(link.relation)?.label,locale)} satisfait la sélection précédente</span
                >{/each}
            </div>{/if}
          {#if omitted.length}<p class="hidden-filters-note">
              {omitted.length} critère(s) actif(s) proviennent d’une autre perspective.
            </p>{/if}
          <div class="results-heading">
            <div>
              <div class="eyebrow">
                {query.selection.links.length ? ui(locale,'newPerspective') : ui(locale,'mySelection')}
              </div>
              <h2>
                {typeLabel(query.selection.entityType) || query.selection.entityType}<span
                  class="result-count">{result?.total.value ?? '—'}</span
                >
              </h2>
              <p>{busy ? 'Mise à jour de la sélection…' : policy?.description}</p>
            </div>
            <div class="view-switch adaptive-switch" aria-label="Affichage">
              {#if navigationPlan?.views?.length}
                {#each navigationPlan.views as item}
                  <button
                    class:active={navigationRecipe === item.id}
                    class:recommended={navigationPlan.primaryRecipeId === item.id && navigationRecipe !== item.id}
                    aria-pressed={navigationRecipe === item.id}
                    title={item.reason || item.description}
                    on:click={() => applyNavigationRecipe(item, true)}>{item.icon} <span>{localizedRecipeLabel(item,locale)}</span></button
                  >
                {/each}
              {:else}
                <button class:active={view === 'list'} aria-pressed={view === 'list'} on:click={() => (view = 'list')}>▤ <span>{ui(locale,'list')}</span></button>
                <button class:active={view === 'table'} aria-pressed={view === 'table'} on:click={() => (view = 'table')}>▦ <span>{ui(locale,'table')}</span></button>
                <button class:active={view === 'constellation' || view === 'graph'} aria-pressed={view === 'constellation' || view === 'graph'} on:click={openConstellation}>◈ <span>{ui(locale,'constellation')}</span></button>
              {/if}
            </div>
          </div>
          {#if navigationPlan}
            <div class="navigation-signals" aria-label="Affordances structurelles détectées">
              <span class="navigation-mode">✦ {ui(locale,'navigationAdaptive')}</span>
              {#each navigationCapabilities as capability}
                <span class="capability-chip" title={(capability[1].evidence || []).join(' · ')}>{localizedCapabilityLabel(capability[0], locale) || (c1Private&&c1UI(locale).capabilities[capability[0]]) || capabilityLabel(capability[0])}</span>
              {/each}
              {#if currentNavigationView?.reason}<small>{currentNavigationView.reason}</small>{/if}
            </div>
          {/if}
          <div class="results-actions">
            <label class="search-input"
              ><span>⌕</span><input
                aria-label={ui(locale,'search')}
                bind:value={search}
                placeholder={ui(locale,'search') + '…'}
                autocomplete="off"
              /></label
            ><select
              aria-label="Explorer une relation"
              value=""
              on:change={(e) => {
                if (e.target.value) pivot(e.target.value, selectedIds.length ? selectedIds : null);
              }}
              ><option value=""
                >{selectedIds.length ? ui(locale,'explorer') + ' ' + selectedIds.length + ' ' + ui(locale,'selectedEntities') : ui(locale,'exploreAll')} →</option
              >{#each pivots.filter((r) => r.inverseOf) as r}<option value={r.id}
                  >{localizedLabel(r.label,locale)}</option
                >{/each}</select
            >
          </div>
          {#if search.trim()}
            <div class="catalog-search-results" aria-live="polite">
              <div class="catalog-search-head">
                <strong>{ui(locale,'allCorpus')}</strong>
                <span>{catalogMatchTotal} {ui(locale,'searchResult')}</span>
              </div>
              {#if catalogMatches.length}
                <div class="catalog-search-grid">
                  {#each catalogMatches as item}
                    <button on:click={() => { search = ''; navigateFromAstrolabe(item.entity); }}>
                      <small>{entityTypeLabel(item.entity)}</small>
                      <strong class:lexical-fallback={c1Private&&isEnglishFallback(displayEntityLabel(item.entity),locale)}>{displayEntityLabel(item.entity)}</strong>
                      {#if item.entity.description && !c1Private}<span>{item.entity.description}</span>{/if}
                    </button>
                  {/each}
                </div>
              {:else}
                <p>{ui(locale,'noSearchMatch')} « {search} ».</p>
              {/if}
            </div>
          {/if}
          {#if selectedIds.length}<div class="selection-bar">
              {selectedIds.length} {ui(locale,'selectedEntities')}
              <button on:click={() => (selectedIds = [])}>{ui(locale,'deselectAll')}</button>
            </div>{/if}
          <div class="results-body" aria-busy={busy}>
            {#if !result && !busy}<div class="empty-state">
                <span>◎</span>
                <h3>{ui(locale,'evaluationFailed')}</h3>
                <p>{ui(locale,'evaluationHelp')}</p>
              </div>
            {:else if result && rows.length === 0}<div class="empty-state">
                <span>◌</span>
                <h3>{ui(locale,'noViewMatch')}</h3>
                <p>{ui(locale,'noViewHelp')}</p>
              </div>
            {:else if view === 'adaptive' && currentNavigationView}<AdaptiveProjectionView
                {locale}
                {query}
                lensRef={lensId}
                recipe={currentNavigationView}
                selectedEntityId={selected}
                inspect={(id) => inspect(id)}
                fallback={fallbackAdaptive}
                koreographEnabled={boot?.koreographAvailable === true && !fleetView && !technicalView && !switchingKristal}
                koreographRevision={JSON.stringify(boot?.principal || null)}
                {authToken}
                kristal={routedKristal}
              />
            {:else if view === 'constellation' || view === 'graph'}
              {#if c1Private && !constellationPath.length}<p class="c1-graph-sample">{graphText.sample}</p>{/if}
              <ConstellationView
                {locale}
                {rows}
                labels={labelMap}
                entities={entityMap}
                rootLabel={typeLabel(query.selection.entityType) || query.selection.entityType}
                context={query.context}
                lensRef={lensId}
                bind:path={constellationPath}
                privateGraph={c1Private}
                bind:limit={satelliteLimit}
                onPathChange={() => { if(c1Private)closeC1GraphDetail(); }}
                koreographEnabled={boot?.koreographAvailable === true && !fleetView && !technicalView && !switchingKristal}
                koreographSession={JSON.stringify(boot?.principal || null)}
                inspect={(id) => { if(!c1Private)inspect(id); }}
                {authToken}
                kristal={routedKristal}
              />
            {:else if view === 'table'}<div class="table-wrap">
                <table>
                  <thead
                    ><tr
                      ><th>{ui(locale,'entity')}</th><th>{ui(locale,'type')}</th><th>{ui(locale,'filterWitnesses')}</th><th>{ui(locale,'inspector')}</th></tr
                    ></thead
                  ><tbody
                    >{#each rows as row}<tr class:selected={selected === row.entityId}
                        ><td class:lexical-fallback={c1Private&&isEnglishFallback(labelMap[row.entityId],locale)}>{labelMap[row.entityId]}</td><td
                          >{typeLabel(query.selection.entityType)}</td
                        ><td>{row.witnesses.length}</td><td
                          ><button class="text-button" on:click={() => inspect(row.entityId)}
                            >{ui(locale,'sources')} →</button
                          ></td
                        ></tr
                      >{/each}</tbody
                  >
                </table>
              </div>
            {:else}<div class="entity-list">
                {#each rows as row, i}{@const entity = entityMap[row.entityId]}
                  <article class:selected={selected === row.entityId}>
                    <label class="row-checkbox"
                      ><input
                        type="checkbox"
                        aria-label={'Sélectionner ' + (labelMap[row.entityId] || entity?.label)}
                        checked={selectedIds.includes(row.entityId)}
                        on:change={() => pick(row.entityId)}
                      /></label
                    ><button class="entity-main" on:click={errorGuard(() => c1Private ? focusC1Graph(row.entityId) : inspect(row.entityId))}
                      ><span class={'entity-avatar avatar-' + (i % 4)}
                        >{entity?.label
                          ?.split(' ')
                          .map((x) => x[0])
                          .slice(0, 2)
                          .join('')}</span
                      ><span class="entity-copy"
                        ><strong class:lexical-fallback={c1Private&&isEnglishFallback(labelMap[row.entityId] || entity?.label,locale)}>{labelMap[row.entityId] || entity?.label || row.entityId}</strong><small
                          >{(c1Private ? typeLabel(entity?.type) : entity?.description) || typeLabel(entity?.type)}</small
                        ></span
                      ></button
                    >
                    <div class="entity-meta">
                      <span
                        >{row.witnesses.length
                          ? row.witnesses.length + ' témoin' + (row.witnesses.length > 1 ? 's' : '')
                          : ui(locale,'inCatalog')}</span
                      ><button
                        aria-label={'Inspecter ' + (labelMap[row.entityId] || entity?.label)}
                        on:click={() => inspect(row.entityId)}>↗</button
                      >
                    </div>
                  </article>{/each}
              </div>{/if}
          </div>
          <footer class="results-footer">
            <span
              >{rows.length} {ui(locale,'shown')} {ui(locale,'outOf')} {result?.total.value ?? '—'} · {ui(locale,'stableOrder')}</span
            >
            <div>
              <button
                class="text-button"
                disabled={busy}
                on:click={() => {
                  selectedIds = [];
                  run();
                }}>{ui(locale,'firstPage')}</button
              ><button
                class="button"
                disabled={!result?.nextCursor || busy}
                on:click={() => {
                  selectedIds = [];
                  run(result.nextCursor);
                }}>{ui(locale,'nextPage')} →</button
              >
            </div>
          </footer>
        </section>
        {#if selected}<aside class="inspector" aria-label="Inspecteur d’entité">
            <div class="panel-heading">
              <span class="eyebrow">{ui(locale,'closerLook')}</span><button
                class="close"
                aria-label="Fermer l’inspecteur"
                on:click={resetDetail}>×</button
              >
            </div>
            <div class="inspector-hero">
              <div class="entity-avatar large">{(labelMap[selected] || '?').slice(0, 1)}</div>
              <h2 class:lexical-fallback={c1Private&&isEnglishFallback(labelMap[selected],locale)}>{labelMap[selected]}</h2>
              {#if currentMode}<p>{entityMap[selected]?.c1Presentation?.definition||''}</p><details><summary>{currentCopy.proof}</summary><pre>{JSON.stringify(entityMap[selected]?.c1Presentation,null,2)}</pre></details>{:else if c1Private}<details><summary>IDs · KQ / Q</summary><p>{entityMap[selected]?.description}</p></details>{:else}<p>{entityMap[selected]?.description}</p>{/if}
            </div>
            {#if c1Private && !currentMode && detail && !detailBusy && query?.context && /^KQ[1-9][0-9]*$/.test(selected||'')}
              {#key JSON.stringify([kristal,locale,selected,query.context])}<KnowledgeCard {locale} lookup={(signal)=>api('c1/knowledge',{id:selected,context:query.context},signal)}/>{/key}
            {/if}
            {#if detailBusy}<p>Lecture des assertions…</p>{:else if detail}<div
                class="inspector-pivots"
              >
                {#each relations.filter((r) => r.domain.includes(detail.entity.type) && r.inverseOf) as r}<button
                    class="button"
                    on:click={() => pivot(r.id, [selected])}>{localizedLabel(r.label,locale)} →</button
                  >{/each}
              </div>
              {#if result?.rows.find((r) => r.entityId === selected)?.witnesses.length}<details
                  class="match-proof"
                >
                  <summary>Pourquoi cette correspondance ?</summary
                  >{#each result.rows.find((r) => r.entityId === selected).witnesses as w}<p>
                      <code>{w.criterionPath}</code>
                    </p>
                    {#if w.kind === 'absence_in_view'}<p>
                        Aucune valeur correspondante dans cette vue complètement évaluée.
                      </p>{:else}<p>
                        {w.assertionRefs.length > 1
                          ? `${w.assertionRefs.length} assertions documentées soutiennent cette correspondance.`
                          : 'Une assertion documentée soutient cette correspondance.'}
                      </p>{/if}{/each}
                </details>{/if}
              <h3>{ui(locale,'visibleAssertions')} <span>{detail.assertions.length}</span></h3>
              <p class="hint">{ui(locale,'statusScope')}</p>
              {#each detail.assertions as a}<div class="assertion-card">
                  <div class="assertion-heading">
                    <span class:lexical-fallback={c1Private&&isEnglishFallback(localizedLabel(relation(a.payload.relation)?.label,locale),locale)}>{localizedLabel(relation(a.payload.relation)?.label,locale)}</span><span
                      class:disputed={a.payload.status === 'disputed'}
                      class="status-pill">{assertionStatusLabel(a.payload.status,locale,statusLabels[a.payload.status] || readableStatus(a.payload.status))}</span
                    >
                  </div>
                  <strong
                    >{a.payload.subject === selected
                      ? humanValue(a.payload)
                      : labelMap[a.payload.subject]}</strong
                  ><small
                    >{ui(locale,'certainty')} : {readableStatus(a.payload.certainty)} · {ui(locale,'validation')} : {readableStatus(a.payload.validationStatus)}</small
                  >{#if a.payload.conflictsWith?.length}<p class="conflict-note">
                      Une divergence est présente dans cette vue.
                    </p>{/if}
                  <details>
                    <summary>{ui(locale,'provenanceDetails')}</summary>
                    {#if a.payload.originalPredicate}<p>{ui(locale,'sourceProperty')} : <code>{a.payload.originalPredicate}</code></p>{/if}
                    {#if a.payload.sourceEdgeId}<p>{ui(locale,'sourceRelation')} : <code>{a.payload.sourceEdgeId}</code></p>{/if}
                    <p>{ui(locale,'authority')} : {readableStatus(a.payload.authority)}</p>
                    {#if a.payload.scope}<dl class="detail-list scope-list">
                        {#each Object.entries(a.payload.scope) as [key, value]}<div><dt>{scopeLabels[key] || key.replaceAll('_', ' ')}</dt><dd>{readableStatus(value)}</dd></div>{/each}
                      </dl>{/if}
                    {#if a.payload.c1NativeAssertion}<details><summary>V11 · KA / KP / KS</summary><pre>{JSON.stringify(a.payload.c1NativeAssertion,null,2)}</pre></details>{/if}
                    <p>{ui(locale,'validatedAs')} : {readableStatus(a.payload.validatedAs)}</p>
                    {#if a.payload.recognitionStatus}<p>
                        {ui(locale,'recognition')} : {readableStatus(a.payload.recognitionStatus)}
                      </p>{/if}
                    {#if a.payload.artifactStatus}<p>
                        {ui(locale,'corpusStatus')} : {readableStatus(a.payload.artifactStatus)}
                      </p>{/if}
                    {#each a.payload.readerLabels || [] as label}<p>{label}</p>{/each}
                    {#if a.payload.qualifiers?.length}<dl class="detail-list qualifier-list">
                        {#each a.payload.qualifiers as qualifier}<div><dt>{qualifierLabel(qualifier)}</dt><dd>{qualifierValue(qualifier)}</dd></div>{/each}
                      </dl>{/if}
                    {#if a.payload.lineage}<p>{ui(locale,'technicalLineage')} : {JSON.stringify(a.payload.lineage)}</p>{/if}
                    {#each a.payload.sourceRefs as sid}<p class="source-ref">
                        ↗ {sourceTitle(sid)}
                      </p>{/each}{#if a.payload.ruleRef && !isOpaqueRef(a.payload.ruleRef)}<p>
                        {ui(locale,'derivation')} : {a.payload.ruleRef}
                      </p>{/if}
                  </details>
                </div>{:else}<p>{ui(locale,'noVisibleAssertion')}</p>{/each}{/if}
          </aside>{/if}
      </div>
      {/if}
      {/if}
      {#if currentMode&&boot.currentSources}
        {#if boot.c1?.omitted}<p>{boot.c1.omitted} · {currentCopy.omitted}</p>{/if}
        <details><summary>{currentCopy.technical}</summary>{#key routedKristal}<CurrentNativeView data={boot.currentSources} {locale} load={loadCurrentArtifact}/>{/key}</details>
      {/if}
      <footer class="page-footer">
        <span class="footer-brand"><img src="/brand-logo.svg" alt="" aria-hidden="true" />{ui(locale,'footerBrand')}</span><span>{ui(locale,'footerDetails')}</span>
      </footer>
      </div>{/if}
    </main>
  {/if}
</div>

<style> .lexical-fallback { font-style: italic; } </style>
