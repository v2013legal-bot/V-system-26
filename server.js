const json = (data, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

export default {
  async fetch(request) {
    const url = new URL(request.url);

    if (url.pathname === "/api/ping" && request.method === "GET") {
      return json({ wc: 1, engine: "websim", python: false, render: false });
    }

    if (url.pathname === "/api/search" && request.method === "GET") {
      const q = (url.searchParams.get("q") || "").trim().slice(0, 200);
      if (!q) return json({ results: [] });
      try {
        const endpoint = new URL("https://pt.wikipedia.org/w/api.php");
        endpoint.search = new URLSearchParams({
          action: "query", list: "search", format: "json", origin: "*",
          srlimit: "12", srsearch: q
        }).toString();
        const response = await fetch(endpoint, {
          headers: { "Accept": "application/json", "User-Agent": "WorldConnect1/1.0 (Websim project browser)" }
        });
        if (!response.ok) return json({ results: [], error: "Busca indisponível" }, 502);
        const body = await response.json();
        const rows = body?.query?.search || [];
        const results = rows.slice(0, 12).map((row) => {
          const title = String(row.title || "");
          return {
            t: title,
            u: "https://pt.wikipedia.org/wiki/" + encodeURIComponent(title.replace(/ /g, "_")),
            s: String(row.snippet || "").replace(/<[^>]*>/g, "").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
          };
        });
        return json({ results });
      } catch (error) {
        return json({ results: [], error: "Não foi possível consultar a busca" }, 502);
      }
    }

    return json({ error: "Rota não encontrada" }, 404);
  }
};
