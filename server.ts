import express from "express";
import fs from "fs";
import path from "path";
import dotenv from "dotenv";
import axios from "axios";

dotenv.config();

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json());

  const cleanEnvValue = (val?: string) =>
    (val || "").trim().replace(/^['"]|['"]$/g, "");

  // Cache working NocoDB URLs, cooldown failed lookups, and deduplicate concurrent requests
  const workingNocoUrlCache = new Map<string, string>();
  const failedNocoCache = new Map<string, number>();
  const inFlightNocoRequests = new Map<string, Promise<any[]>>();
  const FAILED_NOCO_COOLDOWN_MS = 60_000;

  // NocoDB Proxy Endpoints
  const getNocoDBBaseConfig = () => {
    const NOCODB_BASE_URL = cleanEnvValue(process.env.NOCODB_BASE_URL);
    const NOCODB_API_TOKEN = cleanEnvValue(process.env.NOCODB_API_TOKEN);
    const NOCODB_PROJECT_ID = cleanEnvValue(process.env.NOCODB_PROJECT_ID);
    const NOCODB_TABLE_CASES = cleanEnvValue(process.env.NOCODB_TABLE_CASES);
    const NOCODB_TABLE_AGENTS = cleanEnvValue(process.env.NOCODB_TABLE_AGENTS);
    const NOCODB_TABLE_NEIGHBORHOODS = cleanEnvValue(process.env.NOCODB_TABLE_NEIGHBORHOODS);

    if (!NOCODB_BASE_URL || !NOCODB_API_TOKEN || !NOCODB_PROJECT_ID) {
      return null;
    }

    return {
      baseUrl: NOCODB_BASE_URL,
      token: NOCODB_API_TOKEN,
      projectId: NOCODB_PROJECT_ID,
      tables: {
        casos_dengue: NOCODB_TABLE_CASES || 'casos_dengue',
        agentes_saude: NOCODB_TABLE_AGENTS || 'agentes_saude',
        bairros: NOCODB_TABLE_NEIGHBORHOODS || 'bairros'
      }
    };
  };

  const isNocoTableId = (val: string) => /^m[a-z0-9]{10,}$/i.test(val);

  const resolveTableNames = (name: string, config: any) => {
    const mapped = config.tables[name];
    const alternates = new Set<string>();
    
    // Helper para extrair o ID real ou nome limpo da tabela de um path ou URL
    const getCleanNames = (n: string): string[] => {
      if (!n) return [];
      const res: string[] = [];
      if (n.startsWith('http://') || n.startsWith('https://') || n.includes('/')) {
        const parts = n.split('/').filter(Boolean);
        
        // Se temos o projectId configurado, o ID da tabela no NocoDB fica logo após ele na URL
        if (config.projectId) {
          const projIdx = parts.indexOf(config.projectId);
          if (projIdx !== -1 && projIdx + 1 < parts.length) {
            res.push(parts[projIdx + 1]);
          }
        }
        
        // Também pegamos o último segmento da URL (ex: casos_dengue-casos_dengue)
        const lastPart = parts[parts.length - 1];
        if (lastPart) {
          res.push(lastPart);
          if (lastPart.includes('-')) {
            lastPart.split('-').forEach(p => res.push(p));
          }
        }
      } else {
        res.push(n);
      }
      return res.filter(Boolean);
    };

    // Fallbacks estáticos robustos baseados na inspeção do banco de dados real (prioridade para IDs v2)
    if (name === 'casos_dengue') {
      alternates.add('mvsuj1xjh7x0asb');
    } else if (name === 'agentes_saude') {
      alternates.add('mhveehdg3t3l1tb');
    } else if (name === 'bairros') {
      alternates.add('mvb8f933ri4vwsv');
    }

    if (mapped) {
      getCleanNames(mapped).forEach(x => alternates.add(x));
    }
    getCleanNames(name).forEach(x => alternates.add(x));
    
    // Para nomes legíveis (não IDs), tenta singular e plural
    const finalNames = new Set<string>();
    alternates.forEach(n => {
      finalNames.add(n);
      if (!isNocoTableId(n)) {
        if (n.endsWith('s')) {
          finalNames.add(n.substring(0, n.length - 1));
        } else {
          finalNames.add(n + 's');
        }
      }
    });
    
    return Array.from(finalNames);
  };

  const buildCandidateUrls = (origin: string, cleanBaseUrl: string, projectId: string, tableOnly: string) => {
    const v2Urls = [
      `${origin}/api/v2/tables/${tableOnly}/records`,
      `${cleanBaseUrl}/api/v2/tables/${tableOnly}/records`,
      `${origin}/api/v2/tables/${projectId}_${tableOnly}/records`,
    ];
    const v1Urls = [
      `${origin}/api/v1/db/data/v1/${projectId}/${tableOnly}`,
      `${origin}/api/v1/db/data/noco/${projectId}/${tableOnly}`,
      `${cleanBaseUrl}/api/v1/db/data/v1/${projectId}/${tableOnly}`,
    ];

    // Prioritize v2 endpoints for NocoDB table IDs (starts with 'm' + alphanumeric)
    return isNocoTableId(tableOnly)
      ? Array.from(new Set([...v2Urls, ...v1Urls]))
      : Array.from(new Set([...v2Urls.slice(0, 2), ...v1Urls]));
  };

  // Generic endpoint to fetch data from any NocoDB table
  app.get("/api/nocodb/:tableName", async (req, res) => {
    const config = getNocoDBBaseConfig();
    const { tableName } = req.params;

    if (!config) {
      return res.json([]);
    }

    let cleanBaseUrl = config.baseUrl.replace(/\/$/, "");
    let origin = cleanBaseUrl;
    try {
      origin = new URL(cleanBaseUrl).origin;
    } catch {
      return res.json([]);
    }

    const requestWithAuthHeaders = async (url: string) => {
      const headerVariants: Record<string, string>[] = [
        { "xc-token": config.token },
        { "xc-auth": config.token }
      ];
      let lastErr: any = null;

      for (const headers of headerVariants) {
        try {
          const response = await axios.get(url, {
            headers,
            params: req.query,
            timeout: 5000
          });
          return response;
        } catch (error: any) {
          lastErr = error;
          const st = error.response?.status;
          if (st !== 401 && st !== 403) {
            throw error;
          }
        }
      }
      throw lastErr;
    };

    const extractList = (data: any) => {
      let list: any[] = [];
      if (Array.isArray(data)) {
        list = data;
      } else if (data && typeof data === 'object') {
        list = data.list || data.records || data.rows || data.registros || data.atividades || data.data || [];
        if (!Array.isArray(list) || list.length === 0) {
          const firstArrayKey = Object.keys(data).find(k => Array.isArray((data as any)[k]) && (data as any)[k].length > 0);
          if (firstArrayKey) {
            list = (data as any)[firstArrayKey];
          }
        }
      }
      return Array.isArray(list) ? list : [];
    };

    const cacheKey = `${tableName}:${JSON.stringify(req.query || {})}`;

    // Skip repeated probing if table recently failed within cooldown window
    const failedAt = failedNocoCache.get(tableName);
    if (failedAt && Date.now() - failedAt < FAILED_NOCO_COOLDOWN_MS) {
      return res.json([]);
    }

    // Fast path using cached working URL
    const cachedUrl = workingNocoUrlCache.get(tableName);
    if (cachedUrl) {
      try {
        const response = await requestWithAuthHeaders(cachedUrl);
        failedNocoCache.delete(tableName);
        return res.json(extractList(response.data));
      } catch {
        workingNocoUrlCache.delete(tableName);
      }
    }

    // Deduplicate concurrent discovery requests for the same table
    const existingInFlight = inFlightNocoRequests.get(cacheKey);
    if (existingInFlight) {
      const result = await existingInFlight;
      return res.json(result);
    }

    const fetchPromise = (async (): Promise<any[]> => {
      const tableAlternatives = resolveTableNames(tableName, config);
      let lastError: any = null;

      for (const tableAttempt of tableAlternatives) {
        const urlsToTry = buildCandidateUrls(origin, cleanBaseUrl, config.projectId, tableAttempt);
        for (const url of urlsToTry) {
          try {
            const response = await requestWithAuthHeaders(url);
            workingNocoUrlCache.set(tableName, url);
            failedNocoCache.delete(tableName);
            console.log(`✅ NocoDB GET [${tableName}]: Sucesso em ${url}`);
            return extractList(response.data);
          } catch (error: any) {
            lastError = error;
            const st = error.response?.status;
            if (st === 404 || st === 401 || st === 403 || st === 400) {
              continue;
            }
            break;
          }
        }
      }

      failedNocoCache.set(tableName, Date.now());
      const status = lastError?.response?.status;
      console.warn(`⚠️ NocoDB GET [${tableName}] indisponível (${status || lastError?.message || 'sem resposta'}). Usando fallback local.`);
      return [];
    })();

    inFlightNocoRequests.set(cacheKey, fetchPromise);
    try {
      const result = await fetchPromise;
      return res.json(result);
    } finally {
      inFlightNocoRequests.delete(cacheKey);
    }
  });

  // Generic endpoint to post data to any NocoDB table
  app.post("/api/nocodb/:tableName", async (req, res) => {
    const config = getNocoDBBaseConfig();
    const { tableName } = req.params;

    if (!config) {
      return res.status(500).json({ error: "Configuração do NocoDB ausente." });
    }

    const cleanBaseUrl = config.baseUrl.replace(/\/$/, "");
    let origin = cleanBaseUrl;
    try {
      origin = new URL(cleanBaseUrl).origin;
    } catch {
      return res.status(500).json({ error: "URL base do NocoDB inválida." });
    }

    const tableAlternatives = resolveTableNames(tableName, config);

    const postWithAuthHeaders = async (url: string) => {
      const headerVariants: Record<string, string>[] = [
        { "xc-token": config.token },
        { "xc-auth": config.token }
      ];
      let lastErr: any = null;

      for (const headers of headerVariants) {
        try {
          return await axios.post(url, req.body, {
            headers,
            timeout: 10000
          });
        } catch (error: any) {
          lastErr = error;
          const st = error.response?.status;
          if (st !== 401 && st !== 403) {
            throw error;
          }
        }
      }
      throw lastErr;
    };

    const cachedUrl = workingNocoUrlCache.get(tableName);
    if (cachedUrl) {
      try {
        const response = await postWithAuthHeaders(cachedUrl);
        failedNocoCache.delete(tableName);
        return res.json(response.data);
      } catch {
        // Fallback to candidate discovery below
      }
    }

    let lastError: any = null;

    for (const tableAttempt of tableAlternatives) {
      const urlsToTry = buildCandidateUrls(origin, cleanBaseUrl, config.projectId, tableAttempt);
      for (const url of urlsToTry) {
        try {
          const response = await postWithAuthHeaders(url);
          workingNocoUrlCache.set(tableName, url);
          failedNocoCache.delete(tableName);
          console.log(`✅ NocoDB POST [${tableName}]: Salvo com sucesso em ${url}`);
          return res.json(response.data);
        } catch (error: any) {
          lastError = error;
          const st = error.response?.status;
          if (st === 404 || st === 401 || st === 403 || st === 400) {
            continue;
          }
          break;
        }
      }
    }

    const errorData = lastError?.response?.data;
    const status = lastError?.response?.status;
    console.warn(`⚠️ NocoDB POST [${tableName}] falhou:`, status || lastError?.message);
    return res.status(status || 500).json({ 
      error: `Erro ao salvar na tabela ${tableName}`,
      details: errorData || lastError?.message
    });
  });

  // Generic endpoint to update a record in any NocoDB table
  app.patch("/api/nocodb/:tableName/:recordId", async (req, res) => {
    const config = getNocoDBBaseConfig();
    const { tableName, recordId } = req.params;

    if (!config) {
      return res.status(500).json({ error: "Configuração do NocoDB ausente." });
    }
    if (!recordId || recordId.includes("..") || recordId.includes("/")) {
      return res.status(400).json({ error: "ID de registro inválido." });
    }

    const cleanBaseUrl = config.baseUrl.replace(/\/$/, "");
    let origin = cleanBaseUrl;
    try {
      origin = new URL(cleanBaseUrl).origin;
    } catch {
      return res.status(500).json({ error: "URL base do NocoDB inválida." });
    }

    const parsedId = /^\d+$/.test(recordId) ? Number(recordId) : recordId;

    const patchWithAuthHeaders = async (url: string) => {
      const headerVariants: Record<string, string>[] = [
        { "xc-token": config.token },
        { "xc-auth": config.token }
      ];
      let lastErr: any = null;

      for (const headers of headerVariants) {
        try {
          if (url.includes("/api/v2/")) {
            try {
              return await axios.patch(url, { Id: parsedId, ...req.body }, { headers, timeout: 10000 });
            } catch (v2Err: any) {
              const st = v2Err.response?.status;
              if (st === 400 || st === 422) {
                return await axios.patch(url, { id: parsedId, ...req.body }, { headers, timeout: 10000 });
              }
              throw v2Err;
            }
          }
          const recordUrl = `${url.replace(/\/$/, "")}/${encodeURIComponent(recordId)}`;
          return await axios.patch(recordUrl, req.body, { headers, timeout: 10000 });
        } catch (error: any) {
          lastErr = error;
          const st = error.response?.status;
          if (st !== 401 && st !== 403) {
            throw error;
          }
        }
      }
      throw lastErr;
    };

    const candidateUrls = new Set<string>();
    const cachedUrl = workingNocoUrlCache.get(tableName);
    if (cachedUrl) candidateUrls.add(cachedUrl);
    for (const tableAttempt of resolveTableNames(tableName, config)) {
      for (const u of buildCandidateUrls(origin, cleanBaseUrl, config.projectId, tableAttempt)) {
        candidateUrls.add(u);
      }
    }

    let lastError: any = null;
    for (const url of candidateUrls) {
      try {
        const response = await patchWithAuthHeaders(url);
        workingNocoUrlCache.set(tableName, url);
        failedNocoCache.delete(tableName);
        console.log(`✅ NocoDB PATCH [${tableName}]: Atualizado registro ${recordId} em ${url}`);
        return res.json(response.data);
      } catch (error: any) {
        lastError = error;
        const st = error.response?.status;
        if (st === 404 || st === 401 || st === 403 || st === 400) {
          continue;
        }
        break;
      }
    }

    const errorData = lastError?.response?.data;
    const status = lastError?.response?.status;
    console.warn(`⚠️ NocoDB PATCH [${tableName}] falhou:`, status || lastError?.message);
    return res.status(status || 500).json({
      error: `Erro ao atualizar registro na tabela ${tableName}`,
      details: errorData || lastError?.message
    });
  });

  // Generic endpoint to delete a record in any NocoDB table
  app.delete("/api/nocodb/:tableName/:recordId", async (req, res) => {
    const config = getNocoDBBaseConfig();
    const { tableName, recordId } = req.params;

    if (!config) {
      return res.status(500).json({ error: "Configuração do NocoDB ausente." });
    }
    if (!recordId || recordId.includes("..") || recordId.includes("/")) {
      return res.status(400).json({ error: "ID de registro inválido." });
    }

    const cleanBaseUrl = config.baseUrl.replace(/\/$/, "");
    let origin = cleanBaseUrl;
    try {
      origin = new URL(cleanBaseUrl).origin;
    } catch {
      return res.status(500).json({ error: "URL base do NocoDB inválida." });
    }

    const parsedId = /^\d+$/.test(recordId) ? Number(recordId) : recordId;

    const deleteWithAuthHeaders = async (url: string) => {
      const headerVariants: Record<string, string>[] = [
        { "xc-token": config.token },
        { "xc-auth": config.token }
      ];
      let lastErr: any = null;

      for (const headers of headerVariants) {
        try {
          if (url.includes("/api/v2/")) {
            try {
              return await axios.delete(url, { headers, data: { Id: parsedId }, timeout: 10000 });
            } catch (v2Err: any) {
              const st = v2Err.response?.status;
              if (st === 400 || st === 422) {
                return await axios.delete(url, { headers, data: { id: parsedId }, timeout: 10000 });
              }
              throw v2Err;
            }
          }
          const recordUrl = `${url.replace(/\/$/, "")}/${encodeURIComponent(recordId)}`;
          return await axios.delete(recordUrl, { headers, timeout: 10000 });
        } catch (error: any) {
          lastErr = error;
          const st = error.response?.status;
          if (st !== 401 && st !== 403) {
            throw error;
          }
        }
      }
      throw lastErr;
    };

    const candidateUrls = new Set<string>();
    const cachedUrl = workingNocoUrlCache.get(tableName);
    if (cachedUrl) candidateUrls.add(cachedUrl);
    for (const tableAttempt of resolveTableNames(tableName, config)) {
      for (const u of buildCandidateUrls(origin, cleanBaseUrl, config.projectId, tableAttempt)) {
        candidateUrls.add(u);
      }
    }

    let lastError: any = null;
    for (const url of candidateUrls) {
      try {
        const response = await deleteWithAuthHeaders(url);
        workingNocoUrlCache.set(tableName, url);
        failedNocoCache.delete(tableName);
        console.log(`✅ NocoDB DELETE [${tableName}]: Removido registro ${recordId} em ${url}`);
        return res.json(response.data ?? { deleted: true });
      } catch (error: any) {
        lastError = error;
        const st = error.response?.status;
        if (st === 404 || st === 401 || st === 403 || st === 400) {
          continue;
        }
        break;
      }
    }

    const errorData = lastError?.response?.data;
    const status = lastError?.response?.status;
    console.warn(`⚠️ NocoDB DELETE [${tableName}] falhou:`, status || lastError?.message);
    return res.status(status || 500).json({
      error: `Erro ao excluir registro na tabela ${tableName}`,
      details: errorData || lastError?.message
    });
  });

  // n8n Webhook desativado: retorna fallback vazio imediatamente sem chamadas externas
  app.get("/api/n8n/casos", (_req, res) => {
    return res.json([]);
  });

  const candidateDistPaths = [
    path.resolve(process.cwd(), "dist"),
    typeof __dirname !== "undefined" ? path.resolve(__dirname) : "",
    typeof __dirname !== "undefined" ? path.resolve(__dirname, "dist") : "",
  ].filter(Boolean);
  const distPath =
    candidateDistPaths.find((p) => fs.existsSync(path.join(p, "index.html"))) ||
    candidateDistPaths[0] ||
    path.resolve(process.cwd(), "dist");

  const isCompiledBundle =
    (typeof __filename !== "undefined" && __filename.endsWith(".cjs")) ||
    Boolean(process.argv[1] && process.argv[1].endsWith(".cjs"));
  const isProduction =
    process.env.NODE_ENV === "production" || isCompiledBundle;

  // Serve compiled production assets or Vite dev middleware
  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const indexFile = path.join(distPath, "index.html");
    if (!fs.existsSync(indexFile)) {
      console.error(
        `❌ [PRODUCTION] dist/index.html não encontrado em "${distPath}". Execute "npm run build" para gerar o build de produção.`
      );
    } else {
      console.log(`📦 [PRODUCTION] Servindo build compilado de: ${distPath}`);
    }

    app.use(
      "/assets",
      express.static(path.join(distPath, "assets"), {
        maxAge: "1y",
        immutable: true,
      })
    );

    app.use(
      express.static(distPath, {
        index: false,
      })
    );

    app.get("*", (req, res) => {
      if (
        req.path.startsWith("/api/") ||
        req.path.startsWith("/assets/") ||
        req.path.startsWith("/src/") ||
        /\.[a-z0-9]+$/i.test(req.path)
      ) {
        return res.status(404).end();
      }
      if (!fs.existsSync(indexFile)) {
        console.error(
          `❌ [PRODUCTION] Requisição para "${req.path}" falhou: "${indexFile}" não existe.`
        );
        return res
          .status(500)
          .type("text/plain")
          .send("Build de produção não encontrado (dist/index.html ausente). Execute 'npm run build'.");
      }
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
      return res.sendFile(indexFile);
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(
      `Server running on http://localhost:${PORT} (mode: ${isProduction ? "production" : "development"})`
    );
  });
}

startServer();
