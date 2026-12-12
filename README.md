# Lostune Design Lab

Shared, non-destructive SVG document editor for Lostune. Phase 2 of the approved graphic bible; Unity integration is out of scope.

## Development and validation

Run `npm test` (or `node --test core.test.mjs engine.test.mjs migration.test.mjs`) for document and geometry tests. Serve the repository with `python3 -m http.server 4173` and install Playwright (`npm install --no-save @playwright/test@1.51.1`, `npx playwright install chromium`); run `npm run test:browser`.

GitHub Actions validates the checked-out application and the matching GitHub Pages deployment. Older push validations are cancelled; manual runs use a separate concurrency group.

## Roadmap checkpoint

- P0: baseline commit `20c66bd`, validation #102: 9 core and 17 browser checks per environment passed. Visual review, cross-browser validation and pixel-level font/export equivalence remain open.
- P1: canvas navigation and keyboard editing; next: multi-selection, transform handles, grouping, snapping, artboards and incremental module migration.
- P2–P5: follow the graphic bible; existing prototypes are not final assets.

## Canvas navigation

Wheel or +/− to zoom, F or Fit to reset the viewport. Hold Space and drag, use middle mouse, or toggle Hand to pan. Arrow keys nudge one document unit (Shift: ten). Ctrl/Cmd+Z undoes, Shift+Ctrl/Cmd+Z or Ctrl/Cmd+Y redoes, Ctrl/Cmd+D duplicates, Delete removes the selected object, Escape clears selection. Shortcuts do not intercept editable text fields. Viewport changes never enter the document history or exports.

### Multi-selection (0.12)
Shift/Ctrl/Cmd-click layers or canvas objects to toggle selection; Ctrl/Cmd+A selects all. Drag, nudge, duplicate, delete and layer order apply to the selected objects as one history operation. The collective inspector aligns or distributes object anchors (not visual bounds). Selection is transient and never exported. Group hierarchy and visual-bounds transform handles remain future work.

### Direct transforms (0.13)
Four corner handles scale uniformly about the combined document-space bounding-box center; the top handle rotates around that same pivot. Shift snaps rotation to 15-degree increments. Grid snapping is optional (10, 20 or 40 document units); Alt temporarily bypasses snapping while dragging. Visible geometry bounds are computed from transformed SVG local bounding boxes; the inspector supports edge and center alignment in addition to anchor alignment. Handles, grid and guides are transient and excluded from exports. Linked instances use local overrides for rotation and scale. A drag is one undoable operation; Escape cancels. Bounds are conservative for rotated geometry and do not include every stroke/filter extent; persistent groups, nonuniform resizing and smart object-to-object guides remain pending.

### Groups (0.14)
Group selected sibling objects or complete groups with Ctrl/Cmd+G; ungroup a selected complete group with Ctrl/Cmd+Shift+G. Group hierarchy is stored in optional `groups` and local `groupId` metadata. Group tree selection and canvas clicks select descendants; select individual objects using the flat layer list or double-click canvas artwork. Duplicate complete groups with fresh IDs, including nested descendants; delete prunes empty groups. Flat SVG stacking order and document-space transforms remain unchanged; grouping does not rewrite coordinates or merge shapes. No independent group transform matrices or nested compositing are implemented yet. Existing documents without group metadata remain valid.

### Workspace (0.15)
Desktop panels can be resized with separators (drag or focus and use arrows; Shift for larger steps, Home/End for limits). Library, Layers and Inspector can be hidden independently and restored from the header; Reset layout restores defaults. The layout preserves a central canvas width on desktop and persists separately in localStorage under `lostune-workspace-v1`. Narrow screens use the responsive layout without draggable separators. Layers can be searched by name, type or immediate group, renamed with F2 or the Rename button, and shown/hidden as a selection. Visibility edits on linked instances use local overrides. Layer filtering and workspace preferences do not alter artwork or enter undo history. Docking/rearrangement, layer locking, independent group transform matrices and multiple artboards are still pending.

### Artboards (0.16)
A project can contain up to 100 independent 960×540 artboards (1920×1080 PNG export), sharing component masters. Create, rename, duplicate, delete and switch boards from the canvas toolbar. Legacy documents have one implicit board; optional artboard metadata is introduced only when needed. Layers, groups, selection, templates, motion settings and SVG/PNG export are scoped to the active board; JSON and project-package exports retain the complete project. Duplicating a board preserves geometry and clones group/object IDs, while linked masters stay shared. Board mutations are undoable; switching boards is view-only and resets the selection/zoom. Active board resets to the first on opening/importing a project. Custom dimensions, simultaneous multi-board canvas, per-board timeline tracks, and batch asset export remain pending.

### Assets and local layer locks (0.17)
Save the selection as a named, editable project asset. Complete selected groups are retained; linked objects are resolved into independent snapshots. Insert copies into any artboard using fresh IDs and a centered anchor; removing a saved asset never removes placed copies. Assets travel with JSON/project packages and participate in undo/redo. Template action defaults to Replace composition for compatibility; Insert artwork appends the template without its standard preview backdrop. A locked layer remains selectable and exportable, but local editing, transforms, renaming, group changes, deletion and reordering are disabled if any selected layer is locked. Replacement/deletion of an artboard containing locked layers is blocked. Visibility and copying are allowed; shared master updates, history and explicit whole-project replacement can still change locked artwork. Lock is local metadata, never inherited. External bitmap/SVG import, inter-project asset sharing and batch export remain pending.


### 0.18 — Build migration foundation

The static editor and Pages deployment remain authoritative during the migration. Use Node 22, `npm install`, `npm run dev`, and `npm run build` to build both the editor and legacy lettering entry points. `npm run preview -- --port 4173` serves the production build; set `DESIGN_LAB_URL=http://localhost:4173/` for `npm run test:browser`. CI runs the existing browser suite against the compiled output in addition to the unchanged static and public checks. Initial TypeScript document contracts are additive; runtime validation and serialization remain unchanged. React migration is not yet implemented. Dependency versions are pinned directly; a generated lockfile is still required before switching deployment to the build output.

### Document engine migration (increment 1)

Artboard queries and motion access now live in a shared, TypeScript-checked ES module. Existing imports through `core.mjs` remain compatible, with no schema or serialization change. The public validation compares the new runtime module as well as the existing entry points. TypeScript contracts now describe optional artboards, groups, masters, motion and saved assets. Runtime validation remains in the legacy core; further extraction is gated on CI.

### Document engine migration (increment 2)

Instance resolution and selection lock queries now live in a TypeScript-checked module. The legacy core re-exports both functions. Regression coverage verifies facade identity, local metadata precedence, lock selection and non-mutation. Public validation also checks the new runtime dependency.

### Document engine migration (increment 3)

Group hierarchy queries and selection planning are isolated in a TypeScript-checked module, with the legacy facade retained. Group mutations and runtime validation remain in core.mjs. Regression coverage checks nested and partial selections, sibling grouping constraints and non-mutation. Public validation checks the additional runtime dependency.

### Document engine migration (increment 4)

Group creation, removal, pruning and duplication join hierarchy queries in the TypeScript-checked groups module. The legacy facade and schema remain unchanged. Group validation still resides in core.mjs. Added regression coverage for nested duplication, ungrouping and source immutability.

### Document engine migration (increment 5)

Artboard creation, removal, duplication and replacement are now in the TypeScript-checked artboards module. Layer ordering and runtime validation remain in core.mjs. The legacy facade remains compatible. Added regression coverage for motion cloning, locks, board isolation and source immutability.

### Document engine migration (increment 6)

Asset capture and instantiation are isolated in a TypeScript-checked module. Explicit validation callbacks preserve the existing runtime validation boundary without circular imports. The legacy facade retains its original signatures and default insertion anchor. Regression coverage checks detached snapshots, placement, validation rejection and immutability.

### Document engine migration (increment 7)

Runtime document, group, artboard and asset validation now reside in a dedicated module, preserving existing validation rules. Package serialization is separately TypeScript-checked and preserves version 1 and schema 0.1.0. The legacy facade re-exports the same API. The untrusted-input validator itself remains JavaScript pending a dedicated typing pass; no schema migration is introduced. Public validation checks both runtime dependencies.

### Document engine migration (increment 8)

Runtime validators now use strict TypeScript checking, unknown-input guards and explicit narrowing. Standalone validators reject malformed roots rather than throwing and board validation terminates on cyclic group references. Valid legacy documents and schema 0.1.0 remain compatible; no new schema requirements are introduced. Assertions at the legacy resolution boundary remain localized pending full schema coverage. Added regression coverage for malformed inputs and cycles.

### Document and geometry engine migration (increment 9)

Layer ordering and validated board append now live in a TypeScript-checked document layers module. Selection transforms, anchor and bounds alignment, bounds union and grid snapping are isolated in a separate pure geometry module. The legacy facade re-exports the same functions; existing document schema, renderer, and editor behavior are unchanged. Regression coverage checks module identity, deterministic transforms, artboard isolation, rejected additions and source immutability. The static deployment still requires executable ES modules; native TypeScript runtime and React remain subsequent migration steps. CI includes both new modules in syntax and deployed-file verification.

### Geometry and history migration (increment 10)

Viewport calculations and SVG document-space bounds now live in dedicated TypeScript-checked geometry modules. The editor delegates undo and redo to an isolated snapshot history manager, retaining the existing 100-edit limit, project-switch/recovery reset behavior, and single-edit drag transactions. The history implementation remains snapshot-based; command/delta history is not introduced in this increment. The legacy viewport facade and document schema remain compatible. Bounds are conservative rectangles, with null results for unavailable or non-finite SVG transforms. CI covers the new modules, unit tests and deployed-file verification.
