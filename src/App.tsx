/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Sidebar from './components/Sidebar';
import Dashboard from './components/Dashboard';
import { DengueCase, CaseStatus } from './types';
import { mockCases as initialCases } from './mockData';
import { parseRegistrationDateAndTime } from './utils/date';

export type View = 'overview' | 'map' | 'agents' | 'notifications' | 'new_case';

export default function App() {
  const [currentView, setCurrentView] = useState<View>('overview');
  const [cases, setCases] = useState<DengueCase[]>([]);
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState<Date>(new Date());
  const [newCasesCount, setNewCasesCount] = useState(0);
  const isFetchingRef = useRef(false);

  // Helper to resolve property names case-insensitively
  const getProp = (obj: any, keys: string[]): any => {
    if (!obj || typeof obj !== 'object') return undefined;
    for (const key of keys) {
      if (key in obj) return obj[key];
      if (key.toLowerCase() in obj) return obj[key.toLowerCase()];
      const found = Object.keys(obj).find(k => k.toLowerCase() === key.toLowerCase());
      if (found) return obj[found];
    }
    return undefined;
  };

  // Extract display string from primitive, object, or NocoDB relation array
  const extractEntityName = (val: any, extraKeys: string[] = []): string => {
    if (val === null || val === undefined) return '';
    if (typeof val === 'string' || typeof val === 'number') {
      return String(val).trim();
    }
    if (Array.isArray(val)) {
      const parts = val
        .map(item => extractEntityName(item, extraKeys))
        .filter(Boolean);
      return parts.join(', ');
    }
    if (typeof val === 'object') {
      const candidate = getProp(val, [
        ...extraKeys,
        'nome',
        'Nome',
        'name',
        'Name',
        'title',
        'Title',
        'label',
        'Label',
        'value',
        'Value',
      ]);
      if (candidate !== undefined && candidate !== null && typeof candidate !== 'object') {
        return String(candidate).trim();
      }
      const firstString = Object.values(val).find(
        v => typeof v === 'string' && v.trim().length > 0
      );
      if (typeof firstString === 'string') {
        return firstString.trim();
      }
    }
    return '';
  };

  const fetchCases = useCallback(async () => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;

    try {
      const nocoResponse = await fetch('/api/nocodb/casos_dengue').catch(() => null);

      let nocoData: any = null;
      let nocoSuccess = false;

      if (nocoResponse && nocoResponse.ok) {
        nocoData = await nocoResponse.json().catch(() => null);
        nocoSuccess = true;
      }

      if (nocoSuccess) {
        const rawItems: any[] = [];

        const addIfUnique = (item: any) => {
          if (!item) return;

          const itemAddr = String(getProp(item, ['endereco', 'Endereço', 'endereço', 'Endereco', 'address', 'street', 'Address']) || '').trim().toLowerCase();
          const itemId = String(getProp(item, ['id', 'Id', 'ID', 'UUID']) || '').trim();

          if (itemId) {
            const exists = rawItems.some(existing => {
              const existingId = String(getProp(existing, ['id', 'Id', 'ID', 'UUID']) || '').trim();
              return existingId && existingId === itemId;
            });
            if (!exists) {
              rawItems.push(item);
            }
          } else {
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
            nocoData.forEach(item => addIfUnique(item));
          } else if (typeof nocoData === 'object') {
            const list = nocoData.list || nocoData.records || nocoData.rows || nocoData.registros || nocoData.atividades || nocoData.data || [];
            if (Array.isArray(list)) {
              list.forEach(item => addIfUnique(item));
            }
          }
        }

        // Se conseguimos ler itens reais das tabelas, mapeamos e exibimos exatamente esses registros
        if (rawItems.length > 0) {
          // Objeto para registrar coordenadas já utilizadas nesta rodada de mapeamento
          const usedCoords: Record<string, number> = {};

          const mappedCases: DengueCase[] = rawItems.map((item: any, idx: number) => {
            // Extração fiel de latitude/longitude reais do NocoDB (aceita vírgula decimal)
            const addressVal = String(getProp(item, ['endereco', 'Endereço', 'endereço', 'Endereco', 'address', 'Address', 'street']) || '').trim();

            const rawLatVal = getProp(item, ['latitude', 'lat', 'Latitude', 'LATITUDE']);
            const rawLngVal = getProp(item, ['longitude', 'lng', 'Longitude', 'LONGITUDE']);

            const latStr = rawLatVal !== undefined && rawLatVal !== null ? String(rawLatVal).trim().replace(',', '.') : '';
            const lngStr = rawLngVal !== undefined && rawLngVal !== null ? String(rawLngVal).trim().replace(',', '.') : '';

            const parsedLat = latStr !== '' ? Number(latStr) : NaN;
            const parsedLng = lngStr !== '' ? Number(lngStr) : NaN;

            const hasValidDbCoords =
              Number.isFinite(parsedLat) &&
              Number.isFinite(parsedLng) &&
              parsedLat !== 0 &&
              parsedLng !== 0;

            let latitude: number;
            let longitude: number;
            let markerLatitude: number;
            let markerLongitude: number;
            let rawLatitude: string | undefined;
            let rawLongitude: string | undefined;

            if (!hasValidDbCoords) {
              // Fallback determinístico apenas quando lat ou lng forem vazias, zero ou inválidas
              const itemId = getProp(item, ['id', 'Id', 'ID', 'UUID']) || idx;
              const hash = String(itemId + addressVal).split('').reduce((acc: number, char: string) => acc + char.charCodeAt(0), 0);
              const angle = (hash * 137.5) * (Math.PI / 180);
              const r = 0.002 + ((hash % 8) * 0.0009);
              latitude = -21.888 + r * Math.sin(angle);
              longitude = -51.844 + r * Math.cos(angle);
              markerLatitude = latitude;
              markerLongitude = longitude;
            } else {
              // Mantém latitude/longitude exatamente como vieram do NocoDB
              latitude = parsedLat;
              longitude = parsedLng;
              rawLatitude = latStr;
              rawLongitude = lngStr;
              markerLatitude = parsedLat;
              markerLongitude = parsedLng;

              // Se houver dois registros com exatamente as mesmas coordenadas,
              // aplicamos micro-jitter SOMENTE na posição visual do marcador
              const coordKey = `${latStr},${lngStr}`;
              if (usedCoords[coordKey] !== undefined) {
                const count = usedCoords[coordKey] + 1;
                usedCoords[coordKey] = count;

                const angle = count * 0.73;
                const distance = 0.00015 * Math.sqrt(count);
                markerLatitude += distance * Math.cos(angle);
                markerLongitude += distance * Math.sin(angle);
              } else {
                usedCoords[coordKey] = 0;
              }
            }

            // Resolução de status/tipo
            const rawStatusVal = String(getProp(item, ['status', 'Status']) || '').toLowerCase();
            const rawTipoVal = String(getProp(item, ['tipo', 'Tipo']) || '').toLowerCase();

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

            const rawDate = getProp(item, ['data_registro', 'Data_registro', 'Data_Registro', 'data', 'date', 'created_at', 'registrationDate']);
            const rawTime = getProp(item, ['Hora_registro', 'hora_registro', 'Hora_Registro', 'hora_Registro', 'hora', 'time', 'registrationTime', 'Hora_regist', 'hora_regist', 'horario', 'Horario']);
            const { registrationDate, registrationTime } = parseRegistrationDateAndTime(rawDate, rawTime);

            const isValidTextName = (val: unknown): val is string => {
              if (typeof val !== 'string') return false;
              const trimmed = val.trim();
              if (!trimmed) return false;
              if (/^-?\d+([.,]\d+)?$/.test(trimmed)) return false;
              return true;
            };

            const extractRelationAgentName = (val: any): string => {
              if (val === null || val === undefined || typeof val === 'number' || typeof val === 'boolean') {
                return '';
              }
              if (Array.isArray(val)) {
                const names = val
                  .map(entry =>
                    typeof entry === 'object' && entry !== null
                      ? extractRelationAgentName(entry)
                      : isValidTextName(entry)
                        ? entry.trim()
                        : ''
                  )
                  .filter(Boolean);
                return names.join(', ');
              }
              if (typeof val === 'object') {
                const candidate = getProp(val, [
                  'nome',
                  'Nome',
                  'nome_agente',
                  'Nome_Agente',
                  'agente_nome',
                  'name',
                  'Name',
                  'title',
                  'Title',
                  'label',
                  'Label',
                  'value',
                  'Value',
                ]);
                if (isValidTextName(candidate)) {
                  return candidate.trim();
                }
                if (candidate && typeof candidate === 'object') {
                  return extractRelationAgentName(candidate);
                }
              }
              return '';
            };

            const resolveAgentName = (): string => {
              // 1. Campo de texto 'agente_nome'
              const agenteNomeText = getProp(item, ['agente_nome']);
              if (isValidTextName(agenteNomeText)) {
                return agenteNomeText.trim();
              }

              // 2. Objeto de relação com nome (agente.nome, agentes_saude.nome ou parecido)
              const relationKeys = [
                'agente',
                'Agente',
                'agentes_saude',
                'Agentes_Saude',
                'agente_saude',
                'Agente_Saude',
                'agentes',
                'Agentes',
                'agent',
                'Agent',
              ];
              for (const key of relationKeys) {
                const relVal = getProp(item, [key]);
                if (relVal && typeof relVal === 'object') {
                  const relName = extractRelationAgentName(relVal);
                  if (relName) return relName;
                }
              }
              if (item && typeof item === 'object') {
                for (const [k, v] of Object.entries(item)) {
                  if (v && typeof v === 'object' && k.toLowerCase().includes('agent')) {
                    const relName = extractRelationAgentName(v);
                    if (relName) return relName;
                  }
                }
              }

              // 3. String não vazia em 'agente' ou 'Agente'
              const directAgent = getProp(item, ['agente', 'Agente']);
              if (isValidTextName(directAgent)) {
                return directAgent.trim();
              }

              return 'Agente não identificado';
            };

            const extractedNeighborhood = extractEntityName(
              getProp(item, ['bairro', 'Bairro', 'neighborhood', 'Neighborhood']),
              ['nome_bairro', 'bairro']
            );
            const resolvedAgentName = resolveAgentName();

            return {
              id: String(getProp(item, ['id', 'Id', 'ID', 'UUID']) || `case-${idx}-${Math.random().toString().substring(2,6)}`),
              address: addressVal || 'Sem endereço',
              neighborhood: extractedNeighborhood || 'Sem bairro informado',
              latitude,
              longitude,
              markerLatitude,
              markerLongitude,
              rawLatitude,
              rawLongitude,
              operationalStatus: String(getProp(item, ['status_operacional', 'Status_Operacional', 'operationalStatus']) || 'registrado'),
              status,
              registrationDate,
              registrationTime,
              observations: String(getProp(item, ['observations', 'Observacoes', 'observacoes', 'notes', 'observacao']) || ''),
              agentName: resolvedAgentName,
              agentRole: String(getProp(item, ['cargo', 'Cargo', 'role', 'Role', 'agentRole']) || 'Agente de Campo')
            };
          });

          setCases(prevCases => {
            if (prevCases.length > 0 && mappedCases.length > prevCases.length) {
              const addedCount = mappedCases.length - prevCases.length;
              setNewCasesCount(prev => prev + addedCount);
            }
            return mappedCases;
          });
          setIsDemoMode(false);
          setLastSyncTime(new Date());
          return;
        }
      }

      // Se falhar tudo ou não houver nada, carrega dados de exemplo em modo demonstração
      setCases(initialCases);
      setIsDemoMode(true);
      setLastSyncTime(new Date());
    } finally {
      isFetchingRef.current = false;
    }
  }, []);

  // Initial fetch
  useEffect(() => {
    fetchCases();
  }, [fetchCases]);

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
        cases={cases}
      />
      <Dashboard 
        currentView={currentView} 
        onNavigate={setCurrentView}
        cases={cases}
        onCasesUpdate={fetchCases}
        lastSync={lastSyncTime}
      />
      {isDemoMode && (
        <div className="fixed bottom-3 right-3 z-[3000] pointer-events-none bg-[#111820]/90 border border-[#1e2530] text-[#8899aa] text-[10px] font-mono px-2.5 py-1 rounded">
          Modo demonstração: dados de exemplo
        </div>
      )}
    </div>
  );
}
