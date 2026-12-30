<template>
  <main class="replay-page" aria-label="Local game replay">
    <header class="replay-toolbar">
      <div class="replay-title"><strong>Replay</strong><span v-if="capture">{{ capture.label }}</span></div>
      <span v-if="capture" class="replay-capture-size">Replay artifacts · {{ formatBytes(capture.artifactBytes) }}<span v-if="capture.sourceBytes"> · Raw{{ capture.rawRetained ? ' retained' : '' }} · {{ formatBytes(capture.sourceBytes) }} · On disk · {{ formatBytes(capture.artifactBytes + capture.sourceBytes) }}</span></span>
      <label><span>Capture</span><select v-model="selectedCapture" @change="loadCapture"><option v-for="entry in captures" :key="entry.id" :value="entry.id">{{ entry.label }}</option></select></label>
      <span v-if="map" class="replay-map-source">Map · {{ map.name }}{{ activeMapAssignment?.source === 'world fingerprint' ? ' (inferred from captured map assets)' : ' (from capture)' }}</span>
      <q-select v-model="selectedReplayPlayer" :options="filteredPlayerOptions" option-label="label" option-value="value" emit-value map-options
        use-input outlined dark dense clearable input-debounce="0" class="replay-player-picker" label="Find player"
        aria-label="Find player to follow" @filter="filterReplayPlayers" />
      <span v-if="selectedReplayPlayer && !playerPositionKnown && !playerTimelineLoading" class="replay-follow-gap">No position recorded at this time</span>
      <label><span>Floor</span><select v-model.number="floor"><option v-for="number in map?.layers || 0" :key="number" :value="number">Floor {{ number }}</option></select></label>
      <span v-if="error" class="replay-error" role="alert">{{ error }}</span>
    </header>

    <section ref="viewport" class="replay-viewport" :class="{ targeting: targeting || contentsTargeting || terrainTargeting }" aria-label="Replay map" @pointerdown="startPan" @pointermove="movePan" @pointerup="endPan" @pointercancel="endPan" @wheel="zoomMap">
      <iframe v-if="activeMapId" :key="activeMapId" ref="baseMapFrame" class="replay-base-map" :src="mapBackgroundUrl" title="Map terrain" tabindex="-1" aria-hidden="true" @load="sendMapView(true)"></iframe>
      <canvas ref="canvas" aria-label="Recorded unit positions and events"></canvas>
      <div v-if="!map && !error" class="replay-loading">Loading map…</div>
      <div class="replay-map-caption" v-if="map">{{ map.name }} · Floor {{ floor }} · {{ map.width }} × {{ map.height }} tiles</div>
      <div class="replay-legend" aria-label="Unit marker legend"><span><i class="player-dot"></i>You</span><span><i class="friendly-dot"></i>Friendly</span><span><i class="enemy-dot"></i>Enemy</span></div>
      <div class="replay-map-tools replay-mode-tools">
        <button type="button" class="replay-map-tool" :class="{ active: panMode }" :aria-pressed="panMode" aria-label="Pan map" title="Pan map" @pointerdown.stop @click="togglePanMode"><q-icon name="pan_tool" /></button>
        <button type="button" class="replay-map-tool" :class="{ active: targeting }" :aria-pressed="targeting" aria-label="Inspect tile events" :title="targeting ? 'Cancel tile selection' : 'Inspect events at a tile'" @pointerdown.stop @click="toggleTargeting"><q-icon name="ads_click" /></button>
        <button type="button" class="replay-map-tool" :class="{ active: contentsTargeting }" :aria-pressed="contentsTargeting" aria-label="Inspect tile contents" :title="contentsTargeting ? 'Cancel tile selection' : 'Show what is on a tile at this time'" @pointerdown.stop @click="toggleContentsTargeting"><q-icon name="inventory_2" /></button>
        <button type="button" class="replay-map-tool" :class="{ active: terrainTargeting }" :aria-pressed="terrainTargeting" aria-label="Inspect terrain and structures" :title="terrainTargeting ? 'Cancel tile selection' : 'What terrain and structures are here?'" @pointerdown.stop @click="toggleTerrainTargeting"><q-icon name="layers" /></button>
      </div>
      <div class="replay-map-tools replay-camera-tools">
        <button type="button" class="replay-map-tool" :class="{ active: actionCallouts }" :aria-pressed="actionCallouts" aria-label="Toggle player action callouts" :title="actionCallouts ? 'Hide player action callouts' : 'Show player action callouts'" @pointerdown.stop @click="actionCallouts = !actionCallouts"><q-icon name="campaign" /></button>
        <button type="button" class="replay-map-tool" :class="{ active: followPlayer }" :aria-pressed="followPlayer" :disabled="ownCharacter == null && !selectedReplayPlayer" aria-label="Center on player and follow" :title="followPlayer ? 'Stop following player' : 'Center on player and follow'" @pointerdown.stop @click="toggleFollow"><q-icon name="my_location" /></button>
        <button type="button" class="replay-map-tool" aria-label="Zoom in" title="Zoom in" @pointerdown.stop @click="zoomAtCenter(1.25)"><q-icon name="add" /></button>
        <button type="button" class="replay-map-tool" aria-label="Zoom out" title="Zoom out" @pointerdown.stop @click="zoomAtCenter(0.8)"><q-icon name="remove" /></button>
        <button type="button" class="replay-map-tool fit-tool" aria-label="Fit map" title="Fit map" @pointerdown.stop @click="resetView"><q-icon name="fit_screen" /></button>
      </div>
      <template v-if="actionCallouts && activePlayerCallout && actionCalloutLayout.visible">
        <svg v-if="actionCalloutLayout.hasAnchor" class="replay-action-leader" :class="{ 'explosion-callout': activePlayerCallout.kind === 'explosion' }" aria-hidden="true">
          <line :x1="actionCalloutLayout.anchorX" :y1="actionCalloutLayout.anchorY" :x2="actionCalloutLayout.endX" :y2="actionCalloutLayout.endY" />
          <circle :cx="actionCalloutLayout.anchorX" :cy="actionCalloutLayout.anchorY" r="5" />
        </svg>
        <div class="replay-action-callout" :class="{ 'without-anchor': !actionCalloutLayout.hasAnchor, 'explosion-callout': activePlayerCallout.kind === 'explosion' }" :style="actionCalloutLayout.style" aria-live="polite">{{ formatActionLabel(activePlayerCallout.label) }}</div>
      </template>
      <div v-if="actionCallouts" class="replay-health-strip" aria-label="Player aggregate health">
        <span>Brute <strong>{{ paddedDamage(playerVitals.brute) }}</strong></span>
        <span>Burn <strong>{{ paddedDamage(playerVitals.burn) }}</strong></span>
        <span>Toxin <strong>{{ paddedDamage(playerVitals.toxin) }}</strong></span>
        <span>Oxygen <strong>{{ paddedDamage(playerVitals.oxygen) }}</strong></span>
        <span>Health <strong>{{ paddedHealth(playerVitals.overall) }}</strong></span>
      </div>
      <div v-if="targeting || contentsTargeting || terrainTargeting" class="replay-target-hint">{{ terrainTargeting ? 'Choose a tile to see its terrain and structures at the current replay time.' : contentsTargeting ? 'Choose a tile to see its contents at the current replay time.' : 'Choose a tile to inspect its events from the previous 30 seconds.' }}</div>
      <section v-if="targetTile" class="replay-tile-inspector" aria-live="polite" @pointerdown.stop>
        <header><strong>Tile {{ targetTile.x }}, {{ targetTile.y }} · Floor {{ targetTile.floor }}<small v-if="contentsTargeting || terrainTargeting"> · {{ formatTime(targetAt) }}</small></strong><button type="button" aria-label="Clear selected tile" @click="clearTarget">×</button></header>
        <div class="replay-tile-inspector-body">
          <template v-if="contentsTargeting">
            <p v-if="targetLoading">Loading tile contents…</p>
            <template v-else-if="targetContents">
              <section class="replay-tile-contents-group" aria-label="Units on this tile">
                <h3>Units</h3>
                <p v-if="!targetContents.units.length" class="replay-tile-empty">No captured units on this tile.</p>
                <ul v-else><li v-for="unit in targetContents.units" :key="unit.entity"><a v-if="unit.name" href="#" @click.prevent.stop="openCharacter({ entity: unit.entity, name: unit.name, x: targetTile.x, y: targetTile.y, layer: targetTile.floor - 1 })">{{ unit.name }}</a><strong v-else>{{ shortItemName(unit.definition) }}</strong><span>{{ unit.isErt ? `ERT character · controlled by Player ${unit.playerId ?? 'unknown'}` : replayUnitTeamLabel(unit.team) }} · {{ shortItemName(unit.definition) }} · {{ replayUnitStateLabel(unit.state) }}{{ unit.isGreenSprout ? ' · Green sprout' : '' }}</span></li></ul>
              </section>
              <section class="replay-tile-contents-group" aria-label="Loose items on this tile">
                <h3>Loose items</h3>
                <p v-if="!targetContents.items.length" class="replay-tile-empty">No captured loose items on this tile.</p>
                <ul v-else><li v-for="item in targetContents.items" :key="item.entity"><strong>{{ item.name || shortItemName(item.definition) }}</strong><span>{{ item.definition }} · entity {{ item.entity }}</span><button type="button" class="replay-trace-item" @click.stop="traceItem(item)">Trace item origin</button></li></ul>
              </section>
            </template>
            <p v-else>No tile contents were captured at this time.</p>
          </template>
          <template v-else-if="terrainTargeting">
            <p v-if="targetLoading">Loading terrain and structures…</p>
            <template v-else-if="targetContents">
              <section class="replay-tile-contents-group" aria-label="Terrain on this tile">
                <h3>Terrain</h3>
                <ul><li><strong>Current · {{ shortItemName(targetContents.terrain.current) }}</strong><span>{{ targetContents.terrain.current }}</span></li><li v-if="targetContents.terrain.changed"><strong>Original map · {{ shortItemName(targetContents.terrain.base) }}</strong><span>{{ targetContents.terrain.base }}</span></li></ul>
                <p v-if="targetContents.terrain.hole" class="replay-tile-empty">Open hole recorded on this tile.</p>
              </section>
              <section class="replay-tile-contents-group" aria-label="Structures on this tile">
                <h3>Barricades and structures</h3>
                <p v-if="!targetContents.structures.length" class="replay-tile-empty">No captured structure occupies this tile.</p>
                <ul v-else><li v-for="(structure, index) in targetContents.structures" :key="`${structure.definition}-${structure.x}-${structure.y}-${index}`"><strong>{{ shortItemName(structure.definition) }}</strong><span>{{ structure.definition }} · origin {{ structure.x }}, {{ structure.y }} · {{ structure.width }}×{{ structure.height }} tile{{ structure.width * structure.height === 1 ? '' : 's' }}<template v-if="structure.facing != null"> · facing {{ ['North', 'East', 'South', 'West'][structure.facing] || structure.facing }}</template></span></li></ul>
              </section>
            </template>
            <p v-else>No terrain data was captured for this tile.</p>
          </template>
          <template v-else>
          <section v-if="playersAtTarget.length" class="replay-tile-players" aria-label="Players at this tile">
            <h3>Players here</h3>
            <a v-for="player in playersAtTarget" :key="player.entity" href="#" @pointerdown.stop @click.prevent.stop="openCharacter(player)">{{ player.name }}</a>
          </section>
          <p v-if="targetLoading">Loading recent events…</p>
          <p v-else-if="!targetEvents.length">No decoded events at this tile in the previous 30 seconds.</p>
          <ol v-else><li v-for="(entry, index) in targetEvents" :key="`${entry[0]}-${entry[1]}-${index}`"><time>{{ formatTime(targetAt - entry[0]) }} ago</time><strong>{{ eventTypes[entry[1]] || 'Event' }}</strong><span v-if="entry[6]">{{ formatEventDetails(entry[6]) }}</span><a v-if="eventItemHref(entry[6])" :href="eventItemHref(entry[6])" target="_blank" rel="noopener">Item reference</a><button v-if="isTraceableItem(entry)" type="button" class="replay-trace-item" @click.stop="traceItem(entry)">Trace item origin</button></li></ol>
          </template>
        </div>
      </section>
      <section v-if="selectedPlayer" class="replay-character-detail" aria-label="Character details" @pointerdown.stop>
        <header><div><strong>{{ selectedPlayer.name }}</strong><span>Character details · {{ formatTime(characterDetails?.at ?? targetAt) }}</span></div><button type="button" aria-label="Close character details" @click="closeCharacter">×</button></header>
        <div class="replay-character-detail-body">
          <p v-if="characterLoading" class="replay-character-status">Loading captured character details…</p>
          <p v-else-if="characterError" class="replay-character-status">{{ characterError }}</p>
          <template v-else-if="characterDetails?.player">
        <section class="replay-character-section"><h3>Identity and position</h3><p>Player {{ characterDetails.player.playerId }} · {{ characterDetails.player.className || characterDetails.player.loadoutId || `Loadout ${characterDetails.player.loadout ?? 'unknown'}` }} · Entity {{ characterDetails.player.entity }}</p><p>Floor {{ selectedPlayer.layer + 1 }} · {{ selectedPlayer.x }}, {{ selectedPlayer.y }} at selected time</p><p>Roster status {{ characterDetails.player.rosterStatus ?? 'Unknown' }} · Rank {{ characterDetails.player.rankName || characterDetails.player.rankPin || 'Unknown' }} · Role hours {{ characterDetails.player.roleHours ?? 'Unknown' }}</p><button v-if="characterDetails.player.loadoutId" type="button" class="replay-loadout-link" @click="openCapturedLoadout">Open this class and captured inventory in Loadout Builder</button><small>Health and inventory snapshot at {{ formatTime(characterDetails.at) }}, nearest captured update to the selected time.</small></section>
          <section class="replay-character-section"><h3>Health and status</h3><pre>{{ formatCharacterState(characterDetails.player.health, characterDetails.player.compactHealth, characterDetails.player.needs, characterDetails.player.appearance) }}</pre></section>
          <section class="replay-character-section"><h3>Hands and gear</h3><p>Active hand slot: {{ characterDetails.player.activeHand ?? 'Unknown' }}</p>
            <p v-if="heldItems.length">Holding: {{ heldItems.map((item) => item.name || item.definition).join(', ') }}</p>
            <p v-else>Holding: no item was captured for the active hand.</p>
            <ul v-if="flatInventory.length"><li v-for="item in flatInventory" :key="item.key" :style="{ paddingInlineStart: `${10 + item.depth * 16}px` }"><span>{{ item.name || item.definition }}</span><small v-if="item.slot != null">slot {{ item.slot }}</small><small v-if="item.rounds != null">{{ item.rounds }} rounds</small><small v-if="item.count != null">×{{ item.count }}</small><small v-if="item.reagents?.length">{{ item.reagents.map((reagent) => `${reagent.name || reagent.definition} ${reagent.amount_u} U`).join(' · ') }}</small></li></ul>
            <p v-else>No carried gear was captured at this time.</p>
          </section>
          </template>
        </div>
      </section>
      <section v-if="selectedItemTrace || itemTraceLoading || itemTraceError" class="replay-item-detail" aria-label="Item provenance" @pointerdown.stop>
        <header><div><strong>{{ selectedItemTrace?.name || shortItemName(selectedItemTrace?.definition) || 'Item origin' }}</strong><span>Provenance · {{ formatTime(selectedItemTrace?.selectedAt ?? 0) }}</span></div><button type="button" aria-label="Close item provenance" @click="closeItemTrace">×</button></header>
        <div class="replay-item-detail-body">
          <p v-if="itemTraceLoading" class="replay-character-status">Tracing recorded item history…</p>
          <p v-else-if="itemTraceError" class="replay-character-status">{{ itemTraceError }}</p>
          <template v-else-if="selectedItemTrace">
            <p class="replay-item-assessment">{{ selectedItemTrace.assessment }}</p>
            <section class="replay-character-section"><h3>Recorded holder chain</h3>
              <ol class="replay-item-lineage"><li v-for="(ancestor, index) in selectedItemTrace.lineage" :key="ancestor.entity"><strong>{{ index + 1 }}. {{ ancestor.name || shortItemName(ancestor.definition) }}</strong><small>{{ ancestor.player ? `Player ${ancestor.player.playerId}` : ancestor.definition }} · entity {{ ancestor.entity }}</small><small v-if="ancestor.firstHolder != null">Initially held by {{ itemHolderLabel(ancestor.firstHolder) }}</small><small>First observed at {{ formatTime(ancestor.firstSeenAt) }} ({{ ancestor.firstEvent }})</small></li></ol>
            </section>
            <section class="replay-character-section"><h3>Item events</h3><ol class="replay-item-history"><li v-for="(event, index) in selectedItemTrace.history" :key="`${event.t}-${event.event}-${index}`"><time>{{ formatTime(event.t) }}</time><span>{{ itemEventDescription(event) }}</span><small v-if="event.x != null && event.y != null">Floor {{ (event.layer ?? floor - 1) + 1 }} · {{ event.x }}, {{ event.y }}</small></li></ol></section>
            <small class="replay-item-definition">{{ selectedItemTrace.definition }} · entity {{ selectedItemTrace.entity }}</small>
          </template>
        </div>
      </section>
    </section>

    <aside v-if="showLog" class="replay-log" aria-label="Recorded event log">
      <header class="replay-log-header">
        <div><strong>Recorded events</strong><span>{{ logWindowLabel }} · {{ filteredLog.length.toLocaleString() }} matches / {{ windowEventCount.toLocaleString() }} events</span></div>
        <button type="button" aria-label="Close event log" @click="showLog = false">×</button>
      </header>
      <div class="replay-log-navigation">
        <button type="button" :disabled="logWindowFrom <= 0" @click="loadEventWindow(Math.max(0, logWindowFrom - 10_000))">← Earlier 10s</button>
        <button type="button" :disabled="logWindowFrom + 10_000 >= duration" @click="loadEventWindow(logWindowFrom + 10_000)">Later 10s →</button>
      </div>
      <div class="replay-log-filters">
        <input v-model.trim="logSearch" type="search" placeholder="Filter events or details" aria-label="Filter event log" />
        <select v-model.number="selectedEventType" aria-label="Event type"><option :value="-1">All event types</option><option v-for="(name, index) in eventTypes" :key="name" :value="index">{{ name }}</option></select>
      </div>
      <div class="replay-log-content">
        <details v-if="selectedEvent" class="replay-event-detail" open>
          <summary>Decoded event details</summary>
          <pre v-if="selectedEventDetails">{{ JSON.stringify(selectedEventDetails, null, 2) }}</pre>
          <p v-else>This event has no additional decoded details.</p>
        </details>
        <p v-if="logLoading" class="replay-log-status">Reading capture events…</p>
        <p v-else-if="!filteredLog.length" class="replay-log-status">No events in this window match.</p>
        <div v-else class="replay-log-list">
          <button v-for="entry in displayedLog" :key="entry.key" class="replay-log-entry" type="button" @click="inspectEvent(entry.event)">
            <time>{{ formatTime(entry.event[0]) }}</time><strong>{{ eventTypes[entry.event[1]] || 'Event' }}</strong>
            <span v-if="entry.event[2]">Unit {{ entry.event[2] }}</span>
            <span v-if="entry.event[3] != null && entry.event[4] != null">Floor {{ entry.event[3] + 1 }} · {{ entry.event[4] }}, {{ entry.event[5] }}</span>
            <span v-if="entry.event[6]" class="replay-log-detail">{{ formatEventDetails(entry.event[6]) }}</span>
            <a v-if="eventItemHref(entry.event[6])" :href="eventItemHref(entry.event[6])" target="_blank" rel="noopener" @click.stop>Item reference</a>
            <span v-if="isTraceableItem(entry.event)" class="replay-log-trace" role="button" tabindex="0" @click.stop="traceItem(entry.event)" @keydown.enter.stop.prevent="traceItem(entry.event)" @keydown.space.stop.prevent="traceItem(entry.event)">Trace item origin</span>
          </button>
          <button v-if="displayedLog.length < filteredLog.length" class="replay-log-more" type="button" @click="logLimit += 250">Show 250 older events</button>
        </div>
      </div>
    </aside>

    <footer class="replay-controls">
      <button v-if="roundEndSummary" type="button" class="replay-final-results-button" @click="showFinalResults = true">Final results</button>
      <div class="replay-scrubber-wrap">
        <input class="replay-scrubber" type="range" min="0" :max="duration || 1" step="50" v-model.number="position" aria-label="Replay position" @pointerdown="beginTimelineSeek" @pointerup="endTimelineSeek" @pointercancel="endTimelineSeek" @change="endTimelineSeek" @input="seek(position)" />
        <div class="replay-timeline-rail" aria-label="Major round events">
          <div v-for="(gap, index) in captureDataGaps" :key="`capture-gap-${index}`" class="replay-capture-gap-span" :style="unknownSpanStyle(gap)" :title="`No replay data recorded during this disconnect · ${formatTime(gap.from)}–${formatTime(gap.to)}`" aria-label="No replay data recorded during this disconnect"></div>
          <div v-for="(gap, index) in playerUnknownSegments" :key="`unknown-${index}`" class="replay-unknown-span" :style="unknownSpanStyle(gap)" :title="`No recorded position for ${selectedReplayPlayerName} · ${formatTime(gap.from)}–${formatTime(gap.to)}`" aria-label="No recorded player position in this span"></div>
          <q-icon v-for="(marker, index) in displayTimelineMarkers" :key="`icon-${marker.at}-${index}`" :name="timelineIcon(marker)" class="replay-timeline-icon" :class="`marker-${marker.category}`" :style="timelineMarkerStyle(marker, index)" aria-hidden="true" />
          <i v-for="(marker, index) in displayTimelineMarkers" :key="`stem-${marker.at}-${index}`" class="replay-timeline-stem" :class="`lane-${timelineLane(index)}`" :style="timelineMarkerStyle(marker, index)" aria-hidden="true"></i>
          <button v-for="(marker, index) in displayTimelineMarkers" :key="`${marker.at}-${index}`" type="button" class="replay-timeline-chip" :class="[`marker-${marker.category}`, `lane-${timelineLane(index)}`]" :style="timelineChipStyle(marker, index)" :title="`${marker.kind} · ${formatTime(marker.at)}`" @pointerdown.stop @click.stop="jumpFromTimeline(marker.at)">
            <strong>{{ marker.kind }}</strong><span>{{ formatTime(marker.at) }}</span>
          </button>
        </div>
      </div>
      <div class="replay-buttons">
        <button type="button" :disabled="!timeline.length" @click="seek(0)" aria-label="Go to start">|◀</button>
        <button type="button" :disabled="!timeline.length" @click="step(-1)" aria-label="Step backward">◀|</button>
        <button type="button" :disabled="!timeline.length" class="replay-play" @click="playing = !playing">{{ playing ? 'Pause' : 'Play' }}</button>
        <button type="button" :disabled="!timeline.length" @click="step(1)" aria-label="Step forward">|▶</button>
        <button type="button" :disabled="!timeline.length" @click="seek(duration)" aria-label="Go to end">▶|</button>
        <label class="replay-speed"><span>Speed</span><select v-model.number="speed"><option :value="0.25">¼×</option><option :value="0.5">½×</option><option :value="1">1×</option><option :value="2">2×</option><option :value="4">4×</option></select></label>
      </div>
      <div class="replay-clock"><span>{{ formatTime(position) }} / {{ formatTime(duration) }}</span><span>{{ visibleCount }} visible units · {{ logTotal.toLocaleString() }} decoded events</span></div>
      <div class="replay-control-footer"><button type="button" class="replay-log-toggle" :aria-pressed="showLog" @click="showLog = !showLog">{{ showLog ? 'Hide event log' : 'Show event log' }}</button></div>
    </footer>
    <div v-if="showFinalResults && roundEndSummary" class="replay-results-backdrop" @click.self="showFinalResults = false">
      <section class="replay-results-panel" role="dialog" aria-modal="true" aria-label="Final round results">
        <header><div><strong>Final round results</strong><span>{{ roundEndSummary.verdict }} · {{ roundEndSummary.waves }} waves · {{ Math.floor((roundEndSummary.roundSeconds || 0) / 60) }}m {{ (roundEndSummary.roundSeconds || 0) % 60 }}s</span></div><button type="button" aria-label="Close final results" @click="showFinalResults = false">×</button></header>
        <nav class="replay-results-tabs" role="tablist" aria-label="Final result sections">
          <button v-for="tab in finalResultsTabs" :key="tab.id" type="button" role="tab" :aria-selected="finalResultsTab === tab.id" :class="{ active: finalResultsTab === tab.id }" @click="finalResultsTab = tab.id">{{ tab.label }}</button>
        </nav>
        <div class="replay-results-body">
          <section v-if="finalResultsTab === 'overview'">
            <h3>Round overview</h3>
            <div v-if="roundEndSummary.population" class="replay-results-metrics">
              <div><span>Players · ERT excluded</span><strong>{{ roundEndSummary.population.playerCount }}</strong></div>
              <div><span>ERT characters</span><strong>{{ roundEndSummary.population.ertCount }}</strong></div>
              <div><span>Green sprouts</span><strong>{{ roundEndSummary.population.greenSproutCount }}</strong></div>
              <div><span>Green sprout share</span><strong>{{ formatPercent(roundEndSummary.population.greenSproutPercent) }}</strong></div>
              <div><span>Grey sprouts · new to role</span><strong>{{ roundEndSummary.population.greySproutCount }}</strong></div>
              <div><span>Extracted · ERT excluded</span><strong>{{ roundEndSummary.population.extractedCount }} / {{ roundEndSummary.population.playerCount }} · {{ formatPercent(roundEndSummary.population.extractedPercent) }}</strong></div>
            </div>
            <p v-if="roundEndSummary.population?.unidentifiedCount" class="replay-results-incomplete">{{ roundEndSummary.population.unidentifiedCount }} manifest entries have no captured name, so the player and sprout counts may be incomplete.</p>
            <p v-if="!roundEndSummary.population" class="replay-results-incomplete">Population and sprout information was not decoded for this replay.</p>
            <h3>Your round stats</h3><dl><template v-for="(value, index) in roundEndSummary.personalStats || []" :key="index"><template v-if="value"><dt>{{ roundStatName(index) }}</dt><dd>{{ formatRoundStat(index, value) }}</dd></template></template></dl>
          </section>
          <section v-else-if="finalResultsTab === 'manifest'"><h3>Round manifest · {{ roundEndSummary.manifest?.length || 0 }} of {{ roundEndSummary.manifestTotal ?? '?' }} recorded</h3><p v-if="(roundEndSummary.manifest?.length || 0) < (roundEndSummary.manifestTotal || 0)" class="replay-results-incomplete">Some manifest packets are missing from this capture.</p><ul><li v-for="(entry, index) in roundEndSummary.manifest || []" :key="`${entry.playerId}-${index}`"><strong>{{ entry.name || playerNameById(entry.playerId) }}</strong><span>{{ entry.status }}<template v-if="entry.status === 'Died'"> · {{ entry.cause }} · {{ formatTime(entry.deathSeconds * 1000) }}</template></span></li></ul></section>
          <section v-else-if="finalResultsTab === 'awards'"><h3>Awards · {{ roundEndSummary.awards?.length || 0 }}</h3><p v-if="!roundEndSummary.awards?.length" class="replay-tile-empty">No awards recorded.</p><ul v-else><li v-for="(entry, index) in roundEndSummary.awards" :key="`${entry.playerId}-${entry.awardId}-${index}`"><strong>{{ entry.recipientName || playerNameById(entry.playerId) }}</strong><span>{{ entry.name || `Award #${entry.awardId}` }} · ×{{ entry.count }}</span></li></ul></section>
          <section v-else-if="finalResultsTab === 'looks'"><h3>End-of-round looks · {{ roundEndSummary.looks?.length || 0 }} of {{ roundEndSummary.lookTotal ?? '?' }} recorded</h3><p v-if="(roundEndSummary.looks?.length || 0) < (roundEndSummary.lookTotal || 0)" class="replay-results-incomplete">Some appearance snapshots are missing from this capture.</p><p v-if="!roundEndSummary.looks?.length" class="replay-tile-empty">No appearance snapshots recorded.</p><details v-for="(look, index) in roundEndSummary.looks || []" :key="`${look.boardId}-${index}`" class="replay-look-row"><summary>Board {{ look.boardId }} · {{ look.source }}<template v-if="look.mobDef != null"> · mob definition {{ look.mobDef }}</template></summary><pre>{{ JSON.stringify(look, null, 2) }}</pre></details></section>
          <section v-else-if="finalResultsTab === 'honors'"><h3>Honors · {{ roundEndSummary.honors?.length || 0 }}</h3><p v-if="!roundEndSummary.honors?.length" class="replay-tile-empty">No honors recorded.</p><ul v-else><li v-for="(entry, index) in roundEndSummary.honors" :key="`${entry.playerId}-${entry.definitionId}-${index}`"><strong>{{ entry.recipientName || playerNameById(entry.playerId) }}</strong><span>{{ entry.name || `Honor #${entry.definitionId}` }} · {{ entry.value }}</span></li></ul></section>
          <section v-else-if="finalResultsTab === 'promotions'"><h3>Promotions · {{ roundEndSummary.promotions?.length || 0 }}</h3><p v-if="!roundEndSummary.promotions?.length" class="replay-tile-empty">No promotions recorded.</p><ul v-else><li v-for="(entry, index) in roundEndSummary.promotions" :key="`${entry.playerId}-${index}`"><strong>{{ entry.recipientName || playerNameById(entry.playerId) }}</strong><span>Rank {{ entry.from }} → {{ entry.to }}</span></li></ul></section>
          <section v-else><h3>Last words · {{ roundEndSummary.lastWords?.length || 0 }}</h3><p v-if="!roundEndSummary.lastWords?.length" class="replay-tile-empty">No last words recorded.</p><ul v-else><li v-for="entry in roundEndSummary.lastWords" :key="entry.playerId"><strong>{{ entry.recipientName || playerNameById(entry.playerId) }}</strong><span>{{ entry.text }}</span></li></ul></section>
        </div>
      </section>
    </div>
  </main>
</template>

<script setup>
import { makeGruntzMapperItemUrl, makeGruntzMapperLoadoutUrl, encodeReplayLoadout } from './replay-links.js';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { isErtUnit } from './replay-identity.mjs';

defineProps({ fullScreen: Boolean });

const canvas = ref(null);
const viewport = ref(null);
const viewportWidth = ref(0);
const baseMapFrame = ref(null);
const captures = ref([]);
const selectedCapture = ref('');
const mapAssignments = ref([]);
const timelineMarkers = ref([]);
const captureDataGaps = ref([]);
const ownCharacter = ref(null);
const selectedReplayPlayer = ref(null);
const playerOptions = ref([]);
const filteredPlayerOptions = ref([]);
const playerTimelineMarkers = ref([]);
const playerUnknownSegments = ref([]);
const playerTimelineSamples = ref([]);
const playerTimelineLoading = ref(false);
const floor = ref(1);
const zoom = ref(1);
const pan = ref({ x: 0, y: 0 });
const speed = ref(1);
const position = ref(0);
const playing = ref(false);
const panMode = ref(true);
const followPlayer = ref(false);
const actionCallouts = ref(true);
const roundEndSummary = ref(null);
const showFinalResults = ref(false);
const finalResultsTab = ref('overview');
const finalResultsTabs = [
  { id: 'overview', label: 'Overview' }, { id: 'manifest', label: 'Manifest' },
  { id: 'awards', label: 'Awards' }, { id: 'honors', label: 'Honors' },
  { id: 'promotions', label: 'Promotions' }, { id: 'looks', label: 'Looks' }, { id: 'last-words', label: 'Last words' },
];
const playerActions = ref([]);
const visiblePlayerCallout = ref(null);
let calloutTimeout = null;
const targeting = ref(false);
const contentsTargeting = ref(false);
const terrainTargeting = ref(false);
const targetTile = ref(null);
const targetEvents = ref([]);
const targetContents = ref(null);
const targetAt = ref(0);
const targetLoading = ref(false);
const selectedPlayer = ref(null);
const characterDetails = ref(null);
const characterLoading = ref(false);
const characterError = ref('');
const selectedItemTrace = ref(null);
const itemTraceLoading = ref(false);
const itemTraceError = ref('');
const showLog = ref(true);
const map = ref(null);
const loadedMapId = ref('');
const loadingMapId = ref('');
const timeline = ref([]);
const frameWindow = ref([]);
const currentFrame = ref(null);
const logWindow = ref([]);
const eventTypes = ref([]);
const itemReferences = ref(new Map());
const logWindowFrom = ref(-1);
const logWindowTo = ref(0);
const logTotal = ref(0);
const windowEventCount = ref(0);
const logLoading = ref(false);
const logSearch = ref('');
const selectedEventType = ref(-1);
const logLimit = ref(250);
const selectedEvent = ref(null);
const selectedEventDetails = ref(null);
const entities = ref(new Map());
const error = ref('');
let frame = null;
let previousFrame = 0;
let playbackCursor = 0;
let lastPlaybackUpdate = 0;
let lastDrawAt = 0;
let drawTimer = null;
let lastMapViewAt = 0;
let mapViewTimer = null;
let previousCalloutPosition = 0;
let playerActionIndex = 0;
let resizeObserver;
let frameWindowFrom = -1;
let frameWindowFloor = -1;
let frameRequest = 0;
let framePendingKey = '';
const frameWindowCache = new Map();
const framePrefetches = new Map();
const svgImageCache = new Map();
const atlasDataUrlCache = new Map();
let lastReadyOverlay = null;
let drag = null;
let scrubberSeeking = false;
let scrubberWasPlaying = false;
let logRequest = 0;
let mapLoadToken = 0;
let targetRequest = 0;
let itemTraceRequest = 0;
let captureRefreshTimer = null;
const visibleCount = computed(() => {
  const counts = currentFrame.value?.count || {};
  const floorCounts = counts[floor.value - 1] || {};
  return (floorCounts.enemies || 0) + (floorCounts.friendlies || 0);
});
const captureDuration = ref(0);
const duration = computed(() => captureDuration.value);
const capture = computed(() => captures.value.find((entry) => entry.id === selectedCapture.value));
const displayTimelineMarkers = computed(() => selectedReplayPlayer.value
  ? [...timelineMarkers.value.filter((marker) => marker.category === 'phase'), ...playerTimelineMarkers.value].sort((a, b) => a.at - b.at)
  : timelineMarkers.value);
const activePlayerCallout = computed(() => {
  return actionCallouts.value ? visiblePlayerCallout.value : null;
});
const actionCalloutLayout = computed(() => {
  const action = activePlayerCallout.value;
  const area = viewport.value;
  const currentMap = map.value;
  if (!action || !area || !currentMap) return { visible: false, hasAnchor: false, style: { left: '50%', top: '14%' } };
  const width = area.clientWidth, height = area.clientHeight;
  const fallback = trackedPlayerPosition.value;
  const actionLayer = action.layer ?? fallback?.layer;
  const actionX = action.kind === 'explosion' ? action.x : action.x ?? fallback?.x;
  const actionY = action.kind === 'explosion' ? action.y : action.y ?? fallback?.y;
  if (actionX == null || actionY == null) return { visible: false, hasAnchor: false, style: { left: '50%', top: '12%' } };
  const tile = Math.min(width / currentMap.width, height / currentMap.height) * zoom.value;
  const anchorX = (width - currentMap.width * tile) / 2 + pan.value.x + (actionX + 0.5) * tile;
  const anchorY = (height - currentMap.height * tile) / 2 + pan.value.y + (actionY + 0.5) * tile;
  const visible = anchorX >= 0 && anchorX < width && anchorY >= 0 && anchorY < height;
  if (!visible) return { visible: false, hasAnchor: false, style: { left: '50%', top: '12%' } };
  if (actionLayer !== floor.value - 1) {
    // Cross-floor explosions can still affect the player. Show the callout
    // only when its map coordinates are on screen, without a misleading leader.
    return { visible: action.kind === 'explosion', hasAnchor: false, style: { left: '50%', top: '12%' } };
  }
  const cardWidth = Math.min(340, Math.max(140, width * 0.38), width - 36);
  const leaderLength = Math.min(width, height) * 0.15;
  const horizontal = leaderLength * 0.5;
  const vertical = leaderLength * Math.sqrt(3) / 2;
  const preferRight = anchorX < width / 2;
  const rightFits = anchorX + horizontal + cardWidth <= width - 12;
  const leftFits = anchorX - horizontal - cardWidth >= 12;
  const onRight = preferRight ? rightFits || !leftFits : !leftFits && rightFits;
  const left = onRight ? anchorX + horizontal : anchorX - horizontal - cardWidth;
  const endX = onRight ? left : left + cardWidth;
  const aboveFits = anchorY - vertical >= 82;
  const belowFits = anchorY + vertical <= height - 70;
  const direction = aboveFits ? -1 : belowFits ? 1 : (anchorY > height / 2 ? -1 : 1);
  const offset = aboveFits || belowFits ? vertical : Math.min(vertical, Math.max(0, Math.min(anchorY - 82, height - 70 - anchorY)));
  const top = Math.max(58, Math.min(height - 94, anchorY + direction * offset - 24));
  const endY = top + 24;
  return {
    visible: true, hasAnchor: true, anchorX, anchorY,
    endX,
    endY,
    style: { left: `${left}px`, top: `${top}px`, width: `${cardWidth}px` },
  };
});
const playerVitals = computed(() => {
  const health = currentFrame.value?.ownVitals;
  const limbs = Object.values(health?.limbs || {});
  const brute = limbs.reduce((sum, limb) => sum + (Number(limb.brute) || 0), 0);
  const burn = limbs.reduce((sum, limb) => sum + (Number(limb.burn) || 0), 0);
  const toxin = Number(health?.systemic?.toxin) || 0;
  const oxygen = Number(health?.systemic?.oxygen) || 0;
  return { brute, burn, toxin, oxygen, overall: 100 - brute - burn - toxin - oxygen };
});
const selectedReplayPlayerName = computed(() => playerOptions.value.find((player) => player.value === String(selectedReplayPlayer.value))?.label || 'selected player');
const trackedPlayerPosition = computed(() => {
  if (!selectedReplayPlayer.value) return currentFrame.value?.own || null;
  let before = null, after = null;
  for (const sample of playerTimelineSamples.value) {
    if (sample.at <= position.value) before = sample;
    else { after = sample; break; }
  }
  if (before && after && before.floor === after.floor && after.at - before.at <= 10_000) {
    const fraction = (position.value - before.at) / Math.max(1, after.at - before.at);
    return { layer: before.floor - 1, x: before.x + (after.x - before.x) * fraction, y: before.y + (after.y - before.y) * fraction };
  }
  const closest = [before, after].filter(Boolean).sort((left, right) => Math.abs(left.at - position.value) - Math.abs(right.at - position.value))[0];
  return closest && Math.abs(closest.at - position.value) <= 2_500
    ? { layer: closest.floor - 1, x: closest.x, y: closest.y }
    : (currentFrame.value?.players || []).find((player) => String(player.entity) === String(selectedReplayPlayer.value)) || null;
});
const playerPositionKnown = computed(() => Boolean(selectedReplayPlayer.value && trackedPlayerPosition.value));
const activeMapAssignment = computed(() => {
  const assignments = mapAssignments.value;
  if (!assignments.length) return null;
  let active = assignments[0];
  for (const assignment of assignments) {
    if (assignment.at > position.value) break;
    active = assignment;
  }
  return active;
});
const activeMapId = computed(() => activeMapAssignment.value?.mapId || '');
const mapBackgroundUrl = computed(() => activeMapId.value ? `/map?map=${encodeURIComponent(activeMapId.value)}&floor=1&replay=background` : '');
const logWindowLabel = computed(() => `${formatTime(logWindowFrom.value)}–${formatTime(logWindowTo.value)}`);
const filteredLog = computed(() => {
  const search = logSearch.value.toLowerCase();
  return logWindow.value.map((event, index) => ({ event, key: `${event[0]}-${event[1]}-${event[2]}-${index}` }))
    .filter(({ event }) => (selectedEventType.value < 0 || event[1] === selectedEventType.value)
      && (!search || `${eventTypes.value[event[1]] || ''} ${event[2]} ${JSON.stringify(event[6] || {})} ${event[4]} ${event[5]}`.toLowerCase().includes(search)));
});
const displayedLog = computed(() => filteredLog.value.slice(-logLimit.value).reverse());
async function refreshCaptureList() {
  try {
    const response = await fetch('/api/replay/captures.json', { cache: 'no-store' });
    if (!response.ok) return;
    const next = await response.json();
    const currentById = new Map(captures.value.map((entry) => [entry.id, entry]));
    const listChanged = next.length !== captures.value.length || next.some((entry, index) => {
      const current = captures.value[index];
      return !current || current.id !== entry.id || current.modified !== entry.modified;
    });
    if (!listChanged) return;
    const refreshedSelected = next.find((entry) => entry.id === selectedCapture.value);
    const previousSelected = currentById.get(selectedCapture.value);
    const selectedChanged = refreshedSelected && previousSelected?.modified !== refreshedSelected.modified;
    captures.value = next;
    if (selectedChanged && currentById.has(selectedCapture.value)) {
      const at = position.value;
      const resume = playing.value;
      await loadCapture();
      updateEntities(Math.min(at, duration.value));
      playing.value = resume;
    } else if (!refreshedSelected && next[0]) {
      selectedCapture.value = next[0].id;
      await loadCapture();
    }
  } catch { /* Keep the last list while the local capture service is busy. */ }
}
const playersAtTarget = computed(() => {
  if (!targetTile.value) return [];
  return (currentFrame.value?.players || []).filter((player) => player.layer === targetTile.value.floor - 1
    && player.x === targetTile.value.x && player.y === targetTile.value.y)
    .sort((left, right) => left.name.localeCompare(right.name));
});
const flatInventory = computed(() => {
  const items = [];
  const walk = (entries, depth = 0) => {
    for (const item of entries || []) {
      items.push({ ...item, depth, key: `${item.id}:${depth}` });
      walk(item.contents, depth + 1);
    }
  };
  walk(characterDetails.value?.player?.inventory);
  return items;
});
const heldItems = computed(() => flatInventory.value.filter((item) => item.depth === 0
  && characterDetails.value?.player?.activeHand != null && item.slot === characterDetails.value.player.activeHand));
const timelineLanes = computed(() => {
  const ends = [-Infinity, -Infinity, -Infinity, -Infinity];
  const width = Math.max(300, viewportWidth.value - 28);
  return displayTimelineMarkers.value.map((marker, index) => {
    const percent = duration.value ? marker.at / duration.value : 0;
    const center = 8 + Math.max(0, Math.min(1, percent)) * (width - 16);
    const labelWidth = Math.min(190, Math.max(88, String(marker.kind).length * 6.1 + 58));
    const left = center - labelWidth / 2;
    let lane = ends.findIndex((end) => end + 6 <= left);
    if (lane < 0) lane = ends.indexOf(Math.min(...ends));
    ends[lane] = center + labelWidth / 2;
    return { index, lane };
  });
});

async function loadMap(mapId) {
  if (!mapId || (mapId === loadedMapId.value && !loadingMapId.value) || mapId === loadingMapId.value) return;
  const requestId = ++mapLoadToken;
  loadingMapId.value = mapId;
  error.value = '';
  try {
    const base = `/api/maps/${mapId}`;
    const detailsResponse = await fetch(`${base}.json`);
    if (!detailsResponse.ok) throw new Error('Map details could not be loaded.');
    if (requestId !== mapLoadToken) return;
    const details = await detailsResponse.json();
    map.value = details;
    loadedMapId.value = mapId;
    floor.value = Math.min(floor.value, details.layers) || 1;
    await nextTick();
    scheduleDraw();
    sendMapView();
  } catch (cause) { error.value = cause.message; }
  finally { if (requestId === mapLoadToken) loadingMapId.value = ''; }
}

async function loadCapture() {
  if (!selectedCapture.value) return;
  playing.value = false;
  visiblePlayerCallout.value = null;
  if (calloutTimeout) clearTimeout(calloutTimeout);
  error.value = '';
  try {
    const response = await fetch(`/api/replay/${selectedCapture.value}.json`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Capture could not be loaded.');
    timeline.value = [0, data.durationMs || 0];
    captureDuration.value = data.durationMs || 0;
    logTotal.value = data.eventCount || 0;
    eventTypes.value = data.eventTypes || [];
    mapAssignments.value = data.mapAssignments || [];
    timelineMarkers.value = data.timelineMarkers || [];
    captureDataGaps.value = data.dataGaps || [];
    roundEndSummary.value = data.roundEndSummary || null;
    finalResultsTab.value = 'overview';
    showFinalResults.value = false;
    ownCharacter.value = data.ownCharacter ?? null;
    playerActions.value = (data.playerActions || []).slice().sort((a, b) => a.at - b.at);
    previousCalloutPosition = 0;
    playerActionIndex = 0;
    selectedReplayPlayer.value = null;
    playerTimelineMarkers.value = [];
    playerUnknownSegments.value = [];
    playerTimelineSamples.value = [];
    playerTimelineLoading.value = false;
    playerOptions.value = (data.players || []).map((player) => ({ value: String(player.entity), label: `${player.name} · #${player.playerId}` }))
      .sort((left, right) => left.label.localeCompare(right.label));
    filteredPlayerOptions.value = playerOptions.value;
    logWindow.value = [];
    frameWindow.value = [];
    currentFrame.value = null;
    frameWindowFrom = -1;
    frameWindowFloor = -1;
    frameWindowCache.clear();
    framePrefetches.clear();
    svgImageCache.clear();
    lastReadyOverlay = null;
    targetTile.value = null;
    targetEvents.value = [];
    targetContents.value = null;
    selectedPlayer.value = null;
    characterDetails.value = null;
    characterError.value = '';
    closeItemTrace();
    targetRequest++;
    logWindowFrom.value = -1;
    logWindowTo.value = 0;
    logLimit.value = 250;
    selectedEvent.value = null;
    selectedEventDetails.value = null;
    position.value = 0;
    await loadMap(activeMapId.value);
    if (!activeMapId.value) error.value = 'This capture has no decoded map assignment.';
    await loadFrameWindow(0, floor.value - 1);
    if (followPlayer.value) centerOnPlayer();
  } catch (cause) { error.value = cause.message; }
}

async function loadEventWindow(anchor) {
  if (!selectedCapture.value) return;
  const start = Math.max(0, Math.floor(Math.max(0, anchor) / 10_000) * 10_000);
  if (start === logWindowFrom.value) return;
  const requestId = ++logRequest;
  logLoading.value = true;
  try {
    const end = Math.min(duration.value, start + 10_000);
    const response = await fetch(`/api/replay/${selectedCapture.value}/events.json?from=${start}&to=${end}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Event log could not be loaded.');
    if (requestId !== logRequest) return;
    logWindow.value = data.events || [];
    eventTypes.value = data.eventTypes || eventTypes.value;
    logWindowFrom.value = data.from || 0;
    logWindowTo.value = data.to || end;
    windowEventCount.value = data.total ?? 0;
    logLimit.value = 250;
    scheduleDraw();
  } catch (cause) {
    if (requestId === logRequest) error.value = cause.message;
  } finally {
    if (requestId === logRequest) logLoading.value = false;
  }
}

function ensureEventWindow(target) {
  if (target < logWindowFrom.value || target >= logWindowTo.value) loadEventWindow(target);
}

function filterReplayPlayers(value, update) {
  update(() => {
    const query = String(value || '').trim().toLowerCase();
    filteredPlayerOptions.value = query
      ? playerOptions.value.filter((player) => player.label.toLowerCase().includes(query))
      : playerOptions.value;
  });
}

function unknownSpanStyle(gap) {
  const total = Math.max(1, duration.value);
  return { left: `${Math.max(0, gap.from / total) * 100}%`, width: `${Math.max(0, (gap.to - gap.from) / total) * 100}%` };
}

async function loadPlayerTimeline(entity) {
  if (!entity || !selectedCapture.value) return;
  const requested = String(entity);
  playerTimelineLoading.value = true;
  try {
    const response = await fetch(`/api/replay/${selectedCapture.value}/players/${requested}/timeline.json`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Player history could not be loaded.');
    if (requested !== String(selectedReplayPlayer.value) || !data) return;
    playerTimelineSamples.value = data.samples || [];
    playerTimelineMarkers.value = data.markers || [];
    playerUnknownSegments.value = data.unknown || [];
    if (followPlayer.value) { centerOnPlayer(); scheduleDraw(); }
  } catch (cause) {
    if (requested === String(selectedReplayPlayer.value)) {
      playerTimelineSamples.value = [];
      playerTimelineMarkers.value = [];
      playerUnknownSegments.value = [{ from: 0, to: duration.value }];
      error.value = cause.message;
    }
  } finally {
    if (requested === String(selectedReplayPlayer.value)) playerTimelineLoading.value = false;
  }
}

async function loadFrameWindow(anchor, layer) {
  if (!selectedCapture.value) return;
  const start = Math.max(0, Math.floor(Math.max(0, anchor) / 10_000) * 10_000);
  if (start === frameWindowFrom && layer === frameWindowFloor) { applyFrameAt(anchor); return; }
  const key = `${selectedCapture.value}:${start}:${layer}`;
  const cachedFrames = frameWindowCache.get(key);
  if (cachedFrames) {
    frameWindowCache.delete(key);
    frameWindow.value = cachedFrames;
    frameWindowFrom = start;
    frameWindowFloor = layer;
    applyFrameAt(anchor);
    prefetchFrameWindow(start + 10_000, layer, selectedCapture.value);
    return;
  }
  if (framePendingKey === key) return;
  framePendingKey = key;
  const requestId = ++frameRequest;
  const captureId = selectedCapture.value;
  try {
    const end = Math.min(duration.value, start + 10_000);
    const response = await fetch(`/api/replay/${captureId}/frames.json?from=${start}&to=${end}&floor=${layer}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Replay frame window could not be loaded.');
    if (requestId !== frameRequest || captureId !== selectedCapture.value || layer !== floor.value - 1) {
      if (framePendingKey === key) framePendingKey = '';
      return;
    }
    frameWindow.value = data.frames || [];
    frameWindowFrom = start;
    frameWindowFloor = layer;
    framePendingKey = '';
    prefetchFrameWindow(start + 10_000, layer, captureId);
    const currentPosition = position.value;
    if (currentPosition >= start && currentPosition <= end) applyFrameAt(currentPosition);
    else loadFrameWindow(currentPosition, floor.value - 1);
    if (anchor === 0 && currentFrame.value?.own && floor.value === 1 && currentFrame.value.own.layer > 0) {
      floor.value = currentFrame.value.own.layer + 1;
    }
  } catch (cause) { if (requestId === frameRequest) { framePendingKey = ''; error.value = cause.message; } }
}

async function prefetchFrameWindow(start, layer, captureId) {
  if (!captureId || start >= duration.value || layer !== floor.value - 1) return;
  const key = `${captureId}:${start}:${layer}`;
  if (key === `${selectedCapture.value}:${frameWindowFrom}:${frameWindowFloor}`
    || frameWindowCache.has(key) || framePrefetches.has(key)) return;
  const request = (async () => {
    try {
      const end = Math.min(duration.value, start + 10_000);
      const response = await fetch(`/api/replay/${captureId}/frames.json?from=${start}&to=${end}&floor=${layer}`);
      const data = await response.json();
      if (!response.ok || captureId !== selectedCapture.value || layer !== floor.value - 1) return;
      frameWindowCache.set(key, data.frames || []);
      while (frameWindowCache.size > 2) frameWindowCache.delete(frameWindowCache.keys().next().value);
    } catch { /* Playback can request the window normally if prefetch fails. */ }
    finally { framePrefetches.delete(key); }
  })();
  framePrefetches.set(key, request);
  await request;
}

function applyFrameAt(target) {
  if (!frameWindow.value.length) return;
  let low = 0, high = frameWindow.value.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (frameWindow.value[middle].t <= target) low = middle + 1;
    else high = middle;
  }
  const selected = frameWindow.value[Math.max(0, low - 1)] || frameWindow.value[0];
  const previous = currentFrame.value;
  const changed = selected !== previous;
  const priorPlayer = previous?.own;
  currentFrame.value = selected;
  entities.value = selected.own && ownCharacter.value != null
    ? new Map([[ownCharacter.value, { id: ownCharacter.value, layer: selected.own.layer, x: selected.own.x, y: selected.own.y, definition: 'Character.Player' }]])
    : new Map();
  const trackedPlayer = selectedReplayPlayer.value ? trackedPlayerPosition.value : selected.own;
  if (followPlayer.value && trackedPlayer) {
    const playerFloor = trackedPlayer.layer + 1;
    if (floor.value !== playerFloor) { floor.value = playerFloor; return; }
    if (changed || !priorPlayer || priorPlayer.layer !== trackedPlayer.layer || priorPlayer.x !== trackedPlayer.x || priorPlayer.y !== trackedPlayer.y) centerOnPlayer();
  }
  if (changed) scheduleDraw();
}

function updateEntities(target) {
  const nextPosition = Math.max(0, Math.min(target, duration.value));
  updatePlayerCallout(nextPosition);
  position.value = nextPosition;
  ensureEventWindow(position.value);
  if (frameWindowFloor !== floor.value - 1 || position.value < frameWindowFrom || position.value > frameWindowFrom + 10_000) {
    loadFrameWindow(position.value, floor.value - 1);
  } else applyFrameAt(position.value);
}

function scheduleDraw() {
  if (drawTimer) return;
  const delay = Math.max(0, 1000 / 30 - (performance.now() - lastDrawAt));
  drawTimer = setTimeout(() => {
    drawTimer = null;
    lastDrawAt = performance.now();
    draw();
  }, delay);
}

function updatePlayerCallout(nextPosition) {
  if (nextPosition < previousCalloutPosition) {
    visiblePlayerCallout.value = null;
    if (calloutTimeout) clearTimeout(calloutTimeout);
    calloutTimeout = null;
    previousCalloutPosition = nextPosition;
    let low = 0, high = playerActions.value.length;
    while (low < high) {
      const middle = (low + high) >>> 1;
      if (playerActions.value[middle].at <= nextPosition) low = middle + 1;
      else high = middle;
    }
    playerActionIndex = low;
    return;
  }
  if (actionCallouts.value) {
    let latest = null;
    while (playerActionIndex < playerActions.value.length && playerActions.value[playerActionIndex].at <= nextPosition) {
      const action = playerActions.value[playerActionIndex++];
      if (action.at > previousCalloutPosition) latest = action;
    }
    if (latest) {
      visiblePlayerCallout.value = latest;
      if (calloutTimeout) clearTimeout(calloutTimeout);
      calloutTimeout = setTimeout(() => { visiblePlayerCallout.value = null; calloutTimeout = null; }, 2_000);
    }
  }
  previousCalloutPosition = nextPosition;
}

function formatEventDetails(details) {
  if (typeof details === 'string') return details;
  const labels = { entity_name: 'Object', definition: 'Object', ammo_definition: 'Ammo', gun_definition: 'Weapon', explosion_name: 'Explosion', explosion_definition: 'Effect index', explosion_effect_index: 'Effect index', rounds: 'Rounds', amount_u: 'Amount', holder: 'Holder', slot: 'Slot', life: 'Life state', systemic: 'Systemic health', organs: 'Organs', limbs: 'Body parts', phase: 'Phase' };
  return Object.entries(details || {}).filter(([key]) => key !== 'item_reference_id' && key !== 'explosion_effect'
    && !(key === 'explosion_definition' && details.explosion_name))
    .map(([key, value]) => `${labels[key] || key.replaceAll('_', ' ')}: ${typeof value === 'string' ? value : JSON.stringify(value)}`).join(' · ');
}

function eventItemHref(details) {
  const slug = itemReferences.value.get(details?.item_reference_id);
  return slug ? makeGruntzMapperItemUrl(slug) : '';
}

function openCapturedLoadout() {
  const player = characterDetails.value?.player;
  if (!player?.loadoutId) return;
  const url = makeGruntzMapperLoadoutUrl(player.loadoutId, {
    map: activeMapId.value,
    mode: capture.value?.modeId,
    replayImportData: encodeReplayLoadout({ player, capturedAt: characterDetails.value.at }),
  });
  window.open(url, '_blank', 'noopener');
}

function centerOnPlayer() {
  const player = trackedPlayerPosition.value;
  if (!player || !map.value || !viewport.value) return;
  floor.value = player.layer + 1;
    const scale = Math.min(viewport.value.clientWidth / map.value.width, viewport.value.clientHeight / map.value.height) * zoom.value;
  pan.value = { x: (map.value.width / 2 - player.x - 0.5) * scale, y: (map.value.height / 2 - player.y - 0.5) * scale };
}

function toggleFollow() {
  followPlayer.value = !followPlayer.value;
  if (followPlayer.value) { centerOnPlayer(); scheduleDraw(); }
}

function togglePanMode() {
  panMode.value = !panMode.value;
  if (panMode.value) { targeting.value = false; contentsTargeting.value = false; terrainTargeting.value = false; }
}

function toggleTargeting() {
  targeting.value = !targeting.value;
  if (targeting.value) { panMode.value = false; contentsTargeting.value = false; terrainTargeting.value = false; }
  targetTile.value = null;
  targetContents.value = null;
  targetRequest++;
}

function toggleContentsTargeting() {
  contentsTargeting.value = !contentsTargeting.value;
  if (contentsTargeting.value) { panMode.value = false; targeting.value = false; terrainTargeting.value = false; }
  targetTile.value = null;
  targetContents.value = null;
  targetRequest++;
}

function toggleTerrainTargeting() {
  terrainTargeting.value = !terrainTargeting.value;
  if (terrainTargeting.value) { panMode.value = false; targeting.value = false; contentsTargeting.value = false; }
  targetTile.value = null;
  targetContents.value = null;
  targetRequest++;
}

function clearTarget() { targetTile.value = null; targetEvents.value = []; targetContents.value = null; targetRequest++; }

async function openCharacter(player) {
  closeItemTrace();
  selectedPlayer.value = player;
  characterDetails.value = null;
  characterError.value = '';
  characterLoading.value = true;
  try {
    const response = await fetch(`/api/replay/${selectedCapture.value}/characters/${encodeURIComponent(player.entity)}.json?at=${targetAt.value}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Character details could not be loaded.');
    if (selectedPlayer.value?.entity === player.entity) characterDetails.value = data;
  } catch (cause) { characterError.value = cause.message; }
  finally { if (selectedPlayer.value?.entity === player.entity) characterLoading.value = false; }
}

function closeCharacter() {
  selectedPlayer.value = null;
  characterDetails.value = null;
  characterError.value = '';
}

function isTraceableItem(entry) {
  if (!Array.isArray(entry)) return entry?.entity != null && /^(?:Obj\.|Item\.)/.test(entry?.definition || '');
  const definition = entry?.[6]?.entity_name || entry?.[6]?.entity_definition_name || '';
  return entry?.[2] != null && /^(?:Obj\.|Item\.)/.test(definition);
}

async function traceItem(entry) {
  if (!isTraceableItem(entry)) return;
  const entity = Array.isArray(entry) ? entry[2] : entry.entity;
  const at = Array.isArray(entry) ? entry[0] : targetAt.value;
  closeCharacter();
  const requestId = ++itemTraceRequest;
  selectedItemTrace.value = null;
  itemTraceError.value = '';
  itemTraceLoading.value = true;
  try {
    const response = await fetch(`/api/replay/${selectedCapture.value}/items/${encodeURIComponent(entity)}.json?at=${at}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Item history could not be loaded.');
    if (requestId === itemTraceRequest) selectedItemTrace.value = data;
  } catch (cause) { if (requestId === itemTraceRequest) itemTraceError.value = cause.message; }
  finally { if (requestId === itemTraceRequest) itemTraceLoading.value = false; }
}

function closeItemTrace() {
  itemTraceRequest++;
  selectedItemTrace.value = null;
  itemTraceError.value = '';
  itemTraceLoading.value = false;
}

function shortItemName(definition) {
  return String(definition || 'Unknown item').split('.').slice(-2).join(' · ');
}

function replayUnitStateLabel(state) {
  if (['Downed', 'Critical', 'Unconscious', 'KnockedOut'].includes(state)) return 'Downed';
  if (state === 'Dead') return 'Dead';
  return state === 'Alive' ? 'Alive' : 'State not captured';
}
function replayUnitTeamLabel(team) {
  return team === 'own' ? 'You' : team === 'enemy' ? 'Enemy' : team === 'guard' ? 'Extraction guard'
    : team === 'unknown' ? 'Unidentified entity' : 'Friendly';
}

function itemHolderLabel(entity) {
  return selectedItemTrace.value?.lineage.find((entry) => entry.entity === String(entity))?.name
    || selectedItemTrace.value?.lineage.find((entry) => entry.entity === String(entity))?.definition
    || `entity ${entity}`;
}

function itemEventDescription(event) {
  if (event.event === 'Spawn') return `Spawned in ${event.holder == null ? 'the world' : itemHolderLabel(event.holder)}.`;
  if (event.event === 'Containment') return event.holder == null
    ? 'Released into the world.' : `Placed inside ${itemHolderLabel(event.holder)}.`;
  if (event.event === 'DefChange') return `Changed to ${shortItemName(event.definition)}.`;
  if (event.event === 'NameDelta') return `Container label set to “${event.name}”.`;
  if (event.event === 'Throw') return event.to_x != null ? `Thrown from ${event.from_x}, ${event.from_y} to ${event.to_x}, ${event.to_y}.` : 'Thrown.';
  if (event.event === 'Parachuting') return 'Parachute activity recorded.';
  if (event.event === 'Despawn') return 'Removed from the captured world.';
  return event.event;
}

function formatCharacterState(health, compactHealth, needs, appearance) {
  const details = [];
  if (health) details.push(`Detailed health\n${JSON.stringify(health, null, 2)}`);
  if (compactHealth) details.push(`Latest compact health\n${JSON.stringify(compactHealth, null, 2)}`);
  if (needs) details.push(`Needs\n${JSON.stringify(needs, null, 2)}`);
  if (appearance) details.push(`Appearance and limbs\n${JSON.stringify(appearance, null, 2)}`);
  return details.join('\n\n') || 'No health or status details were captured.';
}

function timelineLane(index) { return timelineLanes.value[index]?.lane ?? index % 4; }
function timelineIcon(marker) {
  if (marker.category === 'medical' || marker.category === 'player-medical') return 'medical_services';
  if (marker.category === 'player' && /Parachut/i.test(marker.kind)) return 'paragliding';
  if (marker.category === 'player') return 'person';
  if (/Extraction|Round ends/i.test(marker.kind)) return 'flight_takeoff';
  if (/Prep/i.test(marker.kind)) return 'flag';
  return 'schedule';
}
function timelineMarkerStyle(marker) {
  const percent = duration.value ? Math.max(0, Math.min(100, marker.at / duration.value * 100)) : 0;
  return { left: `calc(${percent}% + ${8 - percent * 0.16}px)` };
}
function timelineChipStyle(marker, index) {
  const percent = duration.value ? marker.at / duration.value * 100 : 0;
  const transform = percent < 10 ? 'translateX(0)' : percent > 90 ? 'translateX(-100%)' : 'translateX(-50%)';
  return { ...timelineMarkerStyle(marker), '--timeline-lane': timelineLane(index), transform };
}

function inspectTile(clientX, clientY) {
  if ((!targeting.value && !contentsTargeting.value && !terrainTargeting.value) || !map.value || !viewport.value) return;
  const box = viewport.value.getBoundingClientRect();
  const width = viewport.value.clientWidth, height = viewport.value.clientHeight;
  const scale = Math.min(width / map.value.width, height / map.value.height) * zoom.value;
  const mapWidth = map.value.width * scale, mapHeight = map.value.height * scale;
  const left = (width - mapWidth) / 2 + pan.value.x, top = (height - mapHeight) / 2 + pan.value.y;
  const markerSize = Math.max(5, Math.min(10, scale * 0.38));
  const x = Math.floor((clientX - box.left - left) / scale), y = Math.floor((clientY - box.top - top) / scale);
  if (x < 0 || y < 0 || x >= map.value.width || y >= map.value.height) return;
  targetTile.value = { x, y, floor: floor.value };
  targetAt.value = position.value;
  targetEvents.value = [];
  targetContents.value = null;
  if (contentsTargeting.value || terrainTargeting.value) loadTileContents();
  else loadTargetEvents();
}

async function loadTileContents() {
  if (!targetTile.value || !selectedCapture.value) return;
  const requestId = ++targetRequest;
  targetLoading.value = true;
  const { x, y, floor: selectedFloor } = targetTile.value;
  try {
    const response = await fetch(`/api/replay/${selectedCapture.value}/tile-contents.json?floor=${selectedFloor}&x=${x}&y=${y}&at=${targetAt.value}`);
    const data = await response.json();
    if (requestId !== targetRequest || !response.ok) return;
    targetContents.value = data;
  } catch { targetContents.value = null; }
  finally { if (requestId === targetRequest) targetLoading.value = false; }
}

async function loadTargetEvents() {
  if (!targetTile.value || !selectedCapture.value) return;
  const requestId = ++targetRequest;
  targetLoading.value = true;
  const from = Math.max(0, targetAt.value - 30_000);
  try {
    const response = await fetch(`/api/replay/${selectedCapture.value}/events.json?from=${from}&to=${targetAt.value}`);
    const data = await response.json();
    if (requestId !== targetRequest || !response.ok) return;
    targetEvents.value = (data.events || []).filter((event) => event[3] === targetTile.value.floor - 1 && event[4] === targetTile.value.x && event[5] === targetTile.value.y).reverse();
  } catch { targetEvents.value = []; }
  finally { if (requestId === targetRequest) targetLoading.value = false; }
}

function seek(value) { updateEntities(Number(value) || 0); }
function step(direction) { seek(Math.max(0, Math.min(duration.value, position.value + direction * 200))); }
function beginTimelineSeek() {
  if (scrubberSeeking) return;
  scrubberSeeking = true;
  scrubberWasPlaying = playing.value;
  playing.value = false;
}
function endTimelineSeek() {
  if (!scrubberSeeking) return;
  scrubberSeeking = false;
  if (scrubberWasPlaying) {
    previousFrame = 0;
    playing.value = true;
  }
  scrubberWasPlaying = false;
}
function jumpFromTimeline(value) {
  const resume = playing.value;
  playing.value = false;
  seek(value);
  if (resume) requestAnimationFrame(() => {
    previousFrame = 0;
    playing.value = true;
  });
}

function drawUnitMarkers(context, units, deadMarkers, ownPosition, layer, left, top, scale, focusedEntity) {
  const groups = new Map();
  for (const unit of units || []) {
    const [entity, x, y, unitLayer, , name, , team, state, rosterFlags, loadoutId, alpha = 1] = unit;
    if (unitLayer !== layer || !Number.isFinite(x) || !Number.isFinite(y)) continue;
    const key = `${x}:${y}`;
    if (!groups.has(key)) groups.set(key, { x, y, states: [] });
    const focused = (ownCharacter.value != null && String(entity) === String(ownCharacter.value))
      || (focusedEntity != null && String(entity) === String(focusedEntity));
    const color = focused ? '#44ee87' : team === 'own' ? '#44ee87' : team === 'enemy' ? '#ff6268' : team === 'guard' ? '#c77dff'
      : team === 'unknown' ? '#aeb7ac' : '#62aaff';
    const isErt = isErtUnit({ loadoutId, name });
    const player = focused || team === 'own' || team === 'friendly';
    groups.get(key).states.push({ state: state || 'Unknown', color, alpha, focused, player,
      priority: focused ? 0 : player ? 1 : team === 'enemy' ? 3 : 2,
      greenSprout: Boolean(Number(rosterFlags || 0) & 1), isErt });
  }
  for (const marker of deadMarkers || []) {
    if (marker.layer !== layer || !Number.isFinite(marker.x) || !Number.isFinite(marker.y)) continue;
    const key = `${marker.x}:${marker.y}`;
    if (!groups.has(key)) groups.set(key, { x: marker.x, y: marker.y, states: [] });
    if (!marker.player) {
      groups.get(key).states.push({ state: 'Dead', color: '#ff6268', alpha: marker.alpha ?? 1,
        enemyDeath: true, priority: 4 });
      continue;
    }
    const focused = (ownCharacter.value != null && String(marker.entity) === String(ownCharacter.value))
      || (focusedEntity != null && String(marker.entity) === String(focusedEntity));
    groups.get(key).states.push({ state: 'Dead', color: focused ? '#44ee87' : '#62aaff', alpha: marker.alpha ?? 1,
      focused, player: true, priority: focused ? 0 : 1 });
  }
  if (ownPosition?.layer === layer && Number.isFinite(ownPosition.x) && Number.isFinite(ownPosition.y)) {
    const key = `${ownPosition.x}:${ownPosition.y}`;
    if (!groups.has(key)) groups.set(key, { x: ownPosition.x, y: ownPosition.y, states: [] });
    groups.get(key).states.push({ state: 'Alive', color: '#44ee87', focused: true, player: true, priority: 0 });
  }
  for (const group of groups.values()) {
    const count = group.states.length;
    const states = [...group.states].sort((left, right) => left.priority - right.priority).slice(0, 3);
    const offsets = count === 1 ? [[0, 0]] : count === 2 ? [[-.18, .1], [.18, -.1]] : [[0, -.2], [-.2, .16], [.2, .16]];
    const radius = scale * (count === 1 ? .46 : .36);
    const renderStates = states.map((unit, index) => ({ unit, index })).sort((left, right) => right.unit.priority - left.unit.priority);
    renderStates.forEach(({ unit, index }) => {
      if (unit.enemyDeath) return;
      const [dx, dy] = offsets[index];
      const x = left + (group.x + .5 + dx) * scale;
      const y = top + (group.y + .5 + dy) * scale;
      context.globalAlpha = unit.alpha ?? 1;
      context.beginPath(); context.arc(x, y, radius, 0, Math.PI * 2);
      const downed = unit.state === 'Downed';
      const dead = unit.state === 'Dead';
      const markerColor = (downed || dead) && unit.color === '#44ee87' && !unit.focused ? '#62aaff' : unit.color;
      context.fillStyle = markerColor;
      context.fill(); context.lineWidth = Math.max(1, scale * .08); context.strokeStyle = '#07100a'; context.stroke();
      if (downed || dead) {
        context.beginPath();
        context.moveTo(x - radius * .62, y + radius * .62);
        context.lineTo(x + radius * .62, y - radius * .62);
        if (dead) {
          context.moveTo(x - radius * .62, y - radius * .62);
          context.lineTo(x + radius * .62, y + radius * .62);
        }
        context.lineWidth = Math.max(2, scale * .11);
        context.strokeStyle = '#ffe34d';
        context.lineCap = 'round';
        context.stroke();
      } else if (unit.state === 'Unknown') {
        context.beginPath(); context.arc(x, y, radius * .8, 0, Math.PI * 2);
        context.lineWidth = Math.max(1, scale * .06); context.setLineDash([Math.max(1, scale * .07), Math.max(1, scale * .05)]);
        context.strokeStyle = '#e6eee3'; context.stroke(); context.setLineDash([]);
      }
      if (count === 1 && unit.greenSprout && unit.color === '#62aaff') {
        context.strokeStyle = '#9be78c'; context.fillStyle = '#9be78c'; context.lineWidth = Math.max(1, scale * .055);
        context.beginPath(); context.moveTo(x, y + radius * .55); context.lineTo(x, y - radius * .48); context.stroke();
        context.beginPath(); context.ellipse(x - radius * .25, y - radius * .12, radius * .28, radius * .15, -Math.PI / 5, 0, Math.PI * 2); context.fill();
        context.beginPath(); context.ellipse(x + radius * .22, y - radius * .34, radius * .25, radius * .14, Math.PI / 5, 0, Math.PI * 2); context.fill();
      }
      if (unit.isErt && unit.color === '#62aaff') {
        context.beginPath(); context.moveTo(x - radius * .68, y + radius * .68); context.lineTo(x + radius * .68, y - radius * .68);
        context.lineWidth = Math.max(1.5, scale * .09); context.strokeStyle = '#c77dff'; context.stroke();
      }
      context.globalAlpha = 1;
    });
  }
}

function draw() {
  const element = canvas.value;
  const area = viewport.value;
  if (!element || !area || !map.value) return;
  const width = area.clientWidth, height = area.clientHeight;
  if (width <= 0 || height <= 0) return;
  const ratio = Math.max(0.5, Math.min(window.devicePixelRatio || 1, 2, 8192 / width, 8192 / height));
  const pixelWidth = Math.round(width * ratio), pixelHeight = Math.round(height * ratio);
  if (element.width !== pixelWidth || element.height !== pixelHeight) {
    element.width = pixelWidth;
    element.height = pixelHeight;
  }
  const context = element.getContext('2d');
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.imageSmoothingEnabled = false;
  context.clearRect(0, 0, width, height);
  const scale = Math.min(width / map.value.width, height / map.value.height) * zoom.value;
  const mapWidth = map.value.width * scale, mapHeight = map.value.height * scale;
  const left = (width - mapWidth) / 2 + pan.value.x, top = (height - mapHeight) / 2 + pan.value.y;
  if (targetTile.value && targetTile.value.floor === floor.value) {
    const x = left + targetTile.value.x * scale, y = top + targetTile.value.y * scale;
    context.fillStyle = '#60ed8b22'; context.fillRect(x, y, scale, scale);
    context.strokeStyle = '#72f09a'; context.lineWidth = Math.max(2, scale * 0.1); context.strokeRect(x + 1, y + 1, scale - 2, scale - 2);
  }
  const overlay = overlayImage(currentFrame.value?.svg || '');
  if (overlay?.complete && overlay.naturalWidth) lastReadyOverlay = overlay;
  const visibleOverlay = overlay?.complete && overlay.naturalWidth ? overlay : lastReadyOverlay;
  if (visibleOverlay?.complete && visibleOverlay.naturalWidth) context.drawImage(visibleOverlay, left, top, mapWidth, mapHeight);
  drawUnitMarkers(context, currentFrame.value?.units, currentFrame.value?.deadMarkers, currentFrame.value?.own,
    floor.value - 1, left, top, scale, selectedReplayPlayer.value);
  if (selectedReplayPlayer.value && trackedPlayerPosition.value
    && !(currentFrame.value?.players || []).some((player) => String(player.entity) === String(selectedReplayPlayer.value))
    && trackedPlayerPosition.value.layer === floor.value - 1) {
    const tracked = trackedPlayerPosition.value;
    const x = left + (tracked.x + 0.5) * scale, y = top + (tracked.y + 0.5) * scale;
    context.beginPath(); context.arc(x, y, Math.max(4, markerSize), 0, Math.PI * 2);
    context.fillStyle = '#44ee87'; context.fill(); context.lineWidth = 2; context.strokeStyle = '#e8f3ff'; context.stroke();
  }
  if (selectedEvent.value && selectedEvent.value[3] === floor.value - 1 && selectedEvent.value[4] != null && selectedEvent.value[5] != null) {
    const x = left + (selectedEvent.value[4] + 0.5) * scale, y = top + (selectedEvent.value[5] + 0.5) * scale;
    context.beginPath(); context.arc(x, y, Math.max(9, markerSize + 6), 0, Math.PI * 2);
    context.strokeStyle = '#fff19a'; context.lineWidth = 3; context.stroke();
  }
}

function paddedDamage(value) { return (Number.isFinite(value) ? value : 0).toFixed(1); }
function paddedHealth(value) { const numeric = Number.isFinite(value) ? value : 0; return `${numeric >= 0 ? '+' : '-'}${Math.abs(numeric).toFixed(1)}%`; }
function formatActionLabel(label) {
  return String(label || '').replace(/(?:Obj|Item)\.Item\.[\w.]+/g, (definition) => definition.split('.').at(-1).replaceAll('_', ' '));
}

function inspectEvent(event) {
  playing.value = false;
  selectedEvent.value = event;
  selectedEventDetails.value = event[6] || null;
  if (event[3] != null && event[4] != null && event[5] != null && map.value && viewport.value) {
    floor.value = Math.max(1, Math.min(map.value.layers, event[3] + 1));
  const scale = Math.min(viewport.value.clientWidth / map.value.width, viewport.value.clientHeight / map.value.height) * zoom.value;
    pan.value = { x: (map.value.width / 2 - event[4] - 0.5) * scale, y: (map.value.height / 2 - event[5] - 0.5) * scale };
  }
  seek(event[0]);
}

function overlayImage(svg) {
  if (!svg) return null;
  if (svgImageCache.has(svg)) return svgImageCache.get(svg);
  const image = new Image();
  const attachSvg = (source) => {
    const objectUrl = URL.createObjectURL(new Blob([source], { type: 'image/svg+xml' }));
    image.onload = () => { URL.revokeObjectURL(objectUrl); scheduleDraw(); };
    image.onerror = () => { URL.revokeObjectURL(objectUrl); scheduleDraw(); };
    image.src = objectUrl;
  };
  const atlasPaths = [...new Set([...svg.matchAll(/href="(\/api\/atlas\/(\d+)\.png)"/g)].map((match) => match[1]))];
  if (!atlasPaths.length) attachSvg(svg);
  else {
    Promise.all(atlasPaths.map(async (atlasPath) => {
      if (!atlasDataUrlCache.has(atlasPath)) {
        atlasDataUrlCache.set(atlasPath, fetch(atlasPath).then((response) => {
          if (!response.ok) throw new Error(`Replay atlas request failed (${response.status}).`);
          return response.blob();
        }).then((blob) => new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(reader.error || new Error('Could not read replay atlas image.'));
          reader.readAsDataURL(blob);
        })));
      }
      return [atlasPath, await atlasDataUrlCache.get(atlasPath)];
    })).then((sources) => {
      const inlineSvg = sources.reduce((source, [atlasPath, dataUrl]) => source.replaceAll(`href="${atlasPath}"`, `href="${dataUrl}"`), svg);
      attachSvg(inlineSvg);
    }).catch((error) => {
      console.error('Could not load replay vehicle artwork:', error);
      attachSvg(svg);
    });
  }
  svgImageCache.set(svg, image);
  if (svgImageCache.size > 100) svgImageCache.delete(svgImageCache.keys().next().value);
  return image;
}

function formatTime(milliseconds) {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}
function formatBytes(bytes) { return bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${(bytes / 1e6).toFixed(0)} MB`; }
function playerNameById(id) {
  return capturesPlayers.value?.find?.((player) => Number(player.playerId) === Number(id))?.name
    || roundEndSummary.value?.manifest?.find?.((player) => Number(player.playerId) === Number(id))?.name
    || `Player ${id}`;
}
function formatPercent(value) { return value != null && Number.isFinite(Number(value)) ? `${Number(value).toFixed(1)}%` : 'Not recorded'; }
const capturesPlayers = computed(() => playerOptions.value.map((option) => {
  const id = option.value;
  return { playerId: Number(option.label.match(/#(\d+)$/)?.[1]), name: option.label.replace(/ · #\d+$/, ''), entity: id };
}));
const roundStats = ['Kills', 'Friendly fire dealt', 'Friendly fire taken', 'Melee damage dealt', 'Melee damage taken', 'Revives', 'Distance (tiles)', 'Money raised', 'Rounds fired', 'Surgeries', 'Food cooked', 'Medicine produced', 'Tiles cleaned', 'Cremations', 'Close-call revives', 'Xenos killed', 'Facehuggers taken', 'Barricades built', 'Slot jackpots', 'Closet time', 'Tiles legless', 'Downed tiles dragged', 'Lightning strikes', 'Headshots', 'PAVN killed', 'Fulton recoveries', 'Flight time', 'Sandbags filled', 'Vehicle kills', 'Trenches dug', 'Vehicle repairs', 'Headshot kills', 'Melee kills', 'Armor time', 'Concrete trenches', 'Concrete sandbags', 'Fractures set', 'Internal bleeds cured', 'Organs repaired', 'Supported vehicle kills', 'Ground vehicle kills', 'Supported ground vehicle kills', 'Anomalies contained', 'Queens killed', 'Limbs reattached', 'Supply spent', 'Hidden time', 'Tier 1 food cooked', 'Tier 2 food cooked', 'Tier 3 food cooked', 'Commends', 'Cold-weather time', 'Jungle time'];
function roundStatName(index) { return roundStats[index] || `Stat ${index + 1}`; }
function formatRoundStat(index, value) { return [1, 2, 3, 4, 10, 11, 30, 47, 48, 49].includes(index) ? `${(value / 100).toFixed(2)}` : [19, 26, 33, 46, 51].includes(index) ? `${Math.floor(value / 60)}m ${value % 60}s` : String(value); }
function zoomAt(clientX, clientY, multiplier) {
  if (!map.value || !viewport.value) return;
  const bounds = viewport.value.getBoundingClientRect();
  const width = viewport.value.clientWidth, height = viewport.value.clientHeight;
  const cursorX = clientX - bounds.left, cursorY = clientY - bounds.top;
  const oldTile = Math.min(width / map.value.width, height / map.value.height) * zoom.value;
  const left = (width - map.value.width * oldTile) / 2 + pan.value.x;
  const top = (height - map.value.height * oldTile) / 2 + pan.value.y;
  const anchorX = (cursorX - left) / oldTile, anchorY = (cursorY - top) / oldTile;
  const nextZoom = Math.max(1, Math.min(8, zoom.value * multiplier));
  if (nextZoom === zoom.value) return;
  const nextTile = Math.min(width / map.value.width, height / map.value.height) * nextZoom;
  zoom.value = nextZoom;
  if (nextZoom === 1) pan.value = { x: 0, y: 0 };
  else pan.value = {
    x: cursorX - anchorX * nextTile - (width - map.value.width * nextTile) / 2,
    y: cursorY - anchorY * nextTile - (height - map.value.height * nextTile) / 2,
  };
  if (followPlayer.value) centerOnPlayer();
  scheduleDraw();
}
function zoomAtCenter(multiplier) {
  const bounds = viewport.value?.getBoundingClientRect();
  if (bounds) zoomAt(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2, multiplier);
}
function resetView() { zoom.value = 1; pan.value = { x: 0, y: 0 }; if (followPlayer.value) centerOnPlayer(); scheduleDraw(); }
function zoomMap(event) {
  if (event.target instanceof Element && event.target.closest('.replay-tile-inspector,.replay-character-detail,.replay-item-detail,.replay-log,.replay-event-detail')) return;
  event.preventDefault();
  zoomAt(event.clientX, event.clientY, event.deltaY < 0 ? 1.12 : 0.9);
}
function sendMapView(force = false) {
  const elapsed = performance.now() - lastMapViewAt;
  if (!force && elapsed < 1000 / 30) {
    if (!mapViewTimer) mapViewTimer = setTimeout(() => {
      mapViewTimer = null;
      sendMapView(true);
    }, 1000 / 30 - elapsed);
    return;
  }
  if (mapViewTimer) { clearTimeout(mapViewTimer); mapViewTimer = null; }
  lastMapViewAt = performance.now();
  const currentPan = pan.value;
  baseMapFrame.value?.contentWindow?.postMessage({
    type: 'gruntz-replay-map-view', mapId: activeMapId.value,
    floor: floor.value, zoom: zoom.value, pan: { x: currentPan.x, y: currentPan.y },
  }, window.location.origin);
}
function receiveBaseMapMessage(event) {
  if (event.source !== baseMapFrame.value?.contentWindow || event.origin !== window.location.origin) return;
  if (event.data?.type === 'gruntz-replay-map-ready') sendMapView(true);
}
function startPan(event) {
  if (event.target.closest('.replay-map-tools,.replay-tile-inspector,.replay-character-detail,.replay-target-hint,.replay-legend,.replay-map-caption')) return;
  drag = { id: event.pointerId, x: event.clientX, y: event.clientY, panX: pan.value.x, panY: pan.value.y, moved: false };
  viewport.value?.setPointerCapture(event.pointerId);
}
function movePan(event) {
  if (!drag || drag.id !== event.pointerId) return;
  const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
  if (Math.hypot(dx, dy) > 5) {
    drag.moved = true;
    if (panMode.value && !drag.wasPlaying) {
      drag.wasPlaying = playing.value;
      if (drag.wasPlaying) playing.value = false;
    }
  }
  if (panMode.value && drag.moved) {
    followPlayer.value = false;
    pan.value = { x: drag.panX + dx, y: drag.panY + dy };
    scheduleDraw();
  }
}
function endPan(event) {
  if (drag?.id !== event.pointerId) return;
  const current = drag;
  drag = null;
  if (current.wasPlaying) {
    previousFrame = 0;
    playing.value = true;
  }
  if (!current.moved && (targeting.value || contentsTargeting.value || terrainTargeting.value)) inspectTile(event.clientX, event.clientY);
}

function animate(now) {
  if (playing.value) {
    if (!previousFrame) {
      playbackCursor = position.value;
      lastPlaybackUpdate = now;
    } else playbackCursor += (now - previousFrame) * speed.value;
    previousFrame = now;
    const frameInterval = 1000 / Math.min(40, 5 * speed.value);
    if (playbackCursor >= duration.value) {
      updateEntities(duration.value);
      playing.value = false;
    } else if (now - lastPlaybackUpdate >= frameInterval) {
      updateEntities(playbackCursor);
      lastPlaybackUpdate = now;
    }
  } else {
    previousFrame = 0;
    lastPlaybackUpdate = 0;
  }
  frame = requestAnimationFrame(animate);
}

watch(actionCallouts, (enabled) => {
  if (!enabled) {
    visiblePlayerCallout.value = null;
    if (calloutTimeout) clearTimeout(calloutTimeout);
  }
});

watch(floor, (nextFloor) => {
  if (followPlayer.value) {
    const player = trackedPlayerPosition.value;
    if (player && nextFloor !== player.layer + 1) { floor.value = player.layer + 1; return; }
  }
  frameWindowFrom = -1;
  frameWindowCache.clear();
  framePrefetches.clear();
  lastReadyOverlay = null;
  loadFrameWindow(position.value, nextFloor - 1);
  scheduleDraw();
});
watch(followPlayer, (enabled) => { if (enabled) { centerOnPlayer(); scheduleDraw(); } });
watch(selectedReplayPlayer, (entity) => {
  playerTimelineSamples.value = [];
  playerTimelineMarkers.value = [];
  playerUnknownSegments.value = [];
  playerTimelineLoading.value = false;
  if (entity) loadPlayerTimeline(entity);
  if (followPlayer.value) { centerOnPlayer(); scheduleDraw(); }
});
watch(activeMapId, (nextMapId) => { if (nextMapId) loadMap(nextMapId); });
watch([activeMapId, floor, zoom, () => pan.value.x, () => pan.value.y], () => sendMapView(), { flush: 'post' });
onMounted(async () => {
  window.addEventListener('message', receiveBaseMapMessage);
  fetch('/api/items.json').then((response) => response.ok ? response.json() : null)
    .then((catalog) => { if (catalog?.items) itemReferences.value = new Map(catalog.items.map((item) => [item.id, item.slug])); })
    .catch(() => {});
  try {
    const captureResponse = await fetch('/api/replay/captures.json', { cache: 'no-store' });
    if (!captureResponse.ok) throw new Error('No local replay capture service is available.');
    captures.value = await captureResponse.json();
    selectedCapture.value = captures.value[0]?.id || '';
    if (!captures.value.length) error.value = 'No completed replay artifacts were found in packet-log/captures.';
    await loadCapture();
  } catch (cause) { error.value = cause.message; }
  captureRefreshTimer = setInterval(refreshCaptureList, 10_000);
  resizeObserver = new ResizeObserver(([entry]) => { viewportWidth.value = entry.contentRect.width; if (followPlayer.value) centerOnPlayer(); scheduleDraw(); }); if (viewport.value) resizeObserver.observe(viewport.value);
  frame = requestAnimationFrame(animate);
});
onBeforeUnmount(() => { if (frame) cancelAnimationFrame(frame); if (drawTimer) clearTimeout(drawTimer); if (mapViewTimer) clearTimeout(mapViewTimer); if (calloutTimeout) clearTimeout(calloutTimeout); if (captureRefreshTimer) clearInterval(captureRefreshTimer); resizeObserver?.disconnect(); window.removeEventListener('message', receiveBaseMapMessage); });
</script>

<style scoped>
.replay-page { position: fixed; z-index: 1000; inset: 0; display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr) auto; width: 100%; min-width: 0; overflow: hidden; color: #eaf2e8; background: #0c120d; }
.replay-toolbar { display: flex; min-width: 0; align-items: center; flex-wrap: wrap; gap: 10px; padding: 10px 14px; border-bottom: 1px solid #3e5440; background: #152018; }
.replay-title { display: flex; min-width: 0; align-items: center; gap: 14px; margin-right: auto; }
.replay-capture-size { align-self:center; min-width:0; color:#aebead; font-size:.78rem; font-variant-numeric:tabular-nums; }
.replay-title strong { color: #b7eba8; font-size: 1.12rem; }
.replay-title span { min-width:0; overflow:hidden; color:#afc0ae; font-size:.78rem; text-overflow:ellipsis; white-space:nowrap; }
.replay-toolbar label > span,.replay-clock,.replay-controls p { color: #afc0ae; font-size: .78rem; }
.replay-map-source { align-self: center; color: #c6d5c2; font-size: .8rem; }
.replay-player-picker { flex: 0 1 230px; min-width: 155px; }
.replay-player-picker :deep(.q-field__control) { min-height: 36px; color:#f0f5ed; background:#202d23; }
.replay-player-picker :deep(.q-field__label),.replay-player-picker :deep(.q-field__native),.replay-player-picker :deep(.q-icon) { color:#e8f0e5; }
.replay-follow-gap { color:#f2b8a0; font-size:.72rem; }
.replay-toolbar label { display: flex; align-items:center; gap: 8px; min-width: 110px; }
.replay-toolbar select,.replay-speed select { max-width: min(38vw, 300px); min-height: 36px; padding: 5px 8px; border: 1px solid #4b614e; border-radius: 6px; color: #f0f5ed; background: #202d23; font: inherit; }
.replay-error { align-self: center; color: #ffbf9f; }
.replay-viewport { position: relative; min-width:0; min-height: 0; overflow: hidden; touch-action: none; cursor: grab; }
.replay-viewport:active { cursor: grabbing; }
.replay-viewport.targeting,.replay-viewport.targeting:active { cursor: crosshair; }
.replay-base-map { position:absolute; z-index:0; inset:0; display:block; width:100%; height:100%; border:0; pointer-events:none; }
.replay-viewport canvas { position:absolute; z-index:1; inset:0; display:block; width:100%; height:100%; pointer-events:none; }
.replay-loading { position: absolute; inset: 50% auto auto 50%; transform: translate(-50%, -50%); color: #c9d8c5; }
.replay-map-caption { position: absolute; top: 8px; left: 10px; padding: 5px 8px; border: 1px solid #435645; border-radius: 5px; color: #d9e6d5; background: #101911df; font-size: .78rem; }
.replay-legend { position: absolute; top: 44px; left: 10px; display: flex; gap: 10px; padding: 6px 8px; border: 1px solid #435645; border-radius: 5px; color: #e2ecdf; background: #101911df; font-size: .75rem; }
.replay-legend span { display: inline-flex; align-items: center; gap: 5px; }
.replay-legend i { width: 9px; height: 9px; border: 1px solid #07100a; border-radius: 50%; }
.player-dot { background: #44ee87; }.friendly-dot { background: #62aaff; }.enemy-dot { background: #ff6268; }
.replay-map-tools { position: absolute; z-index: 3; right: 12px; bottom: 12px; display: flex; flex-direction: column; align-items: center; gap: 7px; }
.replay-mode-tools { top:12px; right:12px; bottom:auto; flex-direction:row; }
.replay-camera-tools { right:12px; bottom:12px; }
.replay-map-tool { display: grid; width: 42px; height: 42px; place-items: center; border: 1px solid #789477; border-radius: 50%; color: #f0f5ed; background: #1b281fef; box-shadow: 0 3px 15px #000a; font-size: 21px; cursor: pointer; }
.replay-map-tool .q-icon { font-size: 22px; }
.replay-map-tool.active { border-color: #8dde7c; color: #fff; background: #315a37; box-shadow: 0 0 0 2px #8dde7c66, 0 3px 15px #000a; }
.replay-map-tool:disabled { opacity: .45; cursor: default; }
.replay-action-leader { position:absolute; z-index:4; inset:0; width:100%; height:100%; overflow:visible; pointer-events:none; }
.replay-action-leader line { stroke:#8dde7c; stroke-width:2; vector-effect:non-scaling-stroke; }
.replay-action-leader circle { fill:#8dde7c; stroke:#102015; stroke-width:2; vector-effect:non-scaling-stroke; }
.replay-action-leader.explosion-callout line { stroke:#ff645c; }
.replay-action-leader.explosion-callout circle { fill:#ff645c; }
.replay-action-callout { position:absolute; z-index:5; box-sizing:border-box; max-width:calc(100% - 36px); padding:9px 12px; border:1px solid #8dde7c; border-radius:5px; color:#f3f7ee; background:#111812f5; box-shadow:0 3px 14px #000b; font-weight:700; line-height:1.35; text-align:left; overflow-wrap:anywhere; pointer-events:none; }
.replay-action-callout.explosion-callout { border-color:#ff645c; }
.replay-action-callout.without-anchor { left:50% !important; width:max-content !important; max-width:calc(100% - 36px); transform:translateX(-50%); text-align:center; }
.replay-health-strip { position:absolute; z-index:3; right:50%; bottom:12px; box-sizing:border-box; display:grid; width:min(620px,calc(100% - 150px)); grid-template-columns:repeat(5,minmax(0,1fr)); gap:clamp(6px,1.5vw,18px); padding:8px 14px; transform:translateX(50%); border:1px solid #718873; border-radius:8px; color:#eaf2e8; background:#101911ed; box-shadow:0 3px 14px #0009; font-size:.78rem; pointer-events:none; }
.replay-health-strip span { display:grid; min-width:0; gap:2px; justify-items:center; white-space:nowrap; }
.replay-health-strip strong { display:block; width:8ch; color:#c7f2b6; font-variant-numeric:tabular-nums; text-align:center; white-space:nowrap; }
.replay-target-hint { position: absolute; right: 70px; bottom: 15px; max-width: min(360px, calc(100% - 90px)); padding: 8px 11px; border: 1px solid #789477; border-radius: 8px; color: #eff6eb; background: #142018ed; font-size: .8rem; pointer-events: none; }
.replay-tile-inspector { position: absolute; z-index: 3; left: 12px; bottom: 12px; display: flex; flex-direction: column; width: min(440px, calc(100% - 76px)); max-height: min(60%, 560px); overflow: hidden; border: 1px solid #586f59; border-radius: 9px; color: #eaf2e8; background: #101911f2; box-shadow: 0 6px 28px #0009; backdrop-filter: blur(8px); }
.replay-tile-inspector header { position:relative; z-index:1; display: flex; flex:0 0 auto; align-items: center; justify-content: space-between; gap: 8px; padding: 7px 9px; border-bottom: 1px solid #344b37; color: #c5efa9; background:#101911; }
.replay-tile-inspector header strong { min-width:0; overflow-wrap:anywhere; }
.replay-tile-inspector header small { color:#aebfa9; font-size:.72rem; font-weight:400; }
.replay-tile-inspector-body { min-height:0; flex:1 1 auto; overflow-y:auto; overscroll-behavior:contain; touch-action:pan-y; }
.replay-tile-inspector header button { width: 30px; height: 30px; border: 1px solid #526753; border-radius: 50%; color: #eef4eb; background: #263529; font-size: 1.1rem; cursor: pointer; }
.replay-tile-inspector p { margin: 0; padding: 8px 10px; color: #c5d3c1; font-size: .8rem; }
.replay-tile-inspector ol { display: grid; gap: 4px; margin: 0; padding: 0 7px 8px; list-style: none; }
.replay-tile-inspector li { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 2px 7px; padding: 6px 7px; border-radius: 5px; background: #1a271d; font-size: .75rem; }
.replay-tile-inspector li time { grid-row: span 2; color: #a9bba7; font-variant-numeric: tabular-nums; }
.replay-tile-inspector li strong { color: #d2efc0; }
.replay-tile-inspector li span { grid-column: 1 / -1; color: #b5c4b2; overflow-wrap: anywhere; }
.replay-controls { display: grid; min-width: 0; gap: 7px; padding: 9px 14px max(9px, env(safe-area-inset-bottom)); border-top: 1px solid #3e5440; background: #152018; }
.replay-buttons { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
.replay-buttons button { display:inline-flex; align-items:center; justify-content:center; min-width: 42px; min-height: 36px; padding: 5px 10px; border: 1px solid #536c55; border-radius: 6px; color: #eff5ec; background: #253529; font: inherit; line-height:1; cursor: pointer; }
.replay-buttons button:disabled { opacity: .45; cursor: default; }
.replay-buttons .replay-play { min-width: 76px; color: #122116; background: #a8e99a; border-color: #a8e99a; font-weight: 700; }
.replay-speed { display: flex; align-items: center; gap: 6px; margin-left: 5px; color: #b8c9b5; font-size: .8rem; }
.replay-speed select { min-height: 34px; }
.replay-scrubber { width: 100%; accent-color: #a8e99a; }
.replay-clock { display: flex; justify-content: space-between; gap: 8px; }
.replay-scrubber-wrap { position: relative; box-sizing: border-box; width: 100%; min-width: 0; max-width: 100%; padding: 0; }
.replay-timeline-rail { position:relative; box-sizing:border-box; width:100%; min-width:0; height:134px; margin-top:2px; }
.replay-unknown-span { position:absolute; z-index:0; top:57px; height:12px; box-sizing:border-box; border-top:1px solid #df686b; border-bottom:1px solid #df686b; background:repeating-linear-gradient(135deg,#d3494c55 0 4px,#5a252a88 4px 8px); pointer-events:none; }
.replay-capture-gap-span { position:absolute; z-index:0; top:57px; height:12px; box-sizing:border-box; border-top:1px solid #df686b; border-bottom:1px solid #df686b; background:repeating-linear-gradient(135deg,#d3494c55 0 4px,#5a252a88 4px 8px); pointer-events:none; }
.replay-scrubber { position:absolute; z-index:1; top:62px; left:0; width:100%; height:16px; margin:0; padding:0; appearance:none; background:transparent; cursor:pointer; }
.replay-scrubber::-webkit-slider-runnable-track { height:4px; border-radius:2px; background:#536751; }
.replay-scrubber::-moz-range-track { height:4px; border-radius:2px; background:#536751; }
.replay-scrubber::-webkit-slider-thumb { width:16px; height:16px; margin-top:-6px; appearance:none; border:2px solid #102015; border-radius:50%; background:#a8e99a; }
.replay-scrubber::-moz-range-thumb { width:12px; height:12px; border:2px solid #102015; border-radius:50%; background:#a8e99a; }
.replay-timeline-icon { position:absolute; z-index:2; top:68px; width:15px; height:15px; transform:translate(-50%,-50%); color:#e9bf64; pointer-events:none; filter:drop-shadow(0 1px 1px #07100a); }
.replay-timeline-icon.marker-medical { color:#f07ac3; }
.replay-timeline-stem { position:absolute; z-index:1; width:1px; background:#a9bba788; transform:translateX(-50%); pointer-events:none; }
.replay-timeline-stem.lane-0 { top:25px; height:39px; }
.replay-timeline-stem.lane-1 { top:51px; height:13px; }
.replay-timeline-stem.lane-2 { top:73px; height:21px; }
.replay-timeline-stem.lane-3 { top:73px; height:47px; }
.replay-timeline-chip { position:absolute; z-index:3; display:flex; max-width:min(190px,38vw); min-height:24px; align-items:center; gap:6px; padding:3px 7px; overflow:hidden; border:1px solid #536751; border-radius:4px; color:#e7eee4; background:#202c22; text-align:left; font:inherit; font-size:.69rem; cursor:pointer; transform:translateX(-50%); }
.replay-timeline-chip strong { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.replay-timeline-chip span { flex:0 0 auto; color:#b5c6b1; font-variant-numeric:tabular-nums; }
.replay-timeline-chip:hover,.replay-timeline-chip:focus-visible { border-color:#b7eba8; background:#2d4231; }
.replay-timeline-chip.marker-medical { border-color:#8f4d78; }
.replay-timeline-chip.lane-0 { top:1px; }
.replay-timeline-chip.lane-1 { top:27px; }
.replay-timeline-chip.lane-2 { top:82px; }
.replay-timeline-chip.lane-3 { top:108px; }
.replay-controls p { margin: 0; }
.replay-final-results-button { justify-self:start; padding:7px 12px; border:1px solid #6b8d6c; border-radius:6px; color:#eaf2e8; background:#203224; cursor:pointer; }
.replay-results-backdrop { position:fixed; z-index:1100; inset:0; display:grid; place-items:center; padding:16px; background:#0009; }
.replay-results-panel { display:flex; width:min(820px,100%); max-height:min(85vh,900px); flex-direction:column; overflow:hidden; border:1px solid #657c62; border-radius:9px; color:#eaf2e8; background:#111a13; box-shadow:0 12px 40px #000b; }
.replay-results-panel>header { display:flex; flex:0 0 auto; align-items:center; justify-content:space-between; gap:12px; padding:12px 16px; border-bottom:1px solid #374a38; background:#19251b; }
.replay-results-panel>header div { display:grid; gap:4px; }.replay-results-panel>header strong { color:#c4eeae; font-size:1.08rem; }.replay-results-panel>header span { color:#bbcbb9; font-size:.82rem; }
.replay-results-panel>header button { border:0; color:inherit; background:transparent; font-size:1.5rem; cursor:pointer; }
.replay-results-tabs { display:flex; flex:0 0 auto; gap:5px; padding:8px 12px 0; overflow-x:auto; border-bottom:1px solid #374a38; background:#141f16; overscroll-behavior-inline:contain; }
.replay-results-tabs button { flex:0 0 auto; padding:9px 12px; border:1px solid transparent; border-bottom:0; border-radius:6px 6px 0 0; color:#c3d0c0; background:transparent; cursor:pointer; }
.replay-results-tabs button.active { border-color:#435c45; color:#d8f5cb; background:#1b2a1e; }
.replay-results-tabs button:focus-visible { outline:2px solid #a5de8e; outline-offset:-2px; }
.replay-results-body { display:block; padding:14px; overflow:auto; overscroll-behavior:contain; }
.replay-results-body section { min-width:0; padding:12px; border:1px solid #344936; border-radius:7px; background:#172219; }
.replay-results-body h3 { margin:0 0 9px; color:#b8e9a9; font-size:.95rem; }
.replay-results-incomplete { margin:0 0 8px; color:#e4c27b; font-size:.8rem; }
.replay-results-body dl { display:grid; grid-template-columns:minmax(0,1fr) auto; gap:5px 12px; margin:0; font-variant-numeric:tabular-nums; }.replay-results-body dt { color:#c3d0c0; }.replay-results-body dd { margin:0; text-align:right; }
.replay-results-body ul { display:grid; gap:6px; margin:0; padding:0; list-style:none; }.replay-results-body li { display:flex; flex-wrap:wrap; justify-content:space-between; gap:3px 12px; padding-bottom:5px; border-bottom:1px solid #293a2b; }.replay-results-body li span { color:#c4d0c2; }
.replay-look-row { margin-top:7px; padding:8px; border:1px solid #344936; border-radius:5px; background:#1b281d; }.replay-look-row summary { color:#d2efc0; cursor:pointer; }.replay-look-row pre { max-height:320px; margin:8px 0 0; overflow:auto; color:#cbd9c7; font:.72rem/1.4 ui-monospace,monospace; white-space:pre-wrap; overflow-wrap:anywhere; }
.replay-results-metrics { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; margin:0 0 14px; }
.replay-results-metrics>div { display:grid; gap:4px; min-width:0; padding:10px; border:1px solid #344936; border-radius:6px; background:#1d2a1f; }
.replay-results-metrics span { color:#b9c9b7; font-size:.82rem; }
.replay-results-metrics strong { color:#d7f5c9; font-size:1.04rem; font-variant-numeric:tabular-nums; }
.replay-control-footer { display: flex; align-items: center; justify-content: flex-end; gap: 10px; }
.replay-log-toggle { min-height: 34px; padding: 5px 10px; border: 1px solid #5c775d; border-radius: 6px; color: #e7f2e3; background: #26372a; font: inherit; font-size: .8rem; cursor: pointer; }
.replay-log { position: absolute; z-index: 5; top: 78px; right: 12px; bottom: 126px; display: grid; width: min(430px, 42vw); grid-template-rows: auto auto auto minmax(0, 1fr); overflow: hidden; border: 1px solid #566d58; border-radius: 9px; color: #e9f1e7; background: #101911f2; box-shadow: 0 6px 28px #0009; backdrop-filter: blur(8px); }
.replay-log-content { display: flex; min-height: 0; flex-direction: column; overflow: hidden; }
.replay-log-header { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 9px 10px; border-bottom: 1px solid #3a4c3c; }
.replay-log-header > div { display: grid; gap: 2px; min-width: 0; }
.replay-log-header strong { color: #b8e9a8; }
.replay-log-header span,.replay-log-status { color: #b6c5b3; font-size: .74rem; }
.replay-log-header button { width: 32px; height: 32px; border: 1px solid #526753; border-radius: 5px; color: #eef4eb; background: #263529; font-size: 1.2rem; cursor: pointer; }
.replay-log-navigation { display: flex; justify-content: space-between; gap: 5px; padding: 6px 8px; }
.replay-log-navigation button,.replay-log-more { min-height: 32px; padding: 4px 8px; border: 1px solid #475b49; border-radius: 5px; color: #e6eee3; background: #202d22; font: inherit; font-size: .75rem; cursor: pointer; }
.replay-log-navigation button:disabled { opacity: .4; cursor: default; }
.replay-log-filters { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; padding: 0 8px 8px; }
.replay-log-filters input,.replay-log-filters select { min-width: 0; min-height: 34px; padding: 5px 7px; border: 1px solid #475b49; border-radius: 5px; color: #edf4ea; background: #1d2a20; font: inherit; font-size: .76rem; }
.replay-event-detail { max-height: 30%; margin: 0 8px 6px; overflow: auto; border: 1px solid #485d4a; border-radius: 5px; color: #dce7d9; background: #1a271d; font-size: .74rem; }
.replay-event-detail summary { padding: 6px 8px; color: #d4efc4; cursor: pointer; }
.replay-event-detail pre { margin: 0; padding: 0 8px 8px; overflow: auto; color: #cbd9c7; white-space: pre-wrap; overflow-wrap: anywhere; }
.replay-event-detail p { margin: 0; padding: 0 8px 8px; color: #acbeaa; }
.replay-log-list { display: grid; flex: 1; align-content: start; gap: 3px; min-height: 0; padding: 0 7px 8px; overflow: auto; overscroll-behavior: contain; }
.replay-log-entry { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 2px 7px; padding: 6px 7px; border: 1px solid transparent; border-radius: 5px; color: #dce7d9; background: #1a271d; text-align: left; font: inherit; font-size: .74rem; cursor: pointer; }
.replay-log-entry:hover,.replay-log-entry:focus-visible { border-color: #8dbb82; background: #263a2a; }
.replay-log-entry time { grid-row: span 2; align-self: start; color: #a9bba7; font-variant-numeric: tabular-nums; }
.replay-log-entry strong { min-width: 0; color: #c7efa9; overflow-wrap: anywhere; }
.replay-log-entry > span { min-width: 0; overflow-wrap: anywhere; }
.replay-log-entry .replay-log-detail { grid-column: 1 / -1; color: #afc0ad; line-height: 1.32; }
.replay-log-more { min-height: 36px; color: #c7efa9; }
.replay-log-status { padding: 10px; }
.replay-tile-players { display:grid; gap:4px; padding:8px 9px; border-bottom:1px solid #344b37; }
.replay-tile-players h3,.replay-character-section h3 { margin:0; color:#bfe8ad; font-size:.78rem; }
.replay-tile-players a { width:fit-content; color:#9edfff; font-weight:700; text-decoration:underline; }
.replay-tile-contents-group { display:grid; gap:5px; padding:8px 9px; border-bottom:1px solid #344b37; }
.replay-tile-contents-group h3 { margin:0; color:#bfe8ad; font-size:.78rem; }
.replay-tile-contents-group ul { display:grid; gap:4px; margin:0; padding:0; list-style:none; }
.replay-tile-contents-group li { display:grid; gap:3px; padding:7px; border-radius:5px; background:#1a271d; font-size:.75rem; overflow-wrap:anywhere; }
.replay-tile-contents-group li a { width:fit-content; color:#9edfff; font-weight:700; text-decoration:underline; }
.replay-tile-contents-group li strong { color:#d2efc0; }
.replay-tile-contents-group li span { color:#b5c4b2; }
.replay-tile-contents-group .replay-tile-empty { padding:0; }
.replay-character-detail { position:absolute; z-index:6; top:12px; right:12px; bottom:12px; display:flex; width:min(440px,calc(100% - 24px)); flex-direction:column; overflow:hidden; border:1px solid #69826b; border-radius:9px; color:#eaf2e8; background:#101911f5; box-shadow:0 8px 32px #000b; backdrop-filter:blur(8px); }
.replay-character-detail > header { position:relative; z-index:1; display:flex; flex:0 0 auto; align-items:center; justify-content:space-between; gap:10px; padding:10px 12px; border-bottom:1px solid #3a4c3c; background:#152018; }
.replay-character-detail > header > div { display:grid; gap:3px; min-width:0; }
.replay-character-detail > header strong { color:#b8e9a8; font-size:1rem; overflow-wrap:anywhere; }
.replay-character-detail > header span,.replay-character-status { color:#b6c5b3; font-size:.76rem; }
.replay-character-detail > header button { width:32px; height:32px; border:1px solid #526753; border-radius:5px; color:#eef4eb; background:#263529; font-size:1.2rem; cursor:pointer; }
.replay-character-detail-body { min-height:0; flex:1 1 auto; overflow-y:auto; overscroll-behavior:contain; touch-action:pan-y; }
.replay-item-detail { position:absolute; z-index:7; top:12px; right:12px; bottom:12px; display:flex; width:min(440px,calc(100% - 24px)); flex-direction:column; overflow:hidden; border:1px solid #69826b; border-radius:9px; color:#eaf2e8; background:#101911f5; box-shadow:0 8px 32px #000b; backdrop-filter:blur(8px); }
.replay-item-detail > header { position:relative; z-index:1; display:flex; flex:0 0 auto; align-items:center; justify-content:space-between; gap:10px; padding:10px 12px; border-bottom:1px solid #3a4c3c; background:#152018; }
.replay-item-detail > header > div { display:grid; gap:3px; min-width:0; }
.replay-item-detail > header strong { color:#b8e9a8; font-size:1rem; overflow-wrap:anywhere; }
.replay-item-detail > header span { color:#b6c5b3; font-size:.76rem; }
.replay-item-detail > header button { width:32px; height:32px; border:1px solid #526753; border-radius:5px; color:#eef4eb; background:#263529; font-size:1.2rem; cursor:pointer; }
.replay-item-detail-body { min-height:0; flex:1 1 auto; overflow-y:auto; overscroll-behavior:contain; touch-action:pan-y; }
.replay-item-assessment { margin:0; padding:10px 12px; color:#c8d6c4; font-size:.78rem; line-height:1.45; }
.replay-item-lineage,.replay-item-history { display:grid; gap:6px; margin:0; padding:0; list-style:none; }
.replay-item-lineage li,.replay-item-history li { display:grid; gap:3px; padding:7px; border-radius:5px; background:#1b281d; font-size:.76rem; overflow-wrap:anywhere; }
.replay-item-lineage strong { color:#e3efdf; }
.replay-item-lineage small,.replay-item-history small { color:#9fb29d; font-size:.7rem; }
.replay-item-history time { color:#bfe8ad; font-variant-numeric:tabular-nums; }
.replay-item-definition { display:block; padding:10px 12px; color:#91a58e; font-size:.68rem; overflow-wrap:anywhere; }
.replay-trace-item,.replay-log-trace { width:fit-content; min-height:28px; padding:3px 8px; border:1px solid #5a765d; border-radius:5px; color:#c8f1b8; background:#203326; font:inherit; font-size:.71rem; cursor:pointer; }
.replay-log-trace { grid-column:1 / -1; display:inline-flex; align-items:center; }
.replay-trace-item:hover,.replay-log-trace:hover,.replay-log-trace:focus-visible { border-color:#b7eba8; background:#2d4231; }
.replay-character-status { margin:0; padding:12px; }
.replay-character-section { display:grid; flex:0 0 auto; gap:6px; padding:10px 12px; border-bottom:1px solid #2d3c2f; }
.replay-character-section p { margin:0; color:#c8d6c4; font-size:.78rem; overflow-wrap:anywhere; }
.replay-character-section small { color:#94a793; font-size:.7rem; line-height:1.35; }
.replay-loadout-link { width:fit-content; min-height:30px; padding:4px 9px; border:1px solid #67916b; border-radius:5px; color:#c9f0bb; background:#213526; font:inherit; font-size:.74rem; font-weight:700; cursor:pointer; }
.replay-loadout-link:hover,.replay-loadout-link:focus-visible { background:#2c4831; border-color:#a8d49a; }
.replay-character-section pre { max-height:220px; margin:0; overflow:auto; color:#d2dfcf; font: .72rem/1.4 ui-monospace,monospace; white-space:pre-wrap; overflow-wrap:anywhere; }
.replay-character-section ul { display:grid; gap:4px; margin:0; padding:0; list-style:none; }
.replay-character-section li { display:flex; flex-wrap:wrap; align-items:baseline; gap:4px 9px; padding:4px 6px; border-radius:4px; background:#1b281d; font-size:.75rem; }
.replay-character-section li span { color:#e8f1e5; }
.replay-character-section li small { color:#9fb29d; }
@media (max-width: 600px) {
  .replay-toolbar { align-items: center; gap: 7px; padding: 8px; }
  .replay-title { width: 100%; min-width: 0; margin-right:0; }
  .replay-toolbar label { flex: 1 1 30%; min-width: 0; }
  .replay-player-picker { flex:1 1 48%; min-width:0; }
  .replay-toolbar select { max-width: 100%; font-size: .78rem; }
  .replay-controls { padding-inline: 8px; }
  .replay-results-metrics { grid-template-columns:minmax(0,1fr); }
  .replay-control-footer { align-items: flex-start; }
  .replay-control-footer p { max-width: 58%; }
  .replay-log { top: 128px; right: 6px; bottom: 156px; left: 6px; width: auto; }
  .replay-map-tools { right: 8px; bottom: 8px; gap: 5px; }
  .replay-map-tool { width: 38px; height: 38px; }
  .replay-health-strip { right:50%; bottom:8px; width:calc(100% - 66px); grid-template-columns:repeat(3,minmax(0,1fr)); gap:5px 2px; padding:6px 4px; font-size:.68rem; }
  .replay-tile-inspector { left: 7px; bottom: 7px; width: min(360px, calc(100% - 58px)); max-height: 46%; }
  .replay-target-hint { right: 54px; bottom: 9px; font-size: .74rem; }
  .replay-log-filters { grid-template-columns: 1fr; }
}
</style>
