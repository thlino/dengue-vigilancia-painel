import React, { useEffect, useState, useMemo } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap, Polygon } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import 'leaflet.heat';
import { DengueCase, CaseStatus } from '../types';
import { AlertTriangle, Clock, CheckCircle2, User, Calendar, Flame, Plus, Minus, Download, Filter, Search, Trash2, X, ChevronRight, History, ClipboardList, Shield, Map as MapIcon, Share2, Printer, MapPin } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { CIDADE_CENTRO, isWithinCityRadius } from '../config';
import { getSaoPauloDateString, formatTimeHHmm } from '../utils/date';
import { calcularNivelRiscoBairro } from '../utils/risco';
import agentEmblemImg from '../assets/images/agent_dengue_emblem_1797273834334.jpg';

// Fix for default marker icons in Leaflet with build tools
// @ts-ignore
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
// @ts-ignore
import markerIcon from 'leaflet/dist/images/marker-icon.png';
// @ts-ignore
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

// @ts-ignore
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

interface CaseMapProps {
  cases: DengueCase[];
  onMapClick?: (lat: number, lng: number) => void;
  pickerLocation?: [number, number] | null;
}

// Heatmap layer component
function HeatmapLayer({ points }: { points: [number, number, number][] }) {
  const map = useMap();

  useEffect(() => {
    // @ts-ignore
    const heatLayer = L.heatLayer(points, {
      radius: 30,
      blur: 20,
      maxZoom: 17,
      gradient: {
        0.4: '#00ff9d', // Verde (Descartado)
        0.6: '#f59e0b', // Amarelo (Suspeito)
        1.0: '#ff3e3e'  // Vermelho (Confirmado)
      }
    }).addTo(map);

    return () => {
      map.removeLayer(heatLayer);
    };
  }, [map, points]);

  return null;
}

// Custom Zoom Controls
function ZoomControls() {
  const map = useMap();

  return (
    <div className="absolute top-1/2 -translate-y-1/2 right-4 flex flex-col gap-3 z-[1000]">
      <button 
        onClick={() => map.zoomIn()}
        className="group relative w-10 h-10 bg-black/90 backdrop-blur-xl border border-cyber-cyan/40 rounded-xl flex items-center justify-center text-cyber-cyan hover:bg-cyber-cyan hover:text-black hover:border-cyber-cyan transition-all shadow-[0_0_15px_rgba(0,242,255,0.2)] active:scale-90"
      >
        <Plus className="w-5 h-5" />
        <div className="absolute right-full mr-3 px-3 py-2 bg-black/95 backdrop-blur-md border border-cyber-cyan/30 rounded-lg text-white text-[10px] font-bold uppercase tracking-widest pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap shadow-2xl">
          Aumentar Zoom
          <div className="text-[8px] text-cyber-cyan font-medium normal-case tracking-normal mt-0.5 opacity-70">Aproxima a visão do mapa para detalhes</div>
          <div className="absolute top-1/2 -translate-y-1/2 left-full w-2 h-2 bg-black rotate-45 border-r border-t border-cyber-cyan/30 -ml-1" />
        </div>
      </button>
      <button 
        onClick={() => map.zoomOut()}
        className="group relative w-10 h-10 bg-black/90 backdrop-blur-xl border border-cyber-cyan/40 rounded-xl flex items-center justify-center text-cyber-cyan hover:bg-cyber-cyan hover:text-black hover:border-cyber-cyan transition-all shadow-[0_0_15px_rgba(0,242,255,0.2)] active:scale-90"
      >
        <Minus className="w-5 h-5" />
        <div className="absolute right-full mr-3 px-3 py-2 bg-black/95 backdrop-blur-md border border-cyber-cyan/30 rounded-lg text-white text-[10px] font-bold uppercase tracking-widest pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap shadow-2xl">
          Diminuir Zoom
          <div className="text-[8px] text-cyber-cyan font-medium normal-case tracking-normal mt-0.5 opacity-70">Afasta a visão para panorama geral</div>
          <div className="absolute top-1/2 -translate-y-1/2 left-full w-2 h-2 bg-black rotate-45 border-r border-t border-cyber-cyan/30 -ml-1" />
        </div>
      </button>
    </div>
  );
}

// Map Events Handler
function MapEvents({ onMapClick }: { onMapClick?: (lat: number, lng: number) => void }) {
  const map = useMap();
  
  useEffect(() => {
    if (!onMapClick) return;
    
    const handleClick = (e: L.LeafletMouseEvent) => {
      onMapClick(e.latlng.lat, e.latlng.lng);
    };

    map.on('click', handleClick);
    return () => {
      map.off('click', handleClick);
    };
  }, [map, onMapClick]);

  return null;
}

function FitMapBounds({ cases }: { cases: DengueCase[] }) {
  const map = useMap();
  
  useEffect(() => {
    if (cases.length > 0) {
      const validPoints = cases.filter(c => c.latitude !== 0 && c.longitude !== 0);
      if (validPoints.length > 0) {
        const bounds = L.latLngBounds(
          validPoints.map(c => [c.markerLatitude ?? c.latitude, c.markerLongitude ?? c.longitude] as [number, number])
        );
        map.fitBounds(bounds, { padding: [50, 50], maxZoom: 16 });
      }
    }
  }, [cases, map]);
  
  return null;
}

export default function CaseMap({ cases, onMapClick, pickerLocation }: CaseMapProps) {
  const [selectedStatuses, setSelectedStatuses] = useState<CaseStatus[]>([
    CaseStatus.CONFIRMED,
    CaseStatus.SUSPECTED,
    CaseStatus.DISCARDED
  ]);
  const [selectedAgents, setSelectedAgents] = useState<string[]>([]);
  const [selectedNeighborhoodsFilter, setSelectedNeighborhoodsFilter] = useState<string[]>([]);
  const [dateRange, setDateRange] = useState({ start: '', end: '' });
  const [agentSearch, setAgentSearch] = useState('');
  const [neighborhoodSearch, setNeighborhoodSearch] = useState('');
  const [selectedNeighborhood, setSelectedNeighborhood] = useState<string | null>(null);
  const [selectedCase, setSelectedCase] = useState<DengueCase | null>(null);
  const [streetSearch, setStreetSearch] = useState('');
  const [showHighRiskOnly, setShowHighRiskOnly] = useState(false);
  const [showHeatMap, setShowHeatMap] = useState(false);
  const [showExtraFilters, setShowExtraFilters] = useState(false);
  const [showDateFilter, setShowDateFilter] = useState(false);

  const normalizeNeighborhood = (name: string) =>
    (name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();

  const highRiskNeighborhoods = useMemo(() => {
    const stats: Record<string, number> = {};
    cases.forEach(c => {
      if (c.status === CaseStatus.CONFIRMED || c.status === CaseStatus.SUSPECTED) {
        const key = normalizeNeighborhood(c.neighborhood);
        if (key) {
          stats[key] = (stats[key] || 0) + 1;
        }
      }
    });
    return Object.entries(stats)
      .filter(([_, count]) => calcularNivelRiscoBairro(count) === 'ALTA')
      .map(([key]) => key);
  }, [cases]);

  const defaultCenter: [number, number] = [CIDADE_CENTRO.lat, CIDADE_CENTRO.lng];

  const { uniqueAgents, filteredUniqueAgents } = useMemo(() => {
    const agents = Array.from(new Set(cases.map(c => c.agentName))).sort();
    return {
      uniqueAgents: agents,
      filteredUniqueAgents: agents.filter(agent => 
        agent.toLowerCase().includes(agentSearch.toLowerCase())
      )
    };
  }, [cases, agentSearch]);

  const { uniqueNeighborhoods, filteredUniqueNeighborhoods } = useMemo(() => {
    const neighborhoods = Array.from(new Set(cases.map(c => c.neighborhood))).sort();
    return {
      uniqueNeighborhoods: neighborhoods,
      filteredUniqueNeighborhoods: neighborhoods.filter(nb => 
        nb.toLowerCase().includes(neighborhoodSearch.toLowerCase())
      )
    };
  }, [cases, neighborhoodSearch]);

  const timelineCases = selectedNeighborhood 
    ? cases.filter(c => c.neighborhood === selectedNeighborhood)
           .sort((a, b) => {
             const timeA = formatTimeHHmm(a.registrationTime);
             const timeB = formatTimeHHmm(b.registrationTime);
             return `${b.registrationDate} ${timeB}`.localeCompare(`${a.registrationDate} ${timeA}`);
           })
    : [];

  const toggleStatus = (status: CaseStatus) => {
    setSelectedStatuses(prev => {
      const isSelected = prev.some(s => String(s).toLowerCase() === String(status).toLowerCase());
      if (isSelected) {
        return prev.filter(s => String(s).toLowerCase() !== String(status).toLowerCase());
      } else {
        return [...prev, status];
      }
    });
  };

  const toggleAgent = (agent: string) => {
    setSelectedAgents(prev => 
      prev.includes(agent) 
        ? prev.filter(a => a !== agent) 
        : [...prev, agent]
    );
  };

  const toggleNeighborhoodFilter = (neighborhood: string) => {
    setSelectedNeighborhoodsFilter(prev => 
      prev.includes(neighborhood) 
        ? prev.filter(n => n !== neighborhood) 
        : [...prev, neighborhood]
    );
  };

  const filteredCases = cases.filter(c => {
    const statusMatch = selectedStatuses.length === 0 || selectedStatuses.some(s => String(s).toLowerCase() === String(c.status).toLowerCase());
    const agentMatch = selectedAgents.length === 0 || selectedAgents.includes(c.agentName);
    const neighborhoodMatch = selectedNeighborhoodsFilter.length === 0 || selectedNeighborhoodsFilter.includes(c.neighborhood);
    const streetMatch = !streetSearch || (c.address || '').toLowerCase().includes(streetSearch.toLowerCase());
    
    let dateMatch = true;
    if (dateRange.start) {
      dateMatch = dateMatch && c.registrationDate >= dateRange.start;
    }
    if (dateRange.end) {
      dateMatch = dateMatch && c.registrationDate <= dateRange.end;
    }

    const riskMatch = !showHighRiskOnly || highRiskNeighborhoods.includes(normalizeNeighborhood(c.neighborhood));
    
    // Valid coordinates filter
    const hasValidCoords = c.latitude !== 0 && c.longitude !== 0;

    return statusMatch && agentMatch && neighborhoodMatch && streetMatch && dateMatch && riskMatch && hasValidCoords;
  });

  const exportToCSV = () => {
    if (filteredCases.length === 0) return;

    const headers = ['ID', 'Endereço', 'Bairro', 'Status', 'Data Registro', 'Hora Registro', 'Agente', 'Observações'];
    const csvRows = [
      headers.join(','),
      ...filteredCases.map(c => [
        c.id,
        `"${c.address.replace(/"/g, '""')}"`,
        `"${c.neighborhood.replace(/"/g, '""')}"`,
        c.status,
        c.registrationDate,
        formatTimeHHmm(c.registrationTime),
        `"${c.agentName.replace(/"/g, '""')}"`,
        `"${(c.observations || '').replace(/"/g, '""')}"`
      ].join(','))
    ];

    const csvContent = csvRows.join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `casos_vigilancia_${getSaoPauloDateString(new Date())}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Points for heatmap [lat, lng, intensity]
  const heatPoints: [number, number, number][] = filteredCases.map(c => {
    let intensity = 0.4;
    if (c.status === CaseStatus.CONFIRMED) intensity = 1.0;
    else if (c.status === CaseStatus.SUSPECTED) intensity = 0.6;
    else if (c.status === CaseStatus.DISCARDED) intensity = 0.4;
    return [c.markerLatitude ?? c.latitude, c.markerLongitude ?? c.longitude, intensity];
  });

  const getStatusColor = (status: string) => {
    const s = String(status).toLowerCase();
    if (s === 'confirmado' || s === 'confirmed') return '#ff3e3e';
    if (s === 'suspeito' || s === 'suspected') return '#f59e0b';
    if (s === 'descartado' || s === 'discarded') return '#00ff9d';
    return '#94a3b8';
  };

  const createCustomIcon = (color: string) => {
    return L.divIcon({
      className: 'custom-div-icon',
      html: `<div style="background-color: ${color}; width: 12px; height: 12px; border-radius: 50%; border: 2px solid #0b0d17; box-shadow: 0 0 10px ${color}80;"></div>`,
      iconSize: [12, 12],
      iconAnchor: [6, 6]
    });
  };

  const StatusIcon = ({ status }: { status: CaseStatus }) => {
    switch (status) {
      case CaseStatus.CONFIRMED: return <AlertTriangle className="w-4 h-4 text-cyber-red" />;
      case CaseStatus.SUSPECTED: return <Clock className="w-4 h-4 text-amber-500" />;
      case CaseStatus.DISCARDED: return <CheckCircle2 className="w-4 h-4 text-cyber-green" />;
      default: return null;
    }
  };

  const confirmedTotal = cases.filter(c => c.status === CaseStatus.CONFIRMED).length;
  const suspectedTotal = cases.filter(c => c.status === CaseStatus.SUSPECTED).length;
  const discardedTotal = cases.filter(c => c.status === CaseStatus.DISCARDED).length;

  const mapCenter = useMemo(() => {
    const validCase = cases.find(c => c.latitude !== 0 && c.longitude !== 0);
    return validCase
      ? [validCase.markerLatitude ?? validCase.latitude, validCase.markerLongitude ?? validCase.longitude] as [number, number]
      : defaultCenter;
  }, [cases]);

  return (
    <div className="w-full h-full rounded-2xl overflow-hidden border border-cyber-border shadow-2xl relative">
      <MapContainer 
        center={mapCenter} 
        zoom={13} 
        scrollWheelZoom={true}
        className="cyber-dark-map"
        style={{ height: '100%', width: '100%', background: '#0b0d17' }}
        zoomControl={false}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <MapEvents onMapClick={onMapClick} />
        <FitMapBounds cases={filteredCases} />

        {pickerLocation && (
          <Marker 
            position={pickerLocation}
            icon={createCustomIcon('#00e5ff')}
          >
            <Popup>
              <div className="text-[10px] font-bold uppercase text-cyber-cyan">Local Selecionado</div>
            </Popup>
          </Marker>
        )}
        
        {showHeatMap ? (
          <HeatmapLayer points={heatPoints} />
        ) : (
          filteredCases.map((dengueCase) => {
            const cleanTime = formatTimeHHmm(dengueCase.registrationTime);
            const outsideCity = !isWithinCityRadius(dengueCase.latitude, dengueCase.longitude);
            return (
              <Marker 
                key={dengueCase.id} 
                position={[dengueCase.markerLatitude ?? dengueCase.latitude, dengueCase.markerLongitude ?? dengueCase.longitude]}
                icon={createCustomIcon(getStatusColor(dengueCase.status))}
                eventHandlers={{
                  click: () => {
                    setSelectedCase(dengueCase);
                    setSelectedNeighborhood(null); // Clear neighborhood timeline if case detail is opened
                  }
                }}
              >
                <Popup className="cyber-popup">
                  <div className="p-1 min-w-[180px] text-white">
                    <div className="flex items-center gap-2 mb-2 border-b border-cyber-border pb-2">
                      <StatusIcon status={dengueCase.status} />
                      <span className="text-[9px] font-black uppercase tracking-widest">
                        {dengueCase.status}
                      </span>
                    </div>
                    
                    <h4 className="text-xs font-bold mb-1 uppercase tracking-tight">{dengueCase.address}</h4>
                    <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest mb-2">
                      {dengueCase.neighborhood}
                    </p>
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2">
                        <Calendar className="w-3 h-3 text-cyber-cyan" />
                        <span className="text-[9px] font-medium">{dengueCase.registrationDate}{cleanTime ? ` - ${cleanTime}` : ''}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <MapPin className="w-3 h-3 text-cyber-cyan" />
                        <span className="text-[9px] font-mono">
                          {dengueCase.rawLatitude ?? dengueCase.latitude}, {dengueCase.rawLongitude ?? dengueCase.longitude}
                        </span>
                      </div>
                      <div className="flex flex-col gap-0.5">
                        <div className="flex items-center gap-2">
                          <User className="w-3 h-3 text-cyber-cyan" />
                          <span className="text-[9px] font-medium">{dengueCase.agentName}</span>
                        </div>
                        {dengueCase.agentRole && (
                          <div className="flex items-center gap-2 ml-5">
                            <span className="text-[7px] text-slate-500 uppercase tracking-[0.1em] font-black">{dengueCase.agentRole}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    {outsideCity && (
                      <div className="mt-2 p-1.5 bg-amber-500/15 border border-amber-500/40 rounded text-[8px] text-amber-300 font-bold">
                        Coordenada fora da cidade, conferir endereço
                      </div>
                    )}

                    {dengueCase.observations && (
                      <div className="mt-2 p-1.5 bg-black/30 rounded border border-cyber-border/50">
                        <p className="text-[8px] text-slate-500 italic leading-tight">
                           "{dengueCase.observations}"
                        </p>
                      </div>
                    )}
                  </div>
                </Popup>
              </Marker>
            );
          })
        )}
        <ZoomControls />
      </MapContainer>
      
      {/* HUD & Filter Overlay */}
      <div className="absolute top-4 left-4 flex flex-col gap-2.5 z-[1000] w-full max-w-[90%] sm:max-w-[380px]">
        {/* Street Search Bar */}
        <div className="relative group w-full">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 group-focus-within:text-cyber-cyan transition-colors" />
          <input 
            type="text"
            placeholder="PESQUISAR POR RUA / LOGRADOURO..."
            value={streetSearch}
            onChange={(e) => setStreetSearch(e.target.value)}
            className="w-full bg-black/85 backdrop-blur-md border border-cyber-border rounded-xl py-2 pl-9 pr-9 text-[10px] text-white outline-none focus:border-cyber-cyan focus:bg-black/95 transition-all uppercase font-bold tracking-widest placeholder:text-slate-600 shadow-2xl"
            id="map-street-search"
          />
          {streetSearch ? (
            <button 
              onClick={() => setStreetSearch('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-cyber-red transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : (
            <div className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[8px] text-slate-600 font-bold uppercase pointer-events-none tracking-widest">
              BUSCAR
            </div>
          )}
        </div>

        <div className="bg-black/80 backdrop-blur-md border border-cyber-border p-2 rounded-xl flex items-center gap-2 flex-wrap shadow-xl">
          <button 
            onClick={() => setShowHeatMap(!showHeatMap)}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-widest border transition-all ${
              showHeatMap 
                ? 'bg-cyber-cyan/20 border-cyber-cyan text-cyber-cyan shadow-[0_0_10px_rgba(0,242,255,0.2)]' 
                : 'bg-transparent border-cyber-border text-slate-400 hover:text-white'
            }`}
          >
            <Flame className={`w-3 h-3 ${showHeatMap ? 'animate-pulse' : ''}`} />
            <span className="hidden sm:inline">Modo Heatmap</span>
          </button>
          
          <div className="w-px h-4 bg-cyber-border mx-1" />

          <button 
            onClick={() => setShowHighRiskOnly(!showHighRiskOnly)}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-widest border transition-all ${
              showHighRiskOnly 
                ? 'bg-cyber-red/20 border-cyber-red text-cyber-red shadow-[0_0_10px_rgba(255,62,62,0.2)]' 
                : 'bg-transparent border-cyber-border text-slate-400 hover:text-white'
            }`}
          >
            <AlertTriangle className={`w-3 h-3 ${showHighRiskOnly ? 'animate-bounce' : ''}`} />
            <span className="hidden sm:inline">Zonas de Risco</span>
            {highRiskNeighborhoods.length > 0 && !showHighRiskOnly && (
              <span className="w-2 h-2 rounded-full bg-cyber-red animate-ping" />
            )}
          </button>
          
          <div className="w-px h-4 bg-cyber-border mx-1" />

          <button 
            onClick={() => {
              setShowExtraFilters(!showExtraFilters);
              setShowDateFilter(false);
            }}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-widest border transition-all ${
              showExtraFilters || selectedAgents.length > 0 || selectedNeighborhoodsFilter.length > 0
                ? 'bg-cyber-cyan/20 border-cyber-cyan text-cyber-cyan shadow-[0_0_10px_rgba(0,242,255,0.2)]' 
                : 'bg-transparent border-cyber-border text-slate-400 hover:text-white'
            }`}
          >
            <Filter className="w-3 h-3" />
            <span className="hidden sm:inline">Bairros/Agentes</span>
            {(selectedAgents.length > 0 || selectedNeighborhoodsFilter.length > 0) && (
              <span className="w-2 h-2 rounded-full bg-cyber-cyan animate-ping" />
            )}
          </button>

          <div className="w-px h-4 bg-cyber-border mx-1" />

          <button 
            onClick={() => {
              setShowDateFilter(!showDateFilter);
              setShowExtraFilters(false);
            }}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-widest border transition-all ${
              showDateFilter || dateRange.start || dateRange.end
                ? 'bg-cyber-cyan/20 border-cyber-cyan text-cyber-cyan shadow-[0_0_10px_rgba(0,242,255,0.2)]' 
                : 'bg-transparent border-cyber-border text-slate-400 hover:text-white'
            }`}
          >
            <Calendar className="w-3 h-3" />
            <span className="hidden sm:inline">Período</span>
            {(dateRange.start || dateRange.end) && (
              <span className="w-2 h-2 rounded-full bg-cyber-cyan animate-ping" />
            )}
          </button>

          <div className="w-px h-4 bg-cyber-border mx-1" />
          
          <div className="flex gap-2">
            <button 
              onClick={() => toggleStatus(CaseStatus.CONFIRMED)}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-widest border transition-all ${
                selectedStatuses.some(s => String(s).toLowerCase() === 'confirmado') 
                  ? 'bg-cyber-red/20 border-cyber-red text-cyber-red' 
                  : 'bg-transparent border-cyber-border text-slate-600'
              }`}
            >
              <span className="hidden xs:inline">Confirmado</span>
              <span className="xs:hidden">C</span>
              <span className={`px-1.5 py-0.5 rounded-md text-[8px] font-black ${
                selectedStatuses.some(s => String(s).toLowerCase() === 'confirmado') ? 'bg-cyber-red/30 text-white' : 'bg-slate-800 text-slate-500'
              }`}>
                {confirmedTotal}
              </span>
            </button>
            <button 
              onClick={() => toggleStatus(CaseStatus.SUSPECTED)}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-widest border transition-all ${
                selectedStatuses.some(s => String(s).toLowerCase() === 'suspeito') 
                  ? 'bg-amber-500/20 border-amber-500 text-amber-500' 
                  : 'bg-transparent border-cyber-border text-slate-600'
              }`}
            >
              <span className="hidden xs:inline">Suspeito</span>
              <span className="xs:hidden">S</span>
              <span className={`px-1.5 py-0.5 rounded-md text-[8px] font-black ${
                selectedStatuses.some(s => String(s).toLowerCase() === 'suspeito') ? 'bg-amber-500/30 text-white' : 'bg-slate-800 text-slate-500'
              }`}>
                {suspectedTotal}
              </span>
            </button>
            <button 
              onClick={() => toggleStatus(CaseStatus.DISCARDED)}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-widest border transition-all ${
                selectedStatuses.some(s => String(s).toLowerCase() === 'descartado') 
                  ? 'bg-cyber-green/20 border-cyber-green text-cyber-green' 
                  : 'bg-transparent border-cyber-border text-slate-600'
              }`}
            >
              <span className="hidden xs:inline">Descartado</span>
              <span className="xs:hidden">D</span>
              <span className={`px-1.5 py-0.5 rounded-md text-[8px] font-black ${
                selectedStatuses.some(s => String(s).toLowerCase() === 'descartado') ? 'bg-cyber-green/30 text-white' : 'bg-slate-800 text-slate-500'
              }`}>
                {discardedTotal}
              </span>
            </button>
          </div>
          
          <div className="w-px h-4 bg-cyber-border mx-1" />

          <button 
            onClick={exportToCSV}
            className="group relative w-8 h-8 flex items-center justify-center rounded-lg bg-cyber-cyan/10 border border-cyber-cyan/30 text-cyber-cyan hover:bg-cyber-cyan/20 hover:border-cyber-cyan transition-all"
          >
            <Download className="w-3.5 h-3.5 group-hover:scale-110 transition-transform" />
            <div className="absolute bottom-full mb-3 left-1/2 -translate-x-1/2 px-3 py-2 bg-black/95 backdrop-blur-md border border-cyber-cyan/30 rounded-lg text-white text-[10px] font-bold uppercase tracking-widest pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap shadow-2xl z-[1100]">
              Exportar para CSV
              <div className="text-[8px] text-cyber-cyan font-medium normal-case tracking-normal mt-0.5 opacity-70">Baixa a lista de casos filtrados em formato de planilha</div>
              <div className="absolute top-full -translate-y-1/2 left-1/2 -translate-x-1/2 w-2 h-2 bg-black rotate-45 border-r border-b border-cyber-cyan/30 -mt-1" />
            </div>
          </button>
        </div>

        {/* Extra Filters Panel */}
        <AnimatePresence>
          {showExtraFilters && (
            <motion.div 
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="bg-black/90 backdrop-blur-xl border border-cyber-border rounded-xl p-4 flex flex-col gap-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black text-cyber-cyan uppercase tracking-[0.2em]">Filtros_Avançados</span>
                <button 
                  onClick={() => {
                    setSelectedAgents([]);
                    setSelectedNeighborhoodsFilter([]);
                    setDateRange({ start: '', end: '' });
                    setAgentSearch('');
                    setNeighborhoodSearch('');
                  }}
                  className="text-[8px] font-bold text-slate-500 hover:text-cyber-red uppercase tracking-widest flex items-center gap-1 transition-colors"
                >
                  <Trash2 className="w-2.5 h-2.5" /> Limpar Filtros
                </button>
              </div>

              {/* Neighborhood Filter */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[8px] font-black text-slate-500 uppercase tracking-widest flex items-center gap-1.5">
                    <MapPin className="w-2.5 h-2.5" /> Filtrar_Bairro
                    {selectedNeighborhoodsFilter.length > 0 && (
                      <span className="text-cyber-cyan ml-1">({selectedNeighborhoodsFilter.length})</span>
                    )}
                  </label>
                  <div className="flex gap-2">
                    <button 
                      onClick={() => setSelectedNeighborhoodsFilter(uniqueNeighborhoods)}
                      className="text-[7px] font-bold text-cyber-cyan hover:text-cyber-cyan/80 uppercase transition-all"
                    >
                      Todos
                    </button>
                    <button 
                      onClick={() => setSelectedNeighborhoodsFilter([])}
                      className="text-[7px] font-bold text-slate-500 hover:text-white uppercase transition-all"
                    >
                      Limpar
                    </button>
                  </div>
                </div>
                
                <div className="relative group">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-500 group-focus-within:text-cyber-cyan transition-colors" />
                  <input 
                    type="text"
                    placeholder="PESQUISAR BAIRROS..."
                    value={neighborhoodSearch}
                    onChange={(e) => setNeighborhoodSearch(e.target.value)}
                    className="w-full bg-black/60 border border-cyber-border/50 rounded-lg py-2 pl-8 pr-8 text-[10px] text-white outline-none focus:border-cyber-cyan focus:bg-black/80 transition-all uppercase font-bold tracking-widest placeholder:text-slate-600"
                  />
                  {neighborhoodSearch ? (
                    <button 
                      onClick={() => setNeighborhoodSearch('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-cyber-red transition-colors"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  ) : (
                    <div className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[8px] text-slate-700 font-bold uppercase pointer-events-none">
                      {uniqueNeighborhoods.length} total
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5 max-h-[120px] overflow-y-auto pr-1 custom-scrollbar py-1">
                  {filteredUniqueNeighborhoods.length > 0 ? (
                    filteredUniqueNeighborhoods.map(nb => (
                      <button 
                        key={nb}
                        onClick={() => toggleNeighborhoodFilter(nb)}
                        className={`text-[8px] font-bold px-2 py-1 rounded border transition-all flex items-center gap-1.5 ${
                          selectedNeighborhoodsFilter.includes(nb)
                            ? 'bg-cyber-cyan/20 border-cyber-cyan text-cyber-cyan shadow-[0_0_8px_rgba(0,242,255,0.15)] scale-105 z-10'
                            : 'bg-transparent border-cyber-border text-slate-500 hover:border-slate-600 hover:text-slate-300'
                        }`}
                      >
                        {selectedNeighborhoodsFilter.includes(nb) && <CheckCircle2 className="w-2.5 h-2.5" />}
                        {nb}
                      </button>
                    ))
                  ) : (
                    <div className="w-full text-center py-4 border border-dashed border-cyber-border rounded-lg">
                      <span className="text-[8px] text-slate-600 italic uppercase tracking-widest">Nenhum bairro encontrado</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Agent Filter */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[8px] font-black text-slate-500 uppercase tracking-widest flex items-center gap-1.5">
                    <User className="w-2.5 h-2.5" /> Agente_Responsável
                    {selectedAgents.length > 0 && (
                      <span className="text-cyber-cyan ml-1">({selectedAgents.length})</span>
                    )}
                  </label>
                  <div className="flex gap-2">
                    <button 
                      onClick={() => setSelectedAgents(uniqueAgents)}
                      className="text-[7px] font-bold text-cyber-cyan hover:text-cyber-cyan/80 uppercase transition-all"
                    >
                      Todos
                    </button>
                    <button 
                      onClick={() => setSelectedAgents([])}
                      className="text-[7px] font-bold text-slate-500 hover:text-white uppercase transition-all"
                    >
                      Limpar
                    </button>
                  </div>
                </div>
                
                <div className="relative group">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-500 group-focus-within:text-cyber-cyan transition-colors" />
                  <input 
                    type="text"
                    placeholder="PESQUISAR AGENTES..."
                    value={agentSearch}
                    onChange={(e) => setAgentSearch(e.target.value)}
                    className="w-full bg-black/60 border border-cyber-border/50 rounded-lg py-2 pl-8 pr-8 text-[10px] text-white outline-none focus:border-cyber-cyan focus:bg-black/80 transition-all uppercase font-bold tracking-widest placeholder:text-slate-600"
                  />
                  {agentSearch ? (
                    <button 
                      onClick={() => setAgentSearch('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-cyber-red transition-colors"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  ) : (
                    <div className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[8px] text-slate-700 font-bold uppercase pointer-events-none">
                      {uniqueAgents.length} total
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5 max-h-[120px] overflow-y-auto pr-1 custom-scrollbar py-1">
                  {filteredUniqueAgents.length > 0 ? (
                    filteredUniqueAgents.map(agent => (
                      <button 
                        key={agent}
                        onClick={() => toggleAgent(agent)}
                        className={`text-[8px] font-bold px-2 py-1 rounded border transition-all flex items-center gap-1.5 ${
                          selectedAgents.includes(agent)
                            ? 'bg-cyber-cyan/20 border-cyber-cyan text-cyber-cyan shadow-[0_0_8px_rgba(0,242,255,0.15)] scale-105 z-10'
                            : 'bg-transparent border-cyber-border text-slate-500 hover:border-slate-600 hover:text-slate-300'
                        }`}
                      >
                        {selectedAgents.includes(agent) && <CheckCircle2 className="w-2.5 h-2.5" />}
                        {agent}
                      </button>
                    ))
                  ) : (
                    <div className="w-full text-center py-4 border border-dashed border-cyber-border rounded-lg">
                      <span className="text-[8px] text-slate-600 italic uppercase tracking-widest">Nenhum agente encontrado</span>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          )}

          {showDateFilter && (
            <motion.div 
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="bg-black/90 backdrop-blur-xl border border-cyber-border rounded-xl p-4 flex flex-col gap-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black text-cyber-cyan uppercase tracking-[0.2em]">Filtrar_Datas</span>
                <button 
                  onClick={() => setDateRange({ start: '', end: '' })}
                  className="text-[8px] font-bold text-slate-500 hover:text-cyber-red uppercase tracking-widest flex items-center gap-1 transition-colors"
                >
                  <Trash2 className="w-2.5 h-2.5" /> Limpar
                </button>
              </div>

              <div className="space-y-3">
                <div className="flex gap-1.5">
                  <button 
                    onClick={() => {
                      const end = new Date();
                      const start = new Date();
                      start.setDate(end.getDate() - 7);
                      setDateRange({
                        start: getSaoPauloDateString(start),
                        end: getSaoPauloDateString(end)
                      });
                    }}
                    className="flex-1 text-[7px] font-black text-cyber-cyan hover:text-white uppercase transition-all bg-cyber-cyan/5 border border-cyber-cyan/20 py-1.5 rounded"
                  >
                    7 Dias
                  </button>
                  <button 
                    onClick={() => {
                      const end = new Date();
                      const start = new Date();
                      start.setDate(1);
                      setDateRange({
                        start: getSaoPauloDateString(start),
                        end: getSaoPauloDateString(end)
                      });
                    }}
                    className="flex-1 text-[7px] font-black text-cyber-cyan hover:text-white uppercase transition-all bg-cyber-cyan/5 border border-cyber-cyan/20 py-1.5 rounded"
                  >
                    Mês
                  </button>
                  <button 
                    onClick={() => {
                      const end = new Date();
                      const start = new Date();
                      start.setMonth(0, 1);
                      setDateRange({
                        start: getSaoPauloDateString(start),
                        end: getSaoPauloDateString(end)
                      });
                    }}
                    className="flex-1 text-[7px] font-black text-cyber-cyan hover:text-white uppercase transition-all bg-cyber-cyan/5 border border-cyber-cyan/20 py-1.5 rounded"
                  >
                    Ano
                  </button>
                </div>
                
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <span className="text-[7px] text-slate-600 uppercase font-bold px-1">Início</span>
                    <input 
                      type="date" 
                      value={dateRange.start}
                      onChange={(e) => setDateRange(prev => ({ ...prev, start: e.target.value }))}
                      className="w-full bg-black border border-cyber-border rounded p-1.5 text-[9px] text-white outline-none focus:border-cyber-cyan transition-colors"
                    />
                  </div>
                  <div className="space-y-1">
                    <span className="text-[7px] text-slate-600 uppercase font-bold px-1">Fim</span>
                    <input 
                      type="date" 
                      value={dateRange.end}
                      onChange={(e) => setDateRange(prev => ({ ...prev, end: e.target.value }))}
                      className="w-full bg-black border border-cyber-border rounded p-1.5 text-[9px] text-white outline-none focus:border-cyber-cyan transition-colors"
                    />
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Heatmap Legend */}
      {showHeatMap && (
        <div className="absolute bottom-4 left-4 bg-black/80 backdrop-blur-md border border-cyber-border p-3 rounded-xl z-[1000] flex flex-col gap-2 min-w-[120px]">
          <span className="text-[8px] font-black text-slate-500 uppercase tracking-[0.2em] mb-1">Legenda_Calor</span>
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-[#ff3e3e]" />
            <span className="text-[9px] font-bold text-white uppercase tracking-wider">Confirmado</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-[#f59e0b]" />
            <span className="text-[9px] font-bold text-white uppercase tracking-wider">Suspeito</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-[#00ff9d]" />
            <span className="text-[9px] font-bold text-white uppercase tracking-wider">Descartado</span>
          </div>
        </div>
      )}

      <div className="absolute top-4 right-4 flex flex-col gap-2 z-[1000] items-end">
        <div className="bg-black/80 backdrop-blur-md border border-cyber-cyan/30 p-2 px-3 rounded-lg pointer-events-none flex items-center gap-4">
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-cyber-cyan animate-pulse" />
            <span className="text-[9px] font-black text-white uppercase tracking-widest">OSM_Radar Ativo</span>
          </div>
          <div className="w-px h-3 bg-cyber-border/50" />
          <div className="flex items-center gap-1.5">
            <span className="text-[9px] font-black text-cyber-cyan uppercase tracking-[0.2em]">{filteredCases.length}</span>
            <span className="text-[7px] font-bold text-slate-500 uppercase tracking-widest">Registros</span>
          </div>
        </div>

        {/* Dedicated Heatmap Toggle */}
        <button
          onClick={() => setShowHeatMap(!showHeatMap)}
          className={`group flex items-center gap-3 p-1 pr-4 rounded-full border transition-all duration-300 ${
            showHeatMap 
              ? 'bg-cyber-cyan/10 border-cyber-cyan shadow-[0_0_15px_rgba(0,242,255,0.15)]' 
              : 'bg-black/40 border-cyber-border hover:border-slate-500'
          }`}
        >
          <div className={`w-8 h-8 rounded-full flex items-center justify-center transition-all duration-500 ${
            showHeatMap ? 'bg-cyber-cyan text-black rotate-12' : 'bg-slate-800 text-slate-400'
          }`}>
            <Flame className={`w-4 h-4 ${showHeatMap ? 'animate-pulse' : ''}`} />
          </div>
          <div className="flex flex-col items-start translate-y-[1px]">
            <span className={`text-[9px] font-black uppercase tracking-widest leading-none transition-colors ${
              showHeatMap ? 'text-cyber-cyan' : 'text-slate-400'
            }`}>
              Modo_Heatmap
            </span>
            <span className="text-[7px] font-bold text-slate-600 uppercase tracking-tighter">
              {showHeatMap ? 'Ativado_Visualização_Densidade' : 'Desativado_Visualização_Pontos'}
            </span>
          </div>
        </button>
      </div>

      {/* Timeline Sidebar */}
      <AnimatePresence>
        {selectedNeighborhood && (
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="absolute top-0 right-0 h-full w-full sm:w-[320px] bg-black/95 backdrop-blur-2xl border-l border-cyber-border z-[2000]"
          >
            <div className="flex flex-col h-full">
              <div className="p-4 border-b border-cyber-border bg-black/50 flex items-center justify-between">
                <div>
                  <h3 className="text-cyber-cyan text-xs font-black uppercase tracking-widest">{selectedNeighborhood}</h3>
                  <p className="text-[8px] text-slate-500 font-bold uppercase mt-0.5">Linha do Tempo de Ocorrências</p>
                </div>
                <button 
                  onClick={() => setSelectedNeighborhood(null)}
                  className="p-1.5 bg-white/5 hover:bg-cyber-red/20 border border-white/10 rounded-lg text-slate-400 hover:text-cyber-red transition-all"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
                <div className="relative space-y-6">
                  {/* Vertical Line */}
                  <div className="absolute left-2.5 top-2 bottom-2 w-px bg-cyber-border" />

                  {timelineCases.map((c, idx) => (
                    <motion.div 
                      key={c.id}
                      initial={{ opacity: 0, x: 20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: idx * 0.05 }}
                      className="relative pl-8"
                    >
                      {/* Node Dot */}
                      <div className={`absolute left-0 top-1.5 w-5 h-5 rounded-full border-2 bg-black flex items-center justify-center z-10 ${
                        c.status === CaseStatus.CONFIRMED ? 'border-cyber-red shadow-[0_0_8px_rgba(239,83,80,0.4)]' :
                        c.status === CaseStatus.SUSPECTED ? 'border-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.4)]' :
                        'border-cyber-green shadow-[0_0_8px_rgba(0,255,157,0.4)]'
                      }`}>
                        <div className={`w-1.5 h-1.5 rounded-full ${
                           c.status === CaseStatus.CONFIRMED ? 'bg-cyber-red' :
                           c.status === CaseStatus.SUSPECTED ? 'bg-amber-500' :
                           'bg-cyber-green'
                        }`} />
                      </div>

                      <div className="bg-white/5 border border-white/10 rounded-xl p-3 hover:bg-white/10 transition-colors group">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[10px] font-black text-white">{c.registrationDate}</span>
                          <span className="text-[9px] font-bold text-cyber-cyan">{formatTimeHHmm(c.registrationTime)}</span>
                        </div>
                        <h4 className="text-[11px] font-bold text-slate-300 uppercase leading-tight mb-2">{c.address}</h4>
                        
                        <div className="flex items-center gap-3">
                          <div className="flex items-center gap-1 text-[8px] text-slate-500 font-bold uppercase">
                            <User className="w-2.5 h-2.5 text-cyber-cyan" /> {c.agentName.split(' ')[0]}
                          </div>
                          <div className={`text-[8px] font-black uppercase px-1.5 py-0.5 rounded border border-opacity-30 ${
                             c.status === CaseStatus.CONFIRMED ? 'text-cyber-red bg-cyber-red/10 border-cyber-red' :
                             c.status === CaseStatus.SUSPECTED ? 'text-amber-500 bg-amber-500/10 border-amber-500' :
                             'text-cyber-green bg-cyber-green/10 border-cyber-green'
                          }`}>
                            {c.status}
                          </div>
                        </div>

                        {c.observations && (
                          <div className="mt-2 pt-2 border-t border-white/5">
                            <p className="text-[8px] text-slate-500 italic leading-snug">
                              "{c.observations}"
                            </p>
                          </div>
                        )}
                        
                        <div className="absolute right-3 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity">
                          <ChevronRight className="w-4 h-4 text-cyber-cyan" />
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </div>
              </div>

              <div className="p-4 border-t border-cyber-border bg-black/50 text-center">
                <p className="text-[8px] text-slate-600 font-bold uppercase tracking-widest">
                  Total de {timelineCases.length} ocorrências encontradas
                </p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Case Detail Sidebar */}
      <AnimatePresence>
        {selectedCase && (
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="absolute top-0 right-0 h-full w-full sm:w-[360px] bg-black/95 backdrop-blur-2xl border-l border-cyber-border z-[2500] shadow-[-20px_0_40px_rgba(0,0,0,0.5)]"
          >
            <div className="flex flex-col h-full">
              <div className="p-5 border-b border-cyber-border bg-gradient-to-r from-black/50 to-cyber-cyan/5 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className={`p-2 rounded-lg bg-black border ${
                    selectedCase.status === CaseStatus.CONFIRMED ? 'border-cyber-red/50 text-cyber-red' :
                    selectedCase.status === CaseStatus.SUSPECTED ? 'border-amber-500/50 text-amber-500' :
                    'border-cyber-green/50 text-cyber-green'
                  }`}>
                    <StatusIcon status={selectedCase.status} />
                  </div>
                  <div>
                    <h3 className="text-white text-xs font-black uppercase tracking-widest">Detalhes da Ocorrência</h3>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className="text-[8px] text-slate-500 font-bold uppercase">ID:</span>
                      <span className="text-[8px] text-cyber-cyan font-mono">{selectedCase.id.substring(0, 8)}...</span>
                    </div>
                  </div>
                </div>
                <button 
                  onClick={() => setSelectedCase(null)}
                  className="p-2 bg-white/5 hover:bg-cyber-red/20 border border-white/10 rounded-xl text-slate-400 hover:text-cyber-red transition-all"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-6 space-y-8 custom-scrollbar">
                {/* Location Section */}
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-cyber-cyan">
                    <MapPin className="w-4 h-4" />
                    <span className="text-[10px] font-black uppercase tracking-[0.2em]">Localização</span>
                  </div>
                  <div className="bg-white/5 border border-white/10 rounded-2xl p-4 relative overflow-hidden group">
                    <div className="absolute top-0 right-0 w-24 h-24 bg-cyber-cyan/5 -rotate-45 translate-x-12 -translate-y-12" />
                    <h4 className="text-sm font-bold text-white mb-1 leading-tight group-hover:text-cyber-cyan transition-colors">{selectedCase.address}</h4>
                    <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">{selectedCase.neighborhood}</p>
                    <div className="mt-4 grid grid-cols-2 gap-3">
                      <div className="bg-black/40 rounded-lg p-2 border border-white/5">
                        <span className="block text-[7px] text-slate-500 uppercase font-black mb-1">Latitude</span>
                        <span className="text-[10px] text-white font-mono">{selectedCase.rawLatitude ?? selectedCase.latitude}</span>
                      </div>
                      <div className="bg-black/40 rounded-lg p-2 border border-white/5">
                        <span className="block text-[7px] text-slate-500 uppercase font-black mb-1">Longitude</span>
                        <span className="text-[10px] text-white font-mono">{selectedCase.rawLongitude ?? selectedCase.longitude}</span>
                      </div>
                    </div>
                    {!isWithinCityRadius(selectedCase.latitude, selectedCase.longitude) && (
                      <div className="mt-3 p-2 bg-amber-500/15 border border-amber-500/40 rounded-lg text-[9px] text-amber-300 font-bold">
                        Coordenada fora da cidade, conferir endereço
                      </div>
                    )}
                  </div>
                </div>

                {/* Status & History Section */}
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-cyber-cyan">
                    <History className="w-4 h-4" />
                    <span className="text-[10px] font-black uppercase tracking-[0.2em]">Histórico de Status</span>
                  </div>
                  <div className="relative pl-6 space-y-6">
                    <div className="absolute left-[9px] top-2 bottom-2 w-px bg-cyber-border" />
                    
                    {/* Current Status */}
                    <div className="relative">
                      <div className={`absolute -left-6 top-1 w-5 h-5 rounded-full border-2 bg-black flex items-center justify-center z-10 ${
                        selectedCase.status === CaseStatus.CONFIRMED ? 'border-cyber-red shadow-[0_0_8px_rgba(239,83,80,0.4)]' :
                        selectedCase.status === CaseStatus.SUSPECTED ? 'border-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.4)]' :
                        'border-cyber-green shadow-[0_0_8px_rgba(0,255,157,0.4)]'
                      }`}>
                        <div className={`w-1.5 h-1.5 rounded-full ${
                          selectedCase.status === CaseStatus.CONFIRMED ? 'bg-cyber-red' :
                          selectedCase.status === CaseStatus.SUSPECTED ? 'bg-amber-500' :
                          'bg-cyber-green'
                        }`} />
                      </div>
                      <div className="bg-cyber-cyan/5 border border-cyber-cyan/20 rounded-xl p-3">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[9px] font-black text-cyber-cyan uppercase tracking-widest">{selectedCase.status}</span>
                          <span className="text-[8px] text-slate-500 font-bold">ATUAL</span>
                        </div>
                        <p className="text-[8px] text-slate-400">Classificação atualizada pelo agente em campo após vistoria técnica.</p>
                      </div>
                    </div>

                    {/* Initial Registration */}
                    <div className="relative opacity-60">
                      <div className="absolute -left-6 top-1 w-5 h-5 rounded-full border-2 border-cyber-border bg-black flex items-center justify-center z-10">
                        <div className="w-1.5 h-1.5 rounded-full bg-cyber-border" />
                      </div>
                      <div className="bg-white/5 border border-white/5 rounded-xl p-3">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Protocolado</span>
                          <span className="text-[8px] text-slate-600 font-bold">{selectedCase.registrationDate}{selectedCase.registrationTime ? ` às ${formatTimeHHmm(selectedCase.registrationTime)}` : ''}</span>
                        </div>
                        <p className="text-[8px] text-slate-500">Registro inicial realizado via terminal móvel de vigilância.</p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Agent Observations */}
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-cyber-cyan">
                    <ClipboardList className="w-4 h-4" />
                    <span className="text-[10px] font-black uppercase tracking-[0.2em]">Observações do Agente</span>
                  </div>
                  <div className="bg-black/40 border border-cyber-border rounded-2xl p-5 relative">
                    <div className="flex items-center gap-3 mb-4">
                      <div className="w-10 h-10 rounded-full border border-cyber-cyan/30 p-0.5 bg-[#070b11] shrink-0 overflow-hidden">
                        <img 
                          src={agentEmblemImg} 
                          alt={`Emblema Agente - ${selectedCase.agentName}`} 
                          className="w-full h-full rounded-full object-cover scale-[1.16]"
                        />
                      </div>
                      <div>
                        <h5 className="text-[10px] font-black text-white uppercase tracking-tight">{selectedCase.agentName}</h5>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <Shield className="w-2.5 h-2.5 text-cyber-cyan/70" />
                          <span className="text-[8px] text-slate-500 font-bold uppercase tracking-widest">{selectedCase.agentRole || 'Vigilância Epidemiológica'}</span>
                        </div>
                      </div>
                    </div>
                    
                    <div className="bg-cyber-cyan/5 border border-cyber-cyan/10 rounded-xl p-3 relative">
                      <div className="absolute top-2 left-2 rotate-180 opacity-20">
                        <History className="w-4 h-4 text-cyber-cyan" />
                      </div>
                      <p className="text-[11px] text-slate-300 italic leading-relaxed relative z-10">
                        {selectedCase.observations || 'Nenhuma observação adicional registrada para este protocolo.'}
                      </p>
                    </div>
                    
                    <div className="mt-4 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Clock className="w-3 h-3 text-cyber-cyan" />
                        <span className="text-[9px] font-black text-white">{formatTimeHHmm(selectedCase.registrationTime)}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Calendar className="w-3 h-3 text-cyber-cyan" />
                        <span className="text-[9px] font-black text-white">{selectedCase.registrationDate}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Actions Section */}
                <div className="grid grid-cols-2 gap-3 pt-4">
                  <button className="flex items-center justify-center gap-2 bg-cyber-cyan text-black font-black uppercase text-[9px] tracking-widest py-3 rounded-xl hover:bg-white transition-all shadow-[0_0_20px_rgba(0,242,255,0.2)]">
                    <Share2 className="w-3.5 h-3.5" /> Compartilhar
                  </button>
                  <button className="flex items-center justify-center gap-2 bg-white/5 border border-white/10 text-white font-black uppercase text-[9px] tracking-widest py-3 rounded-xl hover:bg-white/10 transition-all">
                    <Printer className="w-3.5 h-3.5" /> Relatório
                  </button>
                </div>
              </div>

              <div className="p-4 border-t border-cyber-border bg-black/50">
                <button 
                  onClick={() => setSelectedNeighborhood(selectedCase.neighborhood)}
                  className="w-full flex items-center justify-center gap-2 py-3 text-[9px] font-black uppercase text-cyber-cyan hover:text-white transition-colors"
                >
                  Ver todos os casos em {selectedCase.neighborhood} <ChevronRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}


