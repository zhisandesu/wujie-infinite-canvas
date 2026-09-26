---
name: canvas-workflow
description: Display completed local image, video and 3D generation outputs on the Wujie infinite canvas through its MCP server.
---

Use the configured infinite-canvas MCP server. Call canvas_open first and choose the user's intended project and canvas IDs. Open the returned local URL in the client's preview browser when supported.

After generation completes, call canvas_add_assets with real local file paths, canvasId, an optional taskName for grouping new assets, and a unique idempotencyKey for retry protection. Do not claim this automatically captures all conversation attachments.

Before changing layout, read canvas_get_state and pass expectedRevision to canvas_update_items. Use canvas_get_selection when the user refers to selected objects. Preserve existing user content and do not repeatedly change the user's view.

Edits are non-destructive display parameters, not baked source exports. Source files remain independent. Do not move originals unless the user requests migration. Browser drag-in may save a copy if the original path cannot be uniquely recovered.

Serpent browsing reads physical folders from its current library without modifying its database. Static GLB, glTF, OBJ and STL models are supported; local glTF dependencies must remain alongside the model. Do not promise native DCC source files or animated model playback.
