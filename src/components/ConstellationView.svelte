<script>
  import { uiFinish as ui } from '../lib/i18n-finish.mjs';
  import { onDestroy, tick } from 'svelte';
  import KoreographStudio from './KoreographStudio.svelte';
  import { layoutConstellation, splitLabel } from '../lib/constellation/layout.js';
  import { isEnglishFallback } from '../lib/c1-ui.mjs';
  import { previewWithoutCenter, splitObservedLabel } from '../lib/constellation/c1-display.mjs';
  import { portraitFor, orbitPreview } from '../lib/constellation/profile.mjs';
  export let locale = 'fr';
  export let privateGraph = false;
  export let meshPaged = false;
  let meshOffset=0, previousMeshFocus='';
  let neighborOffset=0, neighborRelation='', neighborDirection='all', previousNeighborFocus='';
  function sameNeighborScope(a,b){
    if(!a||!b)return false;
    try{
      const x=JSON.parse(a),y=JSON.parse(b);
      for(const k of ['neighborOffset','neighborRelation','neighborDirection']){delete x[k];delete y[k];}
      return JSON.stringify(x)===JSON.stringify(y);
    }catch{return false;}
  }
  const navWords={fr:['Relation','Toutes les relations','Direction','Toutes','Entrantes','Sortantes','Voisins'],en:['Relationship','All relationships','Direction','All','Incoming','Outgoing','Neighbors'],es:['Relación','Todas las relaciones','Dirección','Todas','Entrantes','Salientes','Vecinos'],it:['Relazione','Tutte le relazioni','Direzione','Tutte','Entranti','Uscenti','Vicini'],fi:['Suhde','Kaikki suhteet','Suunta','Kaikki','Saapuvat','Lähtevät','Naapurit'],de:['Beziehung','Alle Beziehungen','Richtung','Alle','Eingehend','Ausgehend','Nachbarn']};
  $: navText=navWords[locale]||navWords.en;
  $: directPage=privateGraph&&neighborMode&&!meshPaged&&current?.focus?.kind==='entity'&&!current.groupId;
  $: neighborFocus=JSON.stringify([directPage,context,kristal,current?.focus,current?.groupId,limit]);
  $: if(neighborFocus!==previousNeighborFocus){previousNeighborFocus=neighborFocus;neighborOffset=0;neighborRelation='';neighborDirection='all';}

  const meshWords={fr:['Assertions du voisinage','Précédente','Suivante','Aucun voisin direct dans cette page.'],en:['Neighborhood assertions','Previous','Next','No direct neighbor on this page.'],es:['Afirmaciones del entorno','Anterior','Siguiente','Sin vecinos directos en esta página.'],it:['Asserzioni del vicinato','Precedente','Successiva','Nessun vicino diretto in questa pagina.'],fi:['Naapuruston väitteet','Edellinen','Seuraava','Ei suoria naapureita tällä sivulla.'],de:['Aussagen der Nachbarschaft','Zurück','Weiter','Keine direkten Nachbarn auf dieser Seite.']};
  $: meshText=meshWords[locale]||meshWords.en;
  let directNeighbors = true;
  const graphLabels={fr:['Concepts liés','Groupes et sources','Aucun voisin direct. Consulte les groupes et sources.'],en:['Related concepts','Groups and sources','No direct neighbor. See groups and sources.'],es:['Conceptos relacionados','Grupos y fuentes','Sin vecinos directos. Consulta grupos y fuentes.'],it:['Concetti collegati','Gruppi e fonti','Nessun vicino diretto. Consulta gruppi e fonti.'],fi:['Liittyvät käsitteet','Ryhmät ja lähteet','Ei suoria naapureita. Katso ryhmät ja lähteet.'],de:['Verwandte Begriffe','Gruppen und Quellen','Keine direkten Nachbarn. Siehe Gruppen und Quellen.']};
  $: graphLabelsHere=graphLabels[locale]||graphLabels.en;
  const graphWording={fr:['Constellation autour de','Revenir à','satellite','satellites','sur'],en:['Constellation around','Return to','satellite','satellites','of'],es:['Constelación alrededor de','Volver a','satélite','satélites','de'],it:['Costellazione attorno a','Torna a','satellite','satelliti','su'],fi:['Konstellaatio kohteen ympärillä:','Palaa kohteeseen','satelliitti','satelliittia','/'],de:['Konstellation um','Zurück zu','Satellit','Satelliten','von']};
  $: graphWords=graphWording[locale]||graphWording.en;
  $: neighborMode=privateGraph && (meshPaged||directNeighbors);
  function relationshipHint(node){return (node.relationships||[]).map(r=>(r.direction==='incoming'?'← ':'→ ')+r.label).join(' · ');}
  export let rows = [];
  export let labels = {};
  export let entities = {};
  export let rootLabel = 'Sélection';
  export let context;
  export let lensRef;
  export let path = [];
  export let limit = 8;
  export let inspect = () => {};
  export let onPathChange = () => {};
  export let authToken = '';
  export let kristal = '';
  export let koreographEnabled = false;
  export let koreographSession = '';

  const privateKindLabels={fr:{entity:'Entité',source:'Référence source'},en:{entity:'Entity',source:'Source reference'},es:{entity:'Entidad',source:'Referencia de fuente'},it:{entity:'Entità',source:'Riferimento fonte'},fi:{entity:'Entiteetti',source:'Lähdeviite'},de:{entity:'Entität',source:'Quellenverweis'}};
  const VIEW_WIDTH = 1000;
  const VIEW_HEIGHT = 620;
  const BASE_CENTER_X = 500;
  const HISTORY_CENTER_X = 565;
  const CENTER_Y = 300;
  const HISTORY_X = 82;

  let koreographOpen = false;
  let data = null,
    busy = false,
    error = '',
    controller,
    requestedKey = '',
    resolvedKey = '',
    resolvedCenterKey = 'root',
    resolvedPathDepth = 0,
    hoveredKey = '',
    hoveredNode = null,
    preview = null,
    previewBusy = false,
    previewTimer,
    previewController,
    openPortrait = null,
    portraitCloseButton,
    portraitInvoker,
    portraitImageFailed = false;
  const previewCache = new Map();

  $: current = path.at(-1) || null;
  $: accessKey = JSON.stringify({ context, lensRef, kristal, authToken });
  let previousAccessKey = '';
  $: if (accessKey !== previousAccessKey) {
    previousAccessKey = accessKey;
    previewCache.clear();
    clearPreview();
  }
  $: meshFocus=JSON.stringify([meshPaged,context,kristal,current?.focus,current?.groupId]);
  $: if(meshFocus!==previousMeshFocus){previousMeshFocus=meshFocus;meshOffset=0;}
  $: requestKey = current
    ? JSON.stringify({ context, lensRef, focus: current.focus, groupId: current.groupId, limit:meshPaged?24:limit, kristal, authToken, c1Neighbors: neighborMode, ...(meshPaged?{meshOffset}:directPage?{neighborOffset,neighborRelation:neighborRelation||null,neighborDirection}:{}) })
    : '';
  $: if (requestKey && requestKey !== requestedKey) load(requestKey, path.length);
  $: koreographTarget = current && requestKey && resolvedKey === requestKey && !busy && !error ? {focus:current.focus,groupId:current.groupId} : null;

  $: rootSatellites = rows.slice(0, limit).map((r) => ({
    id: r.entityId,
    kind: 'entity',
    label: labels[r.entityId] || r.entityId,
    count: null,
    target: { focus: { kind: 'entity', id: r.entityId }, groupId: null },
    salience: null,
    evidence: null,
  }));
  $: rootModel = {
    center: { label: rootLabel, kind: 'group', description: 'Sélection courante' },
    satellites: rootSatellites,
    totalCandidates: rows.length,
    truncated: rows.length > rootSatellites.length,
  };
  $: if (!current) {
    if(requestedKey){
      controller?.abort();
      requestedKey=''; resolvedKey=''; resolvedPathDepth=0; resolvedCenterKey='root';
      busy=false; error=''; clearPreview();
    }
    data = rootModel;
  }

  $: model = data || rootModel;
  $: previousEntry = resolvedPathDepth > 1 ? path[resolvedPathDepth - 2] : null;
  $: centerX = previousEntry ? HISTORY_CENTER_X : BASE_CENTER_X;
  $: centerPortrait = current?.focus?.kind === 'entity' && !current.groupId ? portraitFor(entities[current.focus.id], labels[current.focus.id]) : null;
  $: previewItems = privateGraph ? previewWithoutCenter(preview?.satellites, current) : (preview?.satellites || []);
  $: previewPositioned = hoveredNode && preview ? orbitPreview(previewItems, hoveredNode, VIEW_WIDTH, VIEW_HEIGHT, 6, positioned.map((n) => ({ x:n.x, y:n.y, r:radius(n) }))) : [];
  $: positioned = layoutConstellation(
    model?.satellites || [],
    VIEW_WIDTH,
    VIEW_HEIGHT,
    centerX,
    CENTER_Y,
  );

  async function load(key, depth) {
    clearPreview();
    openPortrait = null;
    controller?.abort();
    requestedKey = key;
    controller = new AbortController();
    busy = true;
    error = '';
    try {
      const { kristal: _kristal, authToken: _authToken, ...payload } = JSON.parse(key);
      const response = await fetch('/api/constellation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}), ...(kristal ? { 'X-Konstellation-Kristal': kristal } : {}) },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      const value = await response.json();
      if (!response.ok) throw Error(value.error?.message || 'Constellation indisponible.');
      if (requestedKey === key) {
        data = value;
        resolvedKey = key;
        resolvedPathDepth = depth;
        resolvedCenterKey = JSON.stringify({ focus: payload.focus, groupId: payload.groupId });
      }
    } catch (e) {
      if (e.name !== 'AbortError' && requestedKey === key) error = e.message;
    } finally {
      if (requestedKey === key) busy = false;
    }
  }

  function portrait(node) {
    const focus = node?.target?.focus;
    return focus?.kind === 'entity' && !node.target.groupId
      ? portraitFor(entities[focus.id], labels[focus.id] || node.label)
      : null;
  }
  function clearPreview() {
    clearTimeout(previewTimer);
    previewController?.abort();
    previewController = null;
    hoveredKey = '';
    hoveredNode = null;
    preview = null;
    previewBusy = false;
  }
  function hidePreview(node) {
    if (hoveredKey === nodeKey(node)) clearPreview();
  }
  function showPreview(node) {
    if (!node?.target?.focus || (meshPaged&&busy)) return;
    const key = nodeKey(node);
    if (hoveredKey === key) return;
    clearPreview();
    hoveredKey = key;
    hoveredNode = node;
    const params = { context, lensRef, focus: node.target.focus, groupId: node.target.groupId, limit: 6, kristal, c1Neighbors: neighborMode, ...(meshPaged?{meshOffset:0}:{}) };
    const requestAuthToken = authToken;
    const cacheKey = JSON.stringify({ params, accessKey });
    if (previewCache.has(cacheKey)) {
      preview = previewCache.get(cacheKey);
      return;
    }
    previewBusy = true;
    previewTimer = setTimeout(async () => {
      previewController = new AbortController();
      try {
        const { kristal: _kristal, ...payload } = params;
        const response = await fetch('/api/constellation', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(requestAuthToken ? { Authorization: `Bearer ${requestAuthToken}` } : {}), ...(kristal ? { 'X-Konstellation-Kristal': kristal } : {}) },
          body: JSON.stringify(payload),
          signal: previewController.signal,
        });
        if (!response.ok) throw Error('Aperçu indisponible');
        const value = await response.json();
        if (hoveredKey !== key || requestAuthToken !== authToken) return;
        if (previewCache.size >= 40) previewCache.delete(previewCache.keys().next().value);
        previewCache.set(cacheKey, value);
        preview = value;
      } catch (e) {
        if (e.name !== 'AbortError' && hoveredKey === key) preview = { satellites: [] };
      } finally {
        if (hoveredKey === key) previewBusy = false;
      }
    }, 140);
  }
  async function showPortrait(profile, event) {
    clearPreview();
    portraitInvoker = event?.currentTarget || null;
    portraitImageFailed = false;
    openPortrait = profile;
    await tick();
    portraitCloseButton?.focus();
  }
  function closePortrait() {
    openPortrait = null;
    if (portraitInvoker?.isConnected) portraitInvoker.focus();
    portraitInvoker = null;
  }
  function navigate(node) {
    if(meshPaged&&busy)return;
    clearPreview();
    openPortrait = null;
    const entry = { focus: node.target.focus, groupId: node.target.groupId, label: node.label };
    path = [...path, entry];
    onPathChange(path);
    if (entry.focus.kind === 'entity' && !entry.groupId) inspect(entry.focus.id);
  }

  function go(index) {
    clearPreview();
    openPortrait = null;
    const nextPath = index < 0 ? [] : path.slice(0, index + 1);
    const nextDepth = nextPath.length;
    path = nextPath;
    onPathChange(path);

    if (!nextDepth) {
      controller?.abort();
      requestedKey = '';
      resolvedKey = '';
      resolvedPathDepth = 0;
      resolvedCenterKey = 'root';
      busy = false;
      error = '';
      data = rootModel;
      return;
    }

    const entry = path.at(-1);
    if (entry?.focus.kind === 'entity' && !entry.groupId) inspect(entry.focus.id);
  }

  function radius(node) {
    if (node.kind === 'group') return 41;
    if (node.kind === 'source') return 34;
    return 31;
  }
  function nodeClass(node) {
    return `constellation-node kind-${node.kind}`;
  }
  function nodeKey(node) {
    return JSON.stringify({ id: node.id, kind: node.kind, target: node.target });
  }
  function onLimit(event) {
    clearPreview();
    limit = Number(event.currentTarget.value);
  }

  onDestroy(() => { controller?.abort(); clearPreview(); });
</script>

<svelte:window on:keydown={(e) => { if (e.key === 'Escape') { clearPreview(); if(openPortrait) { e.preventDefault(); closePortrait(); } } }} />
<div class="constellation-view" aria-busy={busy}>
  <div class="constellation-toolbar">
    <nav class="constellation-breadcrumb" aria-label="Chemin de constellation">
      <button on:click={() => go(-1)}>{ui(locale,'constellationSelection')}</button>
      {#each path as item, i}<span>›</span><button class:lexical-fallback={privateGraph&&isEnglishFallback(item.label,locale)} class:current={i === path.length - 1} on:click={() => go(i)}>{item.label}</button>{/each}
    </nav>
    {#if !meshPaged}<label class="satellite-limit">
      <span>{ui(locale,'constellationSatellites')} <strong>{limit}</strong></span>
      <input aria-label={ui(locale,'constellationSatellitesAria')} type="range" min="3" max="25" step="1" value={limit} on:input={onLimit} />
    </label>{/if}
    {#if privateGraph && !meshPaged && current?.focus?.kind==='entity' && !current.groupId}
      <button type="button" class="button" aria-pressed={directNeighbors} on:click={()=>{clearPreview();directNeighbors=true;}}>{graphLabelsHere[0]}</button>
      <button type="button" class="button" aria-pressed={!directNeighbors} on:click={()=>{clearPreview();directNeighbors=false;}}>{graphLabelsHere[1]}</button>
    {/if}
    {#if koreographEnabled}<button type="button" aria-expanded={koreographOpen} on:click={() => koreographOpen = !koreographOpen}>Koreograph</button>{/if}
  </div>
  {#if koreographEnabled && koreographOpen}<KoreographStudio {context} {lensRef} {kristal} {authToken} sessionKey={koreographSession} target={koreographTarget}/>{/if}

  {#if error}<div class="constellation-message error">{error}</div>
  {:else if model}
    <svg class:loading={busy} class="constellation-canvas" viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`} role="group" aria-label={graphWords[0] + ' ' + model.center.label}>
      {#if previousEntry}
        <path
          class="constellation-history-edge"
          d={`M ${HISTORY_X + 27} ${CENTER_Y} C 215 ${CENTER_Y}, ${centerX - 150} ${CENTER_Y}, ${centerX - 72} ${CENTER_Y}`}
          pathLength="1"
        />
      {/if}

      {#each positioned as node (nodeKey(node))}
        <line
          class="constellation-edge"
          x1={centerX}
          y1={CENTER_Y}
          x2={node.x}
          y2={node.y}
          pathLength="1"
        />
      {/each}

      {#if previousEntry}
        <g
          class="constellation-history-node"
          role="button"
          tabindex="0"
          aria-label={graphWords[1] + ' ' + previousEntry.label}
          transform={`translate(${HISTORY_X} ${CENTER_Y})`}
          on:click={() => go(resolvedPathDepth - 2)}
          on:keydown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              go(resolvedPathDepth - 2);
            }
          }}
        >
          <circle r="24" />
          <text class="history-mark" y="5" text-anchor="middle">‹</text>
          <text class="history-kicker" y="-35" text-anchor="middle">{ui(locale,'constellationPrevious')}</text>
          {#each (privateGraph ? splitObservedLabel(previousEntry.label, 15) : splitLabel(previousEntry.label, 15)) as line, i}<text font-style={privateGraph&&isEnglishFallback(previousEntry.label,locale)?'italic':undefined} class="history-label" y={44 + i * 16} text-anchor="middle">{line}</text>{/each}
          <title>{ui(locale,'undo')} {previousEntry.label}</title>
        </g>
      {/if}

      <g class="constellation-center-frame" transform={`translate(${centerX} ${CENTER_Y})`}>
        {#key resolvedCenterKey}
          <g class="constellation-center constellation-center-motion">
            <circle r="76" />
            <title>{model.center.label}</title>
            {#each (privateGraph ? splitObservedLabel(model.center.label, 18) : splitLabel(model.center.label, 18)) as line, i}<text font-style={privateGraph&&isEnglishFallback(model.center.label,locale)?'italic':undefined} y={-5 + i * 20} text-anchor="middle">{line}</text>{/each}
            {#if model.center.kind !== 'group'}<text class="node-kind" y="42" text-anchor="middle">{privateKindLabels[locale]?.[model.center.kind] || model.center.kind}</text>{/if}
          </g>
        {/key}
      </g>

      {#each positioned as node (nodeKey(node))}
        <g
          class={nodeClass(node)}
          role="button"
          tabindex="0"
          transform={`translate(${node.x} ${node.y})`}
          aria-label={node.label+(relationshipHint(node)?' · '+relationshipHint(node):'')}
          on:mouseenter={() => showPreview(node)}
          on:mouseleave={() => hidePreview(node)}
          on:focus={() => showPreview(node)}
          on:blur={() => hidePreview(node)}
          on:click={() => navigate(node)}
          on:keydown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              navigate(node);
            }
          }}
        >
          <g class="constellation-node-motion">
            <circle r={radius(node)} />
            {#if node.count !== null}<text class="node-count" y="4" text-anchor="middle">{node.count}</text>{:else}<text class="node-mark" y="5" text-anchor="middle">{node.kind === 'source' ? '◫' : node.kind === 'group' ? '✦' : '•'}</text>{/if}
            {#each (privateGraph ? splitObservedLabel(node.label) : splitLabel(node.label)) as line, i}<text font-style={privateGraph&&isEnglishFallback(node.label,locale)?'italic':undefined} class="node-label" y={radius(node) + 22 + i * 19} text-anchor="middle">{line}</text>{/each}
            <title>{node.label}{relationshipHint(node)?' · '+relationshipHint(node):''}{node.salience ? ` · score ${node.salience.score} · ${node.evidence.assertionCount} assertion(s)` : ''}</title>
          </g>
        </g>
      {/each}
      {#if centerPortrait}
        <g class="constellation-portrait-indicator" role="button" tabindex="0"
          aria-label={'Ouvrir la fiche de ' + centerPortrait.title}
          transform={`translate(${centerX + 57} ${CENTER_Y - 55})`}
          on:click={(e) => showPortrait(centerPortrait, e)}
          on:keydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); showPortrait(centerPortrait, e); } }}>
          <circle r="13" /><text text-anchor="middle" y="4">i</text>
        </g>
      {/if}
      {#each positioned as node (nodeKey(node))}
        {#if portrait(node)}
          <g class="constellation-portrait-indicator" role="button" tabindex="0"
            aria-label={'Ouvrir la fiche de ' + node.label}
            transform={`translate(${node.x + radius(node) * 0.8} ${node.y - radius(node) * 0.8})`}
            on:click={(e) => showPortrait(portrait(node), e)}
            on:keydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); showPortrait(portrait(node), e); } }}>
            <circle r="12" /><text text-anchor="middle" y="4">i</text>
          </g>
        {/if}
      {/each}
      {#if hoveredNode && (previewBusy || previewPositioned.length)}
        <g class="constellation-preview-overlay" aria-hidden="true">
          <circle class="constellation-preview-origin" cx={hoveredNode.x} cy={hoveredNode.y} r="47" />
          {#each previewPositioned as child, i (i)}
            <line x1={hoveredNode.x} y1={hoveredNode.y} x2={child.x} y2={child.y} />
            <g transform={`translate(${child.x} ${child.y})`}>
              <circle r="20" />
              <text class="preview-symbol" text-anchor="middle" y="4">{child.kind === 'group' ? '✦' : '•'}</text>
              {#each (privateGraph ? splitObservedLabel(child.label, 13) : splitLabel(child.label, 13)) as line, k}<text font-style={privateGraph&&isEnglishFallback(child.label,locale)?'italic':undefined} class="preview-label" text-anchor="middle" y={30 + k * 13}>{line}</text>{/each}
            </g>
          {/each}
          {#if previewBusy}<text class="preview-loading" x={hoveredNode.x} y={hoveredNode.y + 54} text-anchor="middle">{ui(locale,'constellationPreview')}</text>{/if}
        </g>
      {/if}
    </svg>
    {#if openPortrait}
      <div class="constellation-portrait-card" role="dialog" aria-modal="false" aria-label={'Fiche de ' + openPortrait.title}>
        <button class="portrait-close" bind:this={portraitCloseButton} aria-label="Fermer la fiche" on:click={closePortrait}>×</button>
        <div class="portrait-eyebrow">{ui(locale,'constellationPortrait')} · {openPortrait.typeLabel}</div>
        <div class="portrait-visual">
          {#if openPortrait.image && !portraitImageFailed}<img src={openPortrait.image} loading="lazy" decoding="async" alt={'Illustration de ' + openPortrait.title} on:error={() => (portraitImageFailed = true)} />
          {:else}<span aria-hidden="true">{openPortrait.symbol}</span>{/if}
        </div>
        <h3>{openPortrait.title}</h3>
        {#if openPortrait.description}<p>{openPortrait.description}</p>{/if}
        {#each openPortrait.fields as field}<div class="portrait-field"><strong>{field.name}</strong><span>{field.value}</span></div>{/each}
        <p class="portrait-footnote">{ui(locale,'constellationFootnote')}</p>
      </div>
    {/if}
    {#if privateGraph && neighborMode && current?.focus?.kind==='entity' && !current.groupId && !busy && !model.satellites.length}<p class="hint">{meshPaged ? meshText[3] : graphLabelsHere[2]}</p>{/if}
    {#if directPage && model.neighborPage && sameNeighborScope(resolvedKey,requestKey) && !error}
      <div class="constellation-footer">
        <label>{navText[0]} <select aria-label={navText[0]} value={neighborRelation} on:change={(e)=>{neighborRelation=e.currentTarget.value;neighborOffset=0;clearPreview();}}><option value="">{navText[1]}</option>{#each model.neighborPage.relations as r}<option class:lexical-fallback={privateGraph&&isEnglishFallback(r.label,locale)} value={r.id}>{r.label}</option>{/each}</select></label>
        <label>{navText[2]} <select aria-label={navText[2]} value={neighborDirection} on:change={(e)=>{neighborDirection=e.currentTarget.value;neighborOffset=0;clearPreview();}}><option value="all">{navText[3]}</option><option value="incoming">{navText[4]}</option><option value="outgoing">{navText[5]}</option></select></label>
        <span>{navText[6]} : {model.neighborPage.total?model.neighborPage.offset+1:0}–{Math.min(model.neighborPage.offset+model.neighborPage.limit,model.neighborPage.total)} / {model.neighborPage.total}</span>
        <div><button class="button" disabled={busy||!model.neighborPage.offset} on:click={()=>{clearPreview();neighborOffset=Math.max(0,model.neighborPage.offset-model.neighborPage.limit);}}>← {meshText[1]}</button><button class="button" disabled={busy||model.neighborPage.offset+model.neighborPage.limit>=model.neighborPage.total} on:click={()=>{clearPreview();neighborOffset=model.neighborPage.offset+model.neighborPage.limit;}}>{meshText[2]} →</button></div>
      </div>
    {/if}
    {#if meshPaged && model.meshPage && resolvedKey===requestKey && !busy}
      <div class="constellation-footer"><span>{meshText[0]} : {model.meshPage.total ? model.meshPage.offset+1 : 0}–{Math.min(model.meshPage.offset+model.meshPage.limit,model.meshPage.total)} / {model.meshPage.total}</span><div><button class="button" disabled={!model.meshPage.offset} on:click={()=>{clearPreview();meshOffset=Math.max(0,model.meshPage.offset-model.meshPage.limit);}}>← {meshText[1]}</button><button class="button" disabled={model.meshPage.offset+model.meshPage.limit>=model.meshPage.total} on:click={()=>{clearPreview();meshOffset=model.meshPage.offset+model.meshPage.limit;}}>{meshText[2]} →</button></div></div>
    {/if}
    <div class="constellation-footer">
      <span>{model.satellites.length} {graphWords[model.satellites.length===1?2:3]}{model.truncated ? ` ${graphWords[4]} ${model.totalCandidates}` : ''}</span>
      <span>{busy ? ui(locale,'constellationTransition') : ui(locale,'constellationReady')}</span>
    </div>
    {#if !current}<p class="hint constellation-hint">{ui(locale,'constellationHint')}</p>{/if}
  {/if}
</div>

<style> .lexical-fallback { font-style: italic; } </style>
