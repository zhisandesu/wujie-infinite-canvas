# Wujie Infinite Canvas

Use Node.js 24+. Run `npm test` and `npm run build` after changes that affect behavior. The app listens on loopback only. Keep `.local`, uploaded media, local MCP configs and tokens out of Git.

Preserve the compact smoked-glass UI, subtle grid and bottom asset explorer. Use shared Dropdown controls rather than native select menus. Project-panel names rename inline; dragging blank space moves the panel within viewport bounds.

Visual edits must not overwrite original media. Actual file migration is explicit: check collisions, preserve bytes and source changes, persist new references, then clean up original copies. Serpent database access stays read-only.

Cull offscreen canvas media, virtualize asset thumbnails, and dispose WebGL resources. Do not replace real assets with code-drawn approximations.
