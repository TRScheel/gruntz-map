<template>
  <q-layout view="hHh Lpr lFf" class="app-layout map-only-mode">
    <q-page-container>
      <q-page class="map-only-page">
        <main v-if="!selectedMap" class="map-start">
          <form class="map-start-panel" @submit.prevent="openSelectedMap">
            <a href="/" class="map-page-home-link" aria-label="Gruntz Mapper home">
              <img class="brand-mark" src="/favicon.svg" alt="" width="29" height="29" />
              <span class="brand-word">gruntz<span>mapper</span></span>
            </a>
            <h1>Choose a map and floor</h1>
            <div v-if="mapIndexLoading" class="map-load-status" role="status">
              <q-spinner color="positive" size="1.5rem" aria-hidden="true" />
              Loading maps…
            </div>
            <template v-else-if="loadError">
              <p role="alert">{{ loadError }}</p>
              <q-btn type="button" outline no-caps label="Retry" @click="loadData" />
            </template>
            <template v-else>
              <label for="start-map">Map</label>
              <select id="start-map" v-model="startMapId" @change="startFloor = defaultFloor(startMap)">
              <option v-for="map in maps" :key="map.id" :value="map.id">{{ map.enabled === false ? '[DISABLED] ' : '' }}{{ map.name }} ({{ map.id }})</option>
              </select>
              <label for="start-floor">Floor</label>
              <select id="start-floor" v-model.number="startFloor">
                <option v-for="floor in startMap?.layers || 0" :key="floor" :value="floor">Floor {{ floor }}</option>
              </select>
              <q-btn type="submit" color="positive" unelevated no-caps label="Open map" :disable="!startMap" />
            </template>
          </form>
        </main>
        <div v-show="selectedMap" ref="stage" class="map-stage map-only-stage" :class="{ 'with-thumb-tools': planningMode }" @pointerdown="startPan" @pointermove="movePointer" @pointerup="endPan" @pointercancel="endPan" @contextmenu="preventMiddleContextMenu" @wheel.prevent="wheelZoom" @pointerleave="leaveMap">
          <canvas ref="canvas" aria-label="Map canvas" />
          <canvas ref="markerCanvas" class="marker-canvas" aria-hidden="true" />
          <div v-if="hoverTile" class="tile-highlight" :style="hoverTile" />
          <div v-if="showClearableAircraftNote" class="aircraft-clearable-note" role="status">Clearable assumes blocking props are removed.</div>
        </div>
        <template v-if="selectedMap">
        <div v-if="mapLoading || loadError" class="map-load-overlay">
          <div v-if="mapLoading" class="map-load-status" role="status">
            <q-spinner color="positive" size="1.5rem" aria-hidden="true" />
            Loading {{ selectedMap.name }} · Floor {{ selectedLayer }}…
          </div>
          <div v-else class="map-load-status">
            <span role="alert">{{ loadError }}</span>
            <q-btn outline no-caps label="Retry" @click="retryMap" />
          </div>
        </div>
        <div class="map-page-top-stack" :class="{ 'with-legend': mapSidebarNeedsBackdrop && (colorLegendVisible || wallLegendVisible) }">
          <section v-if="mapSidebarNeedsBackdrop && colorLegendVisible" class="map-page-color-legend map-page-legend-mobile" aria-label="Planning color legend">
            <div v-for="entry in planningLegendEntries" :key="entry.id" class="map-page-legend-category">
              <div class="map-page-legend-category-title" :title="titleCaseLegendName(entry.category)"><i :style="{ backgroundColor: entry.color }" /><span>{{ titleCaseLegendName(entry.category) }}</span></div>
              <div v-for="item in entry.tools" :key="item.tool" class="map-page-legend-item" :title="titleCaseLegendName(item.label)">
                <span class="map-page-legend-sample" :class="`sample-${item.tool}`" :style="{ '--legend-color': entry.color }"><i /></span>
                <span>{{ titleCaseLegendName(item.label) }}</span>
              </div>
            </div>
          </section>
          <section v-if="mapSidebarNeedsBackdrop && wallLegendVisible" class="map-page-wall-legend map-page-legend-mobile" aria-label="Wall strength legend">
            <div class="map-page-wall-legend-title">WALL STRENGTH</div>
            <div v-for="level in wallDurabilityLegendEntries" :key="level.label" class="map-page-wall-legend-item" :title="level.label">
              <canvas :ref="(el) => drawWallDurabilitySwatch(el, level)" class="map-page-wall-swatch" aria-hidden="true" />
              <canvas v-if="wallAboveVisible" :ref="(el) => drawWallDurabilitySwatch(el, level, wallAbovePalette)" class="map-page-wall-swatch" aria-hidden="true" />
              <span>{{ level.label }}</span>
            </div>
          </section>
          <div class="map-page-top-controls">
            <q-btn v-if="planningMode" round dense flat icon="undo" class="map-page-history-button" aria-label="Undo planning action" title="Undo" :disable="!canUndoPlanning" @click="undoStroke" />
            <nav class="map-page-floor-selector" aria-label="Map floor">
              <span class="map-page-floor-label">FLOOR</span>
              <button
                v-for="layer in layerOptions"
                :key="layer"
                type="button"
                class="map-page-floor-button"
                :class="{ selected: selectedLayer === layer }"
                :aria-pressed="selectedLayer === layer"
                :aria-label="`Show floor ${layer}`"
                @click="selectMapPageFloor(layer)"
              >{{ layer }}</button>
            </nav>
            <q-btn v-if="planningMode" round dense flat icon="redo" class="map-page-history-button" aria-label="Redo planning action" title="Redo" :disable="!canRedoPlanning" @click="redoStroke" />
          </div>
          <div v-if="localLocationEnabled" class="local-player-location" role="status" aria-live="polite" @pointerdown.stop>
            <span class="local-player-indicator" :class="{ connected: localPlayerLocation, following: localPlayerFollow }" aria-hidden="true" />
            <span v-if="localPlayerLocation">{{ localPlayerFollow ? 'Following' : 'Game' }} · {{ localPlayerLocation.mapId }} · F{{ localPlayerLocation.floor }} · {{ localPlayerLocation.x }}, {{ localPlayerLocation.y }}</span>
            <span v-else>{{ localPlayerFollow ? 'Following when player location returns…' : localPlayerStatus }}</span>
            <button v-if="localPlayerLocation || localPlayerFollow" type="button" @click.stop="toggleLocalPlayerFollow">{{ localPlayerFollow ? 'Stop following' : 'Go to player' }}</button>
          </div>
          <div v-if="planningMode" class="map-page-plan-layer-indicator" role="group" aria-label="Plan layer visibility" aria-live="polite">
            <span v-for="planLayer in planDrawingLayers" :key="planLayer" role="img" class="map-page-plan-layer-status" :class="{ selected: selectedPlanDrawingLayer === planLayer, faded: !isPlanLayerVisible(planLayer) }" :aria-current="selectedPlanDrawingLayer === planLayer ? 'true' : undefined" :aria-label="`Plan layer ${planLayer}: ${selectedPlanDrawingLayer === planLayer ? 'selected' : isPlanLayerVisible(planLayer) ? 'visible' : 'hidden'}`" :title="`Plan layer ${planLayer}: ${selectedPlanDrawingLayer === planLayer ? 'selected' : isPlanLayerVisible(planLayer) ? 'visible' : 'hidden'}`">{{ planLayer }}</span>
          </div>
          <div v-if="cursorPosition || centerPosition" class="coordinate-readout map-page-coordinate-readout">
            <div v-if="centerPosition">CENTER {{ centerPosition }}</div>
            <div v-if="cursorPosition">CURSOR {{ cursorPosition }}</div>
          </div>
        </div>
        <div
          v-if="(mapPageSidebarOpen || mapPageLeftSidebarOpen) && mapSidebarNeedsBackdrop"
          class="map-page-sidebar-backdrop"
          aria-hidden="true"
          @pointerdown.stop.prevent
          @pointermove.stop.prevent
          @pointerup.stop.prevent
          @pointercancel.stop.prevent
          @wheel.stop.prevent
          @touchstart.stop.prevent
          @touchmove.stop.prevent
          @touchend.stop.prevent
          @click.stop="mapPageSidebarOpen = false; mapPageLeftSidebarOpen = false"
        />
        <aside id="map-left-sidebar" class="map-page-left-sidebar" :class="{ open: mapPageLeftSidebarOpen }" :aria-hidden="!mapPageLeftSidebarOpen" aria-label="Map and planning tools" @pointerdown.stop @pointermove.stop @pointerup.stop @pointercancel.stop @wheel.stop @touchstart.stop @touchmove.stop @touchend.stop>
          <a href="/" class="map-page-home-link" aria-label="Gruntz Mapper home">
            <img class="brand-mark" src="/favicon.svg" alt="" width="29" height="29" />
            <span class="brand-word">gruntz<span>mapper</span></span>
          </a>
          <div class="map-page-left-sidebar-title">
            <span>{{ hasCurrentMapPlan ? activePlanName : `${selectedMap?.enabled === false ? '[DISABLED] ' : ''}${selectedMap?.name || 'Loading map…'}` }}</span>
            <q-btn v-if="hasCurrentMapPlan" flat round dense size="sm" icon="edit" aria-label="Edit plan name" class="plan-title-edit" @click="openPlanNameEditor" />
          </div>
          <q-btn
            dense
            no-caps
            :unelevated="planningMode"
            :icon="planningMode ? 'draw' : 'edit'"
            :label="planningMode ? 'Exit planning mode' : 'Planning mode'"
            class="map-page-planning-toggle"
            :class="{ 'planning-active': planningMode }"
            :aria-pressed="planningMode"
            @click="planningMode = !planningMode"
          />
          <template v-if="planningMode">
            <div class="planning-tools map-page-planning-tools" aria-label="Planning drawing tools">
              <q-btn dense no-caps icon="note_add" label="New" title="Start a new plan" class="planning-tool new-plan-button" :disable="!mapData" @click="requestNewPlan" />
              <q-btn dense no-caps icon="folder_open" label="Load / Save" title="Load a saved plan or manage your plan folders" class="planning-tool" @click="openPlanLibrary" />
              <q-btn-dropdown dense no-caps :unelevated="activePlanningOverlayCount > 0" :aria-pressed="activePlanningOverlayCount > 0" icon="layers" :label="`Overlays · ${activePlanningOverlayCount}`" content-class="planning-dropdown-menu" class="planning-tool overlay-picker" :class="{ 'tool-selected': activePlanningOverlayCount > 0 }">
                <q-list dense>
                  <q-item v-for="option in planningOverlayOptions" :key="option.key" clickable :disable="!planningOverlaySource(option)" :active="planningOverlays[option.key]" @click="togglePlanningOverlay(option.key)">
                    <q-item-section avatar><q-icon :name="planningOverlays[option.key] ? 'check_box' : 'check_box_outline_blank'" /></q-item-section>
                    <q-item-section><q-item-label>{{ option.label }}</q-item-label><q-item-label caption>{{ option.description }}</q-item-label></q-item-section>
                  </q-item>
                </q-list>
              </q-btn-dropdown>
              <q-btn dense no-caps :unelevated="drawingTool === 'draw'" :aria-pressed="drawingTool === 'draw'" icon="edit" label="Freehand" class="planning-tool ink-tool" :class="{ 'tool-selected': drawingTool === 'draw' }" :style="{ '--drawing-color': drawingColor }" @click="drawingTool = 'draw'" />
              <q-btn dense no-caps :unelevated="drawingTool === 'edge'" :aria-pressed="drawingTool === 'edge'" icon="border_outer" label="Edge" class="planning-tool ink-tool" :class="{ 'tool-selected': drawingTool === 'edge' }" :style="{ '--drawing-color': drawingColor }" @click="drawingTool = 'edge'" />
              <q-btn dense no-caps :unelevated="drawingTool === 'fill'" :aria-pressed="drawingTool === 'fill'" icon="format_color_fill" label="Fill" class="planning-tool ink-tool" :class="{ 'tool-selected': drawingTool === 'fill' }" :style="{ '--drawing-color': drawingColor }" @click="drawingTool = 'fill'" />
              <q-btn dense no-caps :unelevated="drawingTool === 'flag'" :aria-pressed="drawingTool === 'flag'" icon="flag" label="Flag" class="planning-tool flag-tool" :class="{ 'tool-selected': drawingTool === 'flag' }" :style="{ '--drawing-color': drawingColor }" @click="drawingTool = 'flag'" />
              <q-btn-dropdown split dense no-caps :unelevated="drawingTool === 'structure'" :aria-pressed="drawingTool === 'structure'" icon="foundation" :label="selectedStructure.label" title="Place the selected structure; use the arrow to choose a structure" content-class="planning-dropdown-menu" class="planning-tool structure-picker ink-tool" :class="{ 'tool-selected': drawingTool === 'structure' }" :style="{ '--drawing-color': drawingColor }" @click="drawingTool = 'structure'">
                <q-list dense>
                  <q-item v-for="structure in structures" :key="structure.id" v-close-popup clickable :active="selectedStructure.id === structure.id" @click="selectStructure(structure)">
                    <q-item-section avatar><span class="structure-symbol" :class="{ 'emplacement-symbol': structure.kind === 'emplacement' }" :style="{ '--structure-color': drawingColor }">
                      <q-icon v-if="planningIcon(structure).icon" :name="planningIcon(structure).icon" />
                      <span>{{ planningIcon(structure).letters }}</span>
                    </span></q-item-section>
                    <q-item-section><q-item-label>{{ structure.label }}</q-item-label><q-item-label caption>{{ structure.kind === 'emplacement' ? `${structure.range}-tile range · ${structure.arc}° arc` : structure.kind === 'airdrop-zone' ? '16-tile square clearance · diagonals count' : `${structure.width} × ${structure.height} tiles` }}</q-item-label></q-item-section>
                  </q-item>
                </q-list>
              </q-btn-dropdown>
              <q-btn-dropdown v-if="selectedStructure.kind === 'emplacement'" dense no-caps :unelevated="drawingTool === 'structure'" icon="navigation" :label="`Facing · ${emplacementFacingLabel}`" content-class="planning-dropdown-menu" class="planning-tool facing-picker" :class="{ 'tool-selected': drawingTool === 'structure' }">
                <q-list dense>
                  <q-item v-for="direction in facingDirections" :key="direction.value" v-close-popup clickable :active="emplacementFacing === direction.value" @click="emplacementFacing = direction.value; drawMap()">
                    <q-item-section avatar><q-icon :name="direction.icon" /></q-item-section>
                    <q-item-section>{{ direction.label }}</q-item-section>
                  </q-item>
                </q-list>
              </q-btn-dropdown>
              <q-btn-dropdown split dense no-caps :unelevated="drawingTool === 'explosive'" :aria-pressed="drawingTool === 'explosive'" icon="crisis_alert" :label="`Explosive · ${selectedExplosive.label}`" title="Place the selected explosive with the planning zones" content-class="planning-dropdown-menu" class="planning-tool explosive-picker ink-tool" :class="{ 'tool-selected': drawingTool === 'explosive' }" :style="{ '--drawing-color': drawingColor }" @click="drawingTool = 'explosive'">
                <q-list dense>
                  <q-item v-for="item in explosiveTypes" :key="item.id" v-close-popup clickable :active="selectedExplosive.id === item.id" @click="selectExplosive(item)">
                    <q-item-section avatar><span class="explosive-symbol" :style="{ '--explosive-color': drawingColor }">
                      <q-icon :name="planningIcon(item).icon" />
                      <span>{{ planningIcon(item).letters }}</span>
                    </span></q-item-section>
                    <q-item-section><q-item-label>{{ item.label }}</q-item-label><q-item-label caption>{{ item.safetyRange }}-tile safety radius</q-item-label></q-item-section>
                  </q-item>
                  <q-separator dark />
                  <q-item clickable :active="showExplosiveBlastRadius" @click="showExplosiveBlastRadius = !showExplosiveBlastRadius">
                    <q-item-section avatar><q-icon :name="showExplosiveBlastRadius ? 'check_box' : 'check_box_outline_blank'" /></q-item-section>
                    <q-item-section><q-item-label>Show blast radius</q-item-label><q-item-label caption>Include the planning zones around the marker</q-item-label></q-item-section>
                  </q-item>
                </q-list>
              </q-btn-dropdown>
              <q-btn dense no-caps class="planning-tool stamp-tool ink-tool" :class="{ 'tool-selected': drawingTool === 'stamp' }" :style="{ '--drawing-color': drawingColor }" :aria-pressed="drawingTool === 'stamp'" @click="openStampDialog">
                <q-icon name="approval" />
                <span>Stamp</span>
              </q-btn>
              <q-btn dense no-caps icon="chat" label="Callout" class="planning-tool callout-tool ink-tool" :class="{ 'tool-selected': drawingTool === 'callout' }" :style="{ '--drawing-color': drawingColor }" :aria-pressed="drawingTool === 'callout'" @click="drawingTool = 'callout'" />
              <q-btn dense flat no-caps icon="content_copy" :label="drawingTool === 'copy' ? 'Select area' : 'Copy area'" :title="drawingTool === 'copy' ? 'Drag across the map to copy an area' : 'Select an area of planning marks to copy'" class="planning-tool" :unelevated="drawingTool === 'copy'" :aria-pressed="drawingTool === 'copy'" @click="beginCopyArea" />
              <div class="planning-paste-group" role="group" aria-label="Paste copied area">
                <q-btn dense flat no-caps icon="content_paste" label="Paste" title="Place the copied area on the map" class="planning-tool paste-main-button" :unelevated="drawingTool === 'paste'" :aria-pressed="drawingTool === 'paste'" :disable="!copiedArea" @click="drawingTool = 'paste'; drawMap()" />
                <div class="planning-paste-options" aria-label="Paste transforms">
                  <q-btn dense flat no-caps icon="rotate_right" :label="`Rotate ${pasteRotation * 90}°`" :title="`Rotate clockwise · currently ${pasteRotation * 90} degrees`" class="planning-tool paste-option-button" :disable="!copiedArea" @click="rotateCopiedArea" />
                  <q-btn dense flat no-caps icon="flip" label="Mirror" :title="pasteMirrored ? 'Turn off horizontal mirror' : 'Mirror copied area left to right'" class="planning-tool paste-option-button" :unelevated="pasteMirrored" :aria-pressed="pasteMirrored" :disable="!copiedArea" @click="togglePasteMirror" />
                </div>
              </div>
              <q-btn dense flat no-caps icon="delete_outline" label="Clear" title="Clear marks on this planning layer" class="planning-tool" :disable="!activeStrokes.length" @click="clearConfirmOpen = true" />
            </div>

            <div class="planning-layer-row map-page-planning-layer-row" aria-label="Plan drawing layers">
              <span class="plan-layer-heading">PLAN LAYERS</span>
              <div class="plan-layer-list" role="group" aria-label="Select a plan drawing layer">
                <div v-for="planLayer in planDrawingLayers" :key="planLayer" class="plan-layer-control" :class="{ 'layer-hidden': !isPlanLayerVisible(planLayer) }">
                  <button type="button" class="plan-layer-select" :class="{ selected: selectedPlanDrawingLayer === planLayer }" :aria-pressed="selectedPlanDrawingLayer === planLayer" :title="`Select and show only plan layer ${planLayer}`" @click="selectAndSoloPlanLayer(planLayer)">{{ planLayer }}</button>
                  <button type="button" class="plan-layer-visibility" :class="{ 'layer-hidden': !isPlanLayerVisible(planLayer) }" :disabled="selectedPlanDrawingLayer === planLayer" :aria-label="selectedPlanDrawingLayer === planLayer ? `Plan layer ${planLayer} is always visible` : `${isPlanLayerVisible(planLayer) ? 'Hide' : 'Show'} plan layer ${planLayer}`" :aria-pressed="isPlanLayerVisible(planLayer)" :title="selectedPlanDrawingLayer === planLayer ? `Selected layer ${planLayer} is always visible` : `${isPlanLayerVisible(planLayer) ? 'Hide' : 'Show'} plan layer ${planLayer}`" @click="togglePlanLayerVisibility(planLayer)"><q-icon :name="isPlanLayerVisible(planLayer) ? 'visibility' : 'visibility_off'" /></button>
                </div>
              </div>
              <q-btn dense no-caps class="planning-tool plan-layer-others" :unelevated="planLayerButtonSelected" :aria-pressed="planLayerButtonSelected" :class="{ 'tool-selected': planLayerButtonSelected }" :label="hideOtherLayersMode ? 'Hide other layers' : 'Show other layers'" :title="hideOtherLayersMode ? 'Show every plan layer' : 'Hide every plan layer except the selected layer'" @click="toggleOtherPlanLayers" />
            </div>

            <div class="planning-color-row map-page-planning-color-row" aria-label="Drawing color">
              <span class="plan-layer-heading">COLORS</span>
              <span class="planning-colors">
                <button v-for="profile in drawingPalette" :key="profile.id" type="button" class="planning-color" :class="{ selected: drawingColor === profile.color }" :style="{ '--swatch': profile.color }" :aria-label="`${profile.category || profile.color} drawing color; click again to edit its legend labels`" :aria-pressed="drawingColor === profile.color" :title="profile.category || 'Unnamed color'" @click="selectOrEditDrawingColor(profile)">{{ profile.category }}</button>
                <button type="button" class="planning-color add-color" aria-label="Add drawing color" title="Add drawing color" @click="openCustomColorPicker">+</button>
                <input ref="customColorPicker" class="color-picker-input" type="color" value="#ffffff" aria-label="New drawing color" @change="setCustomDrawingColor" />
              </span>
              <q-btn dense no-caps class="planning-tool legend-toggle colors-legend-toggle" :class="{ 'tool-selected': showColorsLegend }" :unelevated="showColorsLegend" :aria-pressed="showColorsLegend" label="Show colors legend" @click="showColorsLegend = !showColorsLegend; drawMap()" />
              <q-btn dense no-caps class="planning-tool legend-toggle wall-legend-toggle" :class="{ 'tool-selected': showWallLegend }" :unelevated="showWallLegend" :aria-pressed="showWallLegend" label="Show wall legend" @click="showWallLegend = !showWallLegend; drawMap()" />
            </div>
          </template>
          <q-btn dense no-caps icon="image" label="Export PNG" class="planning-tool map-page-planning-export" :disable="!mapData" @click="mapImageOpen = true" />
          <q-btn dense no-caps icon="center_focus_strong" label="Fit map" class="planning-tool" @click="fitMap" />
          <SiteAttribution compact />
        </aside>
        <button
          type="button"
          class="map-page-left-sidebar-toggle"
          :class="{ open: mapPageLeftSidebarOpen }"
          :aria-expanded="mapPageLeftSidebarOpen"
          aria-controls="map-left-sidebar"
          :aria-label="mapPageLeftSidebarOpen ? 'Close map and planning sidebar' : 'Open map and planning sidebar'"
          @click.stop="toggleMapPageLeftSidebar"
        ><q-icon :name="mapPageLeftSidebarOpen ? 'chevron_left' : 'chevron_right'" /></button>
        <div v-if="planningMode" class="map-page-bottom-left" :class="{ shifted: !mapSidebarNeedsBackdrop && mapPageLeftSidebarOpen }">
          <section v-if="!mapSidebarNeedsBackdrop && wallLegendVisible" class="map-page-wall-legend map-page-legend-wide" aria-label="Wall strength legend">
            <div class="map-page-wall-legend-title">WALL STRENGTH</div>
            <div v-for="level in wallDurabilityLegendEntries" :key="level.label" class="map-page-wall-legend-item" :title="level.label">
              <canvas :ref="(el) => drawWallDurabilitySwatch(el, level)" class="map-page-wall-swatch" aria-hidden="true" />
              <canvas v-if="wallAboveVisible" :ref="(el) => drawWallDurabilitySwatch(el, level, wallAbovePalette)" class="map-page-wall-swatch" aria-hidden="true" />
              <span>{{ level.label }}</span>
            </div>
          </section>
          <q-btn round dense :unelevated="drawingTool === 'pan'" :color="drawingTool === 'pan' ? 'positive' : 'dark'" text-color="white" icon="pan_tool" class="map-page-thumb-tool map-page-thumb-pan" :class="{ active: drawingTool === 'pan' }" :aria-pressed="drawingTool === 'pan'" aria-label="Toggle map panning" title="Pan the map" @click.stop="toggleMapPagePan" />
        </div>
        <div v-if="planningMode" class="map-page-bottom-right" :class="{ shifted: !mapSidebarNeedsBackdrop && mapPageSidebarOpen }">
          <div class="map-page-bottom-right-tools">
            <q-btn round dense :unelevated="drawingTool === 'erase'" :color="drawingTool === 'erase' ? 'positive' : 'dark'" text-color="white" icon="backspace" class="map-page-thumb-tool map-page-thumb-erase" :class="{ active: drawingTool === 'erase' }" :aria-pressed="drawingTool === 'erase'" aria-label="Toggle erase tool" title="Erase planning marks" @click.stop="toggleMapPageErase" />
            <q-btn round dense :unelevated="drawingTool !== 'pan' && drawingTool !== 'erase'" :color="drawingTool !== 'pan' && drawingTool !== 'erase' ? 'positive' : 'dark'" text-color="white" :icon="selectedMapPageDrawingTool.id === 'stamp' ? selectedStampIcon : selectedMapPageDrawingTool.icon" class="map-page-thumb-tool map-page-thumb-current-tool" :class="{ active: drawingTool !== 'pan' && drawingTool !== 'erase' }" :style="{ '--drawing-color': drawingColor }" :aria-pressed="drawingTool !== 'pan' && drawingTool !== 'erase'" :aria-label="`Use ${selectedMapPageDrawingTool.label} tool`" :title="`Use ${selectedMapPageDrawingTool.label} tool`" @click.stop="activateMapPageDrawingTool">
              <span v-if="selectedMapPageDrawingTool.id === 'stamp' && selectedStampCharacter" class="stamp-thumb-character" aria-hidden="true">{{ selectedStampCharacter }}</span>
              <span v-if="selectedMapPageDrawingTool.id === 'stamp'" class="stamp-thumb-badge" aria-hidden="true"><q-icon name="approval" /></span>
            </q-btn>
          </div>
          <section v-if="!mapSidebarNeedsBackdrop && colorLegendVisible" class="map-page-color-legend map-page-legend-wide" aria-label="Planning color legend">
            <div v-for="entry in planningLegendEntries" :key="entry.id" class="map-page-legend-category">
              <div class="map-page-legend-category-title" :title="titleCaseLegendName(entry.category)"><i :style="{ backgroundColor: entry.color }" /><span>{{ titleCaseLegendName(entry.category) }}</span></div>
              <div v-for="item in entry.tools" :key="item.tool" class="map-page-legend-item" :title="titleCaseLegendName(item.label)">
                <span class="map-page-legend-sample" :class="`sample-${item.tool}`" :style="{ '--legend-color': entry.color }"><i /></span>
                <span>{{ titleCaseLegendName(item.label) }}</span>
              </div>
            </div>
          </section>
        </div>
        <aside id="map-right-sidebar" class="map-page-sidebar" :class="{ open: mapPageSidebarOpen }" :aria-hidden="!mapPageSidebarOpen" aria-label="Map tools" @pointerdown.stop @pointermove.stop @pointerup.stop @pointercancel.stop @wheel.stop @touchstart.stop @touchmove.stop @touchend.stop>
          <div class="map-page-sidebar-title">MAP TOOLS</div>
          <section class="map-page-sidebar-section">
            <div class="map-page-sidebar-heading">SELECT MAP</div>
            <button
              v-for="map in maps"
              :key="map.id"
              type="button"
              class="map-page-choice"
              :class="{ active: selectedMap?.id === map.id }"
              @click="selectMapFromSidebar(map)"
            >
              <span class="map-page-choice-code">{{ map.id }}</span>
              <span class="map-page-choice-name">{{ map.enabled === false ? '[DISABLED] ' : '' }}{{ map.name }}</span>
              <span class="map-page-choice-size">{{ map.width }} × {{ map.height }}</span>
            </button>
          </section>
          <section class="map-page-sidebar-section">
            <div class="map-page-sidebar-heading">SEARCH MAP</div>
            <q-input
              v-model="query"
              dense
              dark
              outlined
              clearable
              class="map-page-sidebar-search"
              input-class="map-page-sidebar-search-input"
              placeholder="Try “cash”, “fuel”, or “tool”"
              aria-label="Search map objects"
              @clear="clearSearch"
              @update:model-value="mapSearchError = ''"
              @keyup.enter="applyQuery"
            >
              <template #append><q-btn round dense flat icon="search" aria-label="Search map" @click="applyQuery" /></template>
            </q-input>
            <a class="map-advanced-search-link" href="/advanced-search">Advanced search</a>
            <p v-if="mapSearchError" class="map-search-error" role="alert">{{ mapSearchError }}</p>
            <p v-else-if="appliedSearchKey" class="map-page-result-count" role="status">{{ resultCount.toLocaleString() }} matching placements on this floor</p>
          </section>
          <section class="map-page-sidebar-section">
            <div class="map-page-sidebar-heading">MAP VISIBILITY</div>
            <q-toggle v-model="overlays.terrain" dense color="positive" label="Map Terrain" class="overlay-toggle" />
            <div class="overlay-subset">
              <q-toggle v-model="overlays.controls" dense color="positive" label="Button Controls" class="overlay-toggle" title="Show linked buttons and the doors or fixtures they control" />
            </div>
            <q-toggle :model-value="overlays.search && recentSearches.length > 0" :disable="!recentSearches.length" @update:model-value="overlays.search = $event" dense label="Search" class="overlay-toggle search-visibility-toggle" :style="{ '--search-toggle-color': searchColors[0] }" />
            <div v-if="recentSearches.length" class="overlay-subset">
              <q-toggle v-for="(color, index) in searchColors" :key="index" :model-value="recentSearches[index]?.enabled ?? false"
                :disable="!overlays.search || !recentSearches[index]" dense :label="recentSearches[index]?.term || 'Not set'" :title="recentSearches[index]?.term"
                class="overlay-toggle search-visibility-toggle search-slot-toggle" :style="{ '--search-toggle-color': color }"
                @update:model-value="setSearchEnabled(index, $event)" />
            </div>
            <q-toggle v-model="overlays.hazards" dense label="Hazards" title="Estimated open-ground danger. L = Low, M = Medium, H = High." class="overlay-toggle hazards-visibility-toggle" />
            <div v-if="overlays.hazards" class="overlay-subset">
              <q-toggle v-for="{ level, label } in hazardOverlayLevels" :key="level" :model-value="!overlays.hazardsMerged && overlays[`hazardLevel${level}`]"
                @update:model-value="setHazardLevel(level, $event)"
                dense :label="label" class="overlay-toggle hazards-visibility-toggle hazard-level-toggle" />
              <q-toggle v-model="overlays.hazardsMerged" dense label="Merged" class="overlay-toggle hazards-visibility-toggle hazard-merged-toggle" />
            </div>
            <q-toggle v-model="overlays.props" dense label="Props" class="overlay-toggle props-visibility-toggle" />
            <div v-if="overlays.props" class="overlay-subset">
              <q-toggle v-model="overlays.blockingProps" dense label="Blocking" class="overlay-toggle blocking-props-toggle" />
              <q-toggle v-model="overlays.hoverObstacles" dense label="Hover Obstacles" class="overlay-toggle hover-obstacles-toggle" />
              <q-toggle v-model="overlays.vegetation" dense label="Vegetation" class="overlay-toggle vegetation-props-toggle" />
              <q-toggle v-model="overlays.otherProps" dense label="Other" class="overlay-toggle other-props-toggle" />
            </div>
            <q-toggle :model-value="planningOverlayVisible" :disable="!hasCurrentMapPlan" dense label="Planning" class="overlay-toggle planning-overlay-toggle" @update:model-value="setPlanningOverlay" />
            <q-toggle v-model="overlays.landmarks" dense color="info" label="Named Locations" class="overlay-toggle" />
            <div v-if="overlays.landmarks" class="overlay-subset">
              <q-toggle v-for="{ key, label, color } in modePointOverlayOptions" :key="key"
                v-model="overlays[key]" dense :color="color" :label="label" class="overlay-toggle" />
              <q-toggle v-for="{ key, label, color } in landmarkOverlayOptions" :key="key"
                v-model="overlays[key]" dense :color="color" :label="label" class="overlay-toggle" />
            </div>
            <q-toggle v-model="overlays.aircraft" :disable="!aircraftOptions.length" dense color="blue-8" label="Aircraft" class="overlay-toggle" />
            <div v-if="overlays.aircraft && aircraftOptions.length" class="overlay-subset" role="group" aria-label="Aircraft landing clearance">
              <q-toggle v-for="{ id, label } in aircraftOptions" :key="id" :model-value="overlays.aircraftSelection === id"
                dense color="blue-8" :label="label" class="overlay-toggle"
                title="Show landing footprints with clearance for both headings on this axis"
                @update:model-value="overlays.aircraftSelection = $event ? id : ''" />
              <q-btn-toggle v-model="aircraftLandingMode" :options="aircraftLandingModes" class="aircraft-landing-mode"
                role="group" aria-label="Aircraft landing mode" spread dense no-caps unelevated color="dark" toggle-color="blue-8" />
            </div>
          </section>
        </aside>
        <button
          type="button"
          class="map-page-sidebar-toggle"
          :class="{ open: mapPageSidebarOpen }"
          :aria-expanded="mapPageSidebarOpen"
          aria-controls="map-right-sidebar"
          :aria-label="mapPageSidebarOpen ? 'Close map tools' : 'Open map tools'"
          @click.stop="toggleMapPageRightSidebar"
        ><q-icon :name="mapPageSidebarOpen ? 'chevron_right' : 'chevron_left'" /></button>
        </template>
      </q-page>
    </q-page-container>

    <q-dialog v-model="calloutDialogOpen" aria-labelledby="callout-dialog-title" @hide="resetCallout">
      <q-card class="callout-dialog-card">
        <q-card-section>
          <h2 id="callout-dialog-title" class="text-h6 q-ma-none">Add callout</h2>
        </q-card-section>
        <q-card-section class="callout-dialog-fields q-pt-none">
          <q-input v-model="calloutText" label="Callout text" type="textarea" autofocus dark outlined
            :maxlength="maxCalloutLength" autogrow />
          <div>
            <span id="callout-size-label" class="planning-dialog-field-label">Font size</span>
            <q-btn-toggle v-model="calloutFontSize" :options="calloutSizeOptions" aria-labelledby="callout-size-label"
              dense no-caps color="dark" toggle-color="positive" unelevated />
          </div>
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat no-caps label="Cancel" color="grey-5" v-close-popup />
          <q-btn unelevated no-caps label="Place callout" color="positive" :disable="!calloutText.trim()" @click="saveCallout" />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <q-dialog v-model="stampDialogOpen" aria-labelledby="stamp-dialog-title">
      <q-card class="stamp-dialog-card">
        <q-card-section>
          <h2 id="stamp-dialog-title" class="text-h6 q-ma-none">Choose a stamp</h2>
        </q-card-section>
        <q-card-section class="stamp-dialog-controls q-pt-none">
          <q-input v-model="stampQuery" label="Search icons or enter one letter or digit" dark outlined dense @keyup.enter="applyTypedStamp" />
          <div v-if="typedStampCharacter" class="stamp-typed-mark">Stamp character <strong>{{ typedStampCharacter }}</strong></div>
          <div v-if="stampIconPaths" class="stamp-icon-grid" role="group" aria-label="Stamp icons">
            <q-btn v-for="{ value, label } in visibleStampIcons" :key="value" dense
              :icon="stampIconPaths[value]" :title="label" :aria-label="label"
              :aria-pressed="effectiveStampMark.kind === 'icon' && effectiveStampMark.value === value"
              :class="{ selected: effectiveStampMark.kind === 'icon' && effectiveStampMark.value === value }"
              @click="selectStampIcon(value)" />
          </div>
          <div v-if="stampIconLoadError" class="text-caption" role="status">Icons could not load. You can still enter a letter or digit.</div>
          <div v-else-if="!stampIconPaths" class="text-caption" role="status">Loading icons…</div>
          <div v-else-if="!matchingStampIcons.length && !typedStampCharacter" class="text-caption" role="status">No matching icons.</div>
          <q-btn v-if="matchingStampIcons.length > stampIconLimit && stampIconPaths" flat dense no-caps label="Show more icons" @click="stampIconLimit += stampIconPageSize" />
          <div class="stamp-options">
            <div>
              <span id="stamp-background-label" class="planning-dialog-field-label">Background</span>
              <q-btn-toggle v-model="stampDraft.background" :options="stampBackgroundOptions" aria-labelledby="stamp-background-label"
                dense no-caps color="dark" toggle-color="positive" unelevated />
            </div>
            <div v-if="stampDraft.background !== 'none'">
              <span id="stamp-shape-label" class="planning-dialog-field-label">Shape</span>
              <q-btn-toggle v-model="stampDraft.shape" :options="stampShapeOptions" aria-labelledby="stamp-shape-label"
                dense no-caps color="dark" toggle-color="positive" unelevated />
            </div>
            <q-input v-model.number="stampDraft.size" type="number" min="1" :max="maxStampSize" step="1"
              label="Size (tiles per side)" dark outlined dense class="stamp-size-input" />
          </div>
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat no-caps label="Cancel" color="grey-5" v-close-popup />
          <q-btn unelevated no-caps label="Use stamp" color="positive" :disable="!canApplyStamp" @click="applyStamp" />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <q-dialog v-model="flagDialogOpen" persistent @hide="flagDraft = null">
      <q-card class="flag-dialog">
        <q-card-section>
          <div class="text-h6">Name this location</div>
          <div class="text-caption text-grey-5">Flag at {{ flagDraft?.x }}, {{ flagDraft?.y }} on floor {{ selectedLayer }}</div>
        </q-card-section>
        <q-card-section class="q-pt-none">
          <q-input v-model="flagName" autofocus dense dark outlined color="positive" label-color="grey-4" input-class="flag-name-text" class="flag-name-input" label="Location name" @keyup.enter="saveFlag" />
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat label="Cancel" color="grey-5" v-close-popup />
          <q-btn unelevated label="Add flag" color="positive" :disable="!flagName.trim()" @click="saveFlag" />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <q-dialog v-model="clearConfirmOpen">
      <q-card class="clear-confirm-dialog">
        <q-card-section>
          <div class="text-h6">Clear planning layer {{ selectedPlanDrawingLayer }}?</div>
          <div class="text-caption text-grey-5">All marks on this planning layer will be removed. You can undo this action.</div>
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat label="Cancel" color="grey-5" v-close-popup />
          <q-btn unelevated label="Clear layer" color="negative" @click="confirmClearStrokes" />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <q-dialog v-model="colorLabelsDialogOpen">
      <q-card class="color-label-dialog">
        <q-card-section>
          <div class="text-h6">Name this planning color</div>
          <div class="text-caption text-grey-5">Leave the category blank to keep it out of the legend. Tool labels can also be blank.</div>
        </q-card-section>
        <q-card-section class="q-pt-none color-label-fields">
          <div class="color-category-field">
            <q-input v-model="colorLabelDraft.category" dense dark outlined maxlength="60" color="positive" label-color="grey-4" label="Category" />
            <label v-if="isCustomDrawingProfile(colorLabelDraft.id)" class="custom-color-label">Color <input type="color" :value="colorLabelDraft.color" aria-label="Custom planning color" @input="colorLabelDraft.color = $event.target.value" /></label>
          </div>
          <q-input v-model="colorLabelDraft.freehand" dense dark outlined maxlength="80" color="positive" label-color="grey-4" label="Freehand label" :disable="!colorLabelDraft.category.trim()" />
          <q-input v-model="colorLabelDraft.edge" dense dark outlined maxlength="80" color="positive" label-color="grey-4" label="Edge label" :disable="!colorLabelDraft.category.trim()" />
          <q-input v-model="colorLabelDraft.fill" dense dark outlined maxlength="80" color="positive" label-color="grey-4" label="Fill label" :disable="!colorLabelDraft.category.trim()" />
        </q-card-section>
        <q-card-actions align="right">
          <q-btn v-if="isCustomDrawingProfile(colorLabelDraft.id)" flat label="Delete color" color="negative" class="q-mr-auto" @click="deleteDrawingColor" />
          <q-btn flat label="Cancel" color="grey-5" v-close-popup />
          <q-btn unelevated label="Save labels" color="positive" @click="saveDrawingColorLabels" />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <q-dialog v-model="newPlanConfirmOpen">
      <q-card class="plan-name-dialog">
        <q-card-section>
          <div class="text-h6">Start a new plan?</div>
          <div class="text-caption text-grey-5">Your current plan has unsaved changes. Starting a new plan will discard those changes.</div>
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat label="Cancel" color="grey-5" v-close-popup />
          <q-btn unelevated no-caps label="Discard and start new" color="negative" @click="startNewPlan" />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <q-dialog v-model="planNameDialogOpen">
      <q-card class="plan-name-dialog">
        <q-card-section>
          <div class="text-h6">Rename plan</div>
          <div class="text-caption text-grey-5">This name appears in the title, shared links, and exported PNGs.</div>
        </q-card-section>
        <q-card-section class="q-pt-none">
          <q-input v-model="planNameDraft" autofocus dense dark outlined maxlength="120" label="Plan name" @keyup.enter="savePlanName" />
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat label="Cancel" color="grey-5" v-close-popup />
          <q-btn unelevated label="Save name" color="positive" :disable="!planNameDraft.trim()" @click="savePlanName" />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <q-dialog v-model="planLibraryOpen">
      <q-card class="plan-library-card">
        <q-card-section class="plan-library-header">
          <div class="text-h6">Load / Save Plans</div>
          <div class="text-caption text-grey-5">Load a saved plan, import one from a file, or save/share the current plan. Plans stay in this browser unless exported.</div>
        </q-card-section>
        <q-card-section class="plan-library-content">
          <aside class="plan-folder-panel">
            <div class="plan-panel-heading">FOLDERS <span>{{ planFolders.length }}</span></div>
            <q-list v-if="planFolders.length" dense class="plan-folder-list">
              <q-item v-for="folder in planFolders" :key="folder.id" clickable :active="selectedPlanFolderId === folder.id" active-class="plan-folder-active" @click="selectedPlanFolderId = folder.id">
                <q-item-section avatar><q-icon name="folder" /></q-item-section>
                <q-item-section><q-item-label>{{ folder.name }}</q-item-label><q-item-label caption>{{ folder.plans.length }} subplans</q-item-label></q-item-section>
              </q-item>
            </q-list>
            <div v-else class="plan-empty">Create a folder to organize plans, or import a folder JSON.</div>
            <q-input v-model="newPlanFolderName" dense dark outlined label="New folder name" @keyup.enter="createPlanFolder" />
            <q-btn class="plan-action-button" unelevated no-caps icon="create_new_folder" label="Create folder" :disable="!newPlanFolderName.trim()" @click="createPlanFolder" />
          </aside>

          <section class="plan-folder-detail">
            <div class="plan-folder-title"><q-icon :name="selectedPlanFolder ? 'folder_open' : 'folder'" /><strong>{{ selectedPlanFolder?.name || 'Plan actions' }}</strong><span v-if="selectedPlanFolder">{{ selectedPlanFolder.plans.length }} subplans</span></div>
            <div class="plan-entry-heading"><span>{{ selectedPlanFolder ? `SAVED PLANS · ${selectedPlanFolder.name}` : 'SAVED PLANS · ALL FOLDERS' }}</span><span>{{ planEntriesForLibrary.length }}</span></div>
            <div v-if="planEntriesForLibrary.length" class="plan-entry-list">
              <div v-for="plan in planEntriesForLibrary" :key="plan.id" class="plan-entry">
                <div class="plan-entry-info"><strong>{{ plan.name }}</strong><small>{{ plan.document.mapId }}<template v-if="!selectedPlanFolder"> · {{ plan.folderName }}</template> · {{ formatPlanDate(plan.savedAt) }}</small></div>
                <q-btn unelevated dense no-caps color="positive" label="Load" icon="file_open" class="plan-load-button" @click="loadSavedPlan(plan)" />
                <q-btn flat dense round icon="link" :aria-label="`Share ${plan.name} link`" @click="shareSavedPlan(plan)" />
                <q-btn flat dense round icon="download" :aria-label="`Download ${plan.name} JSON`" @click="downloadSavedPlan(plan)" />
              </div>
            </div>
            <div v-else class="plan-empty plan-no-folder">{{ selectedPlanFolder ? 'No saved plans in this folder yet. Save the current plan or choose another folder.' : 'No saved plans yet. Save or import a plan to add it to Uncategorized.' }}</div>
            <div class="plan-transfer-row">
              <q-btn outline no-caps icon="download" label="Export current plan JSON" :disable="!selectedMap" @click="downloadCurrentPlanJson" />
              <q-btn outline no-caps icon="link" label="Copy current plan link" :disable="!selectedMap" @click="shareCurrentPlan" />
              <q-btn outline no-caps icon="upload_file" label="Import plan JSON" @click="openPlanFilePicker" />
              <q-btn outline no-caps icon="drive_folder_upload" label="Import folder JSON" @click="openFolderFilePicker" />
              <q-btn v-if="selectedPlanFolder" outline no-caps icon="folder_zip" label="Export folder JSON" :disable="!selectedPlanFolder.plans.length" @click="downloadPlanFolder(selectedPlanFolder)" />
            </div>
            <div class="plan-save-row">
              <q-input v-model="newPlanName" dense dark outlined label="Plan name (optional)" class="plan-name-input" @keyup.enter="saveCurrentPlanToFolder" />
              <q-btn unelevated no-caps color="positive" icon="save" label="Save current plan" :disable="!selectedMap" @click="saveCurrentPlanToFolder" />
            </div>
          </section>
        </q-card-section>
        <q-card-actions align="right"><q-btn flat label="Close" color="grey-4" v-close-popup /></q-card-actions>
      </q-card>
    </q-dialog>
    <q-dialog v-model="shareUrlDialogOpen">
      <q-card class="share-url-card">
        <q-card-section>
          <div class="text-h6">Share plan link</div>
          <div class="text-caption text-grey-5">This link contains the plan data. Anyone with it can load the plan into the mapper.</div>
        </q-card-section>
        <q-card-section class="q-pt-none share-url-content">
          <q-input v-model="shareUrl" readonly dense dark outlined label="Plan URL" input-class="share-url-text" @focus="$event.target.select()" />
          <div class="share-url-meta">{{ shareUrl.length.toLocaleString() }} / {{ maxShareUrlLength.toLocaleString() }} characters</div>
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat label="Close" color="grey-4" v-close-popup />
          <q-btn unelevated no-caps color="positive" icon="content_copy" label="Copy link" @click="copyShareUrl" />
        </q-card-actions>
      </q-card>
    </q-dialog>
    <PngExportDialog v-model="mapImageOpen" title="Map image" :render-image="renderMapImage" />
    <Teleport v-if="stage" :to="stage">
      <div v-if="planningMode && drawingTool === 'callout' && !calloutDialogOpen" class="callout-placement-hint" role="status">
        {{ calloutAnchor ? 'Choose where the text goes' : 'Choose a tile to reference' }}
      </div>
      <Transition name="search-callout">
        <div v-if="searchCallout" class="search-item-callout" :style="searchCallout.style" role="status">
          <ul>
            <li v-for="[name, count] in searchCallout.items" :key="name">{{ name }}<template v-if="count > 1"> ({{ count }})</template></li>
          </ul>
        </div>
      </Transition>
      <div v-if="landmarkCallout" class="location-callout" :style="landmarkCallout.style" role="status">
        <strong>{{ landmarkCallout.name }}</strong>
        <span>{{ landmarkCallout.type }}</span>
        <span>Radius: {{ landmarkCallout.radius }} tiles</span>
      </div>
    </Teleport>
    <input ref="planFileInput" class="plan-file-input" type="file" accept="application/json,.json" @change="importPlanFile" />
    <input ref="folderFileInput" class="plan-file-input" type="file" accept="application/json,.json" @change="importFolderFile" />
  </q-layout>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue';
import { Notify } from 'quasar';
import SiteAttribution from './SiteAttribution.vue';
import PngExportDialog from './PngExportDialog.vue';
import { collectFenceBars, collectFixtureSymbols, collectOpeningBars, drawFixtureBars, drawFixtureSymbols, fixtureIconId, isGlassDoor } from './map-fixture-icons.js';
import { matchesItemDefinition, spacecashDenomination, spacecashId } from './item-search.js';
import { describeMapSearchCandidate, isMapCashSearch, isSearchableMapProp, mapSearchDisplayName, normalizeMapSearch, prepareMapSearch } from './map-search.js';
import { mergeHazardBoundaries } from './map-hazard-boundaries.js';
import { aircraftAxes, aircraftLandingTiles, buildAircraftSurfaces } from './aircraft-landing.js';
import { defaultStampIcons, drawPlanningStamp, isStampCharacter, stampBackgroundOptions, stampIcons, stampShapeOptions, validStampStyle } from './planning-stamps.js';
import { calloutFontSizes, drawCalloutGuide, drawPlanningCallout, maxCalloutLength, planningCalloutHit } from './planning-callouts.js';

const maps = shallowRef([]);
const replayBackgroundMode = new URLSearchParams(window.location.search).get('replay') === 'background';
let pendingReplayMapView = null;
const startMapId = ref('');
const startFloor = ref(2);
const startMap = computed(() => maps.value.find(({ id }) => id === startMapId.value));
const mapIndexLoading = ref(true);
const mapLoading = ref(false);
let mapRequest;
const loadedMapData = new Map();
let viewUrlTimer;
let sharedPlanPending = false;
const selectedMap = shallowRef(null);
const localLocationEnabled = computed(() => typeof window !== 'undefined' && ['localhost', '127.0.0.1', '::1', '[::1]'].includes(window.location.hostname));
const localPlayerLocation = shallowRef(null);
const localPlayerStatus = ref('Waiting for the local game hook…');
const localPlayerFollow = ref(false);
let localPlayerPoll;
let localPlayerFollowPending = false;
const mapData = shallowRef(null);
const placements = shallowRef(null);
const terrain = shallowRef(null);
const terrainCanvases = shallowRef([]);
const blockingPropsByFloor = shallowRef([]);
const hoverObstaclesByFloor = shallowRef([]);
const vegetationByFloor = shallowRef([]);
const otherPropsByFloor = shallowRef([]);
const atmLandmarks = shallowRef([]);
let blockingPropsCache = null;
let vegetationCache = null;
let wallDetailCache;
const fixtureSymbols = shallowRef([]);
const fixtureBars = shallowRef([]);
const controlGroupsByFloor = shallowRef([]);
const planningOverlaySources = shallowRef([]);
let buildMapAircraftSurfaces = null;
const aircraftSurfacesByMode = new Map();
const aircraftOverlayCanvases = new Map();
// The UI and map metadata use game floor numbers (1–4); GMAP layer arrays are zero-based.
const selectedLayer = ref(1);
const loadError = ref('');
const mapPageSidebarOpen = ref(false);
const mapPageLeftSidebarOpen = ref(false);
const mapSidebarViewportWidth = ref(window.innerWidth);
const mapSidebarNeedsBackdrop = computed(() => mapSidebarViewportWidth.value < Math.min(mapSidebarViewportWidth.value * 0.86, 340) * 5);
const query = ref('');
const mapSearchError = ref('');
const appliedSearchKey = ref('');
const searchColors = ['#ff4d5e', '#ff9749', '#ffda57'];
const searchHistoryStorageKey = 'gruntz-mapper-search-history';
const recentSearches = ref(readRecentSearches());
const hoveredSearchCallout = shallowRef(null);
const pinnedSearchCallout = shallowRef(null);
const searchCallout = computed(projectSearchCallout);
const hoveredLandmarkCallout = shallowRef(null);
const pinnedLandmarkCallout = shallowRef(null);
const landmarkCallout = computed(projectLandmarkCallout);
let searchCalloutTimer;
const planningMode = ref(false);
const showPlanOverlay = ref(false);
const planningOverlayStorageKey = 'gruntz-mapper-planning-overlays';
const wallAboveOption = { key: 'wallAbove', offset: 1, label: 'Wall above', description: 'Highlight walls and their strength on all floors above' };
const planningOverlayOptions = [
  { key: 'openSpaceBelow', offset: -1, label: 'Open space below', description: 'Highlight open terrain on the floor below' },
  { key: 'openSpaceAbove', offset: 1, label: 'Open space above', description: 'Highlight open sky and gaps on the floor above' },
  { key: 'floorAbove', offset: 1, label: 'Floor above', description: 'Highlight floors above; walls take priority' },
  wallAboveOption,
];
const planningOverlayDefaults = Object.fromEntries(planningOverlayOptions.map(({ key }) => [key, false]));
const tileDetailScale = 10;
const terrainWallPalette = { fill: '#758477', hatch: '#4e6054', border: '#b0bfb2' };
const wallAbovePalette = { fill: '#e29042', hatch: '#8d431b', border: '#ffd4a0' };
const unratedWall = {};
let wallAboveCache = null;
const wallBorderFraction = 1 / 5;
const wallHatchCounts = new Map([
  [2000000, 2],
  [1200000, 3],
  [900000, 4],
  [300000, 5],
  [150000, 6],
]);
const weakestWallHatchCount = Math.max(...wallHatchCounts.values());
const unbreakableWall = { label: 'Unbreakable', bordered: true };
const invisibleWall = { label: 'Invisible wall', bordered: true, invisible: true };
const wallDurabilityLegendEntries = [
  unbreakableWall,
  invisibleWall,
  ...Array.from(wallHatchCounts, ([healthCenti, dashes]) => ({
    label: `${(healthCenti / 100).toLocaleString()} HP`, dashes,
  })),
];

function drawTileHatches(ctx, x, y, size, dashes, color, phase = 0.5) {
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, size, size); ctx.clip();
  ctx.strokeStyle = color;
  ctx.lineCap = 'butt';
  const spacing = size * 2 / dashes;
  ctx.lineWidth = Math.min(spacing * 0.32, size * (0.09 + (dashes - 2) * 0.012));
  // Use the same phase across neighboring tiles so the stripes meet at their edges.
  const edge = ctx.lineWidth;
  const first = (Math.ceil((x + y - edge) / spacing - phase) + phase) * spacing;
  ctx.beginPath();
  for (let stripe = first; stripe < x + y + size * 2 + edge; stripe += spacing) {
    ctx.moveTo(x - edge, stripe - x + edge);
    ctx.lineTo(x + size + edge, stripe - x - size - edge);
  }
  ctx.stroke();
  ctx.restore();
}

function drawWallDurabilitySample(ctx, x, y, size, level, palette) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = palette.fill;
  ctx.fillRect(0, 0, size, size);
  if (level.bordered) {
    const border = size * wallBorderFraction;
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = border;
    ctx.strokeRect(border / 2, border / 2, size - border, size - border);
    if (level.invisible) drawInvisibleWallMark(ctx, 0, 0, size);
  } else {
    drawTileHatches(ctx, 0, 0, size, level.dashes, palette.hatch);
  }
  ctx.restore();
}

function drawInvisibleWallMark(ctx, x, y, size) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, size, size);
  ctx.clip();
  ctx.strokeStyle = '#ff72c6';
  ctx.lineWidth = size * 0.18;
  ctx.lineCap = 'square';
  ctx.beginPath();
  ctx.moveTo(x, y + size);
  ctx.lineTo(x + size, y);
  ctx.stroke();
  ctx.restore();
}

function drawWallDurabilitySwatch(canvas, level, palette = terrainWallPalette) {
  if (!canvas) return;
  const size = 14;
  const pixels = Math.round(size * (window.devicePixelRatio || 1));
  canvas.width = canvas.height = pixels;
  const context = canvas.getContext('2d');
  context.scale(pixels / size, pixels / size);
  drawWallDurabilitySample(context, 0, 0, size, level, palette);
}

function drawWallLegendSamples(ctx, x, y, size, gap, level) {
  drawWallDurabilitySample(ctx, x, y, size, level, terrainWallPalette);
  if (!wallAboveVisible.value) return x + size + gap;
  drawWallDurabilitySample(ctx, x + size + gap, y, size, level, wallAbovePalette);
  return x + (size + gap) * 2;
}

function readPlanningOverlayPreferences() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(planningOverlayStorageKey) || 'null');
    return Object.fromEntries(Object.entries(planningOverlayDefaults).map(([name, fallback]) => [
      name, typeof saved?.[name] === 'boolean' ? saved[name] : fallback,
    ]));
  } catch {
    return { ...planningOverlayDefaults };
  }
}
const planningOverlays = reactive(readPlanningOverlayPreferences());
const activePlanningOverlayOptions = computed(() => planningOverlayOptions.filter((option) => planningOverlays[option.key] && planningOverlaySource(option)));
const activePlanningOverlayCount = computed(() => activePlanningOverlayOptions.value.length);
const wallAboveVisible = computed(() => activePlanningOverlayOptions.value.includes(wallAboveOption));
const drawingTool = ref('draw');
const rememberedPlanningTool = ref('draw');
const mapPageDrawingTools = [
  { id: 'draw', label: 'Freehand', icon: 'edit' },
  { id: 'edge', label: 'Edge', icon: 'border_outer' },
  { id: 'fill', label: 'Fill', icon: 'format_color_fill' },
  { id: 'flag', label: 'Flag', icon: 'flag' },
  { id: 'structure', label: 'Structure', icon: 'foundation' },
  { id: 'explosive', label: 'Explosive', icon: 'crisis_alert' },
  { id: 'stamp', label: 'Stamp', icon: 'approval' },
  { id: 'callout', label: 'Callout', icon: 'chat' },
];
const selectedMapPageDrawingTool = computed(() => mapPageDrawingTools.find((tool) => tool.id === (drawingTool.value === 'pan' || drawingTool.value === 'erase' ? rememberedPlanningTool.value : drawingTool.value)) || mapPageDrawingTools[0]);
const drawingColor = ref('#ff6b6b');
const selectedStamp = shallowRef({ mark: { kind: 'icon', value: 'matStar' }, background: 'filled', shape: 'circle', size: 1 });
const stampDraft = ref({ ...selectedStamp.value });
const stampDialogOpen = ref(false);
const stampQuery = ref('');
const stampIconPaths = shallowRef(null);
const selectedStampCharacter = computed(() => selectedStamp.value.mark.kind === 'character' ? selectedStamp.value.mark.value : '');
const selectedStampIcon = computed(() => selectedStampCharacter.value ? undefined : stampIconPaths.value?.[selectedStamp.value.mark.value] || 'star');
const stampIconLoadError = ref(false);
const stampIconPageSize = 36;
const stampIconLimit = ref(stampIconPageSize);
let stampIconLoad;
const maxStampSize = computed(() => selectedMap.value ? Math.min(selectedMap.value.width, selectedMap.value.height) : 1);
const typedStampCharacter = computed(() => {
  const query = stampQuery.value.trim();
  return isStampCharacter(query) ? query : '';
});
const matchingStampIcons = computed(() => {
  const query = stampQuery.value.toLowerCase().replace(/[^a-z0-9]+/g, '');
  if (!query) {
    const { mark } = stampDraft.value;
    if (mark.kind !== 'icon' || defaultStampIcons.some(({ value }) => value === mark.value)) return defaultStampIcons;
    const current = stampIcons.find(({ value }) => value === mark.value);
    return current ? [current, ...defaultStampIcons] : defaultStampIcons;
  }
  return stampIcons.filter(({ label }) => label.toLowerCase().replaceAll(' ', '').includes(query));
});
const visibleStampIcons = computed(() => matchingStampIcons.value.slice(0, stampIconLimit.value));
const effectiveStampMark = computed(() => typedStampCharacter.value
  ? { kind: 'character', value: typedStampCharacter.value }
  : stampDraft.value.mark);
const canApplyStamp = computed(() => validStampStyle({ ...stampDraft.value, mark: effectiveStampMark.value }, maxStampSize.value)
  && (effectiveStampMark.value.kind === 'character' || Boolean(stampIconPaths.value)));
const calloutAnchor = shallowRef(null);
const calloutLabelTile = shallowRef(null);
const calloutDialogOpen = ref(false);
const calloutText = ref('');
const calloutFontSize = ref(calloutFontSizes[1]);
const calloutSizeOptions = calloutFontSizes.map((size) => ({ value: size, label: `${size} px` }));
const drawingPaletteStorageKey = 'gruntz-mapper-drawing-color-labels';
const drawingPaletteVersionStorageKey = 'gruntz-mapper-drawing-color-labels-version';
const blockingPropColor = '#ed85ac';
const propHatchColor = '#963d63';
const blockingPropTile = { climbable: 1, solid: 2 };
const drawingPaletteDefaults = [
  { id: 'red', color: '#ff6b6b', category: 'Structure', labels: { freehand: 'Barbed Wire', edge: 'Sandbags', fill: 'Built Wall' } },
  { id: 'yellow', color: '#ffd166', category: 'Defense', labels: { freehand: 'Tank Trap', edge: 'Wood Barrier', fill: 'Dirt Trench' } },
  { id: 'blue', color: '#48cae4', category: 'Reinforced', labels: { freehand: 'Razor Wire', edge: 'Concrete Palisade', fill: 'Concrete Trench' } },
  { id: 'purple', color: '#c77dff', category: 'Other', labels: { freehand: 'Path', edge: 'Metal Barrier', fill: 'Fence' } },
];
function readDrawingPalette() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(drawingPaletteStorageKey) || '{}');
    const profiles = drawingPaletteDefaults.map((defaults) => {
      const stored = saved?.[defaults.id] || {};
      return {
        ...defaults,
        color: defaults.color,
        category: typeof stored.category === 'string' ? stored.category.slice(0, 60) : defaults.category,
        labels: Object.fromEntries(Object.entries(defaults.labels).map(([tool, fallback]) => [
          tool, typeof stored.labels?.[tool] === 'string' ? stored.labels[tool].slice(0, 80) : fallback,
        ])),
      };
    });
    const customProfiles = Object.entries(saved || {})
      .filter(([id, profile]) => (id.startsWith('custom-') || id === 'custom') && profile && typeof profile === 'object' && /^#[\da-f]{6}$/i.test(profile.color || ''))
      .map(([id, profile]) => ({
        id: id === 'custom' ? 'custom-legacy' : id,
        color: profile.color,
        category: typeof profile.category === 'string' ? profile.category.slice(0, 60) : '',
        labels: Object.fromEntries(['freehand', 'edge', 'fill'].map((tool) => [tool, typeof profile.labels?.[tool] === 'string' ? profile.labels[tool].slice(0, 80) : ''])),
      }));
    if (window.localStorage.getItem(drawingPaletteVersionStorageKey) !== '2') {
      const blueProfile = profiles.find((profile) => profile.id === 'blue');
      const purpleProfile = profiles.find((profile) => profile.id === 'purple');
      if (blueProfile.labels.edge === 'Metal Barrier') blueProfile.labels.edge = 'Concrete Palisade';
      if (purpleProfile.labels.edge === 'Metal Gate') purpleProfile.labels.edge = 'Metal Barrier';
      window.localStorage.setItem(drawingPaletteVersionStorageKey, '2');
    }
    return [...profiles, ...customProfiles];
  } catch { return drawingPaletteDefaults.map((profile) => ({ ...profile, labels: { ...profile.labels } })); }
}
const drawingPalette = reactive(readDrawingPalette());
const planningLegendEntries = computed(() => drawingPalette.filter((profile) => profile.category.trim()).map((profile) => ({
  ...profile,
  tools: ['freehand', 'edge', 'fill'].map((tool) => ({ tool, label: profile.labels[tool].trim() })).filter((item) => item.label),
})));
const colorLegendVisible = computed(() => planningMode.value && showColorsLegend.value && planningLegendEntries.value.length > 0);
const wallLegendVisible = computed(() => planningMode.value && showWallLegend.value);
const customColorPicker = ref(null);
const colorLabelsDialogOpen = ref(false);
const colorLabelDraft = reactive({ id: '', color: '', category: '', freehand: '', edge: '', fill: '' });
const showColorsLegend = ref(false);
const showWallLegend = ref(false);
const edgeAxis = ref(null);
const edgeStartPosition = ref(null);
const edgeLastPosition = ref(null);
const edgePreview = ref(null);
const drawingStorageKey = 'gruntz-mapper-planning-drawings';
const planLayerSettingsStorageKey = 'gruntz-mapper-plan-layer-settings';
const planDrawingLayers = Array.from({ length: 9 }, (_, index) => index + 1);
const defaultPlanLayerVisibility = Object.fromEntries(planDrawingLayers.map((layer) => [layer, true]));
const planLibraryStorageKey = 'gruntz-mapper-plan-library';
const planLibraryOpen = ref(false);
const newPlanConfirmOpen = ref(false);
const planNameDialogOpen = ref(false);
const planNameDraft = ref('');
const planNameStorageKey = 'gruntz-mapper-plan-names';
const shareUrlDialogOpen = ref(false);
const mapImageOpen = ref(false);
const shareUrl = ref('');
const maxShareUrlLength = 8000;
const planFolders = ref(readPlanFolders());
const selectedPlanFolderId = ref('');
const newPlanFolderName = ref('');
const newPlanName = ref('');
const planFileInput = ref(null);
const folderFileInput = ref(null);
const flagDialogOpen = ref(false);
const flagName = ref('');
const flagDraft = ref(null);
const clearConfirmOpen = ref(false);
const drawDraft = ref(null);
const copiedArea = shallowRef(null);
const pasteRotation = ref(0);
const pasteMirrored = ref(false);
const cursorTile = ref(null);
const planningUndoHistory = reactive({});
const planningRedoHistory = reactive({});
const explosiveTypes = [
  { id: 'c4', label: 'C4', color: '#ff6b45', safetyRange: 9 },
  { id: 'fuel-cell', label: 'Fuel cell', color: '#56d4ed', safetyRange: 9 },
  { id: 'landmine', label: 'Landmine', color: '#c38aff', safetyRange: 9 },
  { id: 'pavn-grenade', label: 'PAVN grenade', color: '#67d48d', safetyRange: 4 },
  { id: 'uscm-grenade', label: 'USCM grenade', color: '#76a8ff', safetyRange: 9 },
  { id: 'generic', label: 'Generic explosive', color: '#e2e6df', safetyRange: 9 },
];
const selectedExplosive = ref(explosiveTypes[0]);
const showExplosiveBlastRadius = ref(true);
const structures = [
  { id: 'bunker', label: 'Hardened bunker', width: 3, height: 4, kind: 'bunker', color: '#f28c5b' },
  { id: 'bunker-large', label: 'Large hardened bunker', width: 5, height: 4, kind: 'bunker', color: '#f28c5b' },
  { id: 'pillbox', label: 'Pillbox', width: 2, height: 2, kind: 'pillbox', color: '#ffb15e' },
  { id: 'pavn-airdrop-zone', label: 'PAVN airdrop exclusion zone', width: 1, height: 1, kind: 'airdrop-zone', color: '#85e87d' },
  { id: 'helipad', label: 'Helipad', width: 6, height: 6, kind: 'helipad', color: '#e7ca72' },
  { id: 'helipad-long', label: 'Long helipad', width: 4, height: 11, kind: 'helipad', color: '#e7ca72' },
  { id: 'helipad-long-turned', label: 'Long helipad, turned', width: 12, height: 4, kind: 'helipad', color: '#e7ca72' },
  { id: 'tent-command', label: 'Command tent', width: 2, height: 4, kind: 'tent', color: '#6dd5a0' },
  { id: 'tent-medical', label: 'Medical tent', width: 2, height: 4, kind: 'tent', color: '#63d6db' },
  { id: 'tent-engineering', label: 'Engineering tent', width: 2, height: 4, kind: 'tent', color: '#87c9f1' },
  { id: 'tent-big', label: 'Big tent', width: 3, height: 4, kind: 'tent', color: '#6dd5a0' },
  { id: 'tent-workshop', label: 'Engineering workshop tent', width: 3, height: 4, kind: 'tent', color: '#87c9f1' },
  { id: 'tent-ward', label: 'Medical ward tent', width: 3, height: 4, kind: 'tent', color: '#63d6db' },
  { id: 'tent-mess-hall', label: 'Mess hall tent', width: 3, height: 4, kind: 'tent', color: '#d0c17a' },
  { id: 'tent-supply', label: 'Supply depot tent', width: 3, height: 4, kind: 'tent', color: '#d0c17a' },
  { id: 'tent-requisitions', label: 'Requisitions tent', width: 4, height: 4, kind: 'tent', color: '#d0c17a' },
  { id: 'tent-mess', label: 'Mess tent', width: 4, height: 4, kind: 'tent', color: '#d0c17a' },
  { id: 'tent-engineering-large', label: 'Large engineering tent', width: 4, height: 4, kind: 'tent', color: '#87c9f1' },
  { id: 'tent-medical-large', label: 'Large medical tent', width: 4, height: 4, kind: 'tent', color: '#63d6db' },
  { id: 'emplacement-m2', label: 'M2 Browning', width: 1, height: 1, kind: 'emplacement', range: 12, arc: 140, color: '#f0c96d' },
  { id: 'emplacement-m60', label: 'M60', width: 1, height: 1, kind: 'emplacement', range: 12, arc: 140, color: '#a9c88c' },
  { id: 'emplacement-flamer', label: 'Flamethrower turret', width: 1, height: 1, kind: 'emplacement', range: 10, arc: 140, color: '#f28c5b' },
  { id: 'emplacement-sentry', label: 'Sentry', width: 1, height: 1, kind: 'emplacement', range: 8, arc: 90, color: '#7fcbd0' },
];
const planningIcons = {
  bunker: { icon: 'fort', letters: 'B' },
  'bunker-large': { icon: 'fort', letters: 'LB' },
  pillbox: { icon: 'security', letters: 'PB' },
  'pavn-airdrop-zone': { icon: 'radio_button_unchecked', letters: '16' },
  'tent-command': { icon: 'flag', letters: 'CT' },
  'tent-medical': { icon: 'medical_services', letters: 'MT' },
  'tent-engineering': { icon: 'construction', letters: 'ET' },
  'tent-big': { icon: 'house', letters: 'T' },
  'tent-workshop': { icon: 'home_repair_service', letters: 'EW' },
  'tent-ward': { icon: 'local_hospital', letters: 'MW' },
  'tent-mess-hall': { icon: 'restaurant', letters: 'MH' },
  'tent-supply': { icon: 'warehouse', letters: 'SD' },
  'tent-requisitions': { icon: 'inventory_2', letters: 'RT' },
  'tent-mess': { icon: 'dinner_dining', letters: 'MS' },
  'tent-engineering-large': { icon: 'engineering', letters: 'LE' },
  'tent-medical-large': { icon: 'emergency', letters: 'LM' },
  'emplacement-m2': { icon: 'my_location', letters: 'M2' },
  'emplacement-m60': { icon: 'gps_fixed', letters: 'M60' },
  'emplacement-flamer': { icon: 'local_fire_department', letters: 'FL' },
  'emplacement-sentry': { icon: 'radar', letters: 'S' },
  c4: { icon: 'dangerous', letters: 'C4' },
  'fuel-cell': { icon: 'battery_charging_full', letters: 'FC' },
  landmine: { icon: 'warning', letters: 'M' },
  'pavn-grenade': { icon: 'sports_baseball', letters: 'T6' },
  'uscm-grenade': { icon: 'sports_baseball', letters: 'US' },
  generic: { icon: 'help_outline', letters: '?' },
};
const helipadMark = { icon: null, letters: 'H' };
function planningIcon(item) {
  if (item.kind === 'helipad') return helipadMark;
  return planningIcons[item.id];
}
const selectedStructure = ref(structures[0]);
const facingDirections = [
  { value: 'north', label: 'North', icon: 'north' },
  { value: 'east', label: 'East', icon: 'east' },
  { value: 'south', label: 'South', icon: 'south' },
  { value: 'west', label: 'West', icon: 'west' },
];
const emplacementFacing = ref('north');
const emplacementFacingLabel = computed(() => facingDirections.find((direction) => direction.value === emplacementFacing.value)?.label || 'North');
function readPlanDrawings() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(drawingStorageKey) || '{}');
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  } catch { return {}; }
}
function readPlanFolders() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(planLibraryStorageKey) || '[]');
    return Array.isArray(saved) ? saved.filter((folder) => folder && typeof folder.id === 'string' && typeof folder.name === 'string' && Array.isArray(folder.plans)) : [];
  } catch { return []; }
}
function readPlanNames() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(planNameStorageKey) || '{}');
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  } catch { return {}; }
}
function readPlanLayerSettings() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(planLayerSettingsStorageKey) || '{}');
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return {};
    return Object.fromEntries(Object.entries(saved).map(([mapId, value]) => {
      const selected = Number.isInteger(value?.selected) && value.selected >= 1 && value.selected <= 9 ? value.selected : 5;
      const visible = Object.fromEntries(planDrawingLayers.map((layer) => [layer, layer === selected
        ? true
        : typeof value?.visible?.[layer] === 'boolean' ? value.visible[layer] : true]));
      const hideOthers = typeof value?.hideOthers === 'boolean'
        ? value.hideOthers
        : planDrawingLayers.filter((layer) => layer !== selected).every((layer) => !visible[layer]);
      return [mapId, { selected, visible, hideOthers }];
    }));
  } catch { return {}; }
}
const planDrawings = reactive(readPlanDrawings());
const planNames = reactive(readPlanNames());
const planLayerSettings = reactive(readPlanLayerSettings());
const stage = ref(null);
const stageSize = shallowRef(null);
const canvas = ref(null);
const markerCanvas = ref(null);
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let markerFrame = 0;
let markerPulseView = null;
const cursorPosition = ref('');
const hoverTile = ref(null);
const zoom = ref(1);
const pan = reactive({ x: 0, y: 0 });
const drag = reactive({ active: false, moved: false, historyRecorded: false, kind: 'pan', button: 0, x: 0, y: 0, originX: 0, originY: 0, placeable: null });
const activeTouchPointers = new Map();
const touchGestureSnapshots = new Map();
let pinchGesture = null;
const overlayStorageKey = 'gruntz-mapper-overlays';
const hazardOverlayLevels = [
  { level: 1, label: 'Low', mergedScale: 0.75 },
  { level: 2, label: 'Medium', mergedScale: 1 },
  { level: 3, label: 'High', mergedScale: 1.35 },
];
const landmarkOverlayOptions = [
  { key: 'spawnLocations', label: 'Spawn Locations', color: 'warning' },
  { key: 'extractionLocations', label: 'Extraction Locations', color: 'negative' },
  { key: 'loiterLocations', label: 'Loiter Locations', color: 'light-blue-3' },
  { key: 'atmLocations', label: 'ATMs', color: 'light-blue-3' },
];
const modePointOverlayOptions = [
  { key: 'incursionPoints', label: 'Incursion', color: 'warning' },
  { key: 'anomPoints', label: 'Anom', color: 'purple-4' },
  { key: 'zedsPoints', label: 'Zeds', color: 'negative' },
  { key: 'xenosPoints', label: 'Xenos', color: 'positive' },
];
const aircraftLandingModes = [
  { label: 'Safe', value: 'safe' },
  { label: 'Clearable', value: 'clearable' },
];
const overlayDefaults = {
  terrain: true, controls: false, search: false, hazards: false, hazardsMerged: false, props: false, blockingProps: true, hoverObstacles: true, vegetation: false, otherProps: false, landmarks: true, aircraft: false, aircraftSelection: '',
  aircraftLandingMode: 'safe',
  ...Object.fromEntries(hazardOverlayLevels.map(({ level }) => [`hazardLevel${level}`, true])),
  ...Object.fromEntries(modePointOverlayOptions.map(({ key }) => [key, true])),
  ...Object.fromEntries(landmarkOverlayOptions.map(({ key }) => [key, true])),
};
const skyBlue = '#87cefa';
const hazardColor = '#c58aff';
const landmarkColors = {
  loiter: skyBlue, atm: skyBlue, extraction: '#ff9d7a', spawn: '#f2ca72', named: '#80d5ed',
  incursion: '#f2ca72', anom: '#c58aff', zeds: '#ff7777', xenos: '#80e89a',
};
const hazardHighlightColor = '#e6c2ff';
const hoveredHazardBubble = shallowRef(null);
const pinnedHazardBubble = shallowRef(null);

function landmarkKind(landmark) {
  if (landmark.kind === 'loiter' || /(?:^|\.)Loiter(?:\.|$)/i.test(landmark.id)) return 'loiter';
  return landmark.kind;
}
function readOverlayPreferences() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(overlayStorageKey) || 'null');
    return Object.fromEntries(Object.entries(overlayDefaults).map(([name, fallback]) => [
      name, typeof saved?.[name] === typeof fallback ? saved[name] : name === 'search' && typeof saved?.items === 'boolean' ? saved.items : fallback,
    ]));
  } catch {
    return { ...overlayDefaults };
  }
}
const overlays = reactive(readOverlayPreferences());
const aircraftOptions = computed(() => (mapData.value?.aircraft || []).flatMap((profile) =>
  aircraftAxes.map((axis) => ({ id: `${profile.id}-${axis.id}`, label: `${profile.label} · ${axis.label}`, profile, axis }))));
const selectedAircraft = computed(() => overlays.aircraft
  ? aircraftOptions.value.find(({ id }) => id === overlays.aircraftSelection) : null);
const aircraftLandingMode = computed({
  get: () => overlays.aircraftLandingMode === 'clearable' ? 'clearable' : 'safe',
  set: (mode) => { overlays.aircraftLandingMode = mode; },
});
const showClearableAircraftNote = computed(() =>
  overlays.aircraft && aircraftOptions.value.length > 0 && aircraftLandingMode.value === 'clearable');
function setHazardLevel(level, enabled) {
  if (overlays.hazardsMerged) {
    for (const option of hazardOverlayLevels) overlays[`hazardLevel${option.level}`] = option.level === level;
    overlays.hazardsMerged = false;
  }
  overlays[`hazardLevel${level}`] = enabled;
}
let resizeObserver;
const maxZoom = 48;
const defaultOpenLayer = 2;

const layerOptions = computed(() => Array.from({ length: selectedMap.value?.layers || 4 }, (_, index) => index + 1));
const selectedLayerIndex = computed(() => selectedLayer.value - 1);
const floorHazardBoundaries = computed(() => mergeHazardBoundaries(
  mapData.value?.hazardsByFloor?.[selectedLayerIndex.value] || [], selectedMap.value?.width,
));
const visibleControlGroups = computed(() => overlays.controls
  ? controlGroupsByFloor.value[selectedLayerIndex.value] || [] : []);
const activeControlGroups = computed(() => {
  const tile = cursorTile.value;
  if (!tile || !visibleControlGroups.value.length) return [];
  return visibleControlGroups.value.filter((group) =>
    (group.x === tile.x && group.y === tile.y)
    || group.targets.some((target) => target.x === tile.x && target.y === tile.y));
});
const activeDrawingKey = computed(() => selectedMap.value ? `${selectedMap.value.id}:${selectedLayer.value}` : '');
const selectedPlanDrawingLayer = computed({
  get: () => selectedMap.value ? getPlanLayerSettings(selectedMap.value.id).selected : 5,
  set: (layer) => {
    if (!selectedMap.value) return;
    getPlanLayerSettings(selectedMap.value.id).selected = layer;
    savePlanLayerSettings();
  },
});
const activePlanningHistoryKey = computed(() => activeDrawingKey.value ? `${activeDrawingKey.value}:${selectedPlanDrawingLayer.value}` : '');
const activeStrokes = computed(() => annotationsForPlanLayer(selectedPlanDrawingLayer.value));
const hideOtherLayersMode = computed(() => Boolean(selectedMap.value && getPlanLayerSettings(selectedMap.value.id).hideOthers));
const allPlanLayersVisible = computed(() => planDrawingLayers.every((layer) => isPlanLayerVisible(layer)));
const planLayerButtonSelected = computed(() => hideOtherLayersMode.value || allPlanLayersVisible.value);
const canUndoPlanning = computed(() => Boolean(planningUndoHistory[activePlanningHistoryKey.value]?.length || activeStrokes.value.length));
const canRedoPlanning = computed(() => Boolean(planningRedoHistory[activePlanningHistoryKey.value]?.length));
const activePlanName = computed(() => selectedMap.value ? planNames[selectedMap.value.id] || `${selectedMap.value.name} plan` : '');
const hasCurrentMapPlan = computed(() => {
  if (!selectedMap.value) return false;
  if (planNames[selectedMap.value.id]) return true;
  const prefix = `${selectedMap.value.id}:`;
  return Object.entries(planDrawings).some(([key, annotations]) => key.startsWith(prefix) && annotations?.length);
});
const selectedPlanFolder = computed(() => planFolders.value.find((folder) => folder.id === selectedPlanFolderId.value) || null);
const planEntriesForLibrary = computed(() => selectedPlanFolder.value
  ? selectedPlanFolder.value.plans.map((plan) => ({ ...plan, folderName: selectedPlanFolder.value.name }))
  : planFolders.value.flatMap((folder) => folder.plans.map((plan) => ({ ...plan, folderName: folder.name }))));
const searchResults = computed(collectSearchResults);
const visibleSearchResults = computed(() => {
  if (!overlays.search) return [];
  return searchResults.value
    .map((result, index) => ({ ...result, color: searchColors[index], enabled: recentSearches.value[index]?.enabled }))
    .filter(({ enabled }) => enabled);
});
const resultCount = computed(() => searchResults.value.find(({ key }) => key === appliedSearchKey.value)?.count || 0);
const visibleLandmarks = computed(() => {
  if (!selectedMap.value || !overlays.landmarks) return [];
  const modeToggleKeys = { incursion: 'incursionPoints', anom: 'anomPoints', zeds: 'zedsPoints', xenos: 'xenosPoints' };
  const enabled = { spawn: overlays.spawnLocations, extraction: overlays.extractionLocations, loiter: overlays.loiterLocations, atm: overlays.atmLocations };
  return [...(mapData.value?.landmarks || []), ...atmLandmarks.value].filter((landmark) => {
    if (!landmark.layers.includes(selectedLayer.value)) return false;
    const kind = landmarkKind(landmark);
    if (landmark.modes?.length) return landmark.modes.some((mode) => overlays[modeToggleKeys[mode]] !== false);
    return enabled[kind] !== false;
  }).map((landmark) => ({
    ...landmark,
    visibleModes: (landmark.modes || []).filter((mode) => overlays[modeToggleKeys[mode]] !== false),
  }));
});
const planningOverlayVisible = computed(() => showPlanOverlay.value && (hasCurrentMapPlan.value || planningMode.value));
const hasVisibleIconStamps = computed(() => planningOverlayVisible.value && (planDrawings[activeDrawingKey.value] || [])
  .some((annotation) => annotation.type === 'stamp' && annotation.mark?.kind === 'icon' && isPlanLayerVisible(planLayerOf(annotation))));

const terrainColors = {
  void: '#101811', wall: terrainWallPalette.fill, water: '#3979bd', creek: '#61a8cf', lava: '#bc4739',
  inflatableWall: '#7d8f86',
  dirt: '#92704c', rock: '#a38456', floor: '#465649', road: '#565a5a',
  jungle: '#4b673a', jungleMud: '#596341',
  stairs: '#8c8a70', ladder: '#a98c63', manhole: '#8e997c', platform: '#62696b',
  elevator: '#cbd1ca',
  door: '#d7a94f', openDoor: '#baa371', window: '#5d9aaa', counter: '#978879',
};
const doorAccessColors = { unlocked: '#76ac60', unknown: '#c7b963', controlled: '#c88752', locked: '#c36060' };
const tileEdgesByDirection = ['south', 'north', 'east', 'west'];

function offsetTileEdge({ dir, pixelX, pixelY }) {
  const offset = dir < 2 ? pixelY : pixelX;
  const inward = dir % 2 === 0 ? -offset : offset;
  // Snap from the facing edge to the opposite edge if the placement crosses
  // the midpoint of its 32-pixel tile.
  return inward > 16 ? dir ^ 1 : dir;
}


function reducedTerrainKind(entry) {
  const def = entry?.def || '';
  if (!entry || /^(?:Turf\.OpenSpace|Turf\.Closed\.Cordon)(?:\.|$)/i.test(def)) return 'void';
  if (/^Turf\.Closed\./i.test(def)) return 'wall';
  if (/^Turf\.Open\..*(?:River|Water)/i.test(def)) return 'water';
  if (/^Turf\.Open\..*HotLava/i.test(def)) return 'lava';
  if (/\.(?:RampTop|RampBottom|Stairs)(?:\.|$)/i.test(def)) return 'stairs';
  if (/\.(?:Street|Road|Asphalt)(?:\.|$)/i.test(def)) return 'road';
  if (entry.digging === 'pickaxe') return 'rock';
  if (entry.digging === 'trenchable' || /\.(?:Dirt|Mud|Sand\w*)(?:\.|$)/i.test(def)) return 'dirt';
  return 'floor';
}

function reducedTerrainColor(map, entry, kind = reducedTerrainKind(entry)) {
  if ((map.id === 'BR135' || map.id === 'LV976')
    && /^Turf\.Open\.(?:AutoTurf\.StrataGrass|VineFloor)(?:\.|$)/i.test(entry?.def || '')) {
    return terrainColors[/\.Layer0Mud/i.test(entry.def) ? 'jungleMud' : 'jungle'];
  }
  return terrainColors[kind];
}

function mapFixtureKind(entry) {
  const def = entry?.def || '';
  if (def === 'Structure.Elevator.Marker') return 'elevator';
  if (entry?.solidShuttlePart) return 'wall';
  if (!/^Obj\.Structure\./i.test(def)) return null;
  if (def === 'Obj.Structure.Water.Creek') return 'creek';
  if (/\.Sign\.|DoorControl|DoorDisplay|DoorButton|DoorConsole/i.test(def)) return null;
  if (/^Obj\.Structure\.(?:Machinery\.Door|Inflatable\.(?:Popped\.)?Door|Fence\..*\.Door|Prop\..*\.ElevatorDoor)(?:\.|$)/i.test(def)) {
    return /(?:^|\.)Open(?:\.|$)|OpenShutters/i.test(def) || /^(?:door_)?open$/i.test(entry.state) ? 'openDoor' : 'door';
  }
  if (/\.(?:Window|WindowFrame)(?:\.|$)/i.test(def)) return 'window';
  if (/^Obj\.Structure\.Inflatable(?:\.|$)/i.test(def)) return 'inflatableWall';
  if (/^Obj\.Structure\.(?:Prop\.)?Fence(?:\.|$)/i.test(def)) return 'fence';
  if (/^Obj\.Structure\.Barricade\.(?:Handrail|Sandbags|Wooden|Deployable)(?:\.|$)/i.test(def)) return 'edgeBarrier';
  if (def === 'Obj.Structure.Girder.Broken') return 'girder';
  if (def === 'Obj.Structure.Prop.BrokenLadder') return 'ladder';
  if (/^Obj\.Structure\.Manhole$/i.test(def)) return 'manhole';
  if (/^Obj\.Structure\.(?:Ladder|Manhole\.Open)(?:\.|$)/i.test(def)) return 'ladder';
  if (/^Obj\.Structure\.Stairs(?:\.|$)/i.test(def)) return 'stairs';
  if (/^Obj\.Structure\.(?:Platform|Catwalk)(?:\.|$)/i.test(def)) return 'platform';
  if (/^Obj\.Structure\.(?:Counter|Surface\.Counter)(?:\.|$)/i.test(def)) return 'counter';
  return null;
}

function mapFixtureIsBroken(kind, { def, state }) {
  if (!kind) return false;
  // Map palettes can select a broken sprite state on the intact fence definition.
  return /\.(?:Broken|Popped|Shattered|Destroyed|WindowFrame|BrokenLadder)(?:\.|$)/i.test(def)
    || /^(?:(?:special_)?brokenfence\d*|brokendoor\d*|(?:wall|door)_popped(?:_black)?)$/i.test(state);
}

function createTileLayer(map, scale = 1) {
  const layer = document.createElement('canvas');
  layer.width = map.width * scale;
  layer.height = map.height * scale;
  return layer;
}

function doorSpan(entry) {
  const width = entry.doorWidth || (/\.MultiTile\./i.test(entry.def) ? 2 : 1);
  // Opposite sides of a dropship use different facing values, but both
  // crew hatches run north from the placed tile along the hull.
  if (/\.Dropshipside\./i.test(entry.def)) return { width, east: false };
  // Placed airlocks with directions 0/1 extend north and 2/3 extend east.
  // The three-tile dropship blast door can also use a wide default frame.
  const wideDefault = entry.dir === 0 && width > 2 && entry.sprite?.width > entry.sprite?.height;
  return { width, east: entry.dir >= 2 || wideDefault };
}

function buildReducedTerrainCanvases(map, defs, cells) {
  const rgb = (color) => Number.parseInt(color.slice(1), 16);
  const voidColor = rgb(terrainColors.void);
  const tiles = defs.map((entry) => {
    const kind = reducedTerrainKind(entry);
    return { color: rgb(reducedTerrainColor(map, entry, kind)), wall: kind === 'wall' };
  });
  const cellCount = map.width * map.height;
  return Array.from({ length: map.layers }, (_, floor) => {
    const ground = createTileLayer(map);
    const fixtures = createTileLayer(map);
    const groundContext = ground.getContext('2d');
    const fixtureContext = fixtures.getContext('2d');
    const groundImage = groundContext.createImageData(map.width, map.height);
    const fixtureImage = fixtureContext.createImageData(map.width, map.height);
    const floorOffset = floor * cellCount;
    for (let i = 0; i < cellCount; i++) {
      const tile = tiles[cells[floorOffset + i]];
      const pixels = tile?.wall ? fixtureImage.data : groundImage.data;
      const color = tile?.color ?? voidColor;
      const pixel = i * 4;
      pixels[pixel] = color >> 16;
      pixels[pixel + 1] = (color >> 8) & 255;
      pixels[pixel + 2] = color & 255;
      pixels[pixel + 3] = 255;
    }
    groundContext.putImageData(groundImage, 0, 0);
    fixtureContext.putImageData(fixtureImage, 0, 0);
    return { ground, fixtures };
  });
}

function defaultFloor(map) {
  return Math.min(defaultOpenLayer, map?.layers || defaultOpenLayer);
}

function validMapFloor(map, value) {
  return Number.isInteger(value) && value >= 1 && value <= map.layers;
}

async function fetchMap(map, signal) {
  const cached = loadedMapData.get(map.id);
  if (cached) {
    loadedMapData.delete(map.id);
    loadedMapData.set(map.id, cached);
    return cached;
  }
  const url = `/api/maps/${map.id}`;
  const [details, placed, cells] = await Promise.all([
    [`${url}.json`, 'json'],
    [`${url}.placements.bin`, 'arrayBuffer'],
    [`${url}.terrain.bin`, 'arrayBuffer'],
  ].map(async ([path, format]) => {
    const response = await fetch(path, { signal });
    if (!response.ok) throw new Error(`Could not load ${map.name} (${response.status}).`);
    return response[format]();
  }));
  signal.throwIfAborted();
  const data = { details, placed: new Uint16Array(placed), cells: new Uint16Array(cells) };
  loadedMapData.set(map.id, data);
  if (loadedMapData.size > 2) loadedMapData.delete(loadedMapData.keys().next().value);
  return data;
}

async function selectMap(map, floor = defaultFloor(map)) {
  mapRequest?.abort();
  const request = new AbortController();
  mapRequest = request;
  mapLoading.value = true;
  loadError.value = '';
  selectedMap.value = map;
  mapData.value = null;
  placements.value = null;
  terrain.value = null;
  terrainCanvases.value = [];
  blockingPropsByFloor.value = [];
  hoverObstaclesByFloor.value = [];
  vegetationByFloor.value = [];
  otherPropsByFloor.value = [];
  atmLandmarks.value = [];
  blockingPropsCache = null;
  vegetationCache = null;
  wallDetailCache = null;
  fixtureSymbols.value = [];
  fixtureBars.value = [];
  planningOverlaySources.value = [];
  buildMapAircraftSurfaces = null;
  aircraftSurfacesByMode.clear();
  aircraftOverlayCanvases.clear();
  wallAboveCache = null;
  selectedLayer.value = validMapFloor(map, floor) ? floor : defaultFloor(map);
  query.value = '';
  mapSearchError.value = '';
  appliedSearchKey.value = '';
  zoom.value = 1;
  pan.x = 0;
  pan.y = 0;
  try {
    const { details, placed, cells } = await fetchMap(map, request.signal);
    if (request.signal.aborted) return false;
    mapData.value = details;
    placements.value = placed;
    terrain.value = cells;
    buildTerrainCanvas();
    paintMapPlacements();
    await nextTick(drawMap);
    return !request.signal.aborted;
  } catch (error) {
    if (!request.signal.aborted) {
      loadError.value = error.message;
      loadedMapData.delete(map.id);
      mapData.value = null;
      request.abort();
    }
    return false;
  } finally {
    if (mapRequest === request) mapLoading.value = false;
  }
}

async function selectMapFromSidebar(map) {
  if (selectedMap.value?.id === map.id && mapData.value && !loadError.value) return;
  const url = new URL(window.location.href);
  url.searchParams.delete('item');
  if (url.hash.startsWith('#plan=')) url.hash = '';
  window.history.replaceState(window.history.state, '', url);
  if (await selectMap(map)) syncMapViewUrl();
}

async function openSelectedMap() {
  if (startMap.value && await selectMap(startMap.value, startFloor.value)) syncMapViewUrl();
}

async function retryMap() {
  const params = new URLSearchParams(window.location.search);
  if (sharedPlanPending && window.location.hash.startsWith('#plan=')) {
    await loadSharedPlanFromUrl(params);
  } else {
    await openMapFromParams(params, selectedMap.value, selectedLayer.value);
  }
}

function selectMapPageFloor(floor) {
  selectedLayer.value = floor;
}

function toggleMapPageRightSidebar() {
  const open = !mapPageSidebarOpen.value;
  mapPageSidebarOpen.value = open;
  if (open && mapSidebarNeedsBackdrop.value) mapPageLeftSidebarOpen.value = false;
}

function toggleMapPageLeftSidebar() {
  const open = !mapPageLeftSidebarOpen.value;
  mapPageLeftSidebarOpen.value = open;
  if (open && mapSidebarNeedsBackdrop.value) mapPageSidebarOpen.value = false;
}

function toggleMapPagePan() {
  if (drawingTool.value === 'pan') drawingTool.value = rememberedPlanningTool.value;
  else {
    if (drawingTool.value !== 'erase') rememberedPlanningTool.value = drawingTool.value;
    drawingTool.value = 'pan';
  }
}

function toggleMapPageErase() {
  if (drawingTool.value === 'erase') drawingTool.value = rememberedPlanningTool.value;
  else {
    if (drawingTool.value !== 'pan') rememberedPlanningTool.value = drawingTool.value;
    drawingTool.value = 'erase';
  }
}

function activateMapPageDrawingTool() {
  drawingTool.value = rememberedPlanningTool.value;
}

function buildTerrainCanvas() {
  const map = selectedMap.value, defs = mapData.value?.terrainPalette, cells = terrain.value;
  if (!map || !defs || !cells) return;
  terrainCanvases.value = buildReducedTerrainCanvases(map, defs, cells);
}

function buildWallLookups(map, defs, cells, wallOverrides) {
  const wallTypes = defs.map((entry) => {
    if (reducedTerrainKind(entry) !== 'wall') return null;
    if (entry.durability?.damageDefined === false) return unbreakableWall;
    const dashes = wallHatchCounts.get(entry.durability?.healthCenti);
    return dashes ? { dashes } : unratedWall;
  });
  const { width, height } = map;
  return wallOverrides.map((overrides, floor) => (x, y) => {
    if (x < 0 || x >= width || y < 0 || y >= height) return null;
    const key = y * width + x;
    return overrides.has(key) ? overrides.get(key) : wallTypes[cells[floor * width * height + key]];
  });
}

function buildWallCanvas(map, wallAt, palette, fillWalls = false) {
  const { width, height } = map;
  const size = tileDetailScale;
  const layer = createTileLayer(map, size);
  const border = size * wallBorderFraction;
  const ctx = layer.getContext('2d');
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const wall = wallAt(x, y);
      if (!wall) continue;
      const left = x * size, top = y * size;
      if (fillWalls || wall.invisible) {
        ctx.fillStyle = palette.fill;
        ctx.fillRect(left, top, size, size);
      }
      if (wall.dashes) drawTileHatches(ctx, left, top, size, wall.dashes, palette.hatch);
      if (!wall.bordered) continue;
      ctx.fillStyle = palette.border;
      const north = wallAt(x, y - 1)?.bordered;
      const south = wallAt(x, y + 1)?.bordered;
      const west = wallAt(x - 1, y)?.bordered;
      const east = wallAt(x + 1, y)?.bordered;
      if (!north) ctx.fillRect(left, top, size, border);
      if (!south) ctx.fillRect(left, top + size - border, size, border);
      if (!west) ctx.fillRect(left, top, border, size);
      if (!east) ctx.fillRect(left + size - border, top, border, size);
      // Join the border through concave corners without marking shared internal edges.
      if (north && west && !wallAt(x - 1, y - 1)?.bordered) ctx.fillRect(left, top, border, border);
      if (north && east && !wallAt(x + 1, y - 1)?.bordered) ctx.fillRect(left + size - border, top, border, border);
      if (south && west && !wallAt(x - 1, y + 1)?.bordered) ctx.fillRect(left, top + size - border, border, border);
      if (south && east && !wallAt(x + 1, y + 1)?.bordered) ctx.fillRect(left + size - border, top + size - border, border, border);
      // Draw the edge-to-edge slash over shared borders so runs of invisible
      // wall tiles read as one continuous diagonal pattern.
      if (wall.invisible) drawInvisibleWallMark(ctx, left, top, size);
    }
  }
  return layer;
}

function getBlockingPropsLayer(map, floor) {
  const tiles = blockingPropsByFloor.value[floor];
  if (!tiles) return null;
  if (blockingPropsCache?.tiles === tiles) return blockingPropsCache.layer;
  const size = tileDetailScale;
  const layer = tiles.some(Boolean) ? createTileLayer(map, size) : null;
  if (layer) {
    const ctx = layer.getContext('2d');
    ctx.fillStyle = blockingPropColor;
    for (let i = 0; i < tiles.length; i++) {
      if (!tiles[i]) continue;
      const x = (i % map.width) * size, y = Math.floor(i / map.width) * size;
      ctx.fillRect(x, y, size, size);
      if (tiles[i] === blockingPropTile.climbable) {
        // A quarter-period offset keeps the three lines clear of tile corners.
        drawTileHatches(ctx, x, y, size, 3, propHatchColor, 0.25);
      }
    }
  }
  blockingPropsCache = { tiles, layer };
  return layer;
}

function drawCenteredPropMarkers(ctx, tiles, mapWidth, { left, top, tile }, box, { circle = false, isCovered } = {}) {
  if (!tiles?.size) return;
  const radius = tile / 3;
  ctx.fillStyle = blockingPropColor;
  ctx.beginPath();
  for (const key of tiles) {
    if (isCovered?.(key)) continue;
    const x = left + (key % mapWidth + 0.5) * tile;
    const y = top + (Math.floor(key / mapWidth) + 0.5) * tile;
    if (x + radius < 0 || x - radius > box.width || y + radius < 0 || y - radius > box.height) continue;
    if (circle) {
      ctx.moveTo(x + radius, y);
      ctx.arc(x, y, radius, 0, Math.PI * 2);
    } else {
      ctx.rect(x - radius, y - radius, radius * 2, radius * 2);
    }
  }
  ctx.fill();
}

function getVegetationLayer(map, floor) {
  const tiles = vegetationByFloor.value[floor];
  if (!tiles?.size) return null;
  if (vegetationCache?.tiles === tiles) return vegetationCache.layer;
  const size = tileDetailScale;
  const stamp = createTileLayer({ width: 1, height: 1 }, size);
  const stampContext = stamp.getContext('2d');
  stampContext.fillStyle = blockingPropColor;
  stampContext.fillRect(0, 0, size, size);
  // With six lines, each full tile repeats the same phase across its edges.
  drawTileHatches(stampContext, 0, 0, size, weakestWallHatchCount, propHatchColor);
  const layer = createTileLayer(map, size);
  const ctx = layer.getContext('2d');
  for (const key of tiles) {
    ctx.drawImage(stamp, (key % map.width) * size, Math.floor(key / map.width) * size);
  }
  vegetationCache = { tiles, layer };
  return layer;
}

function mapSurfaceType(entry) {
  if (/^Turf\.OpenSpace(?:\.|$)/i.test(entry.def || '')) return 'sky';
  if (!/^Turf\.Open\./i.test(entry.def || '')) return null;
  return ['water', 'lava'].includes(reducedTerrainKind(entry)) ? 'liquid' : 'floor';
}

function planningOverlayLayer(map, source, key) {
  if (source.layers[key]) return source.layers[key];
  const { width, height } = map;
  const cellCount = width * height;
  const layer = createTileLayer(map);
  const context = layer.getContext('2d');
  const below = key === 'openSpaceBelow';
  const sky = key === 'openSpaceAbove';
  context.fillStyle = below ? 'rgba(255, 83, 104, 0.38)' : sky ? 'rgba(138, 207, 255, 0.45)' : 'rgba(163, 226, 153, 0.45)';
  for (let i = 0; i < cellCount; i++) {
    const terrainType = source.terrainTypes[source.cells[i]];
    const x = i % width, y = Math.floor(i / width);
    if (below) {
      if (terrainType === 'floor' || terrainType === 'liquid') context.fillRect(x, y, 1, 1);
    } else if (sky && !source.wallAt(x, y)) {
      const surface = source.surfaces.get(i) || terrainType;
      if (surface === 'sky') context.fillRect(x, y, 1, 1);
    } else if (!sky && source.overheadFloorCounts?.[i] && !source.overheadWallCounts?.[i]) {
      context.fillStyle = source.overheadFloorCounts[i] >= 2 ? 'rgba(89, 205, 119, 0.82)' : 'rgba(163, 226, 153, 0.45)';
      context.fillRect(x, y, 1, 1);
    }
  }
  source.layers[key] = layer;
  return layer;
}

function validItemDefinition(id) {
  return typeof id === 'string' && id.split(',').every((part) => /^[a-z0-9_.-]{1,160}$/i.test(part));
}

function searchKey(term, itemDef) {
  return itemDef ? `definition:${itemDef}` : normalizeMapSearch(term);
}

function readRecentSearches() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(searchHistoryStorageKey) || '[]');
    if (!Array.isArray(saved)) return [];
    const ranked = new Map();
    for (const hit of saved) {
      const term = typeof hit?.term === 'string' ? hit.term.trim() : '';
      const itemDef = validItemDefinition(hit?.itemDef) ? hit.itemDef : undefined;
      const key = searchKey(term, itemDef);
      if (!key || ranked.has(key)) continue;
      ranked.set(key, { key, term, itemDef, enabled: hit.enabled !== false });
      if (ranked.size === searchColors.length) break;
    }
    return [...ranked.values()];
  } catch { return []; }
}

function applyQuery() {
  const term = String(query.value || '').trim();
  if (!term) {
    clearSearch();
    return;
  }
  const active = recentSearches.value.find(({ key }) => key === appliedSearchKey.value);
  const itemDef = active?.term === term ? active.itemDef : undefined;
  const { error } = itemDef ? {} : prepareMapSearch(normalizeMapSearch(term));
  mapSearchError.value = error || '';
  if (error) return;
  if (!itemDef) clearLinkedItemParameter();
  activateSearch(term, itemDef);
}

function activateSearch(term, itemDef) {
  const key = searchKey(term, itemDef);
  appliedSearchKey.value = key;
  recentSearches.value = [{ key, term, itemDef, enabled: true }, ...recentSearches.value.filter((search) => search.key !== key)]
    .slice(0, searchColors.length);
  overlays.search = true;
}

function clearLinkedItemParameter() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has('item')) return;
  url.searchParams.delete('item');
  window.history.replaceState(window.history.state, '', url);
}

function setSearchEnabled(index, enabled) {
  const search = recentSearches.value[index];
  if (search) search.enabled = enabled;
}

function clearSearch() {
  const search = recentSearches.value.find((entry) => entry.key === appliedSearchKey.value);
  if (search) search.enabled = false;
  clearLinkedItemParameter();
  query.value = '';
  mapSearchError.value = '';
  appliedSearchKey.value = '';
}

function paintMapPlacements() {
  const map = selectedMap.value;
  const data = mapData.value;
  const values = placements.value;
  if (!map || !data || !values) return;
  const terrainContexts = terrainCanvases.value.map(({ ground, fixtures }) => ({
    ground: ground.getContext('2d'),
    fixtures: fixtures.getContext('2d'),
  }));
  const cells = terrain.value;
  const floorSize = map.width * map.height;
  const propTiles = Array.from({ length: map.layers }, () => new Uint8Array(floorSize));
  const hoverObstacleTiles = Array.from({ length: map.layers }, () => new Set());
  const vegetationTiles = Array.from({ length: map.layers }, () => new Set());
  const otherPropTiles = Array.from({ length: map.layers }, () => new Set());
  const atms = new Map();
  const terrainIndex = (floor, x, y) => cells[floor * floorSize + y * map.width + x];
  const terrainAt = (floor, x, y) => data.terrainPalette[terrainIndex(floor, x, y)];
  const terrainTypes = data.terrainPalette.map(mapSurfaceType);
  const isOpenSpace = (floor, x, y) => terrainTypes[terrainIndex(floor, x, y)] === 'sky';
  const fixtureKinds = data.palette.map((entry) => {
    const kind = mapFixtureKind(entry);
    const vegetation = /^Obj\.Structure\.Flora\./i.test(entry.def);
    const atm = /^Obj\.Structure\.Machinery\.Atm(?:\.|$)/i.test(entry.def);
    const otherProp = !kind && !vegetation && !atm && !entry.hoverObstacle && !entry.blockingPropFootprint && !isItemPlacement(entry)
      && /^(?:Obj\.Structure\.|Structure\.Elevator\.Button\.)/i.test(entry.def)
      && !/^Obj\.Structure\.(?:Blocker|Roof|PlatformDecoration)(?:\.|$)|\.Hidden(?:\.|$)/i.test(entry.def)
      && Boolean(entry.icon) && !entry.icon.startsWith('icons/landmarks.');
    return { kind, broken: mapFixtureIsBroken(kind, entry), vegetation, otherProp, atm };
  });
  const fixtures = [];
  const fenceTiles = Array.from({ length: map.layers }, () => new Map());
  const edgeBars = Array.from({ length: map.layers }, () => new Map());
  const windowTiles = Array.from({ length: map.layers }, () => new Map());
  const glassDoorEdges = Array.from({ length: map.layers }, () => new Map());
  const aircraftFixtureObstacles = Array.from({ length: map.layers }, () => new Set());
  const invisibleWallTiles = Array.from({ length: map.layers }, () => new Set());
  const addEdgeBar = (x, y, floor, direction, color, dashed, iconId) => {
    const edge = tileEdgesByDirection[direction];
    if (edge) edgeBars[floor].set((y * map.width + x) * 4 + direction, { x, y, edge, color, fraction: 1 / 5, dashed, iconId });
  };
  const elevatorStops = new Map();
  const linkedPlacements = new Map();
  const controlGroups = Array.from({ length: map.layers }, () => new Map());
  const stairJoinTiles = Array.from({ length: map.layers }, () => new Map());
  for (let i = 0; i < values.length; i += 4) {
    const x = values[i], y = values[i + 1], floor = values[i + 2], entry = data.palette[values[i + 3]];
    if (entry?.def === 'Structure.Stair.Marker') stairJoinTiles[floor].set(y * map.width + x, { x, y });
    if (!entry?.linkId) continue;
    if (!linkedPlacements.has(entry.linkId)) linkedPlacements.set(entry.linkId, []);
    linkedPlacements.get(entry.linkId).push({ x, y, floor, entry });
    if (!entry.control) continue;
    const key = y * map.width + x;
    if (!controlGroups[floor].has(key)) controlGroups[floor].set(key, {
      id: `${floor}:${x}:${y}`, floor, x, y, buttons: [], linkIds: new Set(), targets: [],
    });
    const group = controlGroups[floor].get(key);
    group.buttons.push({
      name: entry.name || entry.def.split('.').at(-1).replace(/([a-z])([A-Z])/g, '$1 $2'),
      def: entry.def,
    });
    group.linkIds.add(entry.linkId);
  }
  controlGroupsByFloor.value = controlGroups.map((groups) => [...groups.values()].map((group) => {
    const targetsByTile = new Map();
    for (const linkId of group.linkIds) {
      for (const placement of linkedPlacements.get(linkId) || []) {
        if (placement.floor !== group.floor || placement.entry.control) continue;
        const targetKey = placement.y * map.width + placement.x;
        if (!targetsByTile.has(targetKey)) {
          targetsByTile.set(targetKey, {
            x: placement.x, y: placement.y,
            name: placement.entry.name || placement.entry.def.split('.').at(-1).replace(/([a-z])([A-Z])/g, '$1 $2'),
            def: placement.entry.def,
          });
        }
      }
    }
    return {
      id: group.id, x: group.x, y: group.y,
      buttons: [...new Map(group.buttons.map((button) => [`${button.def}:${button.name}`, button])).values()],
      targets: [...targetsByTile.values()],
    };
  }).filter((group) => group.targets.length));
  for (let i = 0; i < values.length; i += 4) {
    const x = values[i], y = values[i + 1], floor = values[i + 2], paletteIndex = values[i + 3];
    const entry = data.palette[paletteIndex];
    const { kind, broken, vegetation, otherProp, atm } = fixtureKinds[paletteIndex];
    const key = y * map.width + x;
    if (/^Obj\.Structure\.Blocker\.(?:InvisibleWall|Forcefield)(?:\.|$)/i.test(entry.def)) {
      aircraftFixtureObstacles[floor].add(key);
    }
    if (/^Obj\.Structure\.Blocker\.InvisibleWall(?:\.|$)/i.test(entry.def)) {
      invisibleWallTiles[floor].add(key);
    }
    if (entry.hoverObstacle) hoverObstacleTiles[floor].add(key);
    if (vegetation) vegetationTiles[floor].add(key);
    if (otherProp) otherPropTiles[floor].add(key);
    if (atm) {
      const id = `atm:${floor}:${key}`;
      atms.set(id, { id, kind: 'atm', name: 'ATM', x, y, layers: [floor + 1] });
    }
    const footprint = entry.blockingPropFootprint;
    if (!kind && footprint) {
      const type = footprint.climbable ? blockingPropTile.climbable : blockingPropTile.solid;
      const tiles = propTiles[floor];
      // The placed tile is the southwest corner of the definition's footprint.
      for (let row = Math.max(0, y - footprint.height + 1); row <= y; row++) {
        for (let column = x; column < Math.min(map.width, x + footprint.width); column++) {
          const key = row * map.width + column;
          // A prop that prevents climbing takes precedence when footprints overlap.
          tiles[key] = Math.max(tiles[key], type);
        }
      }
    }
    if (entry.linkId && (entry.elevatorDoor || /^Structure\.Elevator\.Button\.Level(?:\.|$)/i.test(entry.def))) {
      if (!elevatorStops.has(entry.linkId)) elevatorStops.set(entry.linkId, new Set());
      elevatorStops.get(entry.linkId).add(floor);
    }
    if (kind === 'fence' || /^Obj\.Structure\.Fence\./i.test(entry?.def || '')) {
      fenceTiles[floor]?.set(y * map.width + x, { x, y, dir: entry.dir, family: entry.fenceFamily, gate: kind !== 'fence', broken });
      if (kind === 'fence') continue;
    }
    if (kind === 'edgeBarrier') {
      const direction = offsetTileEdge(entry);
      const nextX = x + (direction === 2 ? 1 : direction === 3 ? -1 : 0);
      const nextY = y + (direction === 0 ? 1 : direction === 1 ? -1 : 0);
      const withinMap = nextX >= 0 && nextX < map.width && nextY >= 0 && nextY < map.height;
      if (!withinMap || !isOpenSpace(floor, x, y) || !isOpenSpace(floor, nextX, nextY)) {
        addEdgeBar(x, y, floor, direction, '#b8ac70', true);
      }
      continue;
    }
    if (kind) {
      if (kind === 'window') {
        if (!windowTiles[floor].has(key)) windowTiles[floor].set(key, new Set());
        if (/^Obj\.Structure\.Window(?:\.Reinforced)?$/i.test(entry.def)) {
          windowTiles[floor].get(key).add(offsetTileEdge(entry));
        }
      }
      if (isGlassDoor(entry)) {
        const direction = offsetTileEdge(entry);
        if (tileEdgesByDirection[direction]) {
          if (!glassDoorEdges[floor].has(key)) glassDoorEdges[floor].set(key, new Set());
          glassDoorEdges[floor].get(key).add(direction);
        }
      }
      const priority = kind === 'door' ? 3 : kind === 'window' ? 2 : kind === 'platform' ? 0 : kind === 'creek' ? -1
        : kind === 'elevator' ? 0.5 : kind === 'manhole' ? 1.5 : 1;
      fixtures.push({ x, y, floor, entry, kind, broken, priority, elevatorHome: kind === 'elevator' });
    }
  }

  // Carriage markers describe the footprint on its starting floor. Linked
  // landing doors and call buttons mark the floors that use the same shaft.
  for (const carriage of fixtures.filter(({ elevatorHome }) => elevatorHome)) {
    for (const floor of elevatorStops.get(carriage.entry.linkId) || []) {
      if (floor === carriage.floor) continue;
      fixtures.push({ ...carriage, floor, elevatorHome: false });
    }
  }

  // Place openings over platforms and keep windows visible under open shutters.
  fixtures.sort((a, b) => a.priority - b.priority);
  const iconTiles = Array.from({ length: map.layers }, () => new Map());
  const openingTiles = Array.from({ length: map.layers }, () => new Map());
  const wallFixtures = Array.from({ length: map.layers }, () => new Set());
  const wallOverrides = Array.from({ length: map.layers }, () => new Map());
  const surfaceOverrides = Array.from({ length: map.layers }, () => new Map());
  for (const { x, y, floor, entry, kind, broken, elevatorHome } of fixtures) {
    const contexts = terrainContexts[floor];
    if (!contexts || (kind === 'platform' && reducedTerrainKind(terrainAt(floor, x, y)) === 'wall')) continue;
    const isDoor = kind === 'door' || kind === 'openDoor';
    const glassDoor = isDoor && isGlassDoor(entry);
    const { width, east } = isDoor ? doorSpan(entry) : { width: 1, east: false };
    const direction = glassDoor ? offsetTileEdge(entry) : null;
    const glassAxis = tileEdgesByDirection[direction] ? direction < 2 : null;
    const id = fixtureIconId(kind, entry, width);
    const fixture = { east };
    const fixturePaintsGround = kind === 'platform' || kind === 'elevator' || kind === 'creek';
    const color = glassDoor ? terrainColors.window
      : isDoor ? (broken ? doorAccessColors.unlocked : doorAccessColors[entry.doorAccess] || doorAccessColors.unknown)
      : terrainColors[kind === 'girder' ? 'wall' : kind];
    const paintTile = (column, row) => {
      const key = row * map.width + column;
      // Keep lone wall-run doors centered. Use the recorded edge for the
      // secure artwork and for doors sharing a tile with a pane or rail.
      const edgeMounted = glassAxis != null && (glassDoorEdges[floor].get(key)?.size > 1
        || /^(?:left|right)secure/i.test(entry.state)
        || windowTiles[floor].has(key) || tileEdgesByDirection.some((_, index) => edgeBars[floor].has(key * 4 + index)));
      if (kind === 'wall' || (kind === 'inflatableWall' && !broken)) wallFixtures[floor].add(key);
      else wallFixtures[floor].delete(key);
      const turf = terrainAt(floor, column, row);
      const terrainKind = reducedTerrainKind(turf);
      const floorBelow = /^Turf\.Open\./i.test(turf?.def || '') && !['water', 'lava', 'void'].includes(terrainKind);
      const opening = isDoor || kind === 'window' || kind === 'girder';
      if (!broken && (kind === 'door' || kind === 'window' || kind === 'counter')) {
        aircraftFixtureObstacles[floor].add(key);
      }
      if (opening) {
        const previous = openingTiles[floor].get(key);
        const perpendicular = edgeMounted && previous?.edgeMounted && previous.east !== glassAxis;
        openingTiles[floor].set(key, {
          x: column, y: row, kind, entry, color, floorBelow, broken, edgeMounted,
          east: width > 1 ? east : perpendicular ? null : glassAxis,
        });
      } else {
        openingTiles[floor].delete(key);
      }
      if (!broken || opening) {
        const showsUnderlyingTerrain = opening && (floorBelow || broken || edgeMounted);
        if (showsUnderlyingTerrain) wallOverrides[floor].delete(key);
        // Dense shuttle parts have no damage definition and can sit on walkable turf.
        else if (entry.solidShuttlePart) wallOverrides[floor].set(key, unbreakableWall);
        else wallOverrides[floor].set(key, wallFixtures[floor].has(key) ? unratedWall : null);
        if (kind === 'platform' || kind === 'elevator' || kind === 'stairs') surfaceOverrides[floor].set(key, 'floor');
        else if (kind === 'creek') surfaceOverrides[floor].set(key, 'liquid');
        const paintGround = showsUnderlyingTerrain ? terrainKind !== 'wall' : fixturePaintsGround;
        const context = paintGround ? contexts.ground : contexts.fixtures;
        const otherContext = paintGround ? contexts.fixtures : contexts.ground;
        otherContext.clearRect(column, row, 1, 1);
        context.fillStyle = showsUnderlyingTerrain ? reducedTerrainColor(map, turf, terrainKind) : color;
        context.fillRect(column, row, 1, 1);
      }
      if (edgeMounted) addEdgeBar(column, row, floor, direction, color, broken, id);
      if (id && !edgeMounted) iconTiles[floor].set(key, { x: column, y: row, entry, id, fixture, broken, elevatorHome });
      else iconTiles[floor].delete(key);
    };
    paintTile(x, y);
    for (let step = 1; step < width; step++) {
      const nextX = x + (east ? step : 0), nextY = y - (east ? 0 : step);
      if (nextX >= map.width || nextY < 0) break;
      const next = terrainAt(floor, nextX, nextY);
      if (!next || reducedTerrainKind(next) === 'wall') break;
      paintTile(nextX, nextY);
    }
  }
  blockingPropsByFloor.value = propTiles;
  hoverObstaclesByFloor.value = hoverObstacleTiles;
  vegetationByFloor.value = vegetationTiles;
  otherPropsByFloor.value = otherPropTiles;
  atmLandmarks.value = [...atms.values()];
  for (let floor = 0; floor < map.layers; floor++) {
    for (const key of invisibleWallTiles[floor]) wallOverrides[floor].set(key, invisibleWall);
  }
  const wallLookups = buildWallLookups(map, data.terrainPalette, cells, wallOverrides);
  planningOverlaySources.value = wallLookups.map((wallAt, floor) => {
    const overheadFloorCounts = new Uint8Array(floorSize);
    const overheadWallCounts = new Uint8Array(floorSize);
    const overheadWallValues = new Array(floorSize).fill(null);
    for (let index = 0; index < floorSize; index++) {
      const x = index % map.width, y = Math.floor(index / map.width);
      let firstWall = null;
      for (let above = floor + 1; above < map.layers; above++) {
        const wall = wallLookups[above](x, y);
        if (wall) {
          overheadWallCounts[index]++;
          firstWall ||= wall;
        } else {
          const surface = surfaceOverrides[above].get(index) || terrainTypes[cells[above * floorSize + index]];
          if (surface === 'floor') overheadFloorCounts[index]++;
        }
      }
      overheadWallValues[index] = overheadWallCounts[index] > 1 ? unbreakableWall : firstWall;
    }
    const overheadWallAt = (x, y) => (x < 0 || x >= map.width || y < 0 || y >= map.height
      ? null : overheadWallValues[y * map.width + x]);
    return {
      wallAt, overheadWallAt, overheadWallCounts, overheadFloorCounts,
      terrainTypes, cells: cells.subarray(floor * floorSize, (floor + 1) * floorSize),
      surfaces: surfaceOverrides[floor], layers: {},
    };
  });
  if (data.aircraft?.length) {
    buildMapAircraftSurfaces = (mode) => buildAircraftSurfaces(map,
      (floor, key) => surfaceOverrides[floor].get(key) || terrainTypes[cells[floor * floorSize + key]],
      (floor, key, x, y) => wallLookups[floor](x, y)
        || (mode === 'safe' && propTiles[floor][key])
        || hoverObstacleTiles[floor].has(key) || aircraftFixtureObstacles[floor].has(key)
        || (fenceTiles[floor].has(key) && !fenceTiles[floor].get(key).broken)
        || tileEdgesByDirection.some((_, direction) => edgeBars[floor].has(key * 4 + direction)),
    );
  }
  const hasNearbyStairJoin = (floor, x, y) => {
    if (floor < 0 || floor >= map.layers) return false;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const column = x + dx, row = y + dy;
      if (column >= 0 && column < map.width && row >= 0 && row < map.height
        && stairJoinTiles[floor].has(row * map.width + column)) return true;
    }
    return false;
  };
  fixtureSymbols.value = iconTiles.map((layer, floor) => {
    const symbols = collectFixtureSymbols(layer, map.width);
    for (const [key, directions] of windowTiles[floor]) {
      const opening = openingTiles[floor].get(key);
      if (!opening?.edgeMounted) continue;
      for (const direction of directions) {
        if (edgeBars[floor].has(key * 4 + direction)) continue;
        addEdgeBar(opening.x, opening.y, floor, direction, terrainColors.window, false);
      }
    }
    for (const { x, y, edge, iconId, dashed } of edgeBars[floor].values()) {
      if (iconId) symbols.push({ x, y, width: 1, height: 1, id: iconId, edge, broken: dashed });
    }
    for (const { x, y } of stairJoinTiles[floor].values()) {
      const above = hasNearbyStairJoin(floor + 1, x, y);
      const below = hasNearbyStairJoin(floor - 1, x, y);
      if (!above && !below) continue;
      const stairArrow = above ? (below ? 'height' : 'north') : 'south';
      const existing = symbols.find((symbol) => symbol.id === 'stairs'
        && x >= symbol.x && x < symbol.x + symbol.width
        && y >= symbol.y && y < symbol.y + symbol.height);
      if (existing) existing.stairArrow = stairArrow;
      else symbols.push({ x, y, width: 1, height: 1, id: 'stairs', stairArrow });
    }
    return symbols;
  });
  fixtureBars.value = fenceTiles.map((layer, floor) => {
    const isWall = (x, y) => wallFixtures[floor].has(y * map.width + x)
      || /^Turf\.Closed\./i.test(terrainAt(floor, x, y)?.def || '');
    return [
      ...collectFenceBars(layer, map, isWall),
      ...edgeBars[floor].values(),
      ...collectOpeningBars(openingTiles[floor], layer, map, isWall),
    ];
  });
}

function isItemPlacement(entry) {
  return entry?.category === 'items' || entry?.category === 'cash';
}

function searchItemName(candidate, denomination = null) {
  if (denomination !== null) return `$${denomination} spacecash`;
  const name = mapSearchDisplayName(candidate) || candidate.def.split('.').at(-1).replace(/([a-z])([A-Z])/g, '$1 $2');
  return name.charAt(0).toUpperCase() + name.slice(1);
}

function addSearchTileItem(items, name, count, rank) {
  const item = items.get(name);
  if (item) {
    item.count += count;
    item.rank = Math.max(item.rank, rank);
  } else {
    items.set(name, { count, rank });
  }
}

function collectSearchResults() {
  const results = recentSearches.value.map(({ key, itemDef }) => ({
    key, itemIds: itemDef?.split(','),
    kind: isMapCashSearch(key, itemDef) ? 'cash' : 'name',
    ...prepareMapSearch(key),
    count: 0, tiles: new Map(),
  }));
  const values = placements.value;
  const data = mapData.value;
  const map = selectedMap.value;
  if (!results.length || !values || !data || !map) return results;
  const allowsProps = results.some((search) => search.allowsProps);
  const paletteMatches = data.palette.map((entry) => {
    const searchable = [...(entry.startingContents || [])];
    if (isItemPlacement(entry) || (allowsProps && isSearchableMapProp(entry))
      || results.some(({ kind, itemIds }) => itemIds?.includes(entry.def) || (kind === 'cash' && entry.cashRegister))) {
      searchable.push({ ...entry, count: 1, fixture: allowsProps ? mapFixtureKind(entry) : undefined });
    }
    if (!searchable.length) return null;
    const totals = new Map();
    for (const candidate of searchable) {
      const descriptor = describeMapSearchCandidate(candidate);
      const { denomination } = descriptor;
      const matches = results.flatMap((search) => {
        const rank = search.itemIds ? (matchesItemDefinition(candidate.def, search.itemIds) ? 2 : -1) : search.rank(descriptor);
        return rank >= 0 ? [{ search, rank }] : [];
      });
      if (!matches.length) continue;
      const itemName = searchItemName(candidate, denomination);
      for (const { search, rank } of matches) {
        if (!totals.has(search)) totals.set(search, { count: 0, cashValue: 0, randomCash: false, items: new Map() });
        const total = totals.get(search);
        addSearchTileItem(total.items, itemName, candidate.count, rank);
        total.count += candidate.count;
        if (denomination !== null) total.cashValue += denomination * candidate.count;
        if (candidate.cashRegister) total.randomCash = true;
      }
    }
    return totals.size ? totals : null;
  });
  const floor = selectedLayerIndex.value;
  for (let i = 0; i < values.length; i += 4) {
    if (values[i + 2] !== floor) continue;
    const entry = paletteMatches[values[i + 3]];
    if (!entry) continue;
    const key = values[i + 1] * map.width + values[i];
    for (const [search, total] of entry) {
      search.count += total.count;
      let tile = search.tiles.get(key);
      if (!tile) {
        tile = { count: 0, cashValue: 0, randomCash: false, items: new Map() };
        search.tiles.set(key, tile);
      }
      for (const [name, { count, rank }] of total.items) addSearchTileItem(tile.items, name, count, rank);
      tile.count += total.count;
      tile.cashValue += total.cashValue;
      tile.randomCash ||= total.randomCash;
    }
  }
  return results;
}

function loadItemSearch(itemDef, keepFloor) {
  if (!validItemDefinition(itemDef) || !mapData.value || !placements.value) return;
  const itemIds = itemDef.split(',');
  const candidates = new Map();
  for (const [index, entry] of mapData.value.palette.entries()) {
    const match = matchesItemDefinition(entry.def, itemIds) ? entry
      : entry.startingContents?.find(({ def }) => matchesItemDefinition(def, itemIds));
    if (match) candidates.set(index, match);
  }
  const floors = new Set();
  let candidate;
  for (let index = 0; index < placements.value.length; index += 4) {
    const match = candidates.get(placements.value[index + 3]);
    if (!match) continue;
    candidate ??= match;
    floors.add(placements.value[index + 2] + 1);
  }
  if (!keepFloor && floors.size && !floors.has(selectedLayer.value)) selectedLayer.value = Math.min(...floors);
  query.value = itemDef === spacecashId ? 'Spacecash' : searchItemName(candidate || { def: itemIds[0] });
  activateSearch(query.value, itemDef);
}

const searchDotOffsets = [
  [],
  [[0, 0]],
  [[-0.19, 0], [0.19, 0]],
  [[0, -0.18], [-0.19, 0.18], [0.19, 0.18]],
];

function searchDotGeometry(x, y, tile, index, count) {
  const [dx, dy] = searchDotOffsets[count][index];
  return { x: x + dx * tile, y: y + dy * tile, radius: tile * (count === 1 ? 0.25 : 0.17) };
}

function searchCalloutAt(event, position, box, layout) {
  if (!position || !visibleSearchResults.value.length || !layout || layout.tile <= 0) return null;
  const tileKey = position.y * selectedMap.value.width + position.x;
  const hits = visibleSearchResults.value.filter(({ tiles }) => tiles.has(tileKey));
  const { tile, left, top } = layout;
  const centerX = left + (position.x + 0.5) * tile;
  const centerY = top + (position.y + 0.5) * tile;
  const pointerX = event.clientX - box.left;
  const pointerY = event.clientY - box.top;
  let nearest = null;
  let nearestDistance = Infinity;
  for (const [index, hit] of hits.entries()) {
    const dot = searchDotGeometry(centerX, centerY, tile, index, hits.length);
    const distance = Math.hypot(pointerX - dot.x, pointerY - dot.y);
    const hitRadius = Math.max(dot.radius, event.pointerType === 'touch' ? 14 : 5);
    if (distance > hitRadius || distance >= nearestDistance) continue;
    nearest = { hit, dot };
    nearestDistance = distance;
  }
  if (!nearest) return null;
  const { hit, dot } = nearest;
  const sideInset = Math.min(128, box.width / 2);
  return {
    id: `${tileKey}:${hit.key}`,
    items: [...hit.tiles.get(tileKey).items]
      .sort(([left, a], [right, b]) => b.rank - a.rank || left.localeCompare(right))
      .map(([name, { count }]) => [name, count]),
    color: hit.color,
    x: (dot.x - left) / tile,
    y: (dot.y - top) / tile,
    radiusScale: dot.radius / tile,
    above: dot.y > box.height / 2,
    alignment: dot.x < sideInset ? '0%' : dot.x > box.width - sideInset ? '-100%' : '-50%',
  };
}

function projectSearchCallout() {
  const hit = hoveredSearchCallout.value || pinnedSearchCallout.value;
  const box = stageSize.value;
  const layout = box && mapLayout(box);
  if (!hit || !layout || layout.tile <= 0) return null;
  const { left, top, tile } = layout;
  const x = left + hit.x * tile;
  const y = top + hit.y * tile;
  if (x < 0 || x > box.width || y < 0 || y > box.height) return null;
  const offset = Math.max(12, hit.radiusScale * tile + 6);
  return {
    items: hit.items,
    style: {
      color: hit.color,
      left: `${x}px`,
      transform: `translateX(${hit.alignment})`,
      [hit.above ? 'bottom' : 'top']: `${(hit.above ? box.height - y : y) + offset}px`,
    },
  };
}

function clearSearchCallout() {
  clearTimeout(searchCalloutTimer);
  hoveredSearchCallout.value = null;
  pinnedSearchCallout.value = null;
}

function pinSearchCallout(event, position) {
  const box = stage.value?.getBoundingClientRect();
  const callout = box && searchCalloutAt(event, position, box, mapLayout(box));
  clearSearchCallout();
  if (!callout) return false;
  pinnedSearchCallout.value = callout;
  searchCalloutTimer = setTimeout(() => {
    pinnedSearchCallout.value = null;
  }, 3000);
  return true;
}

function drawMap() {
  const scale = window.devicePixelRatio || 1;
  const view = renderMap(canvas.value, scale);
  syncMarkerPulse(view, scale);
}

async function pollLocalPlayerLocation() {
  if (!localLocationEnabled.value) return;
  try {
    const response = await fetch('http://127.0.0.1:8765/location.json', { cache: 'no-store', signal: AbortSignal.timeout(900) });
    if (!response.ok) throw new Error('Local hook not connected');
    const document = await response.json();
    if (document.schema !== 'gruntzmapper-location-v1') throw new Error('Local hook version mismatch');
    const player = document.player;
    if (player && Date.now() - Date.parse(player.updatedAt) < 5000) {
      const previous = localPlayerLocation.value;
      localPlayerLocation.value = player;
      localPlayerStatus.value = document.status || 'Connected';
      if (!previous || previous.mapId !== player.mapId || previous.floor !== player.floor || previous.x !== player.x || previous.y !== player.y) drawMap();
      if (localPlayerFollow.value) followPlayerLocation(player);
    } else {
      localPlayerLocation.value = null;
      localPlayerStatus.value = document.status === 'Connected to the game' ? 'Waiting for an in-game player…' : document.status || 'Waiting for player location…';
    }
  } catch {
    localPlayerLocation.value = null;
    localPlayerStatus.value = 'Start the game with the location hook';
  }
}

function toggleLocalPlayerFollow() {
  localPlayerFollow.value = !localPlayerFollow.value;
  if (localPlayerFollow.value && localPlayerLocation.value) followPlayerLocation(localPlayerLocation.value);
}

async function followPlayerLocation(player) {
  if (!localPlayerFollow.value || localPlayerFollowPending) return;
  localPlayerFollowPending = true;
  try {
    const map = maps.value.find((entry) => entry.id === player.mapId);
    if (!map) {
      localPlayerStatus.value = `Map ${player.mapId} is not available in this build`;
      return;
    }
    if (selectedMap.value?.id !== map.id && !(await selectMap(map, player.floor))) return;
    selectedLayer.value = Math.max(1, Math.min(player.floor, map.layers || 1));
    await nextTick();
    const box = stage.value?.getBoundingClientRect();
    const layout = box && mapLayout(box);
    if (!box || !layout) return;
    pan.x = box.width / 2 - (box.width - map.width * layout.tile) / 2 - (player.x + 0.5) * layout.tile;
    pan.y = box.height / 2 - (box.height - map.height * layout.tile) / 2 - (player.y + 0.5) * layout.tile;
    drawMap();
  } finally {
    localPlayerFollowPending = false;
  }
}

function mergedHazardIconSize(tile, level) {
  return Math.max(22, tile * 2.5) * hazardOverlayLevels[level - 1].mergedScale;
}

function hitsHazardIcon(level, dx, dy, size, padding) {
  if (level === 1) return Math.hypot(dx, dy) <= size * 0.47 + padding;
  if (level === 2) return Math.abs(dx) + Math.abs(dy) <= size / 2 + padding;
  const halfWidth = (dy + size * 0.52) / 1.84;
  return dy >= -size * 0.52 - padding && dy <= size * 0.4 + padding
    && Math.abs(dx) <= Math.max(0, halfWidth) + padding;
}

function hazardBubbleAt(event, includeArea = false) {
  if (!overlays.hazards || !overlays.hazardsMerged) return null;
  const box = stage.value?.getBoundingClientRect();
  const layout = box && mapLayout(box);
  if (!layout || layout.tile <= 0) return null;
  const { tile, left, top } = layout;
  const x = (event.clientX - box.left - left) / tile;
  const y = (event.clientY - box.top - top) / tile;
  const padding = (event.pointerType === 'touch' ? 6 : 3) / tile;
  let iconHit = null;
  let areaHit = null;
  let nearestIcon = Infinity;
  let nearestSource = Infinity;
  for (const bubble of floorHazardBoundaries.value) {
    const dx = x - bubble.center.x;
    const dy = y - bubble.center.y;
    const iconSize = mergedHazardIconSize(tile, bubble.level) / tile;
    if (hitsHazardIcon(bubble.level, dx, dy, iconSize, padding)) {
      const distance = Math.hypot(dx, dy);
      if (distance < nearestIcon) {
        iconHit = bubble;
        nearestIcon = distance;
      }
    }
    if (includeArea) {
      for (const circle of bubble.circles) {
        const distance = Math.hypot(x - circle.x, y - circle.y);
        if (distance > circle.radius || distance >= nearestSource) continue;
        areaHit = bubble;
        nearestSource = distance;
      }
    }
  }
  return iconHit || areaHit;
}

function projectHazards({ tile, left, top }, box) {
  const rings = [];
  const icons = [];
  if (!overlays.hazards) return { rings, icons };
  const merged = overlays.hazardsMerged;
  const size = Math.max(9, tile * 0.94);
  const isVisible = (x, y, margin) => x >= -margin && x <= box.width + margin && y >= -margin && y <= box.height + margin;
  for (const bubble of floorHazardBoundaries.value) {
    const { level, center, circles } = bubble;
    if (!merged && !overlays[`hazardLevel${level}`]) continue;
    const emphasized = merged && (bubble === hoveredHazardBubble.value || bubble === pinnedHazardBubble.value);
    for (const { x, y, radius, level: tileLevel, boundary } of circles) {
      const screenX = left + x * tile;
      const screenY = top + y * tile;
      const reach = radius * tile;
      if ((boundary.length || emphasized) && isVisible(screenX, screenY, reach)) {
        rings.push({ x: screenX, y: screenY, reach, boundary, emphasized });
      }
      if (!merged && isVisible(screenX, screenY, size)) icons.push({ x: screenX, y: screenY, level: tileLevel, size });
    }
    if (merged) {
      const bubbleSize = mergedHazardIconSize(tile, level);
      const x = left + center.x * tile;
      const y = top + center.y * tile;
      if (isVisible(x, y, bubbleSize)) icons.push({ x, y, level, size: bubbleSize, emphasized });
    }
  }
  return { rings, icons };
}

function traceHazardBoundaries(ctx, hazards) {
  ctx.beginPath();
  for (const { x, y, reach, boundary } of hazards) {
    for (const [start, end] of boundary) {
      ctx.moveTo(x + Math.cos(start) * reach, y + Math.sin(start) * reach);
      ctx.arc(x, y, reach, start, end);
    }
  }
}

function drawHazardRings(ctx, hazards) {
  const emphasized = hazards.filter((hazard) => hazard.emphasized);
  ctx.save();
  if (emphasized.length) {
    ctx.fillStyle = hazardColor;
    ctx.globalAlpha = 0.24;
    ctx.beginPath();
    // One nonzero fill gives the union a consistent tint even where circles overlap.
    for (const { x, y, reach } of emphasized) {
      ctx.moveTo(x + reach, y);
      ctx.arc(x, y, reach, 0, Math.PI * 2);
      ctx.closePath();
    }
    ctx.fill();
  }
  ctx.globalAlpha = 0.68;
  ctx.strokeStyle = hazardColor;
  ctx.lineWidth = 1.25;
  ctx.setLineDash([5, 4]);
  traceHazardBoundaries(ctx, hazards.filter((hazard) => !hazard.emphasized));
  ctx.stroke();
  if (emphasized.length) {
    ctx.globalAlpha = 1;
    ctx.strokeStyle = hazardHighlightColor;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([]);
    traceHazardBoundaries(ctx, emphasized);
    ctx.stroke();
  }
  ctx.restore();
}

function traceHazardIcon(ctx, { x, y, size, level }) {
  ctx.beginPath();
  if (level === 1) {
    ctx.arc(x, y, size * 0.47, 0, Math.PI * 2);
  } else if (level === 2) {
    ctx.moveTo(x, y - size / 2);
    ctx.lineTo(x + size / 2, y);
    ctx.lineTo(x, y + size / 2);
    ctx.lineTo(x - size / 2, y);
  } else {
    ctx.moveTo(x, y - size * 0.52);
    ctx.lineTo(x + size / 2, y + size * 0.4);
    ctx.lineTo(x - size / 2, y + size * 0.4);
  }
  ctx.closePath();
}

function drawHazardIcons(ctx, hazards) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  for (const hazard of hazards) {
    const { x, y, size, level, emphasized } = hazard;
    traceHazardIcon(ctx, hazard);
    ctx.lineWidth = emphasized ? 3 : 1.5;
    ctx.strokeStyle = '#22162e';
    ctx.fillStyle = emphasized ? hazardHighlightColor : hazardColor;
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = ctx.strokeStyle;
    ctx.font = `${emphasized ? 900 : 800} ${Math.max(6, Math.floor(size * (emphasized ? 0.56 : 0.48)))}px system-ui, sans-serif`;
    ctx.fillText(hazardOverlayLevels[level - 1].label[0], x, level === 3 ? y + size * 0.16 : y);
  }
  ctx.restore();
}

function projectMapMarkers({ tile, left, top }, box) {
  const markers = new Map();
  const { width } = selectedMap.value;
  const radius = tile / 2;
  const loiterRadius = 6 * tile;
  const extractionRadius = 5 * tile;
  const markerAt = (key, zoneRadius = 0) => {
    const x = left + (key % width + 0.5) * tile;
    const y = top + (Math.floor(key / width) + 0.5) * tile;
    const margin = Math.max(zoneRadius, radius) + 20;
    if (x < -margin || y < -margin || x > box.width + margin || y > box.height + margin) return null;
    if (!markers.has(key)) markers.set(key, { x, y, radius, labels: [], modeZones: [], modeDetails: [], searchDots: [] });
    return markers.get(key);
  };

  for (const landmark of visibleLandmarks.value) {
    const { x, y, name } = landmark;
    const kind = landmarkKind(landmark);
    const mode = landmark.visibleModes?.[0] || landmark.modes?.[0];
    const locationType = landmark.locationTypes?.[mode];
    const zoneRadius = kind === 'loiter' ? loiterRadius
      : kind === 'extraction' ? extractionRadius
        : landmark.zoneRadiusTiles ? landmark.zoneRadiusTiles * tile : 0;
    const marker = markerAt(Math.floor(y) * width + Math.floor(x), zoneRadius);
    if (!marker) continue;
    if (kind === 'loiter') {
      marker.loiter = { x: left + (x + 0.5) * tile, y: top + (y + 0.5) * tile, radius: loiterRadius, name };
      continue;
    }
    const color = landmarkColors[mode] || landmarkColors[kind] || landmarkColors.named;
    const radiusTiles = Math.round(landmark.zoneRadiusTiles || 0);
    if (name) marker.labels.push({ name, descriptor: mode ? `${locationType || 'Spawn'} r${radiusTiles}` : '', color });
    marker.color ??= color;
    if (mode) marker.modeDetails.push({ id: landmark.id, name, type: locationType || 'Spawn', radius: radiusTiles });
    if (landmark.zoneRadiusTiles) {
      marker.modeZones.push({
        id: landmark.id,
        x: left + (x + 0.5) * tile,
        y: top + (y + 0.5) * tile,
        radius: zoneRadius,
        color,
      });
    }
    if (kind === 'extraction') {
      marker.extraction = { x: marker.x, y: marker.y, radius: extractionRadius };
      marker.color = color;
    }
  }
  for (const { color, kind, tiles } of visibleSearchResults.value) {
    for (const [key, { count, cashValue, randomCash }] of tiles) {
      const marker = markerAt(key);
      if (!marker) continue;
      const value = kind === 'cash' ? cashValue : count;
      const label = randomCash ? '?' : value ? (kind === 'cash' ? `$${value}` : String(value)) : '';
      marker.searchDots.push({ color, label });
    }
  }

  // Keep every search color visible when several searches hit the same tile.
  for (const marker of markers.values()) {
    const dots = marker.searchDots;
    dots.forEach((dot, index) => {
      Object.assign(dot, searchDotGeometry(marker.x, marker.y, tile, index, dots.length));
    });
  }
  return [...markers.values()];
}

function drawLocationRings(ctx, markers) {
  ctx.save();
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  for (const marker of markers) {
    for (const kind of ['loiter', 'extraction']) {
      const zone = marker[kind];
      if (!zone) continue;
      ctx.strokeStyle = landmarkColors[kind];
      ctx.beginPath();
      ctx.arc(zone.x, zone.y, zone.radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const zone of marker.modeZones) {
      const activeLandmarkId = pinnedLandmarkCallout.value?.landmarkId || hoveredLandmarkCallout.value?.landmarkId;
      if (zone.id !== activeLandmarkId) continue;
      ctx.strokeStyle = zone.color;
      ctx.beginPath();
      ctx.arc(zone.x, zone.y, zone.radius, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function locationCalloutAt(event) {
  if (!overlays.landmarks || !visibleLandmarks.value.some(({ modes }) => modes?.length)) return null;
  const box = stage.value?.getBoundingClientRect();
  const layout = box && mapLayout(box);
  if (!box || !layout || layout.tile <= 0) return null;
  const pointerX = event.clientX - box.left;
  const pointerY = event.clientY - box.top;
  let nearest = null;
  let nearestDistance = Infinity;
  for (const marker of projectMapMarkers(layout, box)) {
    if (!marker.modeDetails.length) continue;
    const distance = Math.hypot(pointerX - marker.x, pointerY - marker.y);
    if (distance > Math.max(14, marker.radius + 7) || distance >= nearestDistance) continue;
    nearest = { marker, distance };
    nearestDistance = distance;
  }
  if (!nearest) return null;
  const { marker } = nearest;
  const detail = marker.modeDetails[0];
  const inset = Math.min(124, box.width / 2);
  const x = Math.max(inset, Math.min(box.width - inset, marker.x));
  const y = marker.y < 92 ? marker.y + 30 : marker.y - 10;
  return {
    id: `${detail.id}:${marker.x}:${marker.y}`,
    landmarkId: detail.id,
    name: detail.name,
    type: detail.type,
    radius: detail.radius,
    style: { left: `${x}px`, top: `${y}px`, transform: marker.y < 92 ? 'translate(-50%, 0)' : 'translate(-50%, -100%)' },
  };
}

function projectLandmarkCallout() {
  return pinnedLandmarkCallout.value || hoveredLandmarkCallout.value;
}

function pinLandmarkCallout(event) {
  const callout = locationCalloutAt(event);
  if (!callout) {
    pinnedLandmarkCallout.value = null;
    return false;
  }
  pinnedLandmarkCallout.value = pinnedLandmarkCallout.value?.id === callout.id ? null : callout;
  return true;
}

function drawSearchLabels(ctx, markers, renderScale) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f3f7ee';
  ctx.shadowColor = '#000c';
  ctx.shadowBlur = 1.5 * renderScale;
  ctx.shadowOffsetY = renderScale;
  for (const { searchDots } of markers) {
    for (const { x, y, label, radius } of searchDots) {
      const fontSize = Math.floor(radius * 1.08);
      if (fontSize < 10 || !label) continue;
      ctx.font = `700 ${fontSize}px system-ui, sans-serif`;
      ctx.fillText(label, x, y);
    }
  }
  ctx.restore();
}

function drawSearchResults(ctx, markers, renderScale) {
  for (const { searchDots } of markers) {
    for (const { x, y, color, radius } of searchDots) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  drawSearchLabels(ctx, markers, renderScale);
}

function drawMapMarkerLabels(ctx, markers, tile, box, renderScale) {
  if (tile < 3.4) return;
  const fontSize = Math.max(10, Math.min(13, tile * 2.1)) + 2;
  const rowHeight = fontSize + 4;
  const placed = [];
  ctx.save();
  ctx.font = `600 ${fontSize}px Inter, sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.shadowColor = '#000';
  ctx.shadowBlur = 4 * renderScale;
  ctx.shadowOffsetY = 1.5 * renderScale;

  ctx.textAlign = 'center';
  ctx.fillStyle = landmarkColors.loiter;
  for (const { loiter } of markers) {
    if (!loiter?.name) continue;
    const { x, y, radius, name } = loiter;
    const width = ctx.measureText(name).width;
    const below = y + radius + 5;
    const above = y - radius - 5 - rowHeight;
    const top = below + rowHeight > box.height && above >= 0 ? above : below;
    ctx.fillText(name, x, top + rowHeight / 2);
    placed.push({ left: x - width / 2, right: x + width / 2, top, bottom: top + rowHeight });
  }
  placed.sort((a, b) => a.bottom - b.bottom);
  ctx.textAlign = 'left';

  for (const { x, y, radius, labels } of markers) {
    if (!labels.length) continue;
    const width = Math.max(...labels.map(({ name, descriptor }) => ctx.measureText(`${name}${descriptor ? ` (${descriptor})` : ''}`).width));
    const height = labels.length * rowHeight;
    const rightSide = x + radius + 5;
    const left = rightSide + width <= box.width ? rightSide : Math.max(2, x - radius - 5 - width);
    let top = Math.max(0, Math.min(y - rowHeight / 2, box.height - height));
    for (const previous of placed) {
      if (left < previous.right + 4 && left + width + 4 > previous.left
        && top < previous.bottom && top + height > previous.top) top = previous.bottom;
    }
    placed.push({ left, right: left + width, top, bottom: top + height });
    placed.sort((a, b) => a.bottom - b.bottom);
    labels.forEach(({ name, descriptor, color }, row) => {
      ctx.fillStyle = color;
      const y = top + (row + 0.5) * rowHeight;
      ctx.font = `600 ${fontSize}px Inter, sans-serif`;
      ctx.fillText(name, left, y);
      if (descriptor) {
        const nameWidth = ctx.measureText(name).width;
        ctx.font = `italic 700 ${fontSize}px Inter, sans-serif`;
        ctx.fillText(` (${descriptor})`, left + nameWidth, y);
      }
    });
  }
  ctx.restore();
}

function drawControlOverlay(ctx, map, layout, box) {
  const groups = visibleControlGroups.value;
  if (!groups.length) return [];
  const { left, top, tile } = layout;
  const activeIds = new Set(activeControlGroups.value.map(({ id }) => id));
  const activeTargets = new Set(activeControlGroups.value.flatMap(({ targets }) => targets.map(({ x, y }) => `${x},${y}`)));
  const allTargets = new Map();
  for (const group of groups) for (const target of group.targets) allTargets.set(`${target.x},${target.y}`, target);
  for (const target of allTargets.values()) {
    const active = activeTargets.has(`${target.x},${target.y}`);
    const x = left + target.x * tile, y = top + target.y * tile;
    ctx.fillStyle = active ? 'rgba(57, 255, 119, .42)' : 'rgba(57, 255, 119, .16)';
    ctx.fillRect(x, y, tile, tile);
    ctx.strokeStyle = active ? 'rgba(123, 255, 163, .95)' : 'rgba(94, 220, 127, .52)';
    ctx.lineWidth = active ? Math.max(2, tile * 0.045) : Math.max(1, tile * 0.025);
    ctx.strokeRect(x + ctx.lineWidth / 2, y + ctx.lineWidth / 2, Math.max(0, tile - ctx.lineWidth), Math.max(0, tile - ctx.lineWidth));
  }
  for (const group of activeControlGroups.value) {
    const fromX = left + (group.x + 0.5) * tile, fromY = top + (group.y + 0.5) * tile;
    ctx.save();
    ctx.strokeStyle = 'rgba(119, 255, 158, .96)';
    ctx.lineWidth = Math.max(2, tile * 0.045);
    ctx.setLineDash([Math.max(3, tile * 0.12), Math.max(2, tile * 0.08)]);
    for (const target of group.targets) {
      ctx.beginPath();
      ctx.moveTo(fromX, fromY);
      ctx.lineTo(left + (target.x + 0.5) * tile, top + (target.y + 0.5) * tile);
      ctx.stroke();
    }
    ctx.restore();
  }
  for (const group of groups) {
    const active = activeIds.has(group.id);
    const x = left + (group.x + 0.5) * tile, y = top + (group.y + 0.5) * tile;
    const radius = Math.max(18, tile * 0.62);
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = active ? 'rgba(29, 230, 91, .62)' : 'rgba(29, 230, 91, .32)';
    ctx.fill();
    ctx.lineWidth = active ? 3 : 2;
    ctx.strokeStyle = active ? '#8dffae' : '#35df73';
    ctx.stroke();
  }
  if (activeControlGroups.value.length) {
    const target = cursorTile.value;
    const names = [...new Set(activeControlGroups.value.flatMap(({ buttons }) => buttons.map(({ name }) => name)))];
    const count = new Set(activeControlGroups.value.flatMap(({ targets }) => targets.map(({ x, y }) => `${x},${y}`))).size;
    const label = `${names.join(' + ')} · ${count} linked tile${count === 1 ? '' : 's'}`;
    const fontSize = Math.max(11, Math.min(14, tile * 0.2));
    ctx.save();
    ctx.font = `700 ${fontSize}px Inter, sans-serif`;
    const width = Math.min(box.width - 12, ctx.measureText(label).width + 18);
    const x = Math.max(6, Math.min(box.width - width - 6, left + (target.x + 0.5) * tile - width / 2));
    const y = Math.max(6, Math.min(box.height - fontSize - 18, top + target.y * tile - fontSize - 15));
    ctx.fillStyle = 'rgba(8, 20, 11, .96)';
    ctx.strokeStyle = '#55ef87';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(x, y, width, fontSize + 12, 5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#eaffef';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, x + width / 2, y + (fontSize + 12) / 2, width - 12);
    ctx.restore();
  }
  return groups.map((group) => ({
    x: left + (group.x + 0.5) * tile,
    y: top + (group.y + 0.5) * tile,
    radius: Math.max(18, tile * 0.62),
  }));
}

function syncMarkerPulse(view, scale) {
  cancelAnimationFrame(markerFrame);
  markerFrame = 0;
  markerPulseView = null;
  const layer = markerCanvas.value;
  if (!layer) return;
  const context = layer.getContext('2d');
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, layer.width, layer.height);
  const markers = view?.markers.filter(({ color, searchDots }) => color || searchDots.length) || [];
  const controls = view?.controls || [];
  if ((!markers.length && !controls.length) || reducedMotion.matches) return;
  const width = Math.round(view.box.width * scale);
  const height = Math.round(view.box.height * scale);
  if (layer.width !== width) layer.width = width;
  if (layer.height !== height) layer.height = height;
  context.setTransform(scale, 0, 0, scale, 0, 0);
  const namedMarkers = markers.filter(({ color }) => color);
  const hazardMasks = view.hazardIcons.filter(({ x, y, size }) => namedMarkers.some((marker) =>
    Math.hypot(x - marker.x, y - marker.y) <= size + marker.radius + 8));
  markerPulseView = { ...view, markers, controls, hazardMasks, layer, context };
  markerFrame = requestAnimationFrame(drawMarkerPulse);
}

function drawMarkerPulse(time) {
  markerFrame = 0;
  const view = markerPulseView;
  if (!view || view.layer !== markerCanvas.value || reducedMotion.matches) return;
  const { context, box, markers, controls, hazardMasks } = view;
  const phase = (time % 1500) / 1500;
  context.clearRect(0, 0, box.width, box.height);
  context.globalAlpha = 0.75 * (1 - phase);
  context.lineWidth = 1.5;
  function drawPulse({ x, y, color, radius }) {
    if (!color) return;
    context.strokeStyle = color;
    context.beginPath();
    context.arc(x, y, radius + 1 + phase * 6, 0, Math.PI * 2);
    context.stroke();
  }
  for (const marker of markers) drawPulse(marker);
  for (const marker of controls) {
    context.save();
    context.globalAlpha = 0.82 * (1 - phase);
    context.strokeStyle = '#35ef79';
    context.lineWidth = Math.max(2, Math.min(4, marker.radius * 0.16));
    context.beginPath();
    context.arc(marker.x, marker.y, marker.radius + 2 + phase * Math.max(7, marker.radius * 0.35), 0, Math.PI * 2);
    context.stroke();
    context.restore();
  }
  if (hazardMasks.length) {
    // Keep the named-location pulses behind the static hazard icons.
    context.save();
    context.globalCompositeOperation = 'destination-out';
    context.globalAlpha = 1;
    for (const hazard of hazardMasks) {
      traceHazardIcon(context, hazard);
      context.lineWidth = hazard.emphasized ? 3 : 1.5;
      context.fill();
      context.stroke();
    }
    context.restore();
  }
  for (const { searchDots } of markers) {
    for (const dot of searchDots) drawPulse(dot);
  }
  context.globalAlpha = 1;
  markerFrame = requestAnimationFrame(drawMarkerPulse);
}

function renderMap(targetCanvas, renderScale, { minimumPlanningLabelPixels = 0 } = {}) {
  const el = targetCanvas;
  const box = stage.value?.getBoundingClientRect();
  if (!el || !box || box.width < 10 || box.height < 10) return;
  el.width = Math.round(box.width * renderScale);
  el.height = Math.round(box.height * renderScale);
  el.style.width = `${box.width}px`;
  el.style.height = `${box.height}px`;
  const ctx = el.getContext('2d');
  ctx.setTransform(renderScale, 0, 0, renderScale, 0, 0);
  // Keep the edges of the pre-rendered tile colors sharp when zooming or exporting.
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#101811';
  ctx.fillRect(0, 0, box.width, box.height);
  if (!selectedMap.value) return;

  const map = selectedMap.value;
  const layout = mapLayout(box);
  const { tile, left, top } = layout;
  const floorIndex = selectedLayerIndex.value;
  ctx.fillStyle = '#19271d';
  ctx.fillRect(left, top, map.width * tile, map.height * tile);
  const terrainLayers = replayBackgroundMode ? terrainCanvases.value[floorIndex]
    : overlays.terrain ? terrainCanvases.value[floorIndex] : null;
  if (terrainLayers) ctx.drawImage(terrainLayers.ground, left, top, map.width * tile, map.height * tile);
  if (!replayBackgroundMode && overlays.props && overlays.vegetation) {
    const vegetationLayer = getVegetationLayer(map, floorIndex);
    if (vegetationLayer) ctx.drawImage(vegetationLayer, left, top, map.width * tile, map.height * tile);
  }
  if (!replayBackgroundMode && overlays.props && overlays.hoverObstacles) {
    drawCenteredPropMarkers(ctx, hoverObstaclesByFloor.value[floorIndex], map.width, layout, box, { circle: true });
  }
  if (!replayBackgroundMode && overlays.props && overlays.blockingProps) {
    const blockingPropsLayer = getBlockingPropsLayer(map, floorIndex);
    if (blockingPropsLayer) ctx.drawImage(blockingPropsLayer, left, top, map.width * tile, map.height * tile);
  }
  if (terrainLayers) {
    ctx.drawImage(terrainLayers.fixtures, left, top, map.width * tile, map.height * tile);
    const source = planningOverlaySources.value[floorIndex];
    if (source) {
      if (wallDetailCache?.source !== source) {
        wallDetailCache = { source, layer: buildWallCanvas(map, source.wallAt, terrainWallPalette) };
      }
      ctx.drawImage(wallDetailCache.layer, left, top, map.width * tile, map.height * tile);
    }
  }
  if (!replayBackgroundMode && overlays.props && overlays.otherProps) {
    const blocking = overlays.blockingProps ? blockingPropsByFloor.value[floorIndex] : null;
    const hover = overlays.hoverObstacles ? hoverObstaclesByFloor.value[floorIndex] : null;
    const vegetation = overlays.vegetation ? vegetationByFloor.value[floorIndex] : null;
    drawCenteredPropMarkers(ctx, otherPropsByFloor.value[floorIndex], map.width, layout, box, {
      isCovered: (key) => blocking?.[key] || hover?.has(key) || vegetation?.has(key),
    });
  }
  if (terrainLayers) {
    drawFixtureBars(ctx, fixtureBars.value[floorIndex], layout, box);
    drawFixtureSymbols(ctx, fixtureSymbols.value[floorIndex], layout, box, renderScale);
  }
  // Replay's base map is a clean terrain plate. Keep walls, windows, doors and
  // fixtures from the terrain renderer, but skip every interactive map overlay.
  if (replayBackgroundMode) return;
  const aircraftLayer = getAircraftOverlayLayer(map, floorIndex);
  if (aircraftLayer) ctx.drawImage(aircraftLayer, left, top, map.width * tile, map.height * tile);
  drawPlanningOverlays(ctx, map, left, top, tile);
  const { rings: hazardRings, icons: hazardIcons } = projectHazards(layout, box);
  const hasHazards = hazardRings.length || hazardIcons.length;
  if (hazardRings.length) drawHazardRings(ctx, hazardRings);
  const markers = projectMapMarkers(layout, box);
  drawLocationRings(ctx, markers);
  for (const { x, y, color, radius } of markers) {
    if (!color) continue;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  if (!hasHazards) drawSearchResults(ctx, markers, renderScale);
  drawMapMarkerLabels(ctx, markers, tile, box, renderScale);

  if (planningOverlayVisible.value) {
    const minimumLabelSize = minimumPlanningLabelPixels / renderScale;
    for (const planLayer of planDrawingLayers) {
      if (!isPlanLayerVisible(planLayer)) continue;
      const annotations = annotationsForPlanLayer(planLayer);
      const fillDraft = planLayer === selectedPlanDrawingLayer.value && drawDraft.value?.type === 'rect' && drawDraft.value.tool === 'fill'
        ? drawDraft.value
        : null;
      for (const region of getPlanLayerFillRegions(map, planLayer, fillDraft)) drawPlanningAnnotation(ctx, region, left, top, tile);
      for (const annotation of annotations) {
        if (isFillAnnotation(annotation)) continue;
        drawPlanningAnnotation(ctx, annotation, left, top, tile, map, minimumLabelSize);
      }
    }
    if (drawDraft.value && !(drawDraft.value.type === 'rect' && drawDraft.value.tool === 'fill')) drawPlanningAnnotation(ctx, drawDraft.value, left, top, tile);
    if (planningMode.value && drawingTool.value === 'paste' && cursorTile.value && copiedArea.value) {
      const pasteOrigin = pasteAreaOrigin(cursorTile.value);
      if (pasteOrigin) {
        for (const annotation of transformCopiedAnnotations(pasteOrigin.x, pasteOrigin.y, true)) {
          drawPlanningAnnotation(ctx, annotation, left, top, tile, map, minimumLabelSize);
        }
        drawPlanningAnnotation(ctx, { type: 'rect', tool: 'copy', x: pasteOrigin.x, y: pasteOrigin.y, width: pasteOrigin.width, height: pasteOrigin.height, color: '#72e09a', preview: true }, left, top, tile);
      }
    }
    if (planningMode.value && drawingTool.value === 'edge' && edgePreview.value) {
      drawPlanningAnnotation(ctx, { type: 'edge', ...edgePreview.value, color: drawingColor.value, preview: true }, left, top, tile);
    }
    const placeable = planningMode.value && cursorTile.value && currentPlaceable();
    if (placeable) {
      const preview = { ...placeableAt(placeable, cursorTile.value), color: drawingColor.value, preview: true };
      drawPlanningAnnotation(ctx, preview, left, top, tile, map, minimumLabelSize);
    }
    if (el === canvas.value && planningMode.value && drawingTool.value === 'callout' && calloutAnchor.value) {
      drawCalloutGuide(ctx, calloutAnchor.value, calloutLabelTile.value || cursorTile.value, drawingColor.value, layout);
    }
  }
  if (hasHazards) {
    drawHazardIcons(ctx, hazardIcons);
    drawSearchResults(ctx, markers, renderScale);
  }
  const player = localPlayerLocation.value;
  if (el === canvas.value && localLocationEnabled.value && player?.mapId === map.id && player.floor === selectedLayer.value
      && player.x >= 0 && player.y >= 0 && player.x < map.width && player.y < map.height) {
    const centerX = left + (player.x + 0.5) * tile;
    const centerY = top + (player.y + 0.5) * tile;
    ctx.save();
    ctx.strokeStyle = '#63ff86';
    ctx.fillStyle = '#63ff86';
    ctx.shadowColor = '#26f45d';
    ctx.shadowBlur = Math.max(8, tile * 0.35);
    ctx.lineWidth = Math.max(2, tile * 0.075);
    ctx.beginPath();
    ctx.arc(centerX, centerY, Math.max(8, tile * 0.37), 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(centerX, centerY, Math.max(2, tile * 0.09), 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.font = `700 ${Math.max(10, Math.min(14, tile * 0.34))}px Inter, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    const labelY = centerY - Math.max(9, tile * 0.42);
    const labelWidth = ctx.measureText('YOU').width + 12;
    ctx.fillStyle = '#101811ed';
    ctx.beginPath();
    ctx.roundRect(centerX - labelWidth / 2, labelY - 19, labelWidth, 18, 4);
    ctx.fill();
    ctx.fillStyle = '#8dffa6';
    ctx.fillText('YOU', centerX, labelY - 5);
    ctx.restore();
  }
  const controls = drawControlOverlay(ctx, map, layout, box);
  return { box, markers, hazardIcons, controls };
}

function drawWallDurabilityLegend(ctx, viewportHeight) {
  if (!wallLegendVisible.value) return;
  const levels = wallDurabilityLegendEntries;
  const padding = 9, rowHeight = 21, panelWidth = 154;
  const panelHeight = padding * 2 + 17 + levels.length * rowHeight;
  const x = 10, y = viewportHeight - panelHeight - 10;
  ctx.save();
  ctx.fillStyle = 'rgba(12, 18, 13, .92)';
  ctx.strokeStyle = terrainColors.wall;
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect(x, y, panelWidth, panelHeight, 6); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#d8e1d9';
  ctx.font = '700 10px Inter, sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('Wall strength', x + padding, y + padding + 7);
  levels.forEach((level, index) => {
    const swatchSize = 14;
    const sy = y + padding + 17 + index * rowHeight + (rowHeight - swatchSize) / 2;
    const labelX = drawWallLegendSamples(ctx, x + padding, sy, swatchSize, 6, level);
    ctx.fillStyle = '#e5e9e5';
    ctx.font = '500 9px Inter, sans-serif';
    ctx.fillText(level.label, labelX, sy + swatchSize / 2);
  });
  ctx.restore();
}

function drawPlanningLegend(ctx, viewportWidth, viewportHeight, reservedBottom = 0) {
  if (!colorLegendVisible.value) return;
  const entries = planningLegendEntries.value;
  if (!entries.length) return;
  const padding = 9;
  const panelWidth = Math.min(270, viewportWidth - 20);
  const rowCount = entries.reduce((count, entry) => count + 1 + entry.tools.length, 0);
  const fontSize = Math.min(10, Math.max(7, (viewportHeight - 20) / Math.max(1, rowCount * 1.35 + entries.length * 0.45)));
  const headingHeight = fontSize * 1.45;
  const labelHeight = fontSize * 1.3;
  const gap = fontSize * 0.45;
  const panelHeight = padding * 2 + entries.reduce((height, entry) => height + headingHeight + entry.tools.length * labelHeight + gap, -gap);
  const x = viewportWidth - panelWidth - 10;
  const y = viewportHeight - panelHeight - 10 - reservedBottom;
  ctx.save();
  ctx.fillStyle = 'rgba(12, 18, 13, .9)';
  ctx.strokeStyle = 'rgba(215, 233, 216, .55)';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect(x, y, panelWidth, panelHeight, 6); ctx.fill(); ctx.stroke();
  ctx.textBaseline = 'middle';
  let rowY = y + padding + headingHeight / 2;
  for (const entry of entries) {
    ctx.fillStyle = entry.color;
    ctx.fillRect(x + padding, rowY - 4, 8, 8);
    ctx.font = `800 ${fontSize}px Inter, sans-serif`;
    ctx.textAlign = 'left';
    ctx.fillText(titleCaseLegendName(entry.category), x + padding + 13, rowY, panelWidth - padding * 2 - 13);
    rowY += headingHeight;
    ctx.fillStyle = '#d8e1d9';
    ctx.font = `500 ${fontSize}px Inter, sans-serif`;
    for (const item of entry.tools) {
      const sampleX = x + padding + 20;
      if (item.tool === 'freehand') {
        ctx.strokeStyle = entry.color; ctx.lineWidth = Math.max(1.5, fontSize * 0.24); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.beginPath(); ctx.moveTo(sampleX, rowY + 2); ctx.lineTo(sampleX + 5, rowY - 2); ctx.lineTo(sampleX + 11, rowY + 2); ctx.lineTo(sampleX + 17, rowY - 2); ctx.stroke();
      } else if (item.tool === 'edge') {
        ctx.strokeStyle = 'rgba(220, 232, 221, .45)'; ctx.lineWidth = 1; ctx.strokeRect(sampleX, rowY - 5, 16, 10);
        ctx.strokeStyle = entry.color; ctx.lineWidth = Math.max(2, fontSize * 0.3);
        ctx.beginPath(); ctx.moveTo(sampleX + 1, rowY + 4); ctx.lineTo(sampleX + 15, rowY + 4); ctx.stroke();
      } else {
        ctx.globalAlpha = 0.55; ctx.fillStyle = entry.color; ctx.fillRect(sampleX, rowY - 5, 16, 10); ctx.globalAlpha = 1;
        ctx.strokeStyle = entry.color; ctx.lineWidth = 1; ctx.strokeRect(sampleX + 0.5, rowY - 4.5, 15, 9);
      }
      ctx.fillStyle = '#d8e1d9';
      ctx.fillText(titleCaseLegendName(item.label), sampleX + 24, rowY, panelWidth - padding * 2 - 24);
      rowY += labelHeight;
    }
    rowY += gap;
  }
  ctx.restore();
}

function titleCaseLegendName(value) {
  return value.trim().replace(/(^|[\s-])([a-z])/g, (_, separator, letter) => `${separator}${letter.toUpperCase()}`);
}

function setPlanningOverlay(visible) {
  showPlanOverlay.value = visible;
  if (!visible) planningMode.value = false;
}

function getAircraftOverlayLayer(map, floor) {
  const choice = selectedAircraft.value;
  if (!choice || !buildMapAircraftSurfaces) return null;
  const mode = aircraftLandingMode.value;
  const cacheKey = `${mode}:${floor}:${choice.id}`;
  if (!aircraftOverlayCanvases.has(cacheKey)) {
    if (!aircraftSurfacesByMode.has(mode)) aircraftSurfacesByMode.set(mode, buildMapAircraftSurfaces(mode));
    const surfaces = aircraftSurfacesByMode.get(mode)[floor];
    const layer = createTileLayer(map);
    const context = layer.getContext('2d');
    context.fillStyle = 'rgba(49, 116, 207, 0.55)';
    for (const key of aircraftLandingTiles(map, surfaces, choice.profile, choice.axis)) {
      context.fillRect(key % map.width, Math.floor(key / map.width), 1, 1);
    }
    aircraftOverlayCanvases.set(cacheKey, layer);
  }
  return aircraftOverlayCanvases.get(cacheKey);
}

function planningOverlaySource(option) {
  const isOverhead = option.key === 'floorAbove' || option === wallAboveOption;
  if (isOverhead && selectedLayerIndex.value >= (selectedMap.value?.layers || 0) - 1) return null;
  const floor = selectedLayerIndex.value + (isOverhead ? 0 : option.offset);
  return planningOverlaySources.value[floor];
}

function drawPlanningOverlays(ctx, map, left, top, tile) {
  if (!planningMode.value) return;
  for (const option of activePlanningOverlayOptions.value) {
    const source = planningOverlaySource(option);
    let layer;
    if (option === wallAboveOption) {
      if (wallAboveCache?.source !== source) {
        wallAboveCache = { source, layer: buildWallCanvas(map, source.overheadWallAt, wallAbovePalette, true) };
      }
      layer = wallAboveCache.layer;
    } else layer = planningOverlayLayer(map, source, option.key);
    ctx.save();
    ctx.globalAlpha = option === wallAboveOption ? 0.68 : 1;
    ctx.drawImage(layer, left, top, map.width * tile, map.height * tile);
    ctx.restore();
  }
}

function togglePlanningOverlay(name) {
  planningOverlays[name] = !planningOverlays[name];
  drawMap();
}

function isFillAnnotation(annotation) {
  return annotation?.type === 'fill-region' || (annotation?.type === 'rect' && annotation.tool === 'fill');
}

function fillRectangles(annotation) {
  if (annotation.type === 'fill-region') return annotation.rectangles || [];
  return [{ x: annotation.x, y: annotation.y, width: annotation.width, height: annotation.height }];
}

function subtractFillTile(rectangle, point) {
  if (point.x < rectangle.x || point.x >= rectangle.x + rectangle.width
    || point.y < rectangle.y || point.y >= rectangle.y + rectangle.height) return [rectangle];
  const right = rectangle.x + rectangle.width, bottom = rectangle.y + rectangle.height;
  const pieces = [];
  if (point.y > rectangle.y) pieces.push({ x: rectangle.x, y: rectangle.y, width: rectangle.width, height: point.y - rectangle.y });
  if (point.y + 1 < bottom) pieces.push({ x: rectangle.x, y: point.y + 1, width: rectangle.width, height: bottom - point.y - 1 });
  if (point.x > rectangle.x) pieces.push({ x: rectangle.x, y: point.y, width: point.x - rectangle.x, height: 1 });
  if (point.x + 1 < right) pieces.push({ x: point.x + 1, y: point.y, width: right - point.x - 1, height: 1 });
  return pieces;
}

function rectanglesTouch(a, b) {
  return a.x <= b.x + b.width && b.x <= a.x + a.width
    && a.y <= b.y + b.height && b.y <= a.y + a.height;
}

function planLayerOf(annotation) {
  return Number.isInteger(annotation?.planLayer) && annotation.planLayer >= 1 && annotation.planLayer <= 9
    ? annotation.planLayer
    : 5;
}

function buildFillBoundary(rectangles) {
  const edges = new Map();
  const addEdge = (x1, y1, x2, y2) => edges.set(`${x1},${y1},${x2},${y2}`, [x1, y1, x2, y2]);
  const contains = (x, y) => rectangles.some((rect) => x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height);
  for (const rect of rectangles) {
    const right = rect.x + rect.width, bottom = rect.y + rect.height;
    for (let x = rect.x; x < right; x++) {
      if (!contains(x, rect.y - 1)) addEdge(x, rect.y, x + 1, rect.y);
      if (!contains(x, bottom)) addEdge(x, bottom, x + 1, bottom);
    }
    for (let y = rect.y; y < bottom; y++) {
      if (!contains(rect.x - 1, y)) addEdge(rect.x, y + 1, rect.x, y);
      if (!contains(right, y)) addEdge(right, y, right, y + 1);
    }
  }
  return [...edges.values()];
}

function mergeFillAnnotations(annotations, mapWidth) {
  const others = annotations.filter((annotation) => !isFillAnnotation(annotation));
  const fillsByLayerAndColor = new Map();
  for (const annotation of annotations) {
    if (!isFillAnnotation(annotation)) continue;
    const rectangles = fillRectangles(annotation);
    const planLayer = planLayerOf(annotation);
    const key = `${planLayer}:${annotation.color}`;
    if (!fillsByLayerAndColor.has(key)) fillsByLayerAndColor.set(key, { planLayer, color: annotation.color, rectangles: [] });
    fillsByLayerAndColor.get(key).rectangles.push(...rectangles.map((rect) => ({ ...rect, preview: annotation.preview })));
  }
  const regions = [];
  for (const { planLayer, color, rectangles } of fillsByLayerAndColor.values()) {
    const components = [];
    for (const candidate of rectangles) {
      const component = [candidate];
      let changed = true;
      while (changed) {
        changed = false;
        for (let index = components.length - 1; index >= 0; index--) {
          if (!components[index].some((rect) => component.some((member) => rectanglesTouch(rect, member)))) continue;
          component.push(...components.splice(index, 1)[0]);
          changed = true;
        }
      }
      components.push(component);
    }
    for (const component of components) {
      const mergedRectangles = component.map(({ x, y, width, height }) => ({ x, y, width, height }));
      regions.push({
        type: 'fill-region',
        tool: 'fill',
        color,
        planLayer,
        rectangles: mergedRectangles,
        edges: buildFillBoundary(mergedRectangles),
      });
    }
  }
  return [...others, ...regions];
}

function getPlanLayerFillRegions(map, planLayer, fillDraft) {
  const annotations = annotationsForPlanLayer(planLayer);
  if (annotations.some((annotation) => (annotation.type === 'rect' && annotation.tool === 'fill')
    || (annotation.type === 'fill-region' && !Array.isArray(annotation.edges)))) {
    const normalized = mergeFillAnnotations(annotations, map.width);
    replacePlanLayerAnnotations(planLayer, normalized);
  }
  const committed = annotationsForPlanLayer(planLayer).filter((annotation) => annotation.type === 'fill-region');
  if (!fillDraft) return committed;
  return mergeFillAnnotations([...committed, fillDraft], map.width).filter((annotation) => annotation.type === 'fill-region');
}

function drawPlanningMark(ctx, mark, { x, y, iconSize, labelSize, labelLimit, color, badgeTextColor }) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.font = `${iconSize}px "Material Icons"`;
  ctx.fillText(mark.icon, x, y);
  ctx.font = `900 ${labelSize}px Inter, sans-serif`;
  const padding = labelSize * 0.13;
  const textWidth = Math.min(ctx.measureText(mark.letters).width, labelLimit);
  const width = textWidth + padding * 2;
  const height = labelSize * 0.88;
  const right = x + Math.max(iconSize * 0.67, width / 2 + padding);
  const top = y + iconSize * 0.22;
  ctx.beginPath();
  ctx.roundRect(right - width, top, width, height, height * 0.2);
  ctx.fill();
  ctx.fillStyle = badgeTextColor;
  ctx.fillText(mark.letters, right - width / 2, top + height / 2, textWidth);
}

function drawPlanningAnnotation(ctx, annotation, left, top, tile, map = selectedMap.value, minimumLabelSize = 0) {
  const type = annotation.type || 'stroke';
  ctx.save();
  if (type === 'stroke') {
    if (!annotation.points?.length) { ctx.restore(); return; }
    ctx.beginPath();
    ctx.strokeStyle = annotation.color;
    ctx.fillStyle = annotation.color;
    ctx.lineWidth = Math.max(3, tile * 0.24);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.moveTo(left + (annotation.points[0].x + 0.5) * tile, top + (annotation.points[0].y + 0.5) * tile);
    for (const point of annotation.points.slice(1)) ctx.lineTo(left + (point.x + 0.5) * tile, top + (point.y + 0.5) * tile);
    if (annotation.points.length === 1) {
      ctx.arc(left + (annotation.points[0].x + 0.5) * tile, top + (annotation.points[0].y + 0.5) * tile, ctx.lineWidth / 2, 0, Math.PI * 2);
      ctx.fill();
    } else ctx.stroke();
  } else if (type === 'edge') {
    const x = left + annotation.x * tile, y = top + annotation.y * tile;
    const inset = Math.min(tile * 0.08, 1);
    const thickness = Math.min(tile * 0.46, Math.max(1.5, tile * 0.3));
    const band = annotation.side === 'north'
      ? { x: x + inset, y: y + inset, width: tile - inset * 2, height: thickness }
      : annotation.side === 'south'
        ? { x: x + inset, y: y + tile - thickness - inset, width: tile - inset * 2, height: thickness }
        : annotation.side === 'east'
          ? { x: x + tile - thickness - inset, y: y + inset, width: thickness, height: tile - inset * 2 }
          : { x: x + inset, y: y + inset, width: thickness, height: tile - inset * 2 };
    ctx.globalAlpha = annotation.preview ? 0.65 : 1;
    ctx.fillStyle = annotation.color || '#d5c08e';
    ctx.strokeStyle = '#342e23';
    ctx.lineWidth = Math.max(1, Math.min(2, tile * 0.08));
    ctx.beginPath(); ctx.roundRect(band.x, band.y, band.width, band.height, Math.min(2, thickness / 3)); ctx.fill(); ctx.stroke();
  } else if (type === 'fill-region') {
    ctx.beginPath();
    for (const rectangle of annotation.rectangles) {
      ctx.rect(left + rectangle.x * tile, top + rectangle.y * tile, rectangle.width * tile, rectangle.height * tile);
    }
    ctx.fillStyle = annotation.color;
    ctx.globalAlpha = annotation.preview ? 0.48 : 0.8;
    ctx.fill();
    ctx.globalAlpha = annotation.preview ? 0.7 : 1;
    ctx.strokeStyle = annotation.color;
    ctx.lineWidth = Math.max(2, Math.min(4, tile * 0.2));
    ctx.beginPath();
    for (const [x1, y1, x2, y2] of annotation.edges) {
      ctx.moveTo(left + x1 * tile, top + y1 * tile);
      ctx.lineTo(left + x2 * tile, top + y2 * tile);
    }
    ctx.stroke();
  } else if (type === 'rect') {
    const x = left + annotation.x * tile, y = top + annotation.y * tile;
    const width = annotation.width * tile, height = annotation.height * tile;
    ctx.fillStyle = annotation.tool === 'fill' ? annotation.color : 'transparent';
    ctx.strokeStyle = annotation.color;
    ctx.lineWidth = Math.max(2, Math.min(4, tile * 0.2));
    if (annotation.tool === 'fill') {
      ctx.globalAlpha = 0.8;
      ctx.fillRect(x, y, width, height);
      ctx.globalAlpha = 1;
    }
    ctx.setLineDash(annotation.preview ? [5, 4] : []);
    ctx.strokeRect(x + ctx.lineWidth / 2, y + ctx.lineWidth / 2, Math.max(0, width - ctx.lineWidth), Math.max(0, height - ctx.lineWidth));
  } else if (type === 'explosive') {
    const explosive = explosiveTypes.find((item) => item.id === annotation.explosiveType) || explosiveTypes[0];
    const mark = planningIcon(explosive);
    const explosiveColor = annotation.color || explosive.color;
    const centerX = left + (annotation.x + 0.5) * tile;
    const centerY = top + (annotation.y + 0.5) * tile;
    const bounds = [
      { size: explosive.safetyRange * 2 + 1, fill: '#f4c95d', stroke: '#f4c95d', alpha: 0.055, dash: [Math.max(3, tile * 0.28), Math.max(2, tile * 0.18)] },
      { width: 5, height: 3, fill: '#ff9f43', stroke: '#ff9f43', alpha: 0.12, dash: [Math.max(3, tile * 0.2), Math.max(2, tile * 0.14)] },
      { width: 3, height: 5, fill: '#ff9f43', stroke: '#ff9f43', alpha: 0.12, dash: [Math.max(3, tile * 0.2), Math.max(2, tile * 0.14)] },
      { size: 3, fill: '#ff5c55', stroke: '#ff5c55', alpha: 0.18, dash: [] },
    ];
    const gridLeft = left, gridTop = top, gridRight = left + map.width * tile, gridBottom = top + map.height * tile;
    ctx.beginPath(); ctx.rect(gridLeft, gridTop, gridRight - gridLeft, gridBottom - gridTop); ctx.clip();
    ctx.globalAlpha = annotation.preview ? 0.55 : 1;
    if (annotation.showBlastRadius !== false) {
      for (const area of bounds) {
        const width = (area.width || area.size) * tile;
        const height = (area.height || area.size) * tile;
        const x = centerX - width / 2, y = centerY - height / 2;
        ctx.globalAlpha = (annotation.preview ? 0.55 : 1) * area.alpha;
        ctx.fillStyle = area.fill;
        ctx.fillRect(x, y, width, height);
        ctx.globalAlpha = annotation.preview ? 0.75 : 0.95;
        ctx.strokeStyle = area.stroke;
        ctx.lineWidth = Math.max(1.5, Math.min(3, tile * 0.09));
        ctx.setLineDash(area.dash);
        ctx.strokeRect(x + ctx.lineWidth / 2, y + ctx.lineWidth / 2, Math.max(0, width - ctx.lineWidth), Math.max(0, height - ctx.lineWidth));
      }
    }
    ctx.setLineDash([]);
    ctx.globalAlpha = annotation.preview ? 0.7 : 1;
    const radius = Math.max(4, tile * 0.5);
    const cellX = left + annotation.x * tile, cellY = top + annotation.y * tile;
    ctx.save();
    ctx.beginPath(); ctx.rect(cellX, cellY, tile, tile); ctx.clip();
    ctx.fillStyle = explosiveColor;
    ctx.strokeStyle = '#fff1d0';
    ctx.lineWidth = Math.max(1.5, tile * 0.06);
    ctx.beginPath(); ctx.arc(centerX, centerY, radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    drawPlanningMark(ctx, mark, {
      x: centerX, y: centerY, iconSize: tile * 0.61, labelSize: Math.max(minimumLabelSize, tile * 0.29), labelLimit: tile * 0.64,
      color: '#171b17', badgeTextColor: explosiveColor,
    });
    ctx.restore();
  } else if (type === 'structure') {
    const structure = structures.find((entry) => entry.id === annotation.structureId);
    if (!structure) { ctx.restore(); return; }
    const structureColor = annotation.color || structure.color;
    const mark = planningIcon(structure);
    const rotation = ((annotation.rotation || 0) % 4 + 4) % 4;
    const boxWidth = rotation % 2 ? structure.height : structure.width;
    const boxHeight = rotation % 2 ? structure.width : structure.height;
    const centerX = left + (annotation.x + boxWidth / 2) * tile;
    const centerY = top + (annotation.y + boxHeight / 2) * tile;
    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.rotate(rotation * Math.PI / 2);
    if (annotation.mirrored) ctx.scale(-1, 1);
    ctx.translate(-centerX, -centerY);
    const x = centerX - structure.width * tile / 2;
    const y = centerY - structure.height * tile / 2;
    const width = structure.width * tile, height = structure.height * tile;
    if (structure.kind === 'airdrop-zone') {
      const mapLeft = left, mapTop = top, mapRight = left + map.width * tile, mapBottom = top + map.height * tile;
      ctx.beginPath(); ctx.rect(mapLeft, mapTop, mapRight - mapLeft, mapBottom - mapTop); ctx.clip();
      const extent = 16.5 * tile;
      ctx.globalAlpha = annotation.preview ? 0.07 : 0.1;
      ctx.fillStyle = structureColor;
      ctx.fillRect(centerX - extent, centerY - extent, extent * 2, extent * 2);
      ctx.globalAlpha = annotation.preview ? 0.55 : 0.85;
      ctx.strokeStyle = structureColor;
      ctx.lineWidth = Math.max(2, Math.min(4, tile * 0.12));
      ctx.setLineDash([Math.max(4, tile * 0.42), Math.max(3, tile * 0.28)]);
      ctx.strokeRect(centerX - extent, centerY - extent, extent * 2, extent * 2);
      ctx.setLineDash([]);
      ctx.globalAlpha = annotation.preview ? 0.8 : 1;
      ctx.fillStyle = structureColor;
      ctx.strokeStyle = '#111812';
      ctx.lineWidth = Math.max(1.5, Math.min(3, tile * 0.12));
      ctx.beginPath(); ctx.arc(centerX, centerY, Math.max(5, tile * 0.34), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      drawPlanningMark(ctx, mark, { x: centerX, y: centerY, iconSize: tile * 0.48, labelSize: Math.max(minimumLabelSize, tile * 0.28), labelLimit: tile * 0.52, color: '#111812', badgeTextColor: structureColor });
      ctx.restore();
      ctx.restore();
      return;
    }
    if (structure.kind === 'emplacement') {
      const centerX = x + tile / 2, centerY = y + tile / 2;
      const directions = { east: 0, south: Math.PI / 2, west: Math.PI, north: -Math.PI / 2 };
      const heading = directions[annotation.direction] ?? directions.north;
      const halfArc = (structure.arc * Math.PI) / 360;
      const start = heading - halfArc, end = heading + halfArc;
      const mapLeft = left, mapTop = top, mapRight = left + map.width * tile, mapBottom = top + map.height * tile;
      ctx.beginPath(); ctx.rect(mapLeft, mapTop, mapRight - mapLeft, mapBottom - mapTop); ctx.clip();
      ctx.globalAlpha = annotation.preview ? 0.2 : 0.3;
      ctx.fillStyle = structureColor;
      ctx.beginPath(); ctx.moveTo(centerX, centerY); ctx.arc(centerX, centerY, structure.range * tile, start, end); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = annotation.preview ? 0.55 : 0.82;
      ctx.strokeStyle = structureColor;
      ctx.lineWidth = Math.max(1.5, Math.min(3, tile * 0.1));
      ctx.setLineDash([Math.max(3, tile * 0.25), Math.max(2, tile * 0.16)]);
      ctx.beginPath(); ctx.arc(centerX, centerY, structure.range * tile, start, end); ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath(); ctx.moveTo(centerX, centerY); ctx.lineTo(centerX + Math.cos(start) * structure.range * tile, centerY + Math.sin(start) * structure.range * tile);
      ctx.moveTo(centerX, centerY); ctx.lineTo(centerX + Math.cos(end) * structure.range * tile, centerY + Math.sin(end) * structure.range * tile); ctx.stroke();
      ctx.globalAlpha = annotation.preview ? 0.82 : 1;
      ctx.save(); ctx.translate(centerX, centerY); ctx.rotate(heading);
      ctx.fillStyle = structureColor; ctx.strokeStyle = '#111812';
      ctx.lineWidth = Math.max(1.5, Math.min(2.5, tile * 0.1));
      ctx.beginPath(); ctx.moveTo(tile * 0.46, 0); ctx.lineTo(-tile * 0.34, tile * 0.43); ctx.lineTo(-tile * 0.34, -tile * 0.43); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
      const dx = Math.cos(heading) * tile;
      const dy = Math.sin(heading) * tile;
      drawPlanningMark(ctx, mark, {
        x: centerX - dx * 0.1, y: centerY - dy * 0.08, iconSize: tile * 0.43,
        labelSize: Math.max(minimumLabelSize, tile * 0.29), labelLimit: tile * 0.5, color: '#111812', badgeTextColor: structureColor,
      });
      ctx.restore();
      ctx.restore();
      return;
    }
    ctx.globalAlpha = annotation.preview ? 0.45 : 0.88;
    ctx.fillStyle = `${structureColor}38`;
    ctx.strokeStyle = structureColor;
    ctx.lineWidth = Math.max(2, Math.min(4, tile * 0.22));
    if (structure.kind === 'helipad') {
      ctx.strokeStyle = structureColor;
      ctx.lineWidth = Math.max(2, Math.min(4, tile * 0.2));
      ctx.strokeRect(x + ctx.lineWidth / 2, y + ctx.lineWidth / 2, Math.max(0, width - ctx.lineWidth), Math.max(0, height - ctx.lineWidth));
      if (structure.width === structure.height) {
        ctx.beginPath();
        ctx.ellipse(x + width / 2, y + height / 2, width * 0.34, height * 0.34, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.setLineDash([Math.max(3, tile * 0.36), Math.max(2, tile * 0.22)]);
        ctx.beginPath();
        if (structure.height > structure.width) {
          ctx.moveTo(x + width / 2, y + tile * 0.8);
          ctx.lineTo(x + width / 2, y + height - tile * 0.8);
        } else {
          ctx.moveTo(x + tile * 0.8, y + height / 2);
          ctx.lineTo(x + width - tile * 0.8, y + height / 2);
        }
        ctx.stroke();
        ctx.setLineDash([]);
      }
      const helipadFontSize = Math.max(12, Math.min(48, Math.min(width, height) * 0.78));
      ctx.font = `900 ${helipadFontSize}px Inter, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = Math.max(2, Math.min(5, helipadFontSize * 0.12));
      ctx.strokeStyle = '#111812'; ctx.strokeText('H', x + width / 2, y + height / 2);
      ctx.fillStyle = '#f8f5df'; ctx.fillText('H', x + width / 2, y + height / 2);
      ctx.restore();
      return;
    } else if (structure.kind === 'pillbox') {
      ctx.beginPath();
      ctx.roundRect(x + ctx.lineWidth / 2, y + ctx.lineWidth / 2, Math.max(0, width - ctx.lineWidth), Math.max(0, height - ctx.lineWidth), Math.min(width, height) * 0.22);
      ctx.fill(); ctx.stroke();
    } else if (structure.kind === 'tent') {
      ctx.setLineDash([Math.max(2, tile * 0.5), Math.max(1, tile * 0.3)]);
      ctx.fillRect(x + ctx.lineWidth, y + ctx.lineWidth, Math.max(0, width - ctx.lineWidth * 2), Math.max(0, height - ctx.lineWidth * 2));
      ctx.strokeRect(x + ctx.lineWidth / 2, y + ctx.lineWidth / 2, Math.max(0, width - ctx.lineWidth), Math.max(0, height - ctx.lineWidth));
      ctx.setLineDash([]);
      ctx.beginPath(); ctx.moveTo(x + width * 0.22, y + height * 0.18); ctx.lineTo(x + width * 0.78, y + height * 0.82); ctx.moveTo(x + width * 0.78, y + height * 0.18); ctx.lineTo(x + width * 0.22, y + height * 0.82); ctx.stroke();
    } else {
      ctx.fillRect(x + ctx.lineWidth, y + ctx.lineWidth, Math.max(0, width - ctx.lineWidth * 2), Math.max(0, height - ctx.lineWidth * 2));
      ctx.strokeRect(x + ctx.lineWidth / 2, y + ctx.lineWidth / 2, Math.max(0, width - ctx.lineWidth), Math.max(0, height - ctx.lineWidth));
      ctx.setLineDash([Math.max(2, tile * 0.45), Math.max(1, tile * 0.3)]);
      for (let row = 1; row < structure.height; row++) {
        ctx.beginPath(); ctx.moveTo(x + ctx.lineWidth, y + row * tile); ctx.lineTo(x + width - ctx.lineWidth, y + row * tile); ctx.stroke();
      }
      ctx.setLineDash([]);
    }
    const span = Math.min(width, height);
    const labelWidth = span * 0.8;
    const labelHeight = span * 0.75;
    const labelX = x + width / 2;
    const labelY = y + height / 2;
    ctx.fillStyle = '#111812e8';
    ctx.beginPath(); ctx.roundRect(labelX - labelWidth / 2, labelY - labelHeight / 2, labelWidth, labelHeight, labelHeight * 0.22); ctx.fill();
    drawPlanningMark(ctx, mark, {
      x: labelX, y: labelY, iconSize: span * 0.56, labelSize: Math.max(minimumLabelSize, span * 0.24), labelLimit: span * 0.55,
      color: structureColor, badgeTextColor: '#111812',
    });
    ctx.restore();
  } else if (type === 'stamp') {
    drawPlanningStamp(ctx, annotation, left, top, tile, stampIconPaths.value);
  } else if (type === 'callout') {
    drawPlanningCallout(ctx, annotation, { left, top, tile });
  } else if (type === 'flag') {
    const cellX = left + annotation.x * tile, cellY = top + annotation.y * tile;
    const x = cellX + tile / 2, y = cellY + tile / 2;
    const color = annotation.color || '#fff0a6';
    ctx.fillStyle = `${color}28`; ctx.fillRect(cellX, cellY, tile, tile);
    ctx.strokeStyle = color; ctx.lineWidth = Math.max(1, Math.min(2, tile * 0.12)); ctx.strokeRect(cellX + ctx.lineWidth / 2, cellY + ctx.lineWidth / 2, Math.max(0, tile - ctx.lineWidth), Math.max(0, tile - ctx.lineWidth));
    const marker = Math.max(1, tile * 0.16);
    ctx.strokeStyle = color; ctx.lineWidth = marker; ctx.beginPath(); ctx.moveTo(x, cellY + tile * 0.78); ctx.lineTo(x, cellY + tile * 0.22); ctx.stroke();
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(x, cellY + tile * 0.22); ctx.lineTo(cellX + tile * 0.82, cellY + tile * 0.36); ctx.lineTo(x, cellY + tile * 0.5); ctx.closePath(); ctx.fill();
    ctx.font = '700 11px Inter, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    const labelWidth = ctx.measureText(annotation.name).width + 10;
    const labelX = cellX + tile + 5, labelY = y - 9;
    ctx.strokeStyle = color; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(cellX + tile, y); ctx.lineTo(labelX, y); ctx.stroke();
    ctx.fillStyle = '#111812ed'; ctx.beginPath(); ctx.roundRect(labelX, labelY, labelWidth, 18, 4); ctx.fill();
    ctx.fillStyle = color; ctx.fillText(annotation.name, labelX + 5, y);
  }
  ctx.restore();
}

function mapLayout(box) {
  const map = selectedMap.value;
  if (!map) return null;
  const tile = mapFitTile(box, map) * zoom.value;
  const left = (box.width - map.width * tile) / 2 + pan.x;
  const top = (box.height - map.height * tile) / 2 + pan.y;
  return { tile, left, top };
}

const centerPosition = computed(() => {
  if (!mapData.value || mapLoading.value) return '';
  const camera = captureMapCamera(stageSize.value);
  if (!camera) return '';
  const x = Math.floor(camera.x);
  const y = Math.floor(camera.y);
  const map = selectedMap.value;
  return x >= 0 && y >= 0 && x < map.width && y < map.height ? formatTileReadout(x, y) : '';
});

function formatTileReadout(x, y) {
  return `X ${x}  /  Y ${y}  /  FLOOR ${selectedLayer.value}`;
}

function mapFitTile(box, map) {
  return Math.min(box.width / map.width, box.height / map.height);
}

function captureMapCameraAnchor() {
  return captureMapCamera(stage.value?.getBoundingClientRect());
}

function captureMapCamera(box) {
  const layout = box && mapLayout(box);
  if (!box || !layout || !selectedMap.value || layout.tile <= 0) return null;
  return {
    x: (box.width / 2 - layout.left) / layout.tile,
    y: (box.height / 2 - layout.top) / layout.tile,
    tileSize: layout.tile,
  };
}

function syncMapViewUrl() {
  clearTimeout(viewUrlTimer);
  viewUrlTimer = undefined;
  const map = selectedMap.value;
  const camera = captureMapCameraAnchor();
  if (!mapData.value || mapLoading.value || !map || !camera) return;
  const url = new URL(window.location.href);
  url.searchParams.set('map', map.id);
  url.searchParams.set('floor', String(selectedLayer.value));
  for (const [key, value] of [['x', camera.x], ['y', camera.y], ['zoom', zoom.value]]) {
    url.searchParams.set(key, String(Number(value.toFixed(3))));
  }
  if (url.href !== window.location.href) window.history.replaceState(window.history.state, '', url);
}

function scheduleMapViewUrl() {
  if (!viewUrlTimer) viewUrlTimer = setTimeout(syncMapViewUrl, 350);
}

function restoreMapViewFromParams(params) {
  const map = selectedMap.value;
  const box = stage.value?.getBoundingClientRect();
  if (!map || !box || !['x', 'y', 'zoom'].every((key) => params.get(key)?.trim())) return;
  const [x, y, scale] = ['x', 'y', 'zoom'].map((key) => Number(params.get(key)));
  if (!Number.isFinite(scale) || !Number.isFinite(x) || !Number.isFinite(y)
    || scale < 1 || Math.abs(x) > 1e6 || Math.abs(y) > 1e6) return;
  restoreMapCameraAnchor({ x, y, tileSize: mapFitTile(box, map) * Math.min(scale, maxZoom) });
}

function restoreMapCameraAnchor(anchor) {
  const box = stage.value?.getBoundingClientRect();
  const map = selectedMap.value;
  if (!anchor || !box || !map || box.width < 10 || box.height < 10) return;
  const fitTile = mapFitTile(box, map);
  if (fitTile <= 0) return;
  zoom.value = Math.max(1, Math.min(maxZoom, anchor.tileSize / fitTile));
  const tile = fitTile * zoom.value;
  const baseLeft = (box.width - map.width * tile) / 2;
  const baseTop = (box.height - map.height * tile) / 2;
  pan.x = box.width / 2 - baseLeft - anchor.x * tile;
  pan.y = box.height / 2 - baseTop - anchor.y * tile;
}

function mapPositionAt(event) {
  const box = stage.value?.getBoundingClientRect();
  const layout = box && mapLayout(box);
  if (!box || !layout || !selectedMap.value) return null;
  const localX = (event.clientX - box.left - layout.left) / layout.tile;
  const localY = (event.clientY - box.top - layout.top) / layout.tile;
  const x = Math.floor(localX), y = Math.floor(localY);
  if (x < 0 || y < 0 || x >= selectedMap.value.width || y >= selectedMap.value.height) return null;
  return { x, y, fx: localX - x, fy: localY - y };
}
function coordinateAt(event) {
  const point = mapPositionAt(event);
  return point ? { x: point.x, y: point.y } : null;
}
function nearestEdge(position) {
  if (!position) return null;
  const edges = [
    { side: 'west', distance: position.fx }, { side: 'east', distance: 1 - position.fx },
    { side: 'north', distance: position.fy }, { side: 'south', distance: 1 - position.fy },
  ];
  return { x: position.x, y: position.y, side: edges.reduce((nearest, edge) => edge.distance < nearest.distance ? edge : nearest).side };
}
function edgeForDirection(position, axis) {
  if (!position) return null;
  const side = axis === 'vertical'
    ? (position.fx < 0.5 ? 'west' : 'east')
    : (position.fy < 0.5 ? 'north' : 'south');
  return { x: position.x, y: position.y, side };
}

function selectStructure(structure) {
  selectedStructure.value = structure;
  drawingTool.value = 'structure';
  drawMap();
}
function selectExplosive(explosive) {
  selectedExplosive.value = explosive;
  drawingTool.value = 'explosive';
  drawMap();
}

function loadStampIcons() {
  if (!stampIconLoad) {
    stampIconLoadError.value = false;
    stampIconLoad = import('@quasar/extras/material-icons').then((icons) => {
      stampIconPaths.value = icons;
      drawMap();
    }).catch((error) => {
      stampIconLoad = null;
      stampIconLoadError.value = true;
      throw error;
    });
  }
  return stampIconLoad;
}

function openStampDialog() {
  stampDraft.value = { ...selectedStamp.value, size: Math.min(selectedStamp.value.size, maxStampSize.value) };
  stampQuery.value = stampDraft.value.mark.kind === 'character' ? stampDraft.value.mark.value : '';
  stampIconLimit.value = stampIconPageSize;
  stampDialogOpen.value = true;
  loadStampIcons().catch(() => {});
}

function selectStampIcon(value) {
  if (typedStampCharacter.value) stampQuery.value = '';
  stampDraft.value.mark = { kind: 'icon', value };
}

function applyStamp() {
  if (!canApplyStamp.value) return;
  selectedStamp.value = { ...stampDraft.value, mark: effectiveStampMark.value };
  drawingTool.value = 'stamp';
  stampDialogOpen.value = false;
  drawMap();
}

function applyTypedStamp() {
  if (typedStampCharacter.value) applyStamp();
}
function isCustomDrawingProfile(id) { return typeof id === 'string' && id.startsWith('custom-'); }
function openCustomColorPicker() { customColorPicker.value?.click(); }
function persistDrawingPalette() {
  try {
    window.localStorage.setItem(drawingPaletteStorageKey, JSON.stringify(Object.fromEntries(drawingPalette.map((profile) => [
      profile.id, { color: profile.color, category: profile.category, labels: profile.labels },
    ]))));
  } catch { Notify.create({ message: 'Could not save planning color labels in this browser.', color: 'warning', position: 'bottom' }); }
}
function editDrawingColorLabels(profile) {
  Object.assign(colorLabelDraft, {
    id: profile.id, color: profile.color, category: profile.category,
    freehand: profile.labels.freehand, edge: profile.labels.edge, fill: profile.labels.fill,
  });
  colorLabelsDialogOpen.value = true;
}
function selectOrEditDrawingColor(profile) {
  if (drawingColor.value === profile.color) editDrawingColorLabels(profile);
  else drawingColor.value = profile.color;
}
function saveDrawingColorLabels() {
  const profile = drawingPalette.find((entry) => entry.id === colorLabelDraft.id);
  if (!profile) return;
  profile.category = colorLabelDraft.category.trim().slice(0, 60);
  profile.labels = profile.category ? {
    freehand: colorLabelDraft.freehand.trim().slice(0, 80),
    edge: colorLabelDraft.edge.trim().slice(0, 80),
    fill: colorLabelDraft.fill.trim().slice(0, 80),
  } : { freehand: '', edge: '', fill: '' };
  if (isCustomDrawingProfile(profile.id) && /^#[\da-f]{6}$/i.test(colorLabelDraft.color)) {
    profile.color = colorLabelDraft.color;
    drawingColor.value = profile.color;
  }
  persistDrawingPalette();
  colorLabelsDialogOpen.value = false;
  drawMap();
}
function deleteDrawingColor() {
  const index = drawingPalette.findIndex((profile) => profile.id === colorLabelDraft.id && isCustomDrawingProfile(profile.id));
  if (index < 0) return;
  const [profile] = drawingPalette.splice(index, 1);
  if (drawingColor.value === profile.color) drawingColor.value = drawingPalette[0]?.color || drawingPaletteDefaults[0].color;
  persistDrawingPalette();
  colorLabelsDialogOpen.value = false;
  drawMap();
}
function setCustomDrawingColor(event) {
  const id = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const profile = { id, color: event.target.value, category: '', labels: { freehand: '', edge: '', fill: '' } };
  drawingPalette.push(profile);
  drawingColor.value = profile.color;
  persistDrawingPalette();
  editDrawingColorLabels(profile);
}
function addEdgeAt(edge) {
  if (!edge) return;
  if (!planDrawings[activeDrawingKey.value]) planDrawings[activeDrawingKey.value] = [];
  const current = planDrawings[activeDrawingKey.value];
  if (current.some((annotation) => planLayerOf(annotation) === selectedPlanDrawingLayer.value && annotation.type === 'edge' && annotation.x === edge.x && annotation.y === edge.y && annotation.side === edge.side)) return;
  if (!drag.historyRecorded) {
    recordPlanningUndo();
    drag.historyRecorded = true;
  }
  current.push({ type: 'edge', x: edge.x, y: edge.y, side: edge.side, color: drawingColor.value, planLayer: selectedPlanDrawingLayer.value });
  drawMap();
}
function currentPlaceable() {
  if (drawingTool.value === 'stamp') {
    return { type: 'stamp', ...selectedStamp.value, size: Math.min(selectedStamp.value.size, maxStampSize.value) };
  }
  if (drawingTool.value === 'explosive') {
    return { type: 'explosive', explosiveType: selectedExplosive.value.id, showBlastRadius: showExplosiveBlastRadius.value };
  }
  if (drawingTool.value === 'structure') {
    const structure = selectedStructure.value;
    return { type: 'structure', structureId: structure.id, ...(structure.kind === 'emplacement' ? { direction: emplacementFacing.value } : {}) };
  }
  return null;
}

function placeableAt(placeable, point) {
  const footprint = placeable.type === 'stamp'
    ? { width: placeable.size, height: placeable.size }
    : structures.find((entry) => entry.id === placeable.structureId);
  if (!footprint) return { ...placeable, ...point };
  return {
    ...placeable,
    x: Math.max(0, Math.min(point.x, selectedMap.value.width - footprint.width)),
    y: Math.max(0, Math.min(point.y, selectedMap.value.height - footprint.height)),
  };
}
function savePlanDrawings() {
  try { window.localStorage.setItem(drawingStorageKey, JSON.stringify(planDrawings)); }
  catch { Notify.create({ message: 'Could not save planning marks in this browser.', color: 'warning', position: 'bottom' }); }
}
function getPlanLayerSettings(mapId) {
  if (!planLayerSettings[mapId]) planLayerSettings[mapId] = { selected: 5, visible: { ...defaultPlanLayerVisibility }, hideOthers: false };
  const settings = planLayerSettings[mapId];
  if (!settings.visible) settings.visible = { ...defaultPlanLayerVisibility };
  if (typeof settings.hideOthers !== 'boolean') settings.hideOthers = planDrawingLayers.filter((layer) => layer !== settings.selected).every((layer) => settings.visible[layer] === false);
  settings.visible[settings.selected] = true;
  return settings;
}
function savePlanLayerSettings() {
  try { window.localStorage.setItem(planLayerSettingsStorageKey, JSON.stringify(planLayerSettings)); }
  catch { Notify.create({ message: 'Could not save plan-layer visibility in this browser.', color: 'warning', position: 'bottom' }); }
}
function isPlanLayerVisible(layer) {
  if (!selectedMap.value) return true;
  if (layer === selectedPlanDrawingLayer.value) return true;
  return getPlanLayerSettings(selectedMap.value.id).visible[layer] !== false;
}
function togglePlanLayerVisibility(layer) {
  if (!selectedMap.value || layer === selectedPlanDrawingLayer.value) return;
  const settings = getPlanLayerSettings(selectedMap.value.id);
  if (settings.hideOthers) {
    settings.hideOthers = false;
    settings.visible[layer] = true;
  } else {
    settings.visible[layer] = !isPlanLayerVisible(layer);
  }
  savePlanLayerSettings();
  drawMap();
}
function selectAndSoloPlanLayer(layer) {
  if (!selectedMap.value) return;
  const settings = getPlanLayerSettings(selectedMap.value.id);
  settings.selected = layer;
  if (settings.hideOthers) {
    settings.visible = Object.fromEntries(planDrawingLayers.map((candidate) => [candidate, candidate === layer]));
  } else {
    settings.visible[layer] = true;
  }
  savePlanLayerSettings();
  drawMap();
}
function toggleOtherPlanLayers() {
  if (!selectedMap.value) return;
  const settings = getPlanLayerSettings(selectedMap.value.id);
  if (settings.hideOthers || !allPlanLayersVisible.value) {
    settings.hideOthers = false;
    settings.visible = { ...defaultPlanLayerVisibility };
  } else {
    settings.hideOthers = true;
    settings.visible = Object.fromEntries(planDrawingLayers.map((layer) => [layer, layer === selectedPlanDrawingLayer.value]));
  }
  savePlanLayerSettings();
  drawMap();
}
function annotationsForPlanLayer(layer) {
  return (planDrawings[activeDrawingKey.value] || []).filter((annotation) => planLayerOf(annotation) === layer);
}
function replacePlanLayerAnnotations(layer, annotations) {
  const key = activeDrawingKey.value;
  if (!planDrawings[key]) planDrawings[key] = [];
  const otherLayers = planDrawings[key].filter((annotation) => planLayerOf(annotation) !== layer);
  planDrawings[key].splice(0, planDrawings[key].length, ...otherLayers, ...annotations.map((annotation) => ({ ...annotation, planLayer: layer })));
}
function savePlanFolders() {
  try { window.localStorage.setItem(planLibraryStorageKey, JSON.stringify(planFolders.value)); }
  catch { Notify.create({ message: 'Could not save the plan library in this browser.', color: 'warning', position: 'bottom' }); }
}
function savePlanNames() {
  try { window.localStorage.setItem(planNameStorageKey, JSON.stringify(planNames)); }
  catch { Notify.create({ message: 'Could not save plan names in this browser.', color: 'warning', position: 'bottom' }); }
}
function makePlanDocument(name = activePlanName.value) {
  const map = selectedMap.value;
  const floors = {};
  for (let floor = 1; floor <= map.layers; floor++) {
    const annotations = planDrawings[`${map.id}:${floor}`];
    if (annotations?.length) floors[String(floor)] = JSON.parse(JSON.stringify(annotations.map((annotation) => ({ ...annotation, planLayer: planLayerOf(annotation) }))));
  }
  const layerSettings = getPlanLayerSettings(map.id);
  return {
    format: 'gruntz-mapper-plan',
    version: 1,
    name,
    mapId: map.id,
    mapName: map.name,
    planLayers: { selected: layerSettings.selected, visible: { ...layerSettings.visible }, hideOthers: layerSettings.hideOthers },
    savedAt: new Date().toISOString(),
    floors,
  };
}
function makeLibraryId() { return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`; }
function planContentKey(value) {
  const document = validatePlanDocument(value);
  for (const [floor, annotations] of Object.entries(document.floors)) {
    if (!annotations.length) delete document.floors[floor];
    else annotations.sort((a, b) => a.planLayer - b.planLayer);
  }
  return JSON.stringify(document);
}

function isCurrentPlanSaved() {
  let current;
  try { current = planContentKey(makePlanDocument()); }
  catch { return false; }
  return readPlanFolders().some((folder) => folder.plans.some((plan) => {
    if (plan?.document?.mapId !== selectedMap.value.id) return false;
    try { return planContentKey(plan.document) === current; }
    catch { return false; }
  }));
}

function requestNewPlan() {
  if (!selectedMap.value) return;
  if (hasCurrentMapPlan.value && !isCurrentPlanSaved()) {
    newPlanConfirmOpen.value = true;
    return;
  }
  startNewPlan();
}

function startNewPlan() {
  const map = selectedMap.value;
  if (!map) return;
  persistPlanDocument({ mapId: map.id, floors: {} });
  delete planNames[map.id];
  delete planLayerSettings[map.id];
  savePlanNames();
  savePlanLayerSettings();
  newPlanName.value = '';
  newPlanConfirmOpen.value = false;
  if (window.location.hash.startsWith('#plan=')) {
    const url = new URL(window.location.href);
    url.hash = '';
    window.history.replaceState(window.history.state, '', url);
  }
  drawMap();
}

function openPlanLibrary() {
  if (selectedMap.value) newPlanName.value = activePlanName.value;
  planLibraryOpen.value = true;
}
function getOrCreatePlanFolder(name) {
  const existing = planFolders.value.find((folder) => folder.name.trim().toLowerCase() === name.toLowerCase());
  if (existing) return existing;
  const folder = { id: makeLibraryId(), name, plans: [] };
  planFolders.value.push(folder);
  savePlanFolders();
  return folder;
}
function createPlanFolder() {
  const name = newPlanFolderName.value.trim();
  if (!name) return;
  const existing = new Set(planFolders.value.map((folder) => folder.name.toLowerCase()));
  let uniqueName = name, suffix = 2;
  while (existing.has(uniqueName.toLowerCase())) uniqueName = `${name} (${suffix++})`;
  const folder = { id: makeLibraryId(), name: uniqueName, plans: [] };
  planFolders.value.push(folder);
  selectedPlanFolderId.value = folder.id;
  newPlanFolderName.value = '';
  newPlanName.value = selectedMap.value ? activePlanName.value : '';
  savePlanFolders();
}
function saveCurrentPlanToFolder() {
  const name = newPlanName.value.trim() || activePlanName.value;
  if (!selectedMap.value || !name) return;
  const folder = selectedPlanFolder.value || getOrCreatePlanFolder('Uncategorized');
  selectedPlanFolderId.value = folder.id;
  const document = makePlanDocument(name);
  planNames[selectedMap.value.id] = name;
  savePlanNames();
  folder.plans.unshift({ id: makeLibraryId(), name, savedAt: document.savedAt, document });
  savePlanFolders();
  newPlanName.value = '';
  Notify.create({ message: `Saved “${name}” in ${folder.name}.`, color: 'positive', position: 'bottom' });
}
function openPlanNameEditor() {
  if (!selectedMap.value) return;
  planNameDraft.value = activePlanName.value;
  planNameDialogOpen.value = true;
}
function savePlanName() {
  const name = planNameDraft.value.trim().slice(0, 120);
  if (!selectedMap.value || !name) return;
  planNames[selectedMap.value.id] = name;
  savePlanNames();
  newPlanName.value = name;
  planNameDialogOpen.value = false;
}
function formatPlanDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Date unavailable' : date.toLocaleString();
}
function safeFilename(value) {
  return String(value || 'plan').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'plan';
}
function downloadJson(value, filename) {
  const blob = new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
function downloadCurrentPlanJson() {
  if (!selectedMap.value) return;
  const name = activePlanName.value;
  const document = makePlanDocument(name);
  downloadJson(document, `${safeFilename(selectedMap.value.id)}-${safeFilename(name)}.json`);
}
function downloadSavedPlan(plan) {
  downloadJson(plan.document, `${safeFilename(plan.document.mapId)}-${safeFilename(plan.name)}.json`);
}
async function shareCurrentPlan() {
  if (!selectedMap.value) return;
  await showPlanShareUrl(makePlanDocument(activePlanName.value));
}
async function shareSavedPlan(plan) { await showPlanShareUrl(plan.document); }
async function showPlanShareUrl(plan) {
  try {
    const document = validatePlanDocument(plan);
    if (typeof CompressionStream === 'undefined') throw new Error('Compressed plan links are not supported by this browser. Download the plan JSON instead.');
    const compressed = await readStreamBytes(
      new Blob([JSON.stringify(document)]).stream().pipeThrough(new CompressionStream('gzip')),
      48000,
      'This plan is too large to encode into a share link. Download the plan JSON to share it instead.',
    );
    const payload = bytesToBase64Url(compressed);
    syncMapViewUrl();
    const url = new URL('/map', window.location.origin);
    if (selectedMap.value?.id === document.mapId) url.search = window.location.search;
    else url.searchParams.set('map', document.mapId);
    url.hash = `plan=${payload}`;
    if (url.href.length > maxShareUrlLength) {
      throw new Error(`This plan would make a ${url.href.length.toLocaleString()}-character link, over the ${maxShareUrlLength.toLocaleString()}-character limit. Download the plan JSON to share it instead.`);
    }
    shareUrl.value = url.href;
    shareUrlDialogOpen.value = true;
  } catch (error) {
    Notify.create({ message: error.message || 'Could not create a share link for this plan.', color: 'negative', position: 'bottom', timeout: 6000 });
  }
}
function bytesToBase64Url(bytes) {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/g, '');
}
function base64UrlToBytes(value) {
  if (!/^[\da-z_-]+$/i.test(value)) throw new Error('The shared plan link contains invalid data.');
  const binary = atob(value.replaceAll('-', '+').replaceAll('_', '/') + '='.repeat((4 - value.length % 4) % 4));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}
async function readStreamBytes(stream, maxBytes, limitMessage = 'Plan data exceeds the allowed size.') {
  const reader = stream.getReader();
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw new Error(limitMessage);
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return bytes;
}
async function copyShareUrl() {
  try {
    await navigator.clipboard.writeText(shareUrl.value);
    Notify.create({ message: 'Plan link copied.', color: 'positive', position: 'bottom' });
  } catch {
    Notify.create({ message: 'Copy was blocked. Focus the URL field, select its text, and copy it manually.', color: 'warning', position: 'bottom', timeout: 6000 });
  }
}
async function loadSharedPlanFromUrl(params) {
  sharedPlanPending = false;
  const hash = window.location.hash;
  if (!hash.startsWith('#plan=')) return;
  try {
    if (window.location.href.length > maxShareUrlLength) throw new Error(`This plan link is longer than the ${maxShareUrlLength.toLocaleString()}-character limit.`);
    if (typeof DecompressionStream === 'undefined') throw new Error('Compressed plan links are not supported by this browser.');
    const compressed = base64UrlToBytes(hash.slice('#plan='.length));
    const jsonBytes = await readStreamBytes(new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip')), 2 * 1024 * 1024, 'The shared plan expands beyond the safe 2 MB limit.');
    const document = validatePlanDocument(JSON.parse(new TextDecoder().decode(jsonBytes)));
    sharedPlanPending = true;
    const sameMap = !params.has('map') || params.get('map') === document.mapId;
    if (!sameMap) clearLinkedItemParameter();
    await loadPlanDocument(document, sameMap ? Number(params.get('floor')) : undefined);
    sharedPlanPending = false;
    planningMode.value = true;
    if (sameMap) {
      loadItemSearch(params.getAll('item').join(','), validMapFloor(selectedMap.value, Number(params.get('floor'))));
      restoreMapViewFromParams(params);
    }
    syncMapViewUrl();
    Notify.create({ message: `Loaded shared plan “${document.name}”.`, color: 'positive', position: 'bottom', timeout: 5000 });
    return true;
  } catch (error) {
    if (!sharedPlanPending || !loadError.value) {
      Notify.create({ message: error.message || 'Could not load the plan from this link.', color: 'negative', position: 'bottom', timeout: 7000 });
    }
  }
}
function downloadPlanFolder(folder) {
  const document = {
    format: 'gruntz-mapper-plan-folder',
    version: 1,
    name: folder.name,
    exportedAt: new Date().toISOString(),
    plans: folder.plans.map((plan) => ({ name: plan.name, savedAt: plan.savedAt, document: plan.document })),
  };
  downloadJson(document, `${safeFilename(folder.name)}-plans.json`);
}
function openPlanFilePicker() { planFileInput.value?.click(); }
function openFolderFilePicker() { folderFileInput.value?.click(); }
function isPlanCoordinate(x, y, map) {
  return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < map.width && y < map.height;
}
function validPlanColor(color) {
  return typeof color === 'string' && /^#[\da-f]{6}$/i.test(color);
}
function validatePlanAnnotations(annotations, map) {
  if (!Array.isArray(annotations) || annotations.length > 20000) throw new Error('A plan has an invalid or oversized annotation list.');
  const validated = annotations.map((annotation) => {
    if (!annotation || typeof annotation !== 'object') throw new Error('A plan contains an invalid annotation.');
    const type = annotation.type || (Array.isArray(annotation.points) ? 'stroke' : '');
    if (type === 'stroke') {
      if (!validPlanColor(annotation.color) || !Array.isArray(annotation.points) || !annotation.points.length || annotation.points.length > 100000) throw new Error('A freehand annotation is invalid.');
      const points = annotation.points.map(({ x, y }) => {
        if (!isPlanCoordinate(x, y, map)) throw new Error('A freehand annotation contains an out-of-map coordinate.');
        return { x, y };
      });
      return { type, color: annotation.color, points };
    }
    if (type === 'rect') {
      if (annotation.tool !== 'fill' || !validPlanColor(annotation.color) || !isPlanCoordinate(annotation.x, annotation.y, map)
        || !Number.isInteger(annotation.width) || !Number.isInteger(annotation.height) || annotation.width < 1 || annotation.height < 1
        || annotation.x + annotation.width > map.width || annotation.y + annotation.height > map.height) throw new Error('A filled area annotation is invalid.');
      return { type, tool: 'fill', color: annotation.color, x: annotation.x, y: annotation.y, width: annotation.width, height: annotation.height };
    }
    if (type === 'fill-region') {
      if (annotation.tool !== 'fill' || !validPlanColor(annotation.color) || !Array.isArray(annotation.rectangles) || !annotation.rectangles.length || annotation.rectangles.length > 20000) throw new Error('A merged fill annotation is invalid.');
      const rectangles = annotation.rectangles.map((rectangle) => {
        if (!isPlanCoordinate(rectangle.x, rectangle.y, map)
          || !Number.isInteger(rectangle.width) || !Number.isInteger(rectangle.height) || rectangle.width < 1 || rectangle.height < 1
          || rectangle.x + rectangle.width > map.width || rectangle.y + rectangle.height > map.height) throw new Error('A merged fill contains an invalid area.');
        return { x: rectangle.x, y: rectangle.y, width: rectangle.width, height: rectangle.height };
      });
      return { type, tool: 'fill', color: annotation.color, rectangles };
    }
    if (type === 'edge') {
      if (!['north', 'east', 'south', 'west'].includes(annotation.side) || !validPlanColor(annotation.color) || !isPlanCoordinate(annotation.x, annotation.y, map)) throw new Error('A tile edge annotation is invalid.');
      return { type, x: annotation.x, y: annotation.y, side: annotation.side, color: annotation.color };
    }
    if (type === 'structure') {
      const structure = structures.find((entry) => entry.id === annotation.structureId);
      const rotation = Number.isInteger(annotation.rotation) ? ((annotation.rotation % 4) + 4) % 4 : 0;
      const width = rotation % 2 ? structure?.height : structure?.width;
      const height = rotation % 2 ? structure?.width : structure?.height;
      if (!structure || !isPlanCoordinate(annotation.x, annotation.y, map) || annotation.x + width > map.width || annotation.y + height > map.height) throw new Error('A structure annotation is invalid.');
      const color = annotation.color === undefined ? structure.color : annotation.color;
      if (!validPlanColor(color)) throw new Error('A structure color is invalid.');
      const transform = { ...(rotation ? { rotation } : {}), ...(annotation.mirrored === true ? { mirrored: true } : {}) };
      if (structure.kind === 'emplacement') {
        const direction = typeof annotation.direction === 'string' && facingDirections.some((entry) => entry.value === annotation.direction) ? annotation.direction : 'north';
        return { type, x: annotation.x, y: annotation.y, structureId: structure.id, direction, color, ...transform };
      }
      return { type, x: annotation.x, y: annotation.y, structureId: structure.id, color, ...transform };
    }
    if (type === 'explosive') {
      if (!isPlanCoordinate(annotation.x, annotation.y, map)) throw new Error('An explosive annotation is invalid.');
      const explosiveType = explosiveTypes.some((item) => item.id === annotation.explosiveType) ? annotation.explosiveType : 'c4';
      const explosive = explosiveTypes.find((item) => item.id === explosiveType);
      const color = annotation.color === undefined ? explosive.color : annotation.color;
      if (!validPlanColor(color)) throw new Error('An explosive color is invalid.');
      return { type, x: annotation.x, y: annotation.y, explosiveType, showBlastRadius: annotation.showBlastRadius !== false, color };
    }
    if (type === 'stamp') {
      const { x, y, size, mark, background, shape, color } = annotation;
      if (!isPlanCoordinate(x, y, map) || !validStampStyle(annotation, Math.min(map.width - x, map.height - y)) || !validPlanColor(color)) {
        throw new Error('A stamp annotation is invalid.');
      }
      return { type, x, y, size, mark: { kind: mark.kind, value: mark.value }, background, shape, color };
    }
    if (type === 'callout') {
      const { x, y, labelX, labelY, text, fontSize, color } = annotation;
      if (!isPlanCoordinate(x, y, map) || !isPlanCoordinate(labelX, labelY, map) || !validPlanColor(color)
        || typeof text !== 'string' || !text.trim() || text.length > maxCalloutLength || !calloutFontSizes.includes(fontSize)) {
        throw new Error('A callout annotation is invalid.');
      }
      return { type, x, y, labelX, labelY, text: text.trim(), fontSize, color };
    }
    if (type === 'flag') {
      if (!isPlanCoordinate(annotation.x, annotation.y, map) || typeof annotation.name !== 'string' || !annotation.name.trim() || annotation.name.length > 200) throw new Error('A named flag annotation is invalid.');
      const color = annotation.color === undefined ? '#fff0a6' : annotation.color;
      if (!validPlanColor(color)) throw new Error('A named flag color is invalid.');
      return { type, x: annotation.x, y: annotation.y, name: annotation.name.trim(), color };
    }
    throw new Error('This JSON contains an unsupported planning annotation.');
  });
  return mergeFillAnnotations(validated.map((annotation, index) => ({ ...annotation, planLayer: planLayerOf(annotations[index]) })), map.width);
}
function validatePlanDocument(value) {
  if (!value || value.format !== 'gruntz-mapper-plan' || value.version !== 1 || typeof value.mapId !== 'string') throw new Error('This is not a supported Gruntz Mapper plan JSON.');
  const map = maps.value.find((entry) => entry.id === value.mapId);
  if (!map) throw new Error(`This plan is for unknown map ${value.mapId}.`);
  if (!value.floors || typeof value.floors !== 'object' || Array.isArray(value.floors)) throw new Error('The plan has no valid floor data.');
  const floors = {};
  for (const [floorKey, annotations] of Object.entries(value.floors)) {
    const floor = Number(floorKey);
    if (!Number.isInteger(floor) || floor < 1 || floor > map.layers) throw new Error(`The plan has an invalid floor: ${floorKey}.`);
    floors[String(floor)] = validatePlanAnnotations(annotations, map);
  }
  const selected = Number.isInteger(value.planLayers?.selected) && value.planLayers.selected >= 1 && value.planLayers.selected <= 9 ? value.planLayers.selected : 5;
  const visible = Object.fromEntries(planDrawingLayers.map((layer) => [layer, typeof value.planLayers?.visible?.[layer] === 'boolean' ? value.planLayers.visible[layer] : true]));
  visible[selected] = true;
  const hideOthers = typeof value.planLayers?.hideOthers === 'boolean'
    ? value.planLayers.hideOthers
    : planDrawingLayers.filter((layer) => layer !== selected).every((layer) => !visible[layer]);
  return {
    format: 'gruntz-mapper-plan',
    version: 1,
    name: typeof value.name === 'string' ? value.name.slice(0, 120) : `${map.name} plan`,
    mapId: map.id,
    planLayers: { selected, visible, hideOthers },
    floors,
  };
}
function persistPlanDocument(document) {
  for (const key of Object.keys(planDrawings)) {
    if (!key.startsWith(`${document.mapId}:`)) continue;
    delete planDrawings[key];
  }
  for (const history of [planningUndoHistory, planningRedoHistory]) {
    for (const key of Object.keys(history)) if (key.startsWith(`${document.mapId}:`)) delete history[key];
  }
  for (const [floor, annotations] of Object.entries(document.floors)) planDrawings[`${document.mapId}:${floor}`] = annotations;
  savePlanDrawings();
}
async function loadPlanDocument(value, floor) {
  const document = validatePlanDocument(value);
  const map = maps.value.find((entry) => entry.id === document.mapId);
  if (selectedMap.value?.id !== map.id || !mapData.value) await selectMap(map, floor);
  if (!mapData.value) throw new Error(loadError.value || 'Could not load the plan’s map.');
  persistPlanDocument(document);
  planLayerSettings[map.id] = {
    selected: document.planLayers.selected,
    visible: { ...document.planLayers.visible },
    hideOthers: document.planLayers.hideOthers,
  };
  savePlanLayerSettings();
  planNames[map.id] = document.name;
  savePlanNames();
  newPlanName.value = document.name;
  showPlanOverlay.value = true;
  drawMap();
}
async function loadSavedPlan(plan) {
  try {
    await loadPlanDocument(plan.document);
    planLibraryOpen.value = false;
    Notify.create({ message: `Loaded “${plan.name}”.`, color: 'positive', position: 'bottom' });
  } catch (error) { Notify.create({ message: error.message, color: 'negative', position: 'bottom' }); }
}
function readJsonFile(file) {
  if (!file) throw new Error('Choose a JSON file first.');
  if (file.size > 10 * 1024 * 1024) throw new Error('Plan JSON files must be smaller than 10 MB.');
  return file.text().then((contents) => JSON.parse(contents));
}
async function importPlanFile(event) {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (!file) return;
  try {
    const document = validatePlanDocument(await readJsonFile(file));
    const name = document.name || file.name.replace(/\.json$/i, '');
    const folder = selectedPlanFolder.value || getOrCreatePlanFolder('Uncategorized');
    selectedPlanFolderId.value = folder.id;
    folder.plans.unshift({ id: makeLibraryId(), name, savedAt: new Date().toISOString(), document: { ...document, name } });
    savePlanFolders();
    await loadPlanDocument({ ...document, name });
    planLibraryOpen.value = false;
    Notify.create({ message: `Imported and loaded “${name}” into ${folder.name}.`, color: 'positive', position: 'bottom' });
  } catch (error) { Notify.create({ message: error.message || 'Could not import this plan JSON.', color: 'negative', position: 'bottom' }); }
}
async function importFolderFile(event) {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (!file) return;
  try {
    const value = await readJsonFile(file);
    if (!value || value.format !== 'gruntz-mapper-plan-folder' || value.version !== 1 || !Array.isArray(value.plans)) throw new Error('This is not a supported Gruntz Mapper folder JSON.');
    if (value.plans.length > 1000) throw new Error('A folder can contain at most 1,000 subplans.');
    const plans = value.plans.map((entry) => {
      const document = validatePlanDocument(entry.document);
      const name = typeof entry.name === 'string' && entry.name.trim() ? entry.name.trim().slice(0, 120) : document.name;
      return { id: makeLibraryId(), name, savedAt: typeof entry.savedAt === 'string' ? entry.savedAt : new Date().toISOString(), document: { ...document, name } };
    });
    const baseName = typeof value.name === 'string' && value.name.trim() ? value.name.trim().slice(0, 120) : file.name.replace(/\.json$/i, '');
    const existing = new Set(planFolders.value.map((folder) => folder.name.toLowerCase()));
    let name = baseName, suffix = 2;
    while (existing.has(name.toLowerCase())) name = `${baseName} (${suffix++})`;
    const folder = { id: makeLibraryId(), name, plans };
    planFolders.value.push(folder);
    selectedPlanFolderId.value = folder.id;
    savePlanFolders();
    Notify.create({ message: `Imported ${plans.length} subplans into “${name}”.`, color: 'positive', position: 'bottom' });
  } catch (error) { Notify.create({ message: error.message || 'Could not import this folder JSON.', color: 'negative', position: 'bottom' }); }
}
function addAnnotation(annotation) {
  if (!planDrawings[activeDrawingKey.value]) planDrawings[activeDrawingKey.value] = [];
  recordPlanningUndo();
  planDrawings[activeDrawingKey.value].push({ ...annotation, color: drawingColor.value, planLayer: selectedPlanDrawingLayer.value });
  savePlanDrawings();
  drawMap();
}

function cloneAnnotations(annotations) {
  return JSON.parse(JSON.stringify(annotations));
}

function beginCopyArea() {
  if (!selectedMap.value || !mapData.value) return;
  drawDraft.value = null;
  drawingTool.value = 'copy';
  drawMap();
}

function rotateCopiedArea() {
  pasteRotation.value = (pasteRotation.value + 1) % 4;
  drawMap();
}

function togglePasteMirror() {
  pasteMirrored.value = !pasteMirrored.value;
  drawMap();
}

function copyPlanningArea(area) {
  const right = area.x + area.width, bottom = area.y + area.height;
  const containsPoint = (point) => point && point.x >= area.x && point.x < right && point.y >= area.y && point.y < bottom;
  const clippedRect = (rectangle) => {
    const x = Math.max(area.x, rectangle.x), y = Math.max(area.y, rectangle.y);
    const endX = Math.min(right, rectangle.x + rectangle.width), endY = Math.min(bottom, rectangle.y + rectangle.height);
    return endX > x && endY > y
      ? { x: x - area.x, y: y - area.y, width: endX - x, height: endY - y }
      : null;
  };
  const annotations = [];
  for (const source of activeStrokes.value) {
    const item = cloneAnnotations([source])[0];
    const type = item.type || 'stroke';
    if (type === 'stroke') {
      let segment = [];
      const saveSegment = () => {
        if (segment.length) annotations.push({ ...item, points: segment.map(({ x, y }) => ({ x: x - area.x, y: y - area.y })) });
        segment = [];
      };
      for (const point of item.points || []) {
        if (containsPoint(point)) segment.push(point);
        else saveSegment();
      }
      saveSegment();
    } else if (type === 'rect') {
      const rectangle = clippedRect(item);
      if (rectangle) annotations.push({ ...item, ...rectangle });
    } else if (type === 'fill-region') {
      const rectangles = (item.rectangles || []).map(clippedRect).filter(Boolean);
      if (rectangles.length) annotations.push({ ...item, rectangles, edges: buildFillBoundary(rectangles) });
    } else if (type === 'edge') {
      if (containsPoint(item)) annotations.push({ ...item, x: item.x - area.x, y: item.y - area.y });
    } else if (type === 'callout') {
      if (containsPoint(item) && containsPoint({ x: item.labelX, y: item.labelY })) {
        annotations.push({ ...item, x: item.x - area.x, y: item.y - area.y, labelX: item.labelX - area.x, labelY: item.labelY - area.y });
      }
    } else {
      const structure = type === 'structure' ? structures.find((entry) => entry.id === item.structureId) : null;
      const width = structure ? (item.rotation % 2 ? structure.height : structure.width) : type === 'stamp' ? item.size : 1;
      const height = structure ? (item.rotation % 2 ? structure.width : structure.height) : type === 'stamp' ? item.size : 1;
      const wholeFootprintInside = item.x >= area.x && item.y >= area.y
        && item.x + width <= right && item.y + height <= bottom;
      if (wholeFootprintInside) annotations.push({ ...item, x: item.x - area.x, y: item.y - area.y });
    }
  }
  if (!annotations.length) {
    copiedArea.value = null;
    Notify.create({ message: 'No planning marks in that area.', color: 'warning', position: 'bottom' });
    return;
  }
  copiedArea.value = { width: area.width, height: area.height, annotations };
  pasteRotation.value = 0;
  pasteMirrored.value = false;
  Notify.create({ message: `Copied ${area.width} × ${area.height} tiles · ${annotations.length} mark${annotations.length === 1 ? '' : 's'}`, color: 'positive', position: 'bottom' });
}

function mapAreaPoint(x, y, width, height, rotation, mirrored) {
  let nextX = mirrored ? width - 1 - x : x;
  let nextY = y;
  let nextWidth = width, nextHeight = height;
  for (let turn = 0; turn < rotation; turn++) {
    [nextX, nextY] = [nextHeight - 1 - nextY, nextX];
    [nextWidth, nextHeight] = [nextHeight, nextWidth];
  }
  return { x: nextX, y: nextY, width: nextWidth, height: nextHeight };
}

function mapAreaRect(x, y, width, height, areaWidth, areaHeight, rotation, mirrored) {
  const transformBoundary = (pointX, pointY) => {
    let nextX = mirrored ? areaWidth - pointX : pointX;
    let nextY = pointY;
    let nextWidth = areaWidth, nextHeight = areaHeight;
    for (let turn = 0; turn < rotation; turn++) {
      [nextX, nextY] = [nextHeight - nextY, nextX];
      [nextWidth, nextHeight] = [nextHeight, nextWidth];
    }
    return { x: nextX, y: nextY };
  };
  const corners = [transformBoundary(x, y), transformBoundary(x + width, y),
    transformBoundary(x, y + height), transformBoundary(x + width, y + height)];
  const xs = corners.map((point) => point.x), ys = corners.map((point) => point.y);
  const left = Math.min(...xs), top = Math.min(...ys);
  return { x: left, y: top, width: Math.max(...xs) - left, height: Math.max(...ys) - top };
}

function transformCopiedAnnotations(originX = 0, originY = 0, preview = false) {
  const source = copiedArea.value;
  if (!source) return [];
  const rotation = pasteRotation.value;
  const mirrored = pasteMirrored.value;
  const dimensions = mapAreaPoint(0, 0, source.width, source.height, rotation, mirrored);
  const transformPoint = (x, y) => {
    const point = mapAreaPoint(x, y, source.width, source.height, rotation, mirrored);
    return { x: point.x + originX, y: point.y + originY };
  };
  const transformSide = (side) => {
    let result = mirrored ? ({ east: 'west', west: 'east', north: 'north', south: 'south' }[side]) : side;
    for (let turn = 0; turn < rotation; turn++) result = ({ north: 'east', east: 'south', south: 'west', west: 'north' })[result];
    return result;
  };
  return source.annotations.map((item) => {
    const output = { ...item, preview };
    const type = item.type || 'stroke';
    if (type === 'stroke') output.points = item.points.map((point) => transformPoint(point.x, point.y));
    else if (type === 'edge') {
      Object.assign(output, transformPoint(item.x, item.y));
      output.side = transformSide(item.side);
    } else if (type === 'rect') {
      Object.assign(output, mapAreaRect(item.x, item.y, item.width, item.height, source.width, source.height, rotation, mirrored));
      output.x += originX; output.y += originY;
    } else if (type === 'fill-region') {
      output.rectangles = item.rectangles.map((rectangle) => {
        const transformed = mapAreaRect(rectangle.x, rectangle.y, rectangle.width, rectangle.height, source.width, source.height, rotation, mirrored);
        return { ...transformed, x: transformed.x + originX, y: transformed.y + originY };
      });
      output.edges = buildFillBoundary(output.rectangles);
    } else if (type === 'callout') {
      Object.assign(output, transformPoint(item.x, item.y));
      const label = transformPoint(item.labelX, item.labelY);
      output.labelX = label.x; output.labelY = label.y;
    } else {
      const structure = type === 'structure' ? structures.find((entry) => entry.id === item.structureId) : null;
      const baseWidth = structure ? (item.rotation % 2 ? structure.height : structure.width) : (type === 'stamp' ? item.size : 1);
      const baseHeight = structure ? (item.rotation % 2 ? structure.width : structure.height) : (type === 'stamp' ? item.size : 1);
      const transformed = mapAreaRect(item.x, item.y, baseWidth, baseHeight, source.width, source.height, rotation, mirrored);
      output.x = transformed.x + originX;
      output.y = transformed.y + originY;
      if (structure) {
        const sourceRotation = item.rotation || 0;
        output.rotation = ((rotation + (mirrored ? -sourceRotation : sourceRotation)) % 4 + 4) % 4;
        output.mirrored = Boolean(item.mirrored) !== mirrored;
      }
    }
    output.planLayer = selectedPlanDrawingLayer.value;
    return output;
  });
}

function pasteAreaAt(point) {
  if (!copiedArea.value || !selectedMap.value) return;
  const origin = pasteAreaOrigin(point);
  if (!origin) return;
  const annotations = transformCopiedAnnotations(origin.x, origin.y);
  if (!annotations.length) return;
  if (!planDrawings[activeDrawingKey.value]) planDrawings[activeDrawingKey.value] = [];
  recordPlanningUndo();
  planDrawings[activeDrawingKey.value].push(...annotations);
  savePlanDrawings();
  drawMap();
}

function pasteAreaOrigin(point) {
  if (!copiedArea.value || !selectedMap.value || !point) return null;
  const dimensions = mapAreaPoint(0, 0, copiedArea.value.width, copiedArea.value.height, pasteRotation.value, pasteMirrored.value);
  if (dimensions.width > selectedMap.value.width || dimensions.height > selectedMap.value.height) return null;
  return {
    x: Math.max(0, Math.min(point.x, selectedMap.value.width - dimensions.width)),
    y: Math.max(0, Math.min(point.y, selectedMap.value.height - dimensions.height)),
    width: dimensions.width,
    height: dimensions.height,
  };
}

function recordPlanningUndo() {
  const key = activePlanningHistoryKey.value;
  if (!key) return;
  if (!planningUndoHistory[key]) planningUndoHistory[key] = [];
  planningUndoHistory[key].push(cloneAnnotations(activeStrokes.value));
  if (planningUndoHistory[key].length > 100) planningUndoHistory[key].shift();
  planningRedoHistory[key] = [];
}

function replaceActiveAnnotations(annotations) {
  replacePlanLayerAnnotations(selectedPlanDrawingLayer.value, annotations);
}

function movePointer(event) {
  const previousCursorTile = cursorTile.value;
  if (event.pointerType === 'touch') {
    activeTouchPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pinchGesture) {
      if (pinchGesture.pointerIds.includes(event.pointerId)) updatePinchZoom();
      return;
    }
  }
  if (drag.active) {
    if (drag.kind === 'placeable' || drag.kind === 'callout' || drag.kind === 'paste') {
      const point = coordinateAt(event);
      if (point) updateTileReadout(point);
      if (Math.abs(event.clientX - drag.x) + Math.abs(event.clientY - drag.y) > 3) drag.moved = true;
      drawMap();
      return;
    }
    if (drag.kind === 'draw' && planningMode.value && drawingTool.value !== 'pan') {
      const point = coordinateAt(event);
      updateTileReadout(point);
      if (drawingTool.value === 'draw' && point) {
        const stroke = activeStrokes.value.at(-1);
        const last = stroke?.points.at(-1);
        if (stroke && (!last || last.x !== point.x || last.y !== point.y)) stroke.points.push(point);
      } else if (drawingTool.value === 'edge' && point) {
        const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
        if (!edgeAxis.value && Math.abs(dx) + Math.abs(dy) > 3) edgeAxis.value = Math.abs(dy) > Math.abs(dx) ? 'vertical' : 'horizontal';
        const position = mapPositionAt(event);
        edgeLastPosition.value = position;
        edgePreview.value = edgeAxis.value ? edgeForDirection(position, edgeAxis.value) : nearestEdge(position);
        if (edgeAxis.value && edgePreview.value) addEdgeAt(edgePreview.value);
      }
      else if (drawingTool.value === 'copy' && point && drawDraft.value) {
        const start = drawDraft.value.start;
        drawDraft.value = { ...drawDraft.value, end: point, x: Math.min(start.x, point.x), y: Math.min(start.y, point.y), width: Math.abs(start.x - point.x) + 1, height: Math.abs(start.y - point.y) + 1 };
      }
      else if (drawingTool.value === 'fill' && point && drawDraft.value) {
        const start = drawDraft.value.start;
        drawDraft.value = { ...drawDraft.value, end: point, x: Math.min(start.x, point.x), y: Math.min(start.y, point.y), width: Math.abs(start.x - point.x) + 1, height: Math.abs(start.y - point.y) + 1 };
      } else if (drawingTool.value === 'erase' && point) eraseAt(point, event);
      drawMap();
      return;
    }
    if (Math.abs(event.clientX - drag.x) + Math.abs(event.clientY - drag.y) > 3) drag.moved = true;
    if (drag.moved) updateTileReadout(null);
    pan.x = drag.originX + event.clientX - drag.x;
    pan.y = drag.originY + event.clientY - drag.y;
    hoverTile.value = null;
    drawMap();
    return;
  }
  if (event.pointerType !== 'touch') hoveredHazardBubble.value = hazardBubbleAt(event);
  const position = mapPositionAt(event);
  updateTileReadout(position);
  if (event.pointerType !== 'touch') {
    const callout = position ? locationCalloutAt(event) : null;
    if (callout?.id !== hoveredLandmarkCallout.value?.id) hoveredLandmarkCallout.value = callout;
  }
  if (planningMode.value && ['structure', 'explosive', 'stamp', 'paste'].includes(drawingTool.value)) drawMap();
  if (planningMode.value && drawingTool.value === 'callout' && calloutAnchor.value) drawMap();
  if (planningMode.value && drawingTool.value === 'edge') {
    edgePreview.value = position ? nearestEdge(position) : null;
    drawMap();
  }
  if (position) {
    const box = stage.value.getBoundingClientRect();
    const layout = mapLayout(box);
    const { tile: size, left, top } = layout;
    if (event.pointerType !== 'touch') {
      const callout = searchCalloutAt(event, position, box, layout);
      if (callout?.id !== hoveredSearchCallout.value?.id) hoveredSearchCallout.value = callout;
    }
    hoverTile.value = { left: `${left + position.x * size}px`, top: `${top + position.y * size}px`, width: `${size}px`, height: `${size}px` };
  } else {
    hoveredSearchCallout.value = null;
    hoverTile.value = null;
  }
  if (overlays.controls && (previousCursorTile?.x !== cursorTile.value?.x || previousCursorTile?.y !== cursorTile.value?.y)) drawMap();
}

function updateTileReadout(tile) {
  cursorTile.value = tile && { x: tile.x, y: tile.y };
  cursorPosition.value = tile ? formatTileReadout(tile.x, tile.y) : '';
}

let dismissTileContents;

function showTileContents(tile) {
  const map = selectedMap.value;
  if (!tile || !map || !mapData.value) return;
  const found = [];
  const values = placements.value || [];
  const palette = mapData.value?.palette || [];
  for (let i = 0; i < values.length; i += 4) if (values[i] === tile.x && values[i + 1] === tile.y && values[i + 2] === selectedLayerIndex.value) found.push(palette[values[i + 3]]?.def || 'Unknown');
  const landmark = mapData.value.landmarks.find((item) => item.tiles.some((point) => point.x === tile.x && point.y === tile.y && point.layer === selectedLayer.value));
  const cell = (selectedLayerIndex.value * map.height + tile.y) * map.width + tile.x;
  const turf = mapData.value.terrainPalette[terrain.value?.[cell]]?.def;
  const lines = [`${map.id} · tile ${tile.x}, ${tile.y}`];
  if (turf) lines.push(`Terrain: ${turf.replace(/^Turf\./, '').replaceAll('.', ' · ')}`);
  lines.push(`${found.length} placement${found.length === 1 ? '' : 's'} at this tile`);
  for (const def of found) lines.push(def.replace('Obj.', '').replaceAll('.', ' · '));
  if (landmark) lines.push(`Location: ${landmark.name}`);
  window.navigator.clipboard?.writeText(`${selectedMap.value.id} ${tile.x},${tile.y},${selectedLayer.value}`).catch(() => {});
  dismissTileContents?.();
  dismissTileContents = Notify.create({
    message: lines.join('\n'), timeout: 0, position: 'bottom', color: 'dark',
    classes: 'map-tile-contents', group: false, actions: [{ label: 'Close', color: 'white' }],
  });
}

function startPan(event) {
  if (!mapData.value || mapLoading.value) return;
  hoveredSearchCallout.value = null;
  hoveredLandmarkCallout.value = null;
  pinnedLandmarkCallout.value = null;
  hoveredHazardBubble.value = null;
  if (event.pointerType === 'touch') {
    updateTileReadout(null);
    activeTouchPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pinchGesture) {
      stage.value?.setPointerCapture?.(event.pointerId);
      event.preventDefault();
      return;
    }
    touchGestureSnapshots.set(event.pointerId, captureTouchGestureState());
    if (activeTouchPointers.size >= 2) {
      beginPinchZoom(event);
      return;
    }
  }
  if (event.button !== 0 && event.button !== 1) return;
  if (event.button === 1) event.preventDefault();
  if (event.button === 0 && planningMode.value && drawingTool.value !== 'pan') {
    const position = mapPositionAt(event);
    const point = position && { x: position.x, y: position.y };
    if (!point) return;
    updateTileReadout(point);
    if (drawingTool.value === 'flag') {
      flagName.value = '';
      flagDraft.value = point;
      flagDialogOpen.value = true;
      return;
    }
    const placeable = currentPlaceable();
    if (placeable || drawingTool.value === 'callout' || drawingTool.value === 'paste') {
      drag.active = true;
      drag.kind = placeable ? 'placeable' : drawingTool.value === 'callout' ? 'callout' : 'paste';
      drag.placeable = placeable;
      drag.moved = false;
      drag.x = event.clientX;
      drag.y = event.clientY;
      cursorTile.value = point;
      stage.value?.setPointerCapture?.(event.pointerId);
      drawMap();
      return;
    }
    if (drawingTool.value === 'edge') {
      drag.active = true;
      drag.kind = 'draw';
      drag.button = event.button;
      drag.historyRecorded = false;
      drag.x = event.clientX;
      drag.y = event.clientY;
      edgeAxis.value = null;
      edgeStartPosition.value = position;
      edgeLastPosition.value = position;
      edgePreview.value = nearestEdge(position);
      drawMap();
      stage.value?.setPointerCapture?.(event.pointerId);
      return;
    }
    if (drawingTool.value === 'copy') {
      drag.active = true;
      drag.kind = 'draw';
      drag.button = event.button;
      drag.historyRecorded = false;
      drag.x = event.clientX;
      drag.y = event.clientY;
      drawDraft.value = { type: 'rect', tool: 'copy', color: '#72e09a', planLayer: selectedPlanDrawingLayer.value, start: point, end: point, x: point.x, y: point.y, width: 1, height: 1, preview: true };
      stage.value?.setPointerCapture?.(event.pointerId);
      drawMap();
      return;
    }
    drag.active = true;
    drag.kind = 'draw';
    drag.button = event.button;
    if (drawingTool.value === 'draw') {
      if (!planDrawings[activeDrawingKey.value]) planDrawings[activeDrawingKey.value] = [];
      recordPlanningUndo();
      planDrawings[activeDrawingKey.value].push({ type: 'stroke', color: drawingColor.value, points: [point], planLayer: selectedPlanDrawingLayer.value });
    } else if (drawingTool.value === 'fill') {
      drawDraft.value = { type: 'rect', tool: drawingTool.value, color: drawingColor.value, planLayer: selectedPlanDrawingLayer.value, start: point, end: point, x: point.x, y: point.y, width: 1, height: 1, preview: true };
    } else if (drawingTool.value === 'erase') {
      drag.historyRecorded = false;
      eraseAt(point, event);
    }
    stage.value?.setPointerCapture?.(event.pointerId);
    drawMap();
    return;
  }
  drag.active = true;
  drag.kind = 'pan';
  drag.button = event.button;
  drag.moved = false;
  drag.x = event.clientX;
  drag.y = event.clientY;
  drag.originX = pan.x;
  drag.originY = pan.y;
  stage.value?.setPointerCapture?.(event.pointerId);
}

function endPan(event) {
  if (event.pointerType === 'touch') {
    activeTouchPointers.delete(event.pointerId);
    touchGestureSnapshots.delete(event.pointerId);
    if (pinchGesture) {
      if (pinchGesture.pointerIds.includes(event.pointerId)) {
        pinchGesture = null;
        drag.active = false;
        drag.kind = 'pan';
        drag.placeable = null;
        drawDraft.value = null;
        edgePreview.value = null;
        drawMap();
      }
      return;
    }
  }
  if (drag.kind === 'placeable' && drag.active) {
    const point = coordinateAt(event) || cursorTile.value;
    if (event.type === 'pointerup' && point && drag.placeable) addAnnotation(placeableAt(drag.placeable, point));
    drag.active = false;
    drag.placeable = null;
    drawMap();
    return;
  }
  if (drag.kind === 'paste' && drag.active) {
    const point = coordinateAt(event) || cursorTile.value;
    if (event.type === 'pointerup' && point) pasteAreaAt(point);
    drag.active = false;
    drawMap();
    return;
  }
  if (drag.kind === 'callout' && drag.active) {
    drag.active = false;
    const point = coordinateAt(event);
    if (point && event.type === 'pointerup' && !drag.moved
      && Math.abs(event.clientX - drag.x) + Math.abs(event.clientY - drag.y) <= 3) {
      if (!calloutAnchor.value) calloutAnchor.value = point;
      else {
        calloutLabelTile.value = point;
        calloutText.value = '';
        calloutDialogOpen.value = true;
      }
    }
    drawMap();
    return;
  }
  if (drag.kind === 'draw' && planningMode.value && drawingTool.value !== 'pan') {
    if (drawingTool.value === 'copy' && drag.active && drawDraft.value) {
      const { x, y, width, height } = drawDraft.value;
      if (event.type === 'pointerup') copyPlanningArea({ x, y, width, height });
      drawDraft.value = null;
      drawingTool.value = 'draw';
      savePlanDrawings();
      drag.active = false;
      drawMap();
      return;
    }
    if (drawingTool.value === 'edge' && drag.active) {
      const finalPosition = mapPositionAt(event);
      const position = finalPosition || edgeLastPosition.value || edgeStartPosition.value;
      if (position) addEdgeAt(edgeAxis.value ? edgeForDirection(position, edgeAxis.value) : nearestEdge(position));
      edgeAxis.value = null;
      edgeStartPosition.value = null;
      edgeLastPosition.value = null;
      edgePreview.value = null;
      drawMap();
    }
    if (drawDraft.value) {
      const { preview, start, end, ...rectangle } = drawDraft.value;
      if (!planDrawings[activeDrawingKey.value]) planDrawings[activeDrawingKey.value] = [];
      recordPlanningUndo();
      const merged = mergeFillAnnotations([...activeStrokes.value, rectangle], selectedMap.value.width);
      replaceActiveAnnotations(merged);
      drawDraft.value = null;
      savePlanDrawings();
      drawMap();
    }
    savePlanDrawings();
    drag.active = false;
    return;
  }
  if (drag.active && drag.kind === 'pan' && drag.button === 0
    && event.type === 'pointerup' && event.button === 0 && !drag.moved
    && Math.abs(event.clientX - drag.x) + Math.abs(event.clientY - drag.y) <= 3) {
    const tile = coordinateAt(event);
    updateTileReadout(tile);
    if (!pinSearchCallout(event, tile) && !pinLandmarkCallout(event)) {
      const bubble = hazardBubbleAt(event, true);
      if (bubble) {
        pinnedHazardBubble.value = pinnedHazardBubble.value === bubble ? null : bubble;
      } else showTileContents(tile);
    }
  }

  drag.active = false;
}

function captureTouchGestureState() {
  if (!planningMode.value || !selectedMap.value) return null;
  const historyKey = activePlanningHistoryKey.value;
  return {
    drawingKey: activeDrawingKey.value,
    planLayer: selectedPlanDrawingLayer.value,
    historyKey,
    undoEntries: [...(planningUndoHistory[historyKey] || [])],
    redoEntries: planningRedoHistory[historyKey],
  };
}

function cancelTouchPlanningGesture(snapshot) {
  drawDraft.value = null;
  if (!snapshot) return;
  const currentHistory = planningUndoHistory[snapshot.historyKey] || [];
  const historyChanged = currentHistory.length !== snapshot.undoEntries.length
    || currentHistory.some((entry, index) => entry !== snapshot.undoEntries[index]);
  if (historyChanged && currentHistory.length) {
    const previous = currentHistory.at(-1);
    const floorAnnotations = planDrawings[snapshot.drawingKey] || [];
    const otherLayers = floorAnnotations.filter((annotation) => planLayerOf(annotation) !== snapshot.planLayer);
    planDrawings[snapshot.drawingKey] = [...otherLayers, ...previous.map((annotation) => ({ ...annotation, planLayer: snapshot.planLayer }))];
    savePlanDrawings();
  }
  if (snapshot.undoEntries.length) planningUndoHistory[snapshot.historyKey] = snapshot.undoEntries;
  else delete planningUndoHistory[snapshot.historyKey];
  if (snapshot.redoEntries) planningRedoHistory[snapshot.historyKey] = snapshot.redoEntries;
  else delete planningRedoHistory[snapshot.historyKey];
}

function beginPinchZoom(event) {
  const pointers = [...activeTouchPointers.entries()].slice(0, 2);
  const firstPointerId = pointers[0]?.[0];
  const firstSnapshot = touchGestureSnapshots.get(firstPointerId);
  cancelTouchPlanningGesture(firstSnapshot);
  touchGestureSnapshots.clear();
  if (pointers.length < 2 || !selectedMap.value) return;
  const [firstId, first] = pointers[0];
  const [secondId, second] = pointers[1];
  const box = stage.value?.getBoundingClientRect();
  const layout = box && mapLayout(box);
  if (!box || !layout || layout.tile <= 0) return;
  const midpointX = (first.x + second.x) / 2 - box.left;
  const midpointY = (first.y + second.y) / 2 - box.top;
  pinchGesture = {
    pointerIds: [firstId, secondId],
    distance: Math.max(1, Math.hypot(second.x - first.x, second.y - first.y)),
    zoom: zoom.value,
    anchorX: (midpointX - layout.left) / layout.tile,
    anchorY: (midpointY - layout.top) / layout.tile,
  };
  drag.active = false;
  drag.kind = 'pan';
  drag.placeable = null;
  drag.historyRecorded = false;
  edgeAxis.value = null;
  edgeStartPosition.value = null;
  edgeLastPosition.value = null;
  edgePreview.value = null;
  hoverTile.value = null;

  for (const [pointerId] of pointers) {
    stage.value?.setPointerCapture?.(pointerId);
  }
  event.preventDefault();
  drawMap();
}

function updatePinchZoom() {
  if (!pinchGesture || !selectedMap.value) return;
  const [first, second] = pinchGesture.pointerIds.map((pointerId) => activeTouchPointers.get(pointerId));
  const box = stage.value?.getBoundingClientRect();
  const map = selectedMap.value;
  if (!first || !second || !box || box.width < 10 || box.height < 10) return;
  const distance = Math.max(1, Math.hypot(second.x - first.x, second.y - first.y));
  const midpointX = (first.x + second.x) / 2 - box.left;
  const midpointY = (first.y + second.y) / 2 - box.top;
  const nextZoom = Math.max(1, Math.min(maxZoom, pinchGesture.zoom * distance / pinchGesture.distance));
  const fitTile = mapFitTile(box, map);
  const nextTile = fitTile * nextZoom;
  zoom.value = nextZoom;
  if (nextZoom === 1) {
    pan.x = 0;
    pan.y = 0;
  } else {
    pan.x = midpointX - pinchGesture.anchorX * nextTile - (box.width - map.width * nextTile) / 2;
    pan.y = midpointY - pinchGesture.anchorY * nextTile - (box.height - map.height * nextTile) / 2;
  }
  drawMap();
}

function preventMiddleContextMenu(event) {
  if (event.button === 1) event.preventDefault();
}
function updateMapSidebarViewportWidth() { mapSidebarViewportWidth.value = window.innerWidth; }
function eraseAt(point, event) {
  const strokes = activeStrokes.value;
  const box = stage.value?.getBoundingClientRect();
  const view = box && mapLayout(box);
  let index = -1;
  for (let candidate = strokes.length - 1; candidate >= 0; candidate--) {
    const item = strokes[candidate];
    const type = item.type || 'stroke';
    if (type === 'callout') {
      if (view && canvas.value && planningCalloutHit(canvas.value.getContext('2d'), item, view, { x: event.clientX - box.left, y: event.clientY - box.top })) {
        index = candidate;
        break;
      }
      continue;
    }
    const structure = type === 'structure' ? structures.find((entry) => entry.id === item.structureId) : null;
    const width = structure ? (item.rotation % 2 ? structure.height : structure.width) : type === 'stamp' ? item.size : item.width;
    const height = structure ? (item.rotation % 2 ? structure.width : structure.height) : type === 'stamp' ? item.size : item.height;
    const hit = type === 'stroke'
      ? item.points.some((sample) => Math.hypot(sample.x - point.x, sample.y - point.y) <= 1.5)
      : type === 'flag' ? Math.hypot(item.x - point.x, item.y - point.y) <= 2
        : type === 'edge' ? item.x === point.x && item.y === point.y
          : type === 'explosive' ? Math.abs(item.x - point.x) <= (explosiveTypes.find((explosive) => explosive.id === item.explosiveType)?.safetyRange || 4) && Math.abs(item.y - point.y) <= (explosiveTypes.find((explosive) => explosive.id === item.explosiveType)?.safetyRange || 4)
            : point.x >= item.x && point.x < item.x + (width ?? 1)
              && point.y >= item.y && point.y < item.y + (height ?? 1);
    if (isFillAnnotation(item)) {
      if (fillRectangles(item).some((rect) => point.x >= rect.x && point.x < rect.x + rect.width && point.y >= rect.y && point.y < rect.y + rect.height)) { index = candidate; break; }
    } else if (hit) { index = candidate; break; }
  }
  if (index >= 0) {
    if (!drag.historyRecorded) {
      recordPlanningUndo();
      drag.historyRecorded = true;
    }
    const erased = strokes[index];
    if (isFillAnnotation(erased)) {
      const remaining = strokes.filter((_, candidate) => candidate !== index);
      const pieces = fillRectangles(erased).flatMap((rectangle) => subtractFillTile(rectangle, point));
      remaining.push(...pieces.map((rectangle) => ({ type: 'rect', tool: 'fill', color: erased.color, planLayer: planLayerOf(erased), ...rectangle })));
      strokes.splice(0, strokes.length, ...mergeFillAnnotations(remaining, selectedMap.value.width));
    } else strokes.splice(index, 1);
    replaceActiveAnnotations(strokes);
    drawMap();
  }
}
function undoStroke() {
  const key = activePlanningHistoryKey.value;
  if (!key || (!activeStrokes.value.length && !planningUndoHistory[key]?.length)) return;
  const current = cloneAnnotations(activeStrokes.value);
  const previous = planningUndoHistory[key]?.pop() || current.slice(0, -1);
  if (!planningRedoHistory[key]) planningRedoHistory[key] = [];
  planningRedoHistory[key].push(current);
  replaceActiveAnnotations(previous);
  savePlanDrawings();
  drawMap();
}
function redoStroke() {
  const key = activePlanningHistoryKey.value;
  const next = planningRedoHistory[key]?.pop();
  if (!key || !next) return;
  if (!planningUndoHistory[key]) planningUndoHistory[key] = [];
  planningUndoHistory[key].push(cloneAnnotations(activeStrokes.value));
  replaceActiveAnnotations(next);
  savePlanDrawings();
  drawMap();
}
function clearStrokes() {
  if (!activeStrokes.value.length) return;
  recordPlanningUndo();
  replaceActiveAnnotations([]);
  savePlanDrawings();
  drawMap();
}
function confirmClearStrokes() {
  clearConfirmOpen.value = false;
  clearStrokes();
}
function handlePlanningHistoryKeydown(event) {
  if (mapImageOpen.value) return;
  const target = event.target instanceof HTMLElement ? event.target : null;
  if (target?.closest('input, textarea, select, [contenteditable="true"], .q-field, [role="dialog"], .q-dialog')) return;
  if (event.key === 'PageUp' || event.key === 'PageDown') {
    const maxFloor = selectedMap.value?.layers || 0;
    if (!selectedMap.value || mapLoading.value || maxFloor < 2) return;
    const direction = event.key === 'PageUp' ? 1 : -1;
    const nextFloor = Math.max(1, Math.min(maxFloor, selectedLayer.value + direction));
    if (nextFloor !== selectedLayer.value) {
      event.preventDefault();
      selectMapPageFloor(nextFloor);
    }
    return;
  }
  if (event.key === 'Escape' && drawingTool.value === 'callout' && calloutAnchor.value && !calloutDialogOpen.value) {
    resetCallout();
    return;
  }
  if (selectedMap.value && !mapLoading.value && !replayBackgroundMode && !event.altKey && !event.ctrlKey && !event.metaKey) {
    const direction = { w: [0, 1], a: [1, 0], s: [0, -1], d: [-1, 0] }[event.key.toLowerCase()];
    if (direction) {
      const box = stage.value?.getBoundingClientRect();
      if (!box) return;
      const step = Math.max(24, Math.min(80, mapFitTile(box, selectedMap.value) * zoom.value * 3));
      pan.x += direction[0] * step;
      pan.y += direction[1] * step;
      event.preventDefault();
      drawMap();
      return;
    }
  }
  if (!planningMode.value || !(event.ctrlKey || event.metaKey) || event.altKey) return;
  if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable="true"], .q-field')) return;
  const key = event.key.toLowerCase();
  if (key === 'z') {
    event.preventDefault();
    undoStroke();
  } else if (key === 'y') {
    event.preventDefault();
    redoStroke();
  }
}
function saveFlag() {
  if (!flagDraft.value || !flagName.value.trim()) return;
  addAnnotation({ type: 'flag', x: flagDraft.value.x, y: flagDraft.value.y, name: flagName.value.trim(), color: drawingColor.value });
  flagDialogOpen.value = false;
}
function saveCallout() {
  const anchor = calloutAnchor.value;
  const label = calloutLabelTile.value;
  const text = calloutText.value.trim();
  if (!anchor || !label || !text) return;
  addAnnotation({
    type: 'callout', ...anchor, labelX: label.x, labelY: label.y,
    text, fontSize: calloutFontSize.value, color: drawingColor.value,
  });
  resetCallout();
}

function resetCallout() {
  const needsRedraw = Boolean(calloutAnchor.value);
  calloutAnchor.value = null;
  calloutLabelTile.value = null;
  calloutDialogOpen.value = false;
  if (needsRedraw) drawMap();
}

function leaveMap(event) {
  hoveredSearchCallout.value = null;
  hoveredLandmarkCallout.value = null;
  hoveredHazardBubble.value = null;
  if (event.pointerType !== 'touch') cursorPosition.value = '';
  hoverTile.value = null;
  cursorTile.value = null;
  edgePreview.value = null;
  if (overlays.controls) drawMap();
  if (planningMode.value && ['structure', 'edge', 'explosive', 'stamp'].includes(drawingTool.value)) drawMap();
  if (planningMode.value && drawingTool.value === 'callout' && calloutAnchor.value) drawMap();
}
function wheelZoom(event) {
  if (!mapData.value || mapLoading.value) return;
  const box = stage.value?.getBoundingClientRect();
  const map = selectedMap.value;
  const layout = box && mapLayout(box);
  if (!box || !map || !layout || layout.tile <= 0) return;
  const nextZoom = Math.max(1, Math.min(maxZoom, zoom.value * (event.deltaY < 0 ? 1.12 : 0.9)));
  if (nextZoom === zoom.value) return;

  const cursorX = event.clientX - box.left;
  const cursorY = event.clientY - box.top;
  const anchorX = (cursorX - layout.left) / layout.tile;
  const anchorY = (cursorY - layout.top) / layout.tile;
  const fitTile = mapFitTile(box, map);
  const nextTile = fitTile * nextZoom;
  zoom.value = nextZoom;
  if (nextZoom === 1) {
    pan.x = 0;
    pan.y = 0;
  } else {
    pan.x = cursorX - anchorX * nextTile - (box.width - map.width * nextTile) / 2;
    pan.y = cursorY - anchorY * nextTile - (box.height - map.height * nextTile) / 2;
  }
  drawMap();
}
function fitMap() { zoom.value = 1; pan.x = 0; pan.y = 0; drawMap(); }
function visibleTileRange() {
  const map = selectedMap.value;
  const box = stage.value?.getBoundingClientRect();
  const layout = box && mapLayout(box);
  if (!map || !box || !layout || layout.tile <= 0) return { minX: 0, minY: 0, maxX: map?.width - 1 || 0, maxY: map?.height - 1 || 0 };
  const clampX = (value) => Math.max(0, Math.min(map.width - 1, value));
  const clampY = (value) => Math.max(0, Math.min(map.height - 1, value));
  const minX = clampX(Math.floor(-layout.left / layout.tile));
  const minY = clampY(Math.floor(-layout.top / layout.tile));
  const maxX = clampX(Math.ceil((box.width - layout.left) / layout.tile) - 1);
  const maxY = clampY(Math.ceil((box.height - layout.top) / layout.tile) - 1);
  return { minX: Math.min(minX, maxX), minY: Math.min(minY, maxY), maxX: Math.max(minX, maxX), maxY: Math.max(minY, maxY) };
}
function wrapExportText(context, value, maxWidth) {
  const lines = [];
  let line = '';
  for (const word of String(value).split(/\s+/)) {
    const candidate = line ? `${line} ${word}` : word;
    if (context.measureText(candidate).width <= maxWidth) { line = candidate; continue; }
    if (line) lines.push(line);
    line = '';
    let chunk = '';
    for (const character of word) {
      if (chunk && context.measureText(`${chunk}${character}`).width > maxWidth) {
        lines.push(chunk);
        chunk = character;
      } else chunk += character;
    }
    line = chunk;
  }
  if (line) lines.push(line);
  return lines.length ? lines : [''];
}
function drawExportTitle(context, exportCanvas, planName, map, floor, range) {
  const scale = exportCanvas.width / Math.max(1, stage.value?.clientWidth || exportCanvas.width);
  context.save();
  context.setTransform(1, 0, 0, 1, 0, 0);
  const padding = 9 * scale;
  const lineHeight = 19 * scale;
  const maxTextWidth = Math.max(1, Math.min(exportCanvas.width - padding * 4, exportCanvas.width * 0.62));
  context.font = `700 ${15 * scale}px Inter, sans-serif`;
  const titleLines = wrapExportText(context, `Plan: ${planName}`, maxTextWidth);
  context.font = `500 ${11 * scale}px Inter, sans-serif`;
  const detailLines = wrapExportText(context, `${map.name} · Floor ${floor}`, maxTextWidth);
  const detailWidth = Math.max(...detailLines.map((line) => context.measureText(line).width));
  context.font = `700 ${15 * scale}px Inter, sans-serif`;
  const titleWidth = Math.max(...titleLines.map((line) => context.measureText(line).width));
  const panelWidth = Math.min(exportCanvas.width - padding * 2, Math.max(titleWidth, detailWidth) + padding * 2);
  const panelHeight = padding * 2 + titleLines.length * lineHeight + detailLines.length * lineHeight;
  context.fillStyle = 'rgba(12, 18, 13, .88)';
  context.strokeStyle = 'rgba(215, 233, 216, .55)';
  context.lineWidth = Math.max(1, scale);
  context.beginPath(); context.roundRect(padding, padding, panelWidth, panelHeight, 6 * scale); context.fill(); context.stroke();
  let y = padding * 2;
  context.textAlign = 'left'; context.textBaseline = 'top';
  context.fillStyle = '#f2f7ef';
  context.font = `700 ${15 * scale}px Inter, sans-serif`;
  for (const line of titleLines) { context.fillText(line, padding * 2, y); y += lineHeight; }
  context.fillStyle = '#c9d6ca';
  context.font = `500 ${11 * scale}px Inter, sans-serif`;
  for (const line of detailLines) { context.fillText(line, padding * 2, y); y += lineHeight; }

  const rangeText = `Tiles ${range.minX},${range.minY} to ${range.maxX},${range.maxY}`;
  context.font = `600 ${11 * scale}px Inter, sans-serif`;
  const rangeWidth = context.measureText(rangeText).width + padding * 2;
  const rangeHeight = lineHeight + padding;
  const rangeX = exportCanvas.width - rangeWidth - padding;
  const rangeY = exportCanvas.height - rangeHeight - padding;
  context.fillStyle = 'rgba(12, 18, 13, .88)';
  context.strokeStyle = 'rgba(215, 233, 216, .55)';
  context.beginPath(); context.roundRect(rangeX, rangeY, rangeWidth, rangeHeight, 5 * scale); context.fill(); context.stroke();
  context.fillStyle = '#f2f7ef';
  context.textAlign = 'left'; context.textBaseline = 'middle';
  context.fillText(rangeText, rangeX + padding, rangeY + rangeHeight / 2);
  context.restore();
}
function drawMobileExportLegends(context, exportCanvas) {
  const colorEntries = colorLegendVisible.value ? planningLegendEntries.value : [];
  const wallEntries = wallLegendVisible.value ? wallDurabilityLegendEntries : [];
  if (!colorEntries.length && !wallEntries.length) return;

  const scale = exportCanvas.width / Math.max(1, stage.value?.clientWidth || exportCanvas.width);
  const padding = 8 * scale;
  const margin = 8 * scale;
  const gap = 5 * scale;
  const panelWidth = exportCanvas.width - margin * 2;
  context.save();
  context.setTransform(1, 0, 0, 1, 0, 0);

  const drawPanel = (y, height) => {
    context.fillStyle = 'rgba(12, 18, 13, .92)';
    context.strokeStyle = 'rgba(215, 233, 216, .55)';
    context.lineWidth = Math.max(1, scale * 0.5);
    context.beginPath(); context.roundRect(margin, y, panelWidth, height, 6 * scale); context.fill(); context.stroke();
  };
  let y = margin;

  if (colorEntries.length) {
    const titleSize = 10 * scale;
    const labelSize = 9 * scale;
    const headingHeight = 13 * scale;
    const rowHeight = 12 * scale;
    const categoryGap = 5 * scale;
    const columns = 2;
    const columnWidth = (panelWidth - padding * 2 - gap) / columns;
    const entriesByColumn = Array.from({ length: columns }, (_, column) => colorEntries.filter((_, index) => index % columns === column));
    const columnHeights = entriesByColumn.map((entries) => entries.reduce((sum, entry) => sum + headingHeight + entry.tools.length * rowHeight + categoryGap, 0));
    const panelHeight = padding * 2 + Math.max(...columnHeights);
    drawPanel(y, panelHeight);

    entriesByColumn.forEach((entries, column) => {
      let rowY = y + padding;
      const x = margin + padding + column * (columnWidth + gap);
      for (const entry of entries) {
        context.fillStyle = entry.color;
        context.fillRect(x, rowY + (headingHeight - 8 * scale) / 2, 8 * scale, 8 * scale);
        context.fillStyle = '#f0f4ef';
        context.font = `800 ${titleSize}px Inter, sans-serif`;
        context.textAlign = 'left'; context.textBaseline = 'middle';
        context.fillText(titleCaseLegendName(entry.category), x + 12 * scale, rowY + headingHeight / 2, columnWidth - 12 * scale);
        rowY += headingHeight;
        for (const item of entry.tools) {
          const sampleX = x + 10 * scale;
          const sampleY = rowY + rowHeight / 2;
          context.fillStyle = '#d8e1d9';
          context.font = `500 ${labelSize}px Inter, sans-serif`;
          if (item.tool === 'freehand') {
            context.strokeStyle = entry.color; context.lineWidth = Math.max(1, scale * 1.5); context.lineCap = 'round'; context.lineJoin = 'round';
            context.beginPath(); context.moveTo(sampleX, sampleY + 2 * scale); context.lineTo(sampleX + 5 * scale, sampleY - 2 * scale); context.lineTo(sampleX + 11 * scale, sampleY + 2 * scale); context.lineTo(sampleX + 17 * scale, sampleY - 2 * scale); context.stroke();
          } else if (item.tool === 'edge') {
            context.strokeStyle = 'rgba(220, 232, 221, .45)'; context.lineWidth = Math.max(1, scale * 0.5); context.strokeRect(sampleX, sampleY - 5 * scale, 18 * scale, 10 * scale);
            context.strokeStyle = entry.color; context.lineWidth = Math.max(1, scale * 2);
            context.beginPath(); context.moveTo(sampleX + scale, sampleY + 4 * scale); context.lineTo(sampleX + 17 * scale, sampleY + 4 * scale); context.stroke();
          } else {
            context.globalAlpha = 0.55; context.fillStyle = entry.color; context.fillRect(sampleX, sampleY - 5 * scale, 18 * scale, 10 * scale); context.globalAlpha = 1;
            context.strokeStyle = entry.color; context.lineWidth = Math.max(1, scale * 0.5); context.strokeRect(sampleX, sampleY - 5 * scale, 18 * scale, 10 * scale);
          }
          context.fillStyle = '#d8e1d9';
          context.fillText(titleCaseLegendName(item.label), sampleX + 24 * scale, sampleY, columnWidth - 24 * scale);
          rowY += rowHeight;
        }
        rowY += categoryGap;
      }
    });
    y += panelHeight + gap;
  }

  if (wallEntries.length) {
    const titleSize = 9 * scale;
    const labelSize = 9 * scale;
    const headingHeight = 13 * scale;
    const rowHeight = 17 * scale;
    const columns = Math.max(2, Math.min(wallEntries.length, Math.floor((panelWidth - padding * 2) / (112 * scale))));
    const columnWidth = (panelWidth - padding * 2) / columns;
    const rows = Math.ceil(wallEntries.length / columns);
    const panelHeight = padding * 2 + headingHeight + rows * rowHeight;
    drawPanel(y, panelHeight);
    context.fillStyle = '#d8e1d9';
    context.font = `700 ${titleSize}px Inter, sans-serif`;
    context.textAlign = 'left'; context.textBaseline = 'middle';
    context.fillText('Wall strength', margin + padding, y + padding + headingHeight / 2);
    wallEntries.forEach((level, index) => {
      const column = index % columns;
      const row = Math.floor(index / columns);
      const x = margin + padding + column * columnWidth;
      const sampleSize = 12 * scale;
      const sampleY = y + padding + headingHeight + row * rowHeight + (rowHeight - sampleSize) / 2;
      const labelX = drawWallLegendSamples(context, x, sampleY, sampleSize, 5 * scale, level);
      context.fillStyle = '#e5e9e5';
      context.font = `500 ${labelSize}px Inter, sans-serif`;
      context.fillText(level.label, labelX, sampleY + sampleSize / 2, columnWidth - (labelX - x));
    });
  }
  context.restore();
}
function drawMobileExportMetadata(context, exportCanvas, planName, map, floor, range) {
  const scale = exportCanvas.width / Math.max(1, stage.value?.clientWidth || exportCanvas.width);
  context.save();
  context.setTransform(1, 0, 0, 1, 0, 0);
  const padding = 9 * scale;
  const margin = 8 * scale;
  const panelWidth = exportCanvas.width - margin * 2;
  const textWidth = panelWidth - padding * 2;
  const titleFontSize = 15 * scale;
  const detailFontSize = 11 * scale;
  const lineHeight = 14 * scale;
  const sectionGap = 3 * scale;
  context.font = `700 ${titleFontSize}px Inter, sans-serif`;
  const titleLines = wrapExportText(context, planName, textWidth);
  context.font = `500 ${detailFontSize}px Inter, sans-serif`;
  const detailLines = wrapExportText(context, `${map.name} · Floor ${floor}`, textWidth);
  const rangeLines = wrapExportText(context, `Tiles ${range.minX},${range.minY} to ${range.maxX},${range.maxY}`, textWidth);
  const panelHeight = padding * 2 + (titleLines.length + detailLines.length + rangeLines.length) * lineHeight + sectionGap * 2;
  const x = margin;
  const y = exportCanvas.height - margin - panelHeight;
  context.fillStyle = 'rgba(12, 18, 13, .92)';
  context.strokeStyle = 'rgba(215, 233, 216, .55)';
  context.lineWidth = Math.max(1, scale * 0.5);
  context.beginPath(); context.roundRect(x, y, panelWidth, panelHeight, 6 * scale); context.fill(); context.stroke();
  let textY = y + padding;
  context.textAlign = 'left'; context.textBaseline = 'top';
  context.fillStyle = '#f2f7ef'; context.font = `700 ${titleFontSize}px Inter, sans-serif`;
  for (const line of titleLines) { context.fillText(line, x + padding, textY); textY += lineHeight; }
  textY += sectionGap;
  context.fillStyle = '#c9d6ca'; context.font = `500 ${detailFontSize}px Inter, sans-serif`;
  for (const line of detailLines) { context.fillText(line, x + padding, textY); textY += lineHeight; }
  textY += sectionGap;
  context.fillStyle = '#f2f7ef'; context.font = `600 ${detailFontSize}px Inter, sans-serif`;
  for (const line of rangeLines) { context.fillText(line, x + padding, textY); textY += lineHeight; }
  context.restore();
}
async function renderMapImage() {
  if (hasVisibleIconStamps.value && !stampIconPaths.value) {
    try {
      await loadStampIcons();
    } catch {
      throw new Error('Could not load the stamp icons for export.');
    }
  }
  if (!canvas.value || !selectedMap.value) throw new Error('Open a map to export it.');
  const map = selectedMap.value;
  const planName = hasCurrentMapPlan.value ? activePlanName.value : map.name;
  const floor = selectedLayer.value;
  const range = visibleTileRange();
  const box = stage.value?.getBoundingClientRect();
  const layout = box && mapLayout(box);
  if (!box || !layout || layout.tile <= 0) throw new Error('The current map view could not be exported.');
  const screenScale = canvas.value.width / Math.max(1, box.width);
  // Re-render the canvas so tile-sized labels stay crisp at the export resolution.
  const minimumExportTilePx = 32;
  const exportScale = Math.max(screenScale, minimumExportTilePx / layout.tile);
  const exportCanvas = document.createElement('canvas');
  renderMap(exportCanvas, exportScale, { minimumPlanningLabelPixels: 10 });
  const context = exportCanvas.getContext('2d');
  if (!context) throw new Error('The current map view could not be exported.');
  if (mapSidebarNeedsBackdrop.value) {
    drawMobileExportLegends(context, exportCanvas);
    drawMobileExportMetadata(context, exportCanvas, planName, map, floor, range);
  } else {
    drawWallDurabilityLegend(context, box.height);
    // Keep the coordinate badge clear of the plan legend.
    drawPlanningLegend(context, box.width, box.height, 38);
    drawExportTitle(context, exportCanvas, planName, map, floor, range);
  }
  return {
    canvas: exportCanvas,
    filename: `gruntz-${map.id.toLowerCase()}-${safeFilename(planName)}-floor-${floor}-range-x${range.minX}-y${range.minY}-to-x${range.maxX}-y${range.maxY}.png`,
  };
}
async function openMapFromParams(params, map, fallbackFloor) {
  const sameMap = !params.has('map') || params.get('map') === map.id;
  const floor = sameMap ? Number(params.get('floor')) : 0;
  const hasFloor = validMapFloor(map, floor);
  if (!await selectMap(map, hasFloor ? floor : fallbackFloor)) return;
  if (sameMap) {
    loadItemSearch(params.getAll('item').join(','), hasFloor);
    restoreMapViewFromParams(params);
  }
  drawMap();
  syncMapViewUrl();
}

async function loadData() {
  mapIndexLoading.value = true;
  loadError.value = '';
  try {
    const response = await fetch('/api/map-index.json');
    if (!response.ok) throw new Error('Could not load the map list.');
    maps.value = await response.json();
    const defaultMap = maps.value.find(({ id }) => id === 'LV759') || maps.value[0];
    if (!defaultMap) throw new Error('No maps are available.');
    startMapId.value = defaultMap.id;
    startFloor.value = defaultFloor(defaultMap);
    const params = new URLSearchParams(window.location.search);
    if (await loadSharedPlanFromUrl(params)) return;
    if (selectedMap.value && loadError.value) return;
    const requested = maps.value.find(({ id }) => id === params.get('map'));
    const itemLink = validItemDefinition(params.getAll('item').join(','));
    if (requested || itemLink) await openMapFromParams(params, requested || defaultMap);
  } catch (error) {
    loadError.value = error.message;
  } finally {
    mapIndexLoading.value = false;
    if (replayBackgroundMode) {
      if (pendingReplayMapView) await applyReplayMapView(pendingReplayMapView);
      window.parent.postMessage({ type: 'gruntz-replay-map-ready', mapId: selectedMap.value?.id || null,
        loaded: !!mapData.value && !!terrain.value && !loadError.value, error: loadError.value || '' }, window.location.origin);
    }
  }
}

async function applyReplayMapView(view) {
  if (!replayBackgroundMode || !view || !Number.isFinite(view.floor) || !Number.isFinite(view.zoom)) return;
  pendingReplayMapView = view;
  if (view.mapId && selectedMap.value?.id !== view.mapId) {
    const map = maps.value.find((candidate) => candidate.id === view.mapId);
    if (!map || !(await selectMap(map, view.floor))) return;
  }
  if (!selectedMap.value || (view.mapId && selectedMap.value.id !== view.mapId)) return;
  pendingReplayMapView = null;
  selectedLayer.value = Math.max(1, Math.min(selectedMap.value.layers, Math.trunc(view.floor)));
  zoom.value = Math.max(1, Math.min(maxZoom, view.zoom));
  if (Number.isFinite(view.pan?.x) && Number.isFinite(view.pan?.y)) {
    pan.x = view.pan.x;
    pan.y = view.pan.y;
  }
  await nextTick();
  drawMap();
  window.parent.postMessage({ type: 'gruntz-replay-map-view-applied', mapId: selectedMap.value.id, floor: selectedLayer.value }, window.location.origin);
}

function receiveReplayMapView(event) {
  if (!replayBackgroundMode || event.source !== window.parent || event.origin !== window.location.origin
    || event.data?.type !== 'gruntz-replay-map-view') return;
  applyReplayMapView(event.data);
}

watch([selectedLayer, visibleLandmarks, zoom, visibleSearchResults], drawMap);
watch(localPlayerLocation, drawMap);
watch([hoveredLandmarkCallout, pinnedLandmarkCallout], drawMap);
watch([selectedMap, selectedLayer, visibleLandmarks], () => {
  hoveredLandmarkCallout.value = null;
  pinnedLandmarkCallout.value = null;
});
watch([() => pan.x, () => pan.y, zoom], scheduleMapViewUrl, { flush: 'post' });
watch(selectedLayer, syncMapViewUrl, { flush: 'post' });
watch(stampQuery, () => { stampIconLimit.value = stampIconPageSize; });
watch(hasVisibleIconStamps, (visible) => {
  if (visible) loadStampIcons().catch(() => {});
});
watch([hoveredHazardBubble, pinnedHazardBubble], drawMap);
watch([selectedMap, selectedLayer, () => overlays.hazards, () => overlays.hazardsMerged], () => {
  hoveredHazardBubble.value = null;
  pinnedHazardBubble.value = null;
});
watch([selectedMap, selectedLayer, visibleSearchResults, planningMode], clearSearchCallout);
watch([zoom, () => pan.x, () => pan.y], () => {
  hoveredSearchCallout.value = null;
  hoveredHazardBubble.value = null;
  hoveredLandmarkCallout.value = null;
  pinnedLandmarkCallout.value = null;
});
watch(drawingTool, (tool) => {
  if (tool !== 'pan' && tool !== 'erase') rememberedPlanningTool.value = tool;
  if (tool !== 'pan' && tool !== 'callout') resetCallout();
});
watch([activeDrawingKey, selectedPlanDrawingLayer, planningMode], resetCallout);
watch(query, (value) => {
  if (mapLoading.value || String(value || '').trim()) return;
  clearSearch();
});
watch(recentSearches, (searches) => {
  try { window.localStorage.setItem(searchHistoryStorageKey, JSON.stringify(searches)); }
  catch { /* Search history is still available in this session. */ }
}, { deep: true });
watch(showPlanOverlay, drawMap);
watch(planningMode, async (enabled) => {
  if (enabled) {
    drawingTool.value = 'pan';
    showPlanOverlay.value = true;
  }
  const anchor = captureMapCameraAnchor();
  await nextTick();
  restoreMapCameraAnchor(anchor);
  drawMap();
});
watch([selectedMap, selectedLayer], () => {
  dismissTileContents?.();
  updateTileReadout(null);
  hoverTile.value = null;
});
watch(planningOverlays, (preferences) => {
  drawMap();
  try { window.localStorage.setItem(planningOverlayStorageKey, JSON.stringify(preferences)); }
  catch { /* Keep planning overlays usable when browser storage is unavailable. */ }
}, { deep: true });
watch(overlays, (preferences) => {
  drawMap();
  try { window.localStorage.setItem(overlayStorageKey, JSON.stringify(preferences)); }
  catch { /* Keep overlay controls usable when browser storage is unavailable. */ }
}, { deep: true });
onMounted(() => {
  if (replayBackgroundMode) {
    document.body.classList.add('replay-map-background');
    window.addEventListener('message', receiveReplayMapView);
  }
  document.fonts?.load('16px "Material Icons"').then(drawMap, () => {});
  reducedMotion.addEventListener('change', drawMap);
  window.addEventListener('keydown', handlePlanningHistoryKeydown);
  window.addEventListener('resize', updateMapSidebarViewportWidth);
  resizeObserver = new ResizeObserver(([entry]) => {
    const anchor = captureMapCamera(stageSize.value);
    stageSize.value = { width: entry.contentRect.width, height: entry.contentRect.height };
    if (anchor && selectedMap.value && !mapLoading.value) {
      const tile = mapFitTile(stageSize.value, selectedMap.value) * zoom.value;
      if (tile > 0) restoreMapCameraAnchor({ ...anchor, tileSize: tile });
    }
    drawMap();
    scheduleMapViewUrl();
  });
  if (stage.value) resizeObserver.observe(stage.value);
  if (localLocationEnabled.value) {
    pollLocalPlayerLocation();
    localPlayerPoll = window.setInterval(pollLocalPlayerLocation, 1000);
  }
  loadData();
});
onBeforeUnmount(() => {
  dismissTileContents?.();
  clearTimeout(searchCalloutTimer);
  clearTimeout(viewUrlTimer);
  mapRequest?.abort();
  if (replayBackgroundMode) {
    document.body.classList.remove('replay-map-background');
    window.removeEventListener('message', receiveReplayMapView);
  }
  reducedMotion.removeEventListener('change', drawMap);
  cancelAnimationFrame(markerFrame);
  resizeObserver?.disconnect();
  window.removeEventListener('keydown', handlePlanningHistoryKeydown);
  window.removeEventListener('resize', updateMapSidebarViewportWidth);
  if (localPlayerPoll) window.clearInterval(localPlayerPoll);
});
</script>

<style scoped>
:global(body.replay-map-background) { margin:0; overflow:hidden; }
:global(body.replay-map-background .map-only-mode),:global(body.replay-map-background .map-only-page) { width:100vw; height:100dvh; min-height:100dvh; }
:global(body.replay-map-background .map-only-page > :not(.map-stage)) { display:none !important; }
:global(body.replay-map-background .map-only-stage > :not(canvas)) { display:none !important; }
:global(body.replay-map-background .map-only-stage) { pointer-events:none; }
.app-layout { background: var(--color-app-background); color: var(--color-text-primary); }
.map-only-mode { width:100vw; height:100dvh; min-height:100dvh; overflow:hidden; background:var(--color-map-background); }
.map-only-page { width:100vw; height:100dvh; min-height:100dvh; padding:0; overflow:hidden; background:var(--color-map-background); }
.map-only-stage { position:fixed; z-index:1; inset:0; width:100vw; height:100dvh; min-height:0; touch-action:none; background:var(--color-map-background); }
.local-player-location { position:relative; z-index:8; display:flex; align-items:center; gap:9px; max-width:calc(100vw - 20px); padding:8px 11px; border:1px solid rgba(126, 231, 153, .42); border-radius:8px; background:rgba(13, 21, 15, .96); color:#e4f6e8; box-shadow:0 3px 14px #0008; font-size:12px; line-height:1.2; white-space:nowrap; pointer-events:auto; }
.local-player-indicator { width:9px; height:9px; flex:0 0 9px; border-radius:50%; background:#89928b; }
.local-player-indicator.connected { background:#58f17a; box-shadow:0 0 9px #58f17a; }
.local-player-indicator.following { animation:local-player-pulse 1.2s ease-in-out infinite alternate; }
@keyframes local-player-pulse { to { box-shadow:0 0 12px 3px #58f17a; } }
.local-player-location button { border:1px solid #64d781; border-radius:5px; padding:4px 7px; background:#1c3925; color:#b8ffc6; font:inherit; cursor:pointer; }
.map-only-stage canvas { touch-action:none; }
.map-start { display:grid; place-items:center; height:100%; min-height:100dvh; padding:var(--space-4); overflow-y:auto; }
.map-start-panel {
  display:grid; gap:var(--space-2); width:min(100%,360px); padding:clamp(var(--space-4),4vw,24px);
  border:1px solid var(--color-border-control); border-radius:var(--radius-panel); background:var(--color-surface-panel);
}
.map-start-panel h1 { margin:var(--space-2) 0; font-size:1.4rem; line-height:1.3; }
.map-start-panel label { font-weight:600; }
.map-start-panel select {
  width:100%; min-width:0; margin-bottom:var(--space-2); padding:8px; font:inherit; color:inherit;
  color-scheme:dark; background:var(--color-surface-control); border:1px solid var(--color-border-control); border-radius:var(--radius-control);
}
.map-start-panel select:focus-visible { outline:2px solid var(--color-positive-outline); outline-offset:2px; }
.map-load-overlay { position:fixed; z-index:7; inset:0; display:grid; place-items:center; pointer-events:none; padding:var(--space-4); }
.map-load-status { display:flex; flex-wrap:wrap; align-items:center; justify-content:center; gap:var(--space-2); padding:var(--space-2); }
.map-load-overlay .map-load-status {
  background:var(--color-surface-floating); border:1px solid var(--color-border-control); border-radius:var(--radius-panel);
}
.map-load-overlay .q-btn { pointer-events:auto; }
@media (prefers-reduced-motion: reduce) {
  .map-load-status :deep(.q-spinner) { display:none; }
}
.map-page-top-stack { position:fixed; z-index:8; top:calc(env(safe-area-inset-top) + 12px); left:50%; display:flex; flex-direction:column; align-items:center; gap:var(--space-2); transform:translateX(-50%); pointer-events:none; }
.map-page-top-stack.with-legend { width:calc(100vw - 16px); align-items:stretch; }
.map-page-top-stack.with-legend .map-page-top-controls { width:100%; justify-content:center; }
.map-page-color-legend,.map-page-wall-legend { min-width:0; overflow:auto; padding:8px; border:1px solid var(--color-border-control); border-radius:var(--radius-panel); color:#d8e1d9; background:#111812ed; box-shadow:0 3px 16px var(--shadow-overlay); backdrop-filter:blur(10px); pointer-events:auto; }
.map-page-legend-mobile { max-height:min(27dvh,190px); }
.map-page-color-legend.map-page-legend-mobile { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:var(--space-control) 10px; }
.map-page-wall-legend.map-page-legend-mobile { display:grid; grid-template-columns:repeat(auto-fit,minmax(100px,1fr)); gap:0 8px; align-content:start; }
.map-page-wall-legend.map-page-legend-mobile .map-page-wall-legend-title { grid-column:1 / -1; }
.map-page-color-legend.map-page-legend-wide { width:min(230px,calc(100vw - 150px)); max-height:min(38dvh,280px); }
.map-page-wall-legend.map-page-legend-wide { width:156px; max-height:min(38dvh,280px); }
.map-page-legend-category { min-width:0; overflow:hidden; }
.map-page-legend-category-title,.map-page-legend-item { display:flex; min-width:0; align-items:center; gap:var(--space-control); overflow:hidden; white-space:nowrap; }
.map-page-legend-category-title { margin-bottom:2px; color:#f0f4ef; font-size:10px; font-weight:800; }
.map-page-legend-category-title i { width:8px; height:8px; flex:0 0 8px; border-radius:var(--radius-xs); }
.map-page-legend-category-title span { min-width:0; overflow:hidden; text-overflow:ellipsis; }
.map-page-legend-item { height:16px; color:#d8e1d9; font-size:9px; }
.map-page-legend-item > span:last-child { min-width:0; overflow:hidden; text-overflow:ellipsis; }
.map-page-legend-sample { position:relative; display:block; width:18px; height:10px; flex:0 0 18px; overflow:hidden; }
.map-page-legend-sample.sample-freehand::before { position:absolute; inset:4px 0 auto; height:2px; border-radius:var(--radius-xs); background:var(--legend-color); content:''; transform:rotate(-12deg); }
.map-page-legend-sample.sample-edge { border:1px solid #819086; border-radius:var(--radius-xs); }
.map-page-legend-sample.sample-edge::before { position:absolute; right:0; bottom:0; left:0; height:2px; background:var(--legend-color); content:''; }
.map-page-legend-sample.sample-fill { border:1px solid var(--legend-color); background:color-mix(in srgb, var(--legend-color) 55%, transparent); }
.map-page-wall-legend-title { margin-bottom:5px; color:#d8e1d9; font-size:9px; font-weight:800; letter-spacing:.55px; }
.map-page-wall-legend-item { display:flex; min-width:0; align-items:center; gap:var(--space-inline); height:18px; overflow:hidden; color:#e5e9e5; font-size:9px; white-space:nowrap; }
.map-page-wall-legend-item span { min-width:0; overflow:hidden; text-overflow:ellipsis; }
.map-page-wall-swatch { width:14px; height:14px; flex:0 0 14px; }
.map-page-top-controls { display:flex; align-items:center; gap:9px; pointer-events:auto; }
.map-page-floor-selector { display:flex; align-items:center; gap:var(--space-1); padding:5px var(--space-2); border:1px solid var(--color-border-control); border-radius:var(--radius-panel); background:var(--color-surface-floating); box-shadow:0 3px 16px var(--shadow-overlay); backdrop-filter:blur(10px); }
.map-page-floor-label { padding:0 4px; color:#8e9d91; font-size:8px; font-weight:800; letter-spacing:.7px; }
.map-page-history-button { width:var(--height-control-compact); min-width:var(--height-control-compact); height:var(--height-control-compact); border:1px solid var(--color-border-control); border-radius:var(--radius-circle); color:#bdcbbf; background:var(--color-surface-floating); box-shadow:0 3px 12px #0008; }
.map-page-history-button:disabled { color:#59665c !important; }
.map-page-floor-button { min-width:var(--size-floor-button-touch); height:var(--size-floor-button-touch); border:1px solid transparent; border-radius:var(--radius-control); color:#aab7ac; background:transparent; font-size:12px; font-weight:700; cursor:pointer; }
.map-page-floor-button:hover { color:#e3ece4; background:#202921; }
.map-page-floor-button.selected { border-color:#4a6a4e; color:#c8f2bd; background:#2a3a2b; }
.map-page-sidebar-backdrop { position:fixed; z-index:10; inset:0; background:#0508068c; backdrop-filter:blur(5px); -webkit-backdrop-filter:blur(5px); touch-action:none; }
.map-page-left-sidebar { position:fixed; z-index:20; top:0; bottom:0; left:0; display:flex; width:var(--sidebar-width); flex-direction:column; overflow-x:hidden; overflow-y:auto; padding:calc(env(safe-area-inset-top) + 18px) 15px calc(env(safe-area-inset-bottom) + 18px); border-right:1px solid var(--color-border-control); color:var(--color-text-primary); background:#141b16f5; box-shadow:0 0 28px var(--shadow-overlay); transform:translateX(-102%); transition:transform var(--motion-standard) ease, visibility 0s linear var(--motion-standard); visibility:hidden; pointer-events:none; }
.map-page-left-sidebar.open { transform:translateX(0); transition:transform var(--motion-standard) ease; visibility:visible; pointer-events:auto; overscroll-behavior:contain; touch-action:pan-y; -webkit-overflow-scrolling:touch; }
.map-page-home-link { display:flex; min-height:var(--height-control-action); flex:0 0 auto; align-items:center; margin-bottom:var(--space-2); padding:0 var(--space-1); border-radius:var(--radius-control); text-decoration:none; }
.map-page-home-link:hover { background:var(--color-surface-control); }
.map-page-home-link:focus-visible { outline:2px solid var(--color-positive-outline); outline-offset:-2px; }
.map-page-left-sidebar-title { display:flex; flex:0 0 auto; align-items:center; justify-content:space-between; gap:var(--space-1); padding:3px 4px 14px; border-bottom:1px solid var(--color-border-section); color:#e4eee5; font-size:16px; font-weight:700; letter-spacing:-.2px; text-overflow:ellipsis; white-space:nowrap; }
.map-page-left-sidebar-title > span { min-width:0; overflow:hidden; text-overflow:ellipsis; }
.map-advanced-search-link { display:inline-block; margin-top:var(--space-2); font-size:.75rem; color:var(--color-positive); }
.map-search-error { margin:var(--space-2) 0 0; color:#ffc3ac; font-size:.75rem; }
.map-page-result-count { margin:var(--space-2) 0 0; color:var(--color-text-soft); font-size:11px; }
.map-page-planning-toggle { min-height:var(--height-control-action); flex:0 0 auto; justify-content:flex-start; margin:11px 0 3px; padding:0 var(--space-field); border:1px solid var(--color-border-control); border-radius:var(--radius-control); color:var(--color-text-secondary); background:var(--color-surface-control); font-size:11px; }
.map-page-planning-toggle.planning-active { border-color:#89ce78; color:#c4f2b7; background:#263a29; }
.map-page-planning-tools { flex-direction:column; align-items:stretch; gap:var(--space-control); margin:11px 0; }
.map-page-planning-tools .planning-tool { width:100%; min-width:0; flex:0 0 auto; justify-content:flex-start; }
.map-page-planning-tools .planning-tool :deep(.q-btn__content) { justify-content:flex-start; }
.map-page-planning-tools .structure-picker,.map-page-planning-tools .explosive-picker { width:100%; min-width:100%; max-width:100%; }
.planning-paste-group { display:flex; width:100%; flex:0 0 auto; flex-direction:column; gap:4px; }
.map-page-planning-tools .planning-paste-group .paste-main-button { width:100%; min-width:0; justify-content:flex-start; }
.planning-paste-options { display:flex; width:calc(100% - 10px); box-sizing:border-box; gap:var(--space-inline); margin-left:10px; padding-left:8px; border-left:2px solid var(--color-positive-outline); }
.map-page-planning-tools .planning-paste-options .paste-option-button { width:calc(50% - 2px); min-width:0; height:var(--height-control-compact); min-height:var(--height-control-compact); flex:0 0 calc(50% - 2px); padding:0 4px; border-radius:var(--radius-control); font-size:9px; }
.map-page-planning-tools .planning-paste-options .paste-option-button :deep(.q-icon) { font-size:12px; }
.map-page-left-sidebar .map-page-planning-layer-row { flex-direction:column; flex-wrap:wrap; align-items:stretch; overflow:visible; gap:var(--space-field); padding:var(--space-4) var(--space-2); }
.map-page-planning-layer-row .plan-layer-list { flex-wrap:wrap; }
.map-page-left-sidebar .map-page-planning-layer-row .plan-layer-others,.map-page-left-sidebar .map-page-planning-color-row .legend-toggle { width:calc(100% - 8px); min-width:0; height:var(--height-control-compact); min-height:var(--height-control-compact); flex:0 0 var(--height-control-compact); align-self:center; justify-content:center; margin:0 var(--space-1); padding:0 var(--space-field); }
.map-page-left-sidebar .map-page-planning-layer-row .plan-layer-others :deep(.q-btn__content),.map-page-left-sidebar .map-page-planning-color-row .legend-toggle :deep(.q-btn__content) { width:100%; justify-content:center; }
.map-page-left-sidebar .map-page-planning-color-row { flex-direction:column; align-items:stretch; gap:var(--space-field); padding:var(--space-4) var(--space-2); border:1px solid var(--color-border-subtle); border-radius:var(--radius-card); background:var(--color-surface-card); }
.map-page-planning-color-row .planning-colors { width:100%; flex:0 0 auto; flex-wrap:wrap; }
.map-page-planning-export { width:100%; min-width:0; justify-content:flex-start; margin-bottom:var(--space-3); }
.map-page-left-sidebar .map-page-planning-toggle,.map-page-left-sidebar .map-page-planning-export { box-sizing:border-box; height:var(--height-control-action); min-height:var(--height-control-action); }
.map-page-sidebar { position:fixed; z-index:20; top:0; right:0; bottom:0; display:flex; width:var(--sidebar-width); flex-direction:column; overflow-x:hidden; overflow-y:auto; padding:calc(env(safe-area-inset-top) + 18px) 15px calc(env(safe-area-inset-bottom) + 18px); border-left:1px solid var(--color-border-control); color:var(--color-text-primary); background:#141b16f5; box-shadow:0 0 28px var(--shadow-overlay); transform:translateX(102%); transition:transform var(--motion-standard) ease, visibility 0s linear var(--motion-standard); visibility:hidden; pointer-events:none; }
.map-page-sidebar.open { transform:translateX(0); transition:transform var(--motion-standard) ease; visibility:visible; pointer-events:auto; overscroll-behavior:contain; touch-action:pan-y; -webkit-overflow-scrolling:touch; }
.map-page-sidebar-title { flex:0 0 auto; padding:3px 4px 14px; border-bottom:1px solid var(--color-border-section); color:#a7b5a9; font-size:10px; font-weight:800; letter-spacing:1px; }
.map-page-sidebar-section { display:flex; flex:0 0 auto; flex-direction:column; padding:14px 2px; border-bottom:1px solid var(--color-border-section); }
.map-page-sidebar-heading { margin:0 3px 9px; color:var(--color-text-muted); font-size:9px; font-weight:800; letter-spacing:.8px; }
.map-page-sidebar-search { color:var(--color-text-primary); }
.map-page-sidebar-search :deep(.q-field__control) { min-height:42px; border-radius:var(--radius-control); background:var(--color-surface-dialog); }
.map-page-sidebar-search :deep(.q-field__native),.map-page-sidebar-search :deep(.q-field__input) { color:#f3f7f3; }
.map-page-sidebar-search :deep(.q-field__native::placeholder) { color:#849187; opacity:1; }
.map-page-sidebar-search :deep(.q-field__append .q-btn) { color:#c4d2c6; }
.map-page-choice { display:grid; grid-template-columns:1fr auto; gap:var(--space-1) 8px; width:100%; margin:2px 0; padding:9px 9px; border:1px solid transparent; border-radius:var(--radius-control); color:#c6d1c8; background:transparent; cursor:pointer; text-align:left; }
.map-page-choice:hover { background:#1b251d; }
.map-page-choice.active { border-color:#34503a; background:#1d2a20; }
.map-page-choice-code { color:#95d58a; font-size:9px; font-weight:800; letter-spacing:.7px; }
.map-page-choice-name { grid-column:1; font-size:11px; font-weight:600; }
.map-page-choice-size { grid-column:2; grid-row:1 / span 2; align-self:center; color:#7c897f; font:9px 'IBM Plex Mono',monospace; }
.map-page-sidebar .overlay-toggle { min-height:33px; color:var(--color-text-soft); font-size:11px; }
.map-page-sidebar .overlay-toggle :deep(.q-toggle__label) { font-size:11px; }
.map-page-sidebar-toggle { position:fixed; z-index:21; top:50%; right:-24px; display:grid; width:var(--size-sidebar-toggle); height:var(--size-sidebar-toggle); place-items:center; padding:0; border:1px solid #8cc77f; border-radius:var(--radius-circle); color:#e8f5e7; background:#1c2a20ed; box-shadow:0 2px 14px var(--shadow-overlay); transform:translateY(-50%); cursor:pointer; transition:right var(--motion-standard) ease, background var(--motion-quick) ease; }
.map-page-sidebar-toggle:hover { background:#2a3b2d; }
.map-page-sidebar-toggle.open { right:calc(var(--sidebar-width) - 24px); }
.map-page-sidebar-toggle .q-icon { font-size:27px; }
.map-page-sidebar-toggle:not(.open) .q-icon { transform:translateX(-9px); }
.map-page-bottom-left,.map-page-bottom-right { position:fixed; z-index:8; bottom:calc(env(safe-area-inset-bottom) + 18px); display:flex; align-items:flex-end; gap:9px; transition:left .22s ease, right .22s ease; }
.map-page-bottom-left { left:16px; }
.map-page-bottom-left.shifted { left:calc(var(--sidebar-width) + 16px); }
.map-page-bottom-right { right:16px; }
.map-page-bottom-right.shifted { right:calc(var(--sidebar-width) + 16px); }
.map-page-bottom-right-tools { display:flex; flex-direction:column; align-items:center; gap:var(--space-2); }
.map-page-thumb-tool { position:relative; display:grid; width:var(--size-control-thumb); height:var(--size-control-thumb); border:1px solid #789477; border-radius:var(--radius-circle); background:#1b281fef; box-shadow:0 3px 15px #000a; }
.map-page-thumb-pan { flex:0 0 var(--size-control-thumb); }
.map-page-thumb-erase { flex:0 0 var(--size-control-thumb); }
.map-page-thumb-erase:not(.bg-positive) :deep(.q-icon) { color:var(--color-white); }
.map-page-thumb-current-tool { flex:0 0 var(--size-control-thumb); }
.map-page-thumb-tool :deep(.q-icon) { font-size:24px; }
.map-page-thumb-pan.active { border-color:var(--color-positive-outline); color:var(--color-white); background:var(--color-positive-selected); box-shadow:0 0 0 2px var(--color-positive-glow); }
.map-page-thumb-erase.active { border-color:var(--color-positive-outline); color:var(--color-white); background:var(--color-positive-selected); box-shadow:0 0 0 2px var(--color-positive-glow); }
.map-page-thumb-current-tool.active { border-color:var(--color-positive-outline); color:var(--color-white); background:var(--color-positive-selected); box-shadow:0 0 0 2px var(--color-positive-glow); }
.map-page-thumb-current-tool:not(.bg-positive) :deep(.q-icon) { color:var(--drawing-color, var(--color-text-primary)); }
.map-page-plan-layer-indicator { display:flex; align-items:center; align-self:center; gap:3px; margin-top:0; padding:4px; border:1px solid var(--color-border-control); border-radius:var(--radius-card); background:var(--color-surface-floating); box-shadow:0 3px 12px #0008; pointer-events:none; }
.map-page-plan-layer-status { display:grid; width:22px; height:24px; place-items:center; border:1px solid transparent; border-radius:4px; color:#d7e0d8; font:800 10px 'IBM Plex Mono',monospace; }
.map-page-plan-layer-status.faded { position:relative; color:#aeb8b0; background:#252d27; }
.map-page-plan-layer-status.faded::after { position:absolute; top:50%; right:3px; left:3px; height:1px; background:#9aa59c; box-shadow:0 0 1px var(--color-map-background); content:''; opacity:.9; transform:rotate(-45deg); }
.map-page-plan-layer-status.selected { border-color:var(--color-positive-outline); color:var(--color-white); background:var(--color-positive-selected); box-shadow:0 0 0 1px var(--color-positive-glow); }
.map-page-left-sidebar-toggle { position:fixed; z-index:21; top:50%; left:-24px; display:grid; width:var(--size-sidebar-toggle); height:var(--size-sidebar-toggle); place-items:center; padding:0; border:1px solid #8cc77f; border-radius:var(--radius-circle); color:#e8f5e7; background:#1c2a20ed; box-shadow:0 2px 14px var(--shadow-overlay); transform:translateY(-50%); cursor:pointer; transition:left var(--motion-standard) ease, background var(--motion-quick) ease; }
.map-page-left-sidebar-toggle:hover { background:#2a3b2d; }
.map-page-left-sidebar-toggle.open { left:calc(var(--sidebar-width) - 24px); }
.map-page-left-sidebar-toggle .q-icon { font-size:27px; }
.map-page-left-sidebar-toggle:not(.open) .q-icon { transform:translateX(9px); }
.plan-title-edit { color:#9ba99d; }
.plan-title-edit:hover { color:#e4f1e5; background:#28362b; }
.planning-tools { display:flex; min-width:0; flex:0 0 auto; flex-wrap:wrap; align-content:flex-start; align-items:center; gap:var(--space-inline); margin:0 0 9px; }
.planning-explosive-tools { display:grid; justify-items:start; gap:var(--space-inline); min-width:0; }
.planning-tool { box-sizing:border-box; width:auto; min-width:72px; height:var(--height-control-compact); min-height:var(--height-control-compact); flex:0 0 auto; padding:0 var(--space-field); border:1px solid var(--color-border-control); border-radius:var(--radius-control); color:var(--color-text-secondary); background:var(--color-surface-control); font-size:10px; white-space:nowrap; }
.planning-tool :deep(.q-btn),.planning-tool :deep(.q-btn__content),.planning-tool :deep(.block) { font-size:inherit; font-weight:inherit; }
.planning-tool :deep(.q-btn__content) { flex-wrap:nowrap; white-space:nowrap; }
.planning-tool :deep(.q-icon) { font-size:14px; }
.planning-tool.tool-selected { border-color:var(--color-positive-outline); color:var(--color-white); background:var(--color-positive-selected); box-shadow:0 0 0 2px var(--color-positive-glow); font-weight:800; }
.planning-tool.erase-tool :deep(.q-icon) { color:var(--color-white) !important; }
.planning-tool.flag-tool :deep(.q-icon),.planning-tool.ink-tool :deep(.q-icon) { color:var(--drawing-color); }
.planning-layer-row { display:flex; min-width:0; flex:0 0 auto; flex-wrap:nowrap; overflow-x:auto; align-items:center; gap:var(--space-inline); margin:0 0 9px; padding:5px var(--space-2); border:1px solid var(--color-border-subtle); border-radius:var(--radius-card); background:var(--color-surface-card); }
.planning-color-row { display:flex; min-width:0; flex:0 0 auto; flex-wrap:wrap; align-items:center; gap:var(--space-2); margin:0 0 12px; padding:3px 4px; }
.plan-layer-heading { flex:0 0 auto; color:#829284; font-size:9px; font-weight:800; letter-spacing:.65px; white-space:nowrap; }
.plan-layer-list { display:flex; flex:0 0 auto; flex-wrap:nowrap; gap:var(--space-1); }
.plan-layer-control { display:flex; overflow:hidden; height:30px; border:1px solid var(--color-border-control); border-radius:var(--radius-control); background:var(--color-surface-control); }
.plan-layer-select,.plan-layer-visibility { display:grid; height:28px; place-items:center; padding:0; border:0; color:#c5d1c7; background:transparent; cursor:pointer; }
.plan-layer-select { width:29px; font-size:11px; font-weight:700; }
.plan-layer-visibility { width:23px; border-left:1px solid #344239; color:#a2b5a4; }
.plan-layer-visibility:disabled { color:#d9e8d9; cursor:default; opacity:1; }
.plan-layer-select:hover,.plan-layer-visibility:hover { background:#304034; color:var(--color-white); }
.plan-layer-select.selected { color:var(--color-white); background:var(--color-positive-selected); box-shadow:inset 0 0 0 1px var(--color-positive-outline); }
.plan-layer-control.layer-hidden { border-color:#303832; background:#191f1b; }
.plan-layer-visibility.layer-hidden { color:#606d62; }
.plan-layer-visibility:not(.layer-hidden) { color:var(--color-white); background:var(--color-positive-selected); }
.plan-layer-others { min-width:112px; margin-left:0; }
.planning-colors { display:flex; min-width:0; flex:0 1 auto; flex-wrap:wrap; align-items:center; gap:var(--space-field); margin:0 var(--space-1); }
.planning-color { display:grid; min-width:30px; height:30px; place-items:center; padding:0 var(--space-2); border:1px solid var(--swatch); border-radius:var(--radius-control); color:#000; background:var(--swatch); font-size:10px; font-weight:800; white-space:nowrap; cursor:pointer; }
.planning-color.selected { outline:2px solid var(--color-white); outline-offset:2px; box-shadow:0 0 0 4px var(--color-positive-glow-soft); }
.planning-color.add-color { min-width:30px; padding:0; border-color:var(--color-border-control); color:var(--color-white); background:var(--color-surface-control); font-size:18px; }
.color-picker-input { position:absolute; width:1px; height:1px; overflow:hidden; opacity:0; pointer-events:none; }
.structure-picker,.explosive-picker { padding-right:0; }
.structure-picker { width:190px; min-width:190px; max-width:190px; }
.structure-picker :deep(.q-btn__content) { justify-content:flex-start; overflow:hidden; white-space:nowrap; line-height:1.15; }
.structure-picker :deep(.block) { overflow:hidden; text-overflow:ellipsis; }
.explosive-picker :deep(.q-btn:first-child .q-btn__content) { padding-right:6px; }
.structure-symbol { display:grid; width:24px; height:24px; place-items:center; border:1px solid var(--structure-color); border-radius:var(--radius-control); color:var(--structure-color); background:#172019; font-size:9px; font-weight:800; }
.structure-symbol.emplacement-symbol { border:0; clip-path:polygon(50% 0,100% 90%,0 90%); color:#111812; background:var(--structure-color); }
.explosive-symbol { display:grid; width:24px; height:24px; place-items:center; border:1px solid var(--explosive-color); border-radius:var(--radius-circle); color:var(--explosive-color); background:#172019; font-size:8px; font-weight:900; }
.structure-symbol:has(> .q-icon),.explosive-symbol:has(> .q-icon) { position:relative; line-height:1; }
.structure-symbol > .q-icon,.explosive-symbol > .q-icon { font-size:15px; }
.structure-symbol:has(> .q-icon) > span,.explosive-symbol > span {
  position:absolute;
  right:0;
  bottom:0;
  padding:1px 2px;
  border-radius:var(--radius-xs);
  background:var(--structure-color, var(--explosive-color));
  color:#111812;
  font-size:7px;
}
.structure-symbol.emplacement-symbol > .q-icon { font-size:10px; }
.structure-symbol.emplacement-symbol > span { right:4px; bottom:3px; background:#111812; color:var(--structure-color); font-size:6px; }
.flag-dialog { min-width:320px; color:var(--color-text-primary); background:var(--color-surface-dialog); }
.clear-confirm-dialog { min-width:320px; color:var(--color-text-primary); background:var(--color-surface-dialog); }
.color-label-dialog { width:min(430px,92vw); color:var(--color-text-primary); background:var(--color-surface-dialog); }
.color-label-fields { display:flex; flex-direction:column; gap:var(--space-field); }
.color-category-field { display:flex; align-items:center; gap:var(--space-3); }
.color-category-field > .q-input { flex:1; }
.custom-color-label { display:flex; align-items:center; gap:var(--space-inline); color:#b9c7bb; font-size:11px; }
.custom-color-label input { width:34px; height:30px; padding:2px; border:1px solid #49594c; border-radius:5px; background:var(--color-surface-control); cursor:pointer; }
:global(.planning-dropdown-menu) { color:var(--color-text-primary); background:var(--color-surface-panel); border:1px solid #354438; border-radius:var(--radius-card); box-shadow:0 8px 24px var(--shadow-overlay); }
:global(.planning-dropdown-menu .q-item) { min-height:var(--height-control-action); color:var(--color-text-secondary); }
:global(.planning-dropdown-menu .q-item--active) { color:#e8ffe2; background:#283b2b; }
:global(.planning-dropdown-menu .q-item__label--caption) { color:#8f9d92 !important; }
:global(.planning-dropdown-menu .q-item--disabled) { opacity:.4 !important; }
:global(.planning-dropdown-menu .q-icon) { color:#a5c99a; }
:global(.planning-dropdown-menu .q-separator) { background:var(--color-border-subtle); }
.plan-name-dialog { min-width:min(380px,90vw); color:var(--color-text-primary); background:var(--color-surface-dialog); }
.stamp-dialog-card { width:min(510px, 92vw); color:var(--color-text-primary); background:var(--color-surface-dialog); }
.callout-dialog-card { width:min(440px, 92vw); color:var(--color-text-primary); background:var(--color-surface-dialog); }
.callout-dialog-fields { display:grid; gap:var(--space-3); }
.callout-placement-hint {
  position:absolute;
  left:50%;
  bottom:var(--space-4);
  z-index:3;
  transform:translateX(-50%);
  padding:var(--space-control) var(--space-field);
  border:1px solid var(--color-border-control);
  border-radius:var(--radius-control);
  color:var(--color-text-primary);
  background:var(--color-surface-floating);
  font-size:12px;
  white-space:nowrap;
  pointer-events:none;
}
.stamp-tool :deep(.q-icon) { margin-inline-end:var(--space-2); }
.stamp-thumb-character { color:var(--drawing-color); font-weight:800; }
.stamp-thumb-character { font-size:24px; }
.map-page-thumb-current-tool.bg-positive .stamp-thumb-character { color:var(--color-on-positive); }
.stamp-thumb-badge {
  position:absolute;
  inset-inline-end:var(--space-1);
  inset-block-end:var(--space-1);
  display:grid;
  place-items:center;
  padding:2px;
  border-radius:var(--radius-circle);
  color:var(--color-text-primary);
  background:var(--color-surface-floating);
}
.map-page-thumb-current-tool .stamp-thumb-badge :deep(.q-icon) { color:inherit; font-size:12px; }
.stamp-dialog-controls { display:grid; gap:var(--space-3); }
.stamp-icon-grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(40px, 1fr)); gap:var(--space-1); }
.stamp-icon-grid .q-btn {
  min-height:var(--height-control-action);
  border:1px solid var(--color-border-control);
  border-radius:var(--radius-control);
  background:var(--color-surface-control);
}
.stamp-icon-grid .q-btn.selected { border-color:#95d887; color:#c8f2bd; background:#2a3a2b; }
.stamp-icon-grid .q-icon { font-size:20px; }
.stamp-options { display:flex; flex-wrap:wrap; align-items:flex-end; gap:var(--space-3); }
.planning-dialog-field-label { display:block; margin-bottom:var(--space-1); font-size:12px; }
.stamp-size-input { width:135px; }
.stamp-typed-mark strong { display:inline-block; margin-inline-start:var(--space-control); color:#c8f2bd; }
.flag-name-input :deep(input),.flag-name-input :deep(.q-field__native) { color:var(--color-white) !important; -webkit-text-fill-color:var(--color-white); caret-color:var(--color-white); }
.flag-name-input :deep(.q-field__label) { color:#bdc9bf !important; }
.plan-library-card { display:flex; width:min(920px,94vw); max-height:88vh; flex-direction:column; overflow:hidden; color:var(--color-text-primary); background:var(--color-surface-panel); }
.plan-library-header { padding-bottom:10px; border-bottom:1px solid var(--color-border-subtle); }
.plan-library-content { display:grid; min-height:0; flex:1; grid-template-columns:230px minmax(0,1fr); gap:18px; overflow:hidden; }
.plan-folder-panel { display:flex; min-height:0; flex-direction:column; gap:var(--space-field); padding-right:14px; border-right:1px solid var(--color-border-subtle); }
.plan-panel-heading { display:flex; justify-content:space-between; color:var(--color-text-muted); font-size:9px; font-weight:800; letter-spacing:1px; }
.plan-panel-heading span,.plan-folder-title span { color:#829086; font:10px 'IBM Plex Mono',monospace; letter-spacing:0; }
.plan-folder-list { max-height:36vh; overflow:auto; }
.plan-folder-list :deep(.q-item) { min-height:44px; border-radius:var(--radius-control); color:var(--color-text-soft); }
.plan-folder-list :deep(.plan-folder-active) { color:#e8ffe2; background:#283b2b; }
.plan-empty { padding:12px; border:1px dashed #39483c; border-radius:var(--radius-card); color:#859188; font-size:11px; line-height:1.5; }
.plan-folder-detail { display:flex; min-width:0; min-height:0; flex-direction:column; gap:var(--space-3); overflow:auto; }
.plan-folder-title { display:flex; align-items:center; gap:var(--space-2); color:#dce7de; }
.plan-folder-title .q-icon { color:#9dd78e; }
.plan-folder-title span { margin-left:auto; }
.plan-save-row,.plan-transfer-row { display:flex; flex-wrap:wrap; align-items:center; gap:var(--space-2); }
.plan-name-input { min-width:180px; flex:1; }
.plan-transfer-row .q-btn { min-height:var(--height-control-dense); border-color:var(--color-border-control); color:#d0dbd2; font-size:10px; }
.plan-entry-list { display:flex; flex-direction:column; overflow:auto; border-top:1px solid var(--color-border-subtle); }
.plan-entry-heading { display:flex; align-items:center; justify-content:space-between; color:var(--color-text-muted); font-size:9px; font-weight:800; letter-spacing:1px; }
.plan-entry-heading span { color:#829086; font:10px 'IBM Plex Mono',monospace; letter-spacing:0; }
.plan-entry { display:flex; min-height:51px; align-items:center; gap:var(--space-1); padding:5px 2px; border-bottom:1px solid #273229; }
.plan-entry-info { display:flex; min-width:0; flex:1; flex-direction:column; gap:3px; }
.plan-entry-info strong { overflow:hidden; color:#dce7de; font-size:11px; font-weight:600; text-overflow:ellipsis; white-space:nowrap; }
.plan-entry-info small { color:#849187; font-size:9px; }
.plan-entry .q-btn { color:#c6d4c9; font-size:10px; }
.plan-entry .plan-load-button { min-width:66px; color:#142014; }
.plan-no-folder { align-self:center; max-width:420px; margin:auto; }
.share-url-card { width:min(650px,92vw); color:var(--color-text-primary); background:var(--color-surface-panel); }
.share-url-content { display:flex; flex-direction:column; gap:var(--space-control); }
.share-url-text { color:var(--color-white) !important; font-family:'IBM Plex Mono',monospace; font-size:10px; }
.share-url-meta { color:#87958a; font:10px 'IBM Plex Mono',monospace; text-align:right; }
.plan-file-input { display:none; }
.floor-selector { display:flex; align-items:center; gap:var(--space-compact); }
.coordinate-readout { color:#8ed783; font:600 9px 'IBM Plex Mono',monospace; letter-spacing:.25px; }
.map-page-coordinate-readout { align-self:center; padding:var(--space-2) var(--space-control); border-radius:var(--radius-xs); background:var(--color-map-background); font-size:11px; white-space:nowrap; }
.map-stage { position:relative; min-height:310px; flex:1; overflow:hidden; touch-action:none; cursor:crosshair; background:var(--color-map-background); }
.map-stage:active { cursor:grabbing; }
.map-stage canvas { position:absolute; inset:0; display:block; }
.map-stage .marker-canvas { width:100%; height:100%; pointer-events:none; }
.aircraft-clearable-note {
  position:absolute;
  z-index:4;
  inset-inline-start:50%;
  inset-block-end:var(--space-2);
  inline-size:max-content;
  max-inline-size:calc(100% - 2 * var(--space-4));
  padding:var(--space-control) var(--space-field);
  border:1px solid var(--color-border-control);
  border-radius:var(--radius-control);
  color:var(--color-text-primary);
  background:var(--color-surface-floating);
  font-size:11px;
  text-align:center;
  transform:translateX(-50%);
  pointer-events:none;
}
.map-only-stage .aircraft-clearable-note { inset-block-end:calc(env(safe-area-inset-bottom) + var(--space-3)); }
.map-only-stage.with-thumb-tools .aircraft-clearable-note { max-inline-size:calc(100% - 2 * var(--size-control-thumb) - 4 * var(--space-4)); }
@media (prefers-reduced-motion: reduce) {
  .map-stage .marker-canvas { display:none; }
}
.map-stage.planning-canvas,.map-stage.planning-canvas:active { cursor:crosshair; }
.map-stage.planning-pan,.map-stage.planning-pan:active { cursor:grab; }
.map-stage.planning-pan:active { cursor:grabbing; }
.tile-highlight { position:absolute; z-index:2; background:#bbef9b35; pointer-events:none; }
.search-item-callout {
  position:absolute;
  z-index:3;
  width:max-content;
  max-width:min(240px, calc(100% - 16px));
  padding:var(--space-control) var(--space-field);
  border:1px solid currentColor;
  border-radius:var(--radius-control);
  background:var(--color-map-background);
  font-size:14px;
  font-weight:600;
  overflow-wrap:anywhere;
  pointer-events:none;
}
.location-callout {
  position:absolute;
  z-index:5;
  display:flex;
  width:max-content;
  max-width:min(240px, calc(100% - 16px));
  flex-direction:column;
  gap:3px;
  padding:var(--space-control) var(--space-field);
  border:1px solid #80d5ed;
  border-radius:var(--radius-control);
  color:var(--color-text-primary);
  background:var(--color-map-background);
  font-size:12px;
  overflow-wrap:anywhere;
  pointer-events:none;
}
.location-callout span { color:#b9c9bd; font-size:11px; }
.location-callout strong { color:#f2f7ef; font-size:13px; }
.search-item-callout ul { margin:0; padding-inline-start:var(--space-4); list-style:disc outside; }
.search-callout-leave-active { transition:opacity 300ms ease-out; }
.search-callout-leave-to { opacity:0; }
@media (prefers-reduced-motion: reduce) {
  .search-callout-leave-active { transition:none; }
}
.overlay-toggle { min-height:33px; color:var(--color-text-soft); font-size:11px; }
.overlay-subset { display:flex; flex-direction:column; margin-left:15px; padding-left:7px; border-left:1px solid var(--color-border-subtle); }
.aircraft-landing-mode { margin-block:var(--space-2) var(--space-1); border:1px solid var(--color-border-control); border-radius:var(--radius-control); }
.aircraft-landing-mode :deep(.q-btn) { min-height:var(--height-control-dense); font-size:11px; }
.overlay-toggle :deep(.q-toggle__label) { font-size:11px; }
.search-visibility-toggle :deep(.q-toggle__inner--truthy) { color:var(--search-toggle-color); }
.hazards-visibility-toggle :deep(.q-toggle__inner--truthy) { color:v-bind(hazardColor); }
.search-slot-toggle { max-width:100%; }
.search-slot-toggle :deep(.q-toggle__label) { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.props-visibility-toggle :deep(.q-toggle__inner--truthy),
.blocking-props-toggle :deep(.q-toggle__inner--truthy),
.hover-obstacles-toggle :deep(.q-toggle__inner--truthy),
.vegetation-props-toggle :deep(.q-toggle__inner--truthy),
.other-props-toggle :deep(.q-toggle__inner--truthy) { color:v-bind(blockingPropColor); }
.planning-overlay-toggle :deep(.q-toggle__inner--truthy) { color:#a87954; }
@media (max-width: 760px) {
  .plan-library-card { width:calc(100vw - 16px); height:calc(100dvh - 16px); max-height:calc(100dvh - 16px); }
  .plan-library-content { display:flex; min-height:0; flex-direction:column; gap:var(--space-2); overflow:hidden; }
  .plan-folder-panel { max-height:26dvh; flex:0 0 auto; overflow-y:auto; padding:0 0 10px; border-right:0; border-bottom:1px solid var(--color-border-subtle); }
  .plan-folder-list { max-height:12dvh; }
  .plan-folder-detail { min-height:0; flex:1 1 auto; overflow-y:auto; }
  .plan-entry-list { flex:0 0 auto; overflow:visible; }
  .plan-entry { gap:2px; }
  .plan-entry-info strong { max-width:34vw; }
  .plan-transfer-row .q-btn { flex:1 1 calc(50% - var(--space-2)); justify-content:flex-start; }
  .plan-save-row { align-items:stretch; }
  .plan-save-row .plan-name-input,.plan-save-row > .q-btn { min-width:100%; flex:1 1 100%; }
}
</style>
