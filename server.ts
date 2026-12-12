import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import dotenv from "dotenv";
import axios from "axios";

dotenv.config();

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // NocoDB Proxy Endpoints
  const getNocoDBBaseConfig = () => {
    const { 
      NOCODB_BASE_URL, 
      NOCODB_API_TOKEN, 
      NOCODB_PROJECT_ID,
      NOCODB_TABLE_CASES,
      NOCODB_TABLE_AGENTS,
      NOCODB_TABLE_NEIGHBORHOODS
    } = process.env;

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

    if (mapped) {
      getCleanNames(mapped).forEach(x => alternates.add(x));
    }
    getCleanNames(name).forEach(x => alternates.add(x));
    
    // Fallbacks estáticos robustos baseados na inspeção do banco de dados real
    if (name === 'casos_dengue') {
      alternates.add('mvsuj1xjh7x0asb');
      alternates.add('casos_dengue');
    } else if (name === 'agentes_saude') {
      alternates.add('mhveehdg3t3l1tb');
      alternates.add('agentes_saude');
    } else if (name === 'bairros') {
      alternates.add('mvb8f933ri4vwsv');
      alternates.add('bairros');
    }
    
    // De cada um, tenta singular e plural
    const finalNames = new Set<string>();
    alternates.forEach(n => {
      finalNames.add(n);
      if (n.endsWith('s')) {
        finalNames.add(n.substring(0, n.length - 1));
      } else {
        finalNames.add(n + 's');
      }
    });
    
    return Array.from(finalNames);
  };

  // Generic endpoint to fetch data from any NocoDB table
  app.get("/api/nocodb/:tableName", async (req, res) => {
    const config = getNocoDBBaseConfig();
    let { tableName } = req.params;
    
    if (!config) {
      return res.status(500).json({ error: "Configuração do NocoDB ausente nas variáveis de ambiente." });
    }

    const tableAlternatives = resolveTableNames(tableName, config);

    const cleanBaseUrl = config.baseUrl.replace(/\/$/, "");
    const urlParts = new URL(cleanBaseUrl);
    const origin = urlParts.origin;
    
    const tryFetchForTable = async (tableOnly: string) => {
      // Lista expandida de URLs para tentar
      const urlsToTry = [
        `${origin}/api/v1/db/data/v1/${config.projectId}/${tableOnly}`,
        `${origin}/api/v1/db/data/noco/${config.projectId}/${tableOnly}`,
        `${origin}/api/v1/db/data/${config.projectId}/${tableOnly}`,
        `${cleanBaseUrl}/api/v1/db/data/v1/${config.projectId}/${tableOnly}`,
        
        // NocoDB v2 API formats
        `${origin}/api/v2/tables/${tableOnly}/records`,
        `${origin}/api/v2/tables/${config.projectId}_${tableOnly}/records`,
        `${cleanBaseUrl}/api/v2/tables/${tableOnly}/records`,
        
        `${cleanBaseUrl}/api/v1/db/data/v1/${tableOnly}`,
        `${cleanBaseUrl}/${tableOnly}`,
        `${origin}/api/v1/db/data/v1/${tableOnly}`
      ];

      for (const url of urlsToTry) {
        try {
          console.log(`📡 NocoDB GET [${tableOnly}]: ${url}`);
          const response = await axios.get(url, {
            headers: { "xc-token": config.token },
            params: req.query,
            timeout: 10000
          });
          
          if (response.data) {
            const count = Array.isArray(response.data) ? response.data.length : (response.data.list?.length || 'objeto');
            console.log(`✅ Sucesso em ${url}. Itens: ${count}`);
          }
          
          return { success: true, response, usedUrl: url };
        } catch (error: any) {
          if (error.response?.status === 404) {
             continue;
          }
          throw error;
        }
      }
      return { success: false };
    };

    try {
      let finalResponse = null;
      let usedUrl = "";

      for (const tableAttempt of tableAlternatives) {
        const result = await tryFetchForTable(tableAttempt);
        if (result.success) {
          finalResponse = result.response;
          usedUrl = result.usedUrl || "";
          break;
        }
      }

      if (!finalResponse) {
        console.error(`❌ NocoDB: Nenhuma variação funcionou para '${tableName}'`, { tableAlternatives });
        return res.status(404).json({ 
          error: `Tabela não encontrada. Tentamos as variações: ${tableAlternatives.join(', ')}`,
          tried_variations: tableAlternatives
        });
      }

      console.log(`✅ NocoDB: Sucesso em ${usedUrl}`);
      const data = finalResponse.data;
      let list = [];
      if (Array.isArray(data)) {
        list = data;
      } else if (data && typeof data === 'object') {
        list = data.list || data.records || data.rows || data.registros || data.atividades || data.data || [];
        if (!Array.isArray(list) || list.length === 0) {
          // Fallback dynamically finds the first property that is a populated array
          const firstArrayKey = Object.keys(data).find(k => Array.isArray((data as any)[k]) && (data as any)[k].length > 0);
          if (firstArrayKey) {
            list = (data as any)[firstArrayKey];
          }
        }
      }
      res.json(list);
    } catch (error: any) {
      const errorData = error.response?.data;
      const status = error.response?.status;
      console.error(`❌ NocoDB GET Error [${tableName}]:`, {
        status,
        data: errorData,
        message: error.message
      });
      res.status(status || 500).json({ 
        error: `Erro ao buscar tabela ${tableName}`,
        details: errorData || error.message
      });
    }
  });

  // Generic endpoint to post data to any NocoDB table
  app.post("/api/nocodb/:tableName", async (req, res) => {
    const config = getNocoDBBaseConfig();
    let { tableName } = req.params;

    if (!config) {
      return res.status(500).json({ error: "Configuração do NocoDB ausente." });
    }

    const tableAlternatives = resolveTableNames(tableName, config);

    const cleanBaseUrl = config.baseUrl.replace(/\/$/, "");
    const urlParts = new URL(cleanBaseUrl);
    const origin = urlParts.origin;

    const tryPostForTable = async (tableOnly: string) => {
      const urlsToTry = [
        `${origin}/api/v1/db/data/v1/${config.projectId}/${tableOnly}`,
        `${origin}/api/v1/db/data/noco/${config.projectId}/${tableOnly}`,
        `${origin}/api/v1/db/data/${config.projectId}/${tableOnly}`,
        `${cleanBaseUrl}/api/v1/db/data/v1/${config.projectId}/${tableOnly}`,
        
        // NocoDB v2 API formats
        `${origin}/api/v2/tables/${tableOnly}/records`,
        `${origin}/api/v2/tables/${config.projectId}_${tableOnly}/records`,
        `${cleanBaseUrl}/api/v2/tables/${tableOnly}/records`,
        
        `${cleanBaseUrl}/api/v1/db/data/v1/${tableOnly}`,
        `${cleanBaseUrl}/${tableOnly}`,
        `${origin}/api/v1/db/data/v1/${tableOnly}`
      ];

      for (const url of urlsToTry) {
        try {
          console.log(`📡 NocoDB POST [${tableOnly}]: ${url}`);
          const response = await axios.post(url, req.body, {
            headers: { "xc-token": config.token },
            timeout: 10000
          });
          
          if (response.data) {
            console.log(`✅ Registro salvo em ${url}`);
          }
          
          return { success: true, response, usedUrl: url };
        } catch (error: any) {
          if (error.response?.status === 404) {
             continue;
          }
          throw error;
        }
      }
      return { success: false };
    };

    try {
      let finalResponse = null;
      let usedUrl = "";
      for (const tableAttempt of tableAlternatives) {
        const result = await tryPostForTable(tableAttempt);
        if (result.success) {
          finalResponse = result.response;
          usedUrl = result.usedUrl || "";
          break;
        }
      }

      if (!finalResponse) {
        return res.status(404).json({ error: `Impossível salvar: tabela não encontrada nas variações ${tableAlternatives.join(', ')}` });
      }

      console.log(`✅ NocoDB: Salvo com sucesso em ${usedUrl}`);
      res.json(finalResponse.data);
    } catch (error: any) {
      const errorData = error.response?.data;
      const status = error.response?.status;
      console.error(`❌ NocoDB POST Error [${tableName}]:`, {
        status,
        data: errorData,
        message: error.message
      });
      res.status(status || 500).json({ 
        error: `Erro ao salvar na tabela ${tableName}`,
        details: errorData || error.message
      });
    }
  });

  // n8n Webhook Proxy
  app.get("/api/n8n/casos", async (req, res) => {
    const webhookUrl = process.env.N8N_WEBHOOK_URL || "https://n8n.automatech.sbs/webhook/dados_dengue";
    if (!webhookUrl || webhookUrl.trim() === "") {
      console.log("ℹ️ n8n Webhook URL não configurada. Retornando lista vazia para fallback.");
      return res.json([]);
    }

    try {
      console.log(`📡 Chamando n8n Webhook: ${webhookUrl}`);
      const response = await axios.get(webhookUrl, { timeout: 10000 });
      
      const responseData = response.data;
      let data = [];
      if (Array.isArray(responseData)) {
        data = responseData;
      } else if (responseData && typeof responseData === 'object') {
        data = responseData.registros || responseData.atividades || responseData.list || responseData.data || responseData;
      }
      
      res.json(Array.isArray(data) ? data : []);
    } catch (error: any) {
      console.error(`❌ n8n Webhook Error:`, error.message);
      // Retorna vazio para permitir que o frontend tente o NocoDB sem disparar erro 500 visível
      res.json([]);
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
