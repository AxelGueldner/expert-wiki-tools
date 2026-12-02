/**
 * lib/normalize.js
 *
 * Bringt zwei moegliche Rohformate auf eine einheitliche Zwischenform:
 *
 * 1. Native Figma REST API Antwort von
 *    GET /v1/files/:file_key/variables/local
 *    -> { meta: { variables: { [id]: {...} }, variableCollections: { [id]: {...} } } }
 *
 * 2. Export der figma-console-mcp figma_get_variables (format:'full') Antwort
 *    -> { data: { variables: [...], collections: [...] } }
 *    (praktisch, falls kein Enterprise-Plan fuer die REST Variables API
 *    vorliegt und die Werte stattdessen einmalig ueber die Figma Desktop
 *    Bridge / MCP exportiert und als JSON abgelegt wurden)
 *
 * Ausgabe (einheitlich):
 * {
 *   variables: [ { id, name, resolvedType, variableCollectionId, valuesByMode } ],
 *   collections: [ { id, name, modes: [ { modeId, name } ], variableIds: [id, ...] } ]
 * }
 *
 * `collections[].variableIds` bewahrt die Reihenfolge, in der die Variablen
 * im Figma-Panel angezeigt/angeordnet sind (inkl. manueller Drag&Drop-
 * Sortierung durch die Designer:innen) - der Generator nutzt das, um die
 * generierten CSS-Dateien in derselben Reihenfolge wie in Figma auszugeben.
 */

function normalize(raw) {
  // Fall 1: native Figma REST API Shape
  if (raw && raw.meta && raw.meta.variables) {
    const variables = Object.values(raw.meta.variables).map((v) => ({
      id: v.id,
      name: v.name,
      resolvedType: v.resolvedType,
      variableCollectionId: v.variableCollectionId,
      valuesByMode: v.valuesByMode,
    }));
    const collections = Object.values(raw.meta.variableCollections || {}).map(
      (c) => ({
        id: c.id,
        name: c.name,
        modes: (c.modes || []).map((m) => ({
          modeId: m.modeId,
          name: m.name,
        })),
        variableIds: c.variableIds || [],
      })
    );
    return { variables, collections };
  }

  // Fall 2: figma-console-mcp figma_get_variables export
  // (beobachtete Formen: data.collections ODER data.variableCollections)
  if (raw && raw.data && Array.isArray(raw.data.variables)) {
    const rawCollections = raw.data.collections || raw.data.variableCollections || [];
    const variables = raw.data.variables.map((v) => ({
      id: v.id,
      name: v.name,
      resolvedType: v.resolvedType,
      variableCollectionId: v.variableCollectionId,
      valuesByMode: v.valuesByMode,
    }));
    const collections = rawCollections.map((c) => ({
      id: c.id,
      name: c.name,
      modes: (c.modes || []).map((m) => ({
        modeId: m.modeId,
        name: m.name,
      })),
      variableIds: c.variableIds || [],
    }));
    return { variables, collections };
  }

  // Fall 3: bereits normalisiert
  if (raw && Array.isArray(raw.variables) && Array.isArray(raw.collections)) {
    return raw;
  }

  throw new Error(
    "Unbekanntes Eingabeformat - erwarte Figma REST API Antwort, " +
      "figma-console-mcp figma_get_variables Export, oder bereits normalisiertes JSON."
  );
}

module.exports = { normalize };
