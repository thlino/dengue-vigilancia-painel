/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import Sidebar from './components/Sidebar';
import Dashboard from './components/Dashboard';
import { DengueCase, CaseStatus } from './types';
import { mockCases as initialCases } from './mockData';

export type View = 'overview' | 'map' | 'agents' | 'notifications' | 'new_case';

export default function App() {
  const [currentView, setCurrentView] = useState<View>('overview');
  const [cases, setCases] = useState<DengueCase[]>([]);
  const [lastSyncTime, setLastSyncTime] = useState<Date>(new Date());
  const [newCasesCount, setNewCasesCount] = useState(0);

  const fetchWithRetry = async (url: string, options?: RequestInit) => {
    try {
      const response = await fetch(url, options);
      if (response.ok) return await response.json();
      return null;
    } catch (err) {
      return null;
    }
  };

  // Helper to resolve property names case-insensitively
  const getProp = (obj: any, keys: string[]): any => {
    if (!obj) return undefined;
    for (const key of keys) {
      if (key in obj) return obj[key];
      // Try exact lowercase match
      if (key.toLowerCase() in obj) return obj[key.toLowerCase()];
      // Case insensitive find
      const found = Object.keys(obj).find(k => k.toLowerCase() === key.toLowerCase());
      if (found) return obj[found];
    }
    return undefined;
  };

  const fetchCases = async () => {
    // Attempt fetches
    const n8nResponse = await fetch('/api/n8n/casos').catch(() => null);
    const nocoResponse = await fetch('/api/nocodb/casos_dengue').catch(() => null);
    
    let n8nData: any = null;
    let nocoData: any = null;
    let n8nSuccess = false;
    let nocoSuccess = false;

    if (n8nResponse && n8nResponse.ok) {
      n8nData = await n8nResponse.json().catch(() => null);
      n8nSuccess = true;
    }
    if (nocoResponse && nocoResponse.ok) {
      nocoData = await nocoResponse.json().catch(() => null);
      nocoSuccess = true;
    }

    // Se pelo menos um dos endpoints respondeu com sucesso
    if (n8nSuccess || nocoSuccess) {
      // Começamos compilando os itens crus
      let rawItems: any[] = [];
      const addedNocoIds = new Set<string>();
      
      const addIfUnique = (item: any, isNoco: boolean) => {
        if (!item) return;
        
        const itemAddr = String(getProp(item, ['endereco', 'Endereço', 'endereço', 'Endereco', 'address', 'street', 'Address']) || '').trim().toLowerCase();
        
        const isPlaceholder = !itemAddr || 
                            itemAddr.includes('não informado') || 
                            itemAddr.includes('nao informado') || 
                            itemAddr.includes('sem endereço') || 
                            itemAddr.includes('sem endereco');

        // Se já temos registros com endereços válidos capturados do NocoDB, não queremos poluir ou duplicar com placeholders vazios do webhook
        if (!isNoco && isPlaceholder && rawItems.some(x => {
          const xAddr = String(getProp(x, ['endereco', 'Endereço', 'endereço', 'Endereco', 'address', 'street', 'Address']) || '').toLowerCase();
          return xAddr && !xAddr.includes('não informado') && !xAddr.includes('nao informado');
        })) {
          return; 
        }

        const itemId = String(getProp(item, ['id', 'Id', 'ID', 'UUID']) || '').trim();
        if (itemId) {
          const exists = rawItems.some(existing => {
            const existingId = String(getProp(existing, ['id', 'Id', 'ID', 'UUID']) || '').trim();
            return existingId && existingId === itemId;
          });
          if (!exists) {
            rawItems.push(item);
            if (isNoco) addedNocoIds.add(itemId);
          }
        } else {
          // Se não há ID único, deduplicamos pelo endereço para evitar itens idênticos repetidos
          const existsByAddr = rawItems.some(existing => {
            const existingAddr = String(getProp(existing, ['endereco', 'Endereço', 'endereço', 'Endereco', 'address', 'street', 'Address']) || '').trim().toLowerCase();
            return existingAddr && existingAddr === itemAddr;
          });
          if (!existsByAddr) {
            rawItems.push(item);
          }
        }
      };

      if (nocoData) {
        if (Array.isArray(nocoData)) {
          nocoData.forEach(item => addIfUnique(item, true));
        } else if (typeof nocoData === 'object') {
          const list = nocoData.list || nocoData.records || nocoData.rows || nocoData.registros || nocoData.atividades || nocoData.data || [];
          if (Array.isArray(list)) {
            list.forEach(item => addIfUnique(item, true));
          }
        }
      }
      
      if (n8nData) {
        if (Array.isArray(n8nData)) {
          n8nData.forEach(item => addIfUnique(item, false));
        } else if (typeof n8nData === 'object') {
          const list = n8nData.list || n8nData.records || n8nData.rows || n8nData.registros || n8nData.atividades || n8nData.data || [];
          if (Array.isArray(list)) {
            list.forEach(item => addIfUnique(item, false));
          }
        }
      }

      // Adicionando console.log para inspecionar os itens crus capturados antes de mapear
      console.log("🔍 [fetchCases] rawItems compiled after smart merging:", rawItems);

      // Se conseguimos ler itens reais das tabelas, mapeamos e exibimos exatamente esses registros
      if (rawItems.length > 0) {
        // Objeto para registrar coordenadas já utilizadas nesta rodada de mapeamento
        const usedCoords: Record<string, number> = {};

        const mappedCases: DengueCase[] = rawItems.map((item: any, idx: number) => {
          // Extração resistente de latitude/longitude
          const addressVal = String(getProp(item, ['endereco', 'Endereço', 'endereço', 'Endereco', 'address', 'Address', 'street']) || '').trim();
          const addressLower = addressVal.toLowerCase();

          const rawLat = parseFloat(getProp(item, ['latitude', 'lat', 'Latitude', 'LATITUDE']) || 0);
          const rawLng = parseFloat(getProp(item, ['longitude', 'lng', 'Longitude', 'LONGITUDE']) || 0);
          
          let latitude = !isNaN(rawLat) && rawLat !== 0 ? rawLat : 0;
          let longitude = !isNaN(rawLng) && rawLng !== 0 ? rawLng : 0;
          
          // Se o endereço corresponder a um conhecido em mockData ou nos casos reais do NocoDB,
          // sobrescreve com pontos e coordenadas reais na malha urbana correta do bairro Vila Sumaré / Centro / Vila Nova,
          // posicionados nos pontos corretos de cada rua bem espaçados entre si para visibilidade.
          if (addressLower.includes('palmeiras')) {
            latitude = -21.8888;
            longitude = -51.8465;
          } else if (addressLower.includes('olavio') || addressLower.includes('bilac')) {
            latitude = -21.8895;
            longitude = -51.8482;
          } else if (addressLower.includes('florianopolis') || addressLower.includes('florianópolis')) {
            latitude = -21.8903;
            longitude = -51.8498;
          } else if (addressLower.includes('brasil')) {
            latitude = -21.8872;
            longitude = -51.8405;
          } else if (addressLower.includes('flores')) {
            latitude = -21.8890;
            longitude = -51.8382;
          } else if (latitude > -21.882 && latitude < -21.870) {
            // Corrige automaticamente coordenadas antigas salvas com erro no NocoDB que cairiam na área rural (-21.87)
            // Deslocando-as cerca de 1.4 km para o sul na malha urbana real (-21.889)
            latitude -= 0.0125;
          }

          if (latitude === 0 || longitude === 0) {
            // Dispersor determinístico baseado em ID ou endereço para evitar pontos sobrepostos no mar
            const itemId = getProp(item, ['id', 'Id', 'ID', 'UUID']) || idx;
            const hash = String(itemId + addressVal).split('').reduce((acc: number, char: string) => acc + char.charCodeAt(0), 0);
            const angle = (hash * 137.5) * (Math.PI / 180);
            const r = 0.002 + ((hash % 8) * 0.0009); // Distribui no raio da cidade
            latitude = -21.888 + r * Math.sin(angle);
            longitude = -51.844 + r * Math.cos(angle);
          } else {
            // Se as coordenadas forem válidas, mas idênticas a outro caso já processado, 
            // aplicamos um micro-jitter determinístico para espalhá-las ligeiramente (cerca de 20-30 metros) no mapa
            const coordKey = `${latitude.toFixed(5)},${longitude.toFixed(5)}`;
            if (usedCoords[coordKey] !== undefined) {
              const count = usedCoords[coordKey] + 1;
              usedCoords[coordKey] = count;
              
              // Distribuidor em espiral com base no número de duplicações encontradas
              const angle = count * 0.73; // Ângulo constante
              const distance = 0.00015 * Math.sqrt(count); // Distância proporcional
              latitude += distance * Math.cos(angle);
              longitude += distance * Math.sin(angle);
            } else {
              usedCoords[coordKey] = 0;
            }
          }

          // Resolução de status/tipo (Ex: N8N pode retornar tipo="confirmado" e status="Registrado")
          const rawStatusVal = String(getProp(item, ['status', 'Status']) || '').toLowerCase();
          const rawTipoVal = String(getProp(item, ['tipo', 'Tipo']) || '').toLowerCase();
          
          // Se 'status' no item for apenas operacional ("registrado", "pendente", "ok", "aguardando"), ignoramos ele para buscar a classificação
          const isOperationalOnly = rawStatusVal.includes('registra') || 
                                    rawStatusVal.includes('penden') || 
                                    rawStatusVal.includes('ok') || 
                                    rawStatusVal.includes('compromis') || 
                                    rawStatusVal.includes('aguard');
          
          let status = CaseStatus.SUSPECTED;
          let classificationText = '';
          
          if (rawStatusVal && !isOperationalOnly) {
            classificationText = rawStatusVal;
          } else if (rawTipoVal) {
            classificationText = rawTipoVal;
          } else if (rawStatusVal) {
            classificationText = rawStatusVal;
          } else {
            classificationText = 'suspeito';
          }

          if (classificationText.includes('confirm') || classificationText.includes('pos') || classificationText.includes('conf')) {
            status = CaseStatus.CONFIRMED;
          } else if (classificationText.includes('descart') || classificationText.includes('neg') || classificationText.includes('disc') || classificationText.includes('desc')) {
            status = CaseStatus.DISCARDED;
          }

          // Extração resistente de datas brasileiras (ex: "19/05" ou "2026-05-19")
          let registrationDate = new Date().toISOString().split('T')[0];
          const rawDate = getProp(item, ['data_registro', 'Data_registro', 'Data_Registro', 'data', 'date', 'created_at', 'registrationDate']);
          if (rawDate) {
            const dateStr = String(rawDate).trim();
            if (dateStr.includes('T')) {
              registrationDate = dateStr.split('T')[0];
            } else if (dateStr.includes('-')) {
              registrationDate = dateStr;
            } else if (dateStr.includes('/')) {
              const parts = dateStr.split('/');
              if (parts.length === 3) {
                const year = parts[2].length === 2 ? `20${parts[2]}` : parts[2];
                registrationDate = `${year}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
              } else if (parts.length === 2) {
                registrationDate = `2026-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
              }
            }
          }

          // Extração de hora
          let registrationTime = '00:00';
          const rawTime = getProp(item, ['Hora_registro', 'hora_registro', 'Hora_Registro', 'hora_Registro', 'hora', 'time', 'registrationTime', 'Hora_regist', 'hora_regist', 'horario', 'Horario']);
          if (rawTime) {
            const timeStr = String(rawTime).trim();
            if (timeStr.includes(':')) {
              const parts = timeStr.split(':');
              registrationTime = `${parts[0].padStart(2, '0')}:${parts[1].padStart(2, '0')}`;
            }
          }

          return {
            id: String(getProp(item, ['id', 'Id', 'ID', 'UUID']) || `case-${idx}-${Math.random().toString().substring(2,6)}`),
            address: String(getProp(item, ['endereco', 'Endereço', 'endereço', 'Endereco', 'address', 'Address', 'street']) || 'Sem endereço'),
            neighborhood: String(getProp(item, ['bairro', 'Bairro', 'neighborhood', 'Neighborhood']) || 'Centro'),
            latitude,
            longitude,
            operationalStatus: String(getProp(item, ['status_operacional', 'Status_Operacional', 'operationalStatus']) || 'registrado'),
            status,
            registrationDate,
            registrationTime,
            observations: String(getProp(item, ['observations', 'Observacoes', 'observacoes', 'notes', 'observacao']) || ''),
            agentName: String(getProp(item, ['agente', 'Agente', 'agentName', 'agent', 'nome']) || 'Thomaz Lino'),
            agentRole: String(getProp(item, ['cargo', 'Cargo', 'role', 'Role', 'agentRole']) || 'Agente de Campo')
          };
        });

        if (cases.length > 0 && mappedCases.length > cases.length) {
          const addedCount = mappedCases.length - cases.length;
          setNewCasesCount(prev => prev + addedCount);
        }
        
        setCases(mappedCases);
        setLastSyncTime(new Date());
        return;
      }
    }

    // Se falhar tudo ou não houver nada, só aí carrega o pre-cadastro mockup padrão
    setCases(initialCases);
    setLastSyncTime(new Date());
  };

  // Initial fetch
  useEffect(() => {
    fetchCases();
  }, []);

  // Reset new cases count when viewing notifications
  useEffect(() => {
    if (currentView === 'notifications') {
      setNewCasesCount(0);
    }
  }, [currentView]);

  return (
    <div className="flex h-screen bg-cyber-bg font-sans selection:bg-cyber-cyan/30 selection:text-white">
      <Sidebar 
        currentView={currentView} 
        onNavigate={setCurrentView} 
        newNotificationsCount={newCasesCount}
        onSync={fetchCases}
      />
      <Dashboard 
        currentView={currentView} 
        onNavigate={setCurrentView}
        cases={cases}
        onCasesUpdate={fetchCases}
        lastSync={lastSyncTime}
      />
    </div>
  );
}
