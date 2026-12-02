/**
 * lib/figma-rest-client.js
 *
 * Direkter Zugriff auf die Figma REST Variables API.
 *
 * WICHTIG (Stand 2026): GET /v1/files/:file_key/variables/local ist Teil der
 * Figma Variables REST API und erfordert einen Figma **Enterprise**-Plan
 * (Scope "file_variables:read"). Ohne Enterprise-Plan liefert dieser Endpunkt
 * einen 403. In dem Fall: Token-JSON stattdessen ueber die Figma Desktop
 * Bridge / figma-console-mcp exportieren (funktioniert planunabhaengig) und
 * per --in <datei> an bin/generate.js uebergeben statt bin/fetch.js zu nutzen.
 *
 * Benoetigt Environment-Variable FIGMA_ACCESS_TOKEN (Personal Access Token
 * oder OAuth-Token mit file_variables:read Scope).
 */

async function fetchLocalVariables(fileKey, token) {
  if (!token) {
    throw new Error(
      "FIGMA_ACCESS_TOKEN ist nicht gesetzt. Personal Access Token in Figma " +
        "unter Settings -> Personal access tokens erzeugen und als " +
        "Umgebungsvariable setzen."
    );
  }
  if (!fileKey) {
    throw new Error("Kein fileKey angegeben (siehe config/brands.js).");
  }

  const url = `https://api.figma.com/v1/files/${fileKey}/variables/local`;
  const res = await fetch(url, {
    headers: { "X-Figma-Token": token },
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    if (res.status === 403) {
      throw new Error(
        `Figma REST API antwortete mit 403 (fileKey=${fileKey}). ` +
          "Die Variables REST API erfordert einen Enterprise-Plan. " +
          "Alternative: Token-JSON via figma-console-mcp (Desktop Bridge, " +
          "planunabhaengig) exportieren und bin/generate.js --in <datei> " +
          `nutzen.\n${body}`
      );
    }
    throw new Error(
      `Figma REST API Fehler ${res.status} fuer fileKey=${fileKey}: ${body}`
    );
  }

  return res.json();
}

module.exports = { fetchLocalVariables };
