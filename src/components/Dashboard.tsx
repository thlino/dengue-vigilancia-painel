import React, { useState, useEffect } from 'react';
import { 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  LineChart,
  Line
} from 'recharts';
import { 
  AlertTriangle, 
  CheckCircle2, 
  Clock, 
  MapPin, 
  TrendingUp, 
  Users,
  User,
  Search,
  FileText,
  PieChart as PieChartIcon,
  Calendar,
  Hash,
  Plus,
  ChevronRight,
  Shield,
  Locate,
  Map as MapIcon,
  Phone,
  X,
  Trash2,
  Power,
  Bell
} from 'lucide-react';
import { motion } from 'motion/react';
import { CaseStatus, DengueCase } from '../types';
import CaseMap from './CaseMap';
import { View } from '../App';
import { calcularNivelRiscoBairro } from '../utils/risco';
import agentEmblemImg from '../assets/images/agent_dengue_emblem_1797273834334.jpg';
import {
  SAO_PAULO_TIMEZONE,
  getSaoPauloDateString,
  getSaoPauloTimeString,
  formatDateDDMM,
  formatDateTimeBR,
  formatTimeHHmm,
} from '../utils/date';

const COLORS = {
  confirmado: '#ff3e3e',
  suspeito: '#f59e0b',
  descartado: '#00ff9d'
};

function StatCard({ title, value, icon, trend, themeColor, sublabel }: { 
  title: string, 
  value: number, 
  icon: React.ReactNode, 
  trend?: string, 
  themeColor: 'red' | 'cyan' | 'green' | 'amber' | 'pink',
  sublabel: string
}) {
  const colorMap = {
    red: 'text-[#ef5350]',
    cyan: 'text-[#00e5ff]',
    green: 'text-[#00e676]',
    amber: 'text-[#ffb300]',
    pink: 'text-[#ff00ff]',
  };

  return (
    <motion.div 
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-[#111820] border border-[#1e2530] rounded-[10px] p-[14px] hover:border-[#2e3f50] transition-all"
    >
      <div className="text-[10px] text-[#5a7080] uppercase tracking-wider mb-2 flex items-center gap-2">
        {icon} {title}
      </div>
      <div className={`text-[28px] font-bold ${colorMap[themeColor] || 'text-white'}`}>{value}</div>
      <div className="text-[11px] text-[#5a7080] mt-1 flex items-center gap-1">
        {trend && <span className={colorMap[themeColor]}>{trend}</span>}
        {sublabel}
      </div>
    </motion.div>
  );
}

function BairroChart({ data }: { data: any[] }) {
  const sorted = [...data].sort((a, b) => (b.confirmados + b.suspeitos) - (a.confirmados + a.suspeitos));
  const max = Math.max(...data.map(d => d.confirmados + d.suspeitos), 1);
  
  return (
    <div className="bg-[#111820] border border-[#1e2530] rounded-[10px] p-4 h-full">
      <div className="text-[11px] text-[#5a7080] uppercase tracking-wider mb-3 flex items-center gap-2">
        <TrendingUp className="w-[15px] h-[15px] text-[#00e5ff]" /> RANK BAIRROS
      </div>
      <div className="space-y-2">
        {sorted.slice(0, 7).map((b) => {
          const total = b.confirmados + b.suspeitos;
          const pct = (total / max) * 100;
          const nivel = calcularNivelRiscoBairro(total);
          return (
            <div key={b.name} className="flex items-center gap-2">
              <span className="text-[10px] text-[#8899aa] w-16 text-right truncate whitespace-nowrap">{b.name}</span>
              <div className="flex-1 h-[10px] bg-[#1e2530] rounded-[3px] overflow-hidden">
                <motion.div 
                  initial={{ width: 0 }}
                  animate={{ width: `${pct}%` }}
                  transition={{ duration: 1 }}
                  className={`h-full rounded-[3px] ${nivel === 'ALTA' ? 'bg-[#ef5350]' : nivel === 'MÉDIA' ? 'bg-[#ffb300]' : 'bg-[#00e676]'}`}
                />
              </div>
              <span className={`text-[10px] w-5 font-bold ${nivel === 'ALTA' ? 'text-[#ef5350]' : 'text-[#8899aa]'}`}>{total}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function StatusDistributionChart({ cases }: { cases: DengueCase[] }) {
  const confirmed = cases.filter(c => c.status === CaseStatus.CONFIRMED).length;
  const suspected = cases.filter(c => c.status === CaseStatus.SUSPECTED).length;
  const discarded = cases.filter(c => c.status === CaseStatus.DISCARDED).length;

  const data = [
    { name: 'Confirmados', value: confirmed, color: COLORS.confirmado },
    { name: 'Suspeitos', value: suspected, color: COLORS.suspeito },
    { name: 'Descartados', value: discarded, color: COLORS.descartado },
  ].filter(d => d.value > 0);

  return (
    <div className="bg-[#111820] border border-[#1e2530] rounded-[10px] p-4 h-full flex flex-col">
      <div className="text-[11px] text-[#5a7080] uppercase tracking-wider mb-3 flex items-center gap-2">
        <PieChartIcon className="w-[15px] h-[15px] text-[#ff00ff]" /> DISTRIBUIÇÃO STATUS
      </div>
      <div className="flex-1 flex items-center justify-center min-h-[140px]">
        <ResponsiveContainer width="100%" height={140}>
          <PieChart>
            <Pie
              data={data}
              cx="50%"
              cy="50%"
              innerRadius={35}
              outerRadius={55}
              paddingAngle={5}
              dataKey="value"
            >
              {data.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={entry.color} stroke="none" />
              ))}
            </Pie>
            <Tooltip 
              contentStyle={{ backgroundColor: '#0a0e14', border: '1px solid #1e2530', borderRadius: '4px', fontSize: '10px' }}
              itemStyle={{ fontSize: '10px' }}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <div className="grid grid-cols-3 gap-1 mt-2">
         {data.map(d => (
           <div key={d.name} className="flex flex-col items-center">
             <div className="text-[14px] font-black text-white leading-none">{d.value}</div>
             <div className="text-[8px] uppercase tracking-tight font-bold mt-1" style={{ color: d.color }}>
               {d.name.substring(0, 4)}.
             </div>
           </div>
         ))}
      </div>
    </div>
  );
}

function TemporalTrendChart({ cases }: { cases: DengueCase[] }) {
  // Group cases by registrationDate
  const grouped: { [date: string]: { date: string, confirmados: number, suspeitos: number } } = {};
  
  cases.forEach(c => {
    const rawDate = c.registrationDate || '';
    if (!rawDate) return;
    
    // Normalize date string (strip any time or timezone component if present)
    const dateStr = rawDate.split(/[T\s]+/)[0];
    
    if (!grouped[dateStr]) {
      grouped[dateStr] = { date: dateStr, confirmados: 0, suspeitos: 0 };
    }
    if (c.status === CaseStatus.CONFIRMED) {
      grouped[dateStr].confirmados += 1;
    } else if (c.status === CaseStatus.SUSPECTED) {
      grouped[dateStr].suspeitos += 1;
    }
  });

  // Sort dates chronologically
  const sortedData = Object.values(grouped).sort((a, b) => a.date.localeCompare(b.date));

  // Filter to avoid too compressed labels, or take last 15 active days
  const recentData = sortedData.slice(-15);

  const chartData = recentData.map(d => ({
    ...d,
    label: formatDateDDMM(d.date)
  }));

  return (
    <div className="bg-[#111820] border border-[#1e2530] rounded-[10px] p-4 h-full">
      <div className="text-[11px] text-[#5a7080] uppercase tracking-wider mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <TrendingUp className="w-[15px] h-[15px] text-[#00e5ff]" /> HISTÓRICO DE CASOS (LINHA TEMPORAL)
        </div>
        <div className="flex items-center gap-3 text-[9px] font-bold tracking-wider">
          <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-[#ff3e3e]"></span> CONFIRMADOS</span>
          <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-[#f59e0b]"></span> SUSPEITOS</span>
        </div>
      </div>
      <div className="h-[180px] w-full mt-2">
        {chartData.length === 0 ? (
          <div className="h-full flex items-center justify-center text-slate-500 text-xs italic">
            Sem dados históricos suficientes nesta amostragem.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e2530" vertical={false} />
              <XAxis 
                dataKey="label" 
                tickLine={false} 
                axisLine={false} 
                stroke="#5a7080" 
                style={{ fontSize: 9, fontFamily: 'monospace' }} 
              />
              <YAxis 
                tickLine={false} 
                axisLine={false} 
                stroke="#5a7080" 
                style={{ fontSize: 9, fontFamily: 'monospace' }} 
                allowDecimals={false}
              />
              <Tooltip
                contentStyle={{ backgroundColor: '#0a0e14', border: '1px solid #1e2530', borderRadius: '4px', fontSize: '10px' }}
                itemStyle={{ fontSize: '10px' }}
              />
              <Line 
                type="monotone" 
                dataKey="confirmados" 
                name="Confirmados"
                stroke="#ff3e3e" 
                strokeWidth={2}
                activeDot={{ r: 4 }}
                dot={{ r: 1 }}
              />
              <Line 
                type="monotone" 
                dataKey="suspeitos" 
                name="Suspeitos"
                stroke="#f59e0b" 
                strokeWidth={2}
                activeDot={{ r: 4 }}
                dot={{ r: 1 }}
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}

function NeighborhoodGrid({ data, cases, agents }: { data: any[], cases: DengueCase[], agents: any[] }) {
  const [selectedNeighborhood, setSelectedNeighborhood] = useState<string | null>(null);
  
  // Sort by total cases
  const sorted = [...data].sort((a, b) => (b.confirmados + b.suspeitos) - (a.confirmados + a.suspeitos));

  const nCases = selectedNeighborhood ? cases.filter(c => c.neighborhood.toLowerCase() === selectedNeighborhood.toLowerCase()) : [];
  const nConfirmed = nCases.filter(c => c.status === CaseStatus.CONFIRMED).length;
  const nSuspected = nCases.filter(c => c.status === CaseStatus.SUSPECTED).length;
  const nDiscarded = nCases.filter(c => c.status === CaseStatus.DISCARDED).length;

  const nAgents = selectedNeighborhood ? agents.filter(a => {
    const isAssigned = a.bairro_atuacao && a.bairro_atuacao.toLowerCase().includes(selectedNeighborhood.toLowerCase());
    const hasReported = cases.some(c => c.neighborhood.toLowerCase() === selectedNeighborhood.toLowerCase() && c.agentName.toLowerCase() === a.nome.toLowerCase());
    return isAssigned || hasReported;
  }) : [];

  return (
    <div className="bg-[#111820] border border-[#1e2530] rounded-[10px] p-4">
      <div className="text-[11px] text-[#5a7080] uppercase tracking-wider mb-4 flex items-center gap-2 border-b border-[#1e2530] pb-2">
        <MapPin className="w-[15px] h-[15px] text-[#00e5ff]" /> ÍNDICE DE CASOS POR BAIRRO <span className="text-[9px] text-[#5a7080]/60 lowercase normal-case tracking-normal ml-auto">(clique para ver detalhes)</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
        {sorted.map((b) => {
          const total = b.confirmados + b.suspeitos;
          const severity = calcularNivelRiscoBairro(total);
          const severityColor = severity === 'ALTA' ? 'text-[#ef5350]' : severity === 'MÉDIA' ? 'text-[#ffb300]' : 'text-[#00e676]';
          const severityBg = severity === 'ALTA' ? 'bg-[#ef535011]' : severity === 'MÉDIA' ? 'bg-[#ffb30011]' : 'bg-[#00e67611]';

          return (
            <motion.div 
              key={b.name}
              initial={{ opacity: 0, scale: 0.95 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true }}
              onClick={() => setSelectedNeighborhood(b.name)}
              className={`p-3 rounded-[8px] border border-[#1e2530] hover:border-[#00e5ff]/50 hover:shadow-[0_0_12px_rgba(0,229,255,0.1)] transition-all cursor-pointer ${severityBg}`}
            >
              <div className="flex justify-between items-start mb-2">
                <span className="text-[12px] font-bold text-[#ccd6e0] truncate max-w-[120px]">{b.name}</span>
                <span className={`text-[8px] font-black px-1.5 py-0.5 rounded border border-opacity-20 ${severityColor} border-current`}>
                  {severity}
                </span>
              </div>
              <div className="flex items-end justify-between">
                <div className="space-y-0.5">
                  <p className="text-[10px] text-[#5a7080] flex items-center gap-1">
                    <AlertTriangle className="w-2.5 h-2.5 text-[#ef5350]" /> {b.confirmados} <span className="opacity-60">Conf.</span>
                  </p>
                  <p className="text-[10px] text-[#5a7080] flex items-center gap-1">
                    <Clock className="w-2.5 h-2.5 text-[#ffb300]" /> {b.suspeitos} <span className="opacity-60">Susp.</span>
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[18px] font-black text-white leading-none">{total}</p>
                  <p className="text-[8px] text-[#5a7080] uppercase">Casos Ativos</p>
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Side drawer modal for Neighborhood Details */}
      {selectedNeighborhood && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-[9999] flex justify-end transition-all duration-300">
          <div className="absolute inset-0" onClick={() => setSelectedNeighborhood(null)} />
          <motion.div 
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            className="relative w-full max-w-md h-full bg-[#0a0e14] border-l border-[#1e2530] p-6 shadow-2xl overflow-y-auto flex flex-col gap-6"
          >
            {/* Header */}
            <div className="flex justify-between items-center border-b border-[#1e2530] pb-4">
              <div>
                <p className="text-[10px] text-cyber-cyan font-black tracking-widest uppercase">Detalhes Regionais</p>
                <h3 className="text-[20px] font-bold text-white uppercase tracking-wider">{selectedNeighborhood}</h3>
              </div>
              <button 
                onClick={() => setSelectedNeighborhood(null)}
                className="p-1 px-2.5 rounded bg-[#111820] border border-[#1e2530] text-slate-400 hover:text-white transition-all text-xs"
              >
                ✕ FECHAR
              </button>
            </div>

            {/* Metrics */}
            <div className="grid grid-cols-3 gap-2">
              <div className="bg-[#111820] p-3 rounded-lg border border-[#1e2530] text-center">
                <p className="text-[8px] text-slate-500 font-bold uppercase tracking-widest">Confirmados</p>
                <p className="text-[20px] font-black text-[#ef5350] mt-1">{nConfirmed}</p>
              </div>
              <div className="bg-[#111820] p-3 rounded-lg border border-[#1e2530] text-center">
                <p className="text-[8px] text-slate-500 font-bold uppercase tracking-widest">Suspeitos</p>
                <p className="text-[20px] font-black text-[#ffb300] mt-1">{nSuspected}</p>
              </div>
              <div className="bg-[#111820] p-3 rounded-lg border border-[#1e2530] text-center">
                <p className="text-[8px] text-slate-500 font-bold uppercase tracking-widest">Descartados</p>
                <p className="text-[20px] font-black text-[#00e676] mt-1">{nDiscarded}</p>
              </div>
            </div>

            {/* Active Agents */}
            <div className="space-y-2">
              <p className="text-[9px] text-[#5a7080] uppercase tracking-widest font-black flex items-center gap-1.5 border-b border-[#1e2530] pb-1">
                <Users className="w-3.5 h-3.5 text-cyber-cyan" /> Agentes Atuantes ({nAgents.length})
              </p>
              {nAgents.length === 0 ? (
                <p className="text-xs text-slate-500 italic">Nenhum agente registrado diretamente neste bairro no momento.</p>
              ) : (
                <div className="grid grid-cols-1 gap-2">
                  {nAgents.map(a => (
                    <div key={a.id} className="flex items-center gap-3 bg-[#111820] border border-[#1e2530]/50 p-2.5 rounded-lg">
                      <div className="w-8 h-8 rounded-full bg-cyber-cyan/10 border border-cyber-cyan/30 flex items-center justify-center text-xs font-black text-cyber-cyan uppercase">
                        {a.nome.substring(0, 2)}
                      </div>
                      <div>
                        <p className="text-[11px] font-bold text-white uppercase tracking-tight">{a.nome}</p>
                        <p className="text-[8px] text-slate-500 font-bold uppercase tracking-wider">{a.telefone || a.cargo}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Recent Cases */}
            <div className="space-y-2 flex-1">
              <p className="text-[9px] text-[#5a7080] uppercase tracking-widest font-black flex items-center gap-1.5 border-b border-[#1e2530] pb-1">
                <FileText className="w-3.5 h-3.5 text-cyber-cyan" /> Histórico de Registros ({nCases.length})
              </p>
              {nCases.length === 0 ? (
                <p className="text-xs text-slate-500 italic">Nenhum caso registrado neste bairro.</p>
              ) : (
                <div className="space-y-2 max-h-[250px] overflow-y-auto pr-1">
                  {nCases.map(c => (
                    <div key={c.id} className="p-3 bg-black/40 border border-[#1e2530]/70 rounded-lg space-y-2">
                      <div className="flex justify-between items-start">
                        <p className="text-[11px] text-white font-bold leading-tight max-w-[70%]">{c.address}</p>
                        <span className={`text-[7px] font-black px-1.5 py-0.5 rounded border border-opacity-30 uppercase tracking-widest ${
                          c.status === CaseStatus.CONFIRMED ? 'bg-[#1a0505] text-[#ef5350] border-[#ef5350]' : 
                          c.status === CaseStatus.SUSPECTED ? 'bg-[#1a1200] text-[#ffb300] border-[#ffb300]' : 
                          'bg-[#001a08] text-[#00e676] border-[#00e676]'
                        }`}>
                          {c.status}
                        </span>
                      </div>
                      <div className="flex justify-between items-center text-[8px] text-slate-500 font-bold uppercase tracking-widest pt-1 border-t border-[#1e2530]/30">
                        <span>Por: {c.agentName}</span>
                        <span>{formatDateDDMM(c.registrationDate)} {formatTimeHHmm(c.registrationTime)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}

interface DashboardProps {
  currentView: View;
  onNavigate: (view: View) => void;
  cases: DengueCase[];
  onCasesUpdate: () => Promise<void>;
  lastSync: Date | null;
}

export default function Dashboard({ currentView, onNavigate, cases, onCasesUpdate, lastSync }: DashboardProps) {
  const [agents, setAgents] = useState<any[]>([]);
  const [bairros, setBairros] = useState<any[]>([]);
  const [selectedAgent, setSelectedAgent] = useState<any | null>(null);
  const [isSimulating, setIsSimulating] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const [agentFilter, setAgentFilter] = useState('');
  const [agentStatusFilter, setAgentStatusFilter] = useState<'active' | 'inactive' | 'all'>('active');
  const [showNewAgentForm, setShowNewAgentForm] = useState(false);
  const [isSavingAgent, setIsSavingAgent] = useState(false);
  const [busyAgentId, setBusyAgentId] = useState<string | null>(null);
  const [confirmDeleteAgentId, setConfirmDeleteAgentId] = useState<string | null>(null);
  const [agentFormFeedback, setAgentFormFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [newAgentForm, setNewAgentForm] = useState({
    nome: '',
    telefone: '',
    ativo: true
  });
  const [newCaseForm, setNewCaseForm] = useState({
    endereco: '',
    bairro: '',
    latitude: -21.8885,
    longitude: -51.844,
    status: 'Suspeito',
    observacoes: '',
    agente: ''
  });
  const [showMapPicker, setShowMapPicker] = useState(false);
  const [caseFormFeedback, setCaseFormFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [displayCount, setDisplayCount] = useState(10);

  const getCurrentLocation = () => {
    if (!navigator.geolocation) {
      alert('Geolocalização não suportada pelo seu navegador.');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setNewCaseForm(prev => ({
          ...prev,
          latitude: position.coords.latitude,
          longitude: position.coords.longitude
        }));
      },
      (error) => {
        console.error('Erro ao obter localização:', error);
      }
    );
  };

  const fetchWithRetry = async (url: string, options?: RequestInit) => {
    try {
      const response = await fetch(url, options);
      if (response.ok) return await response.json();
      return null;
    } catch (err) {
      return null;
    }
  };

  const parseAgentActive = (val: unknown): boolean => {
    if (val === undefined || val === null || val === '') return true;
    if (typeof val === 'boolean') return val;
    if (typeof val === 'number') return val !== 0;
    const normalized = String(val).trim().toLowerCase();
    if (normalized === 'false' || normalized === '0' || normalized === 'nao' || normalized === 'não' || normalized === 'inativo') {
      return false;
    }
    return true;
  };

  const fetchAgents = async () => {
    const data = await fetchWithRetry('/api/nocodb/agentes_saude');
    if (data && Array.isArray(data)) {
      const normalized = data.map((a: any) => {
        const persistedId = a.Id ?? a.id ?? a.ID ?? a.UUID;
        return {
          id: (persistedId !== undefined && persistedId !== null ? persistedId : Math.random()).toString(),
          hasPersistedId: persistedId !== undefined && persistedId !== null && String(persistedId).trim() !== '',
          nome: String(a.nome || a.Nome || a.name || a.Name || 'Agente').trim(),
          telefone: String(a.telefone || a.Telefone || a.phone || a.Phone || a.celular || a.whatsapp || '').trim(),
          ativo: parseAgentActive(a.ativo ?? a.Ativo ?? a.active ?? a.isActive),
          cargo: a.cargo || a.Cargo || a.role || a.Role || 'Agente de Campo',
          bairro_atuacao: a.bairro_atuacao || a.Bairro_Atuacao || a.bairro || a.Bairro || ''
        };
      });
      setAgents(normalized);
    }
  };

  const fetchBairros = async () => {
    const data = await fetchWithRetry('/api/nocodb/bairros');
    if (data && Array.isArray(data)) {
      const normalized = data.map((b: any) => ({
        id: (b.id || b.Id || b.ID || Math.random().toString()).toString(),
        nome: b.nome_bairro || b.nome || b.Nome || b.Name || 'Bairro'
      }));
      setBairros(normalized);
      if (normalized.length > 0 && !newCaseForm.bairro) {
        const activeAgents = agents.filter(a => a.ativo !== false);
        setNewCaseForm(prev => ({ 
          ...prev, 
          bairro: normalized[0].nome,
          agente: activeAgents.length > 0 ? activeAgents[0].nome : prev.agente 
        }));
      }
    }
  };

  const syncAll = async () => {
    setIsSyncing(true);
    await Promise.all([onCasesUpdate(), fetchAgents(), fetchBairros()]);
    setIsSyncing(false);
  };

  useEffect(() => {
    void Promise.all([fetchAgents(), fetchBairros()]);
    const timer = setInterval(() => {
      void Promise.all([fetchAgents(), fetchBairros()]);
    }, 30_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const activeAgents = agents.filter(a => a.ativo !== false);
    if (activeAgents.length > 0 && (!newCaseForm.agente || !activeAgents.some(a => a.nome === newCaseForm.agente))) {
      setNewCaseForm(prev => ({ ...prev, agente: activeAgents[0].nome }));
    }
  }, [agents]);

  const confirmedCount = cases.filter(c => c.status === CaseStatus.CONFIRMED).length;
  const suspectedCount = cases.filter(c => c.status === CaseStatus.SUSPECTED).length;
  const discardedCount = cases.filter(c => c.status === CaseStatus.DISCARDED).length;

  const normalizeStr = (str: string): string => {
    return (str || '').normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
  };

  const neighborhoodNames = Array.from(
    new Set(
      (bairros.length > 0 
        ? bairros.map(b => (b.nome || '').trim())
        : cases.map(c => (c.neighborhood || '').trim())
      ).filter(Boolean)
    )
  );

  const neighborhoodData = neighborhoodNames.map(neighborhood => {
    const normNeigh = normalizeStr(neighborhood);
    return {
      name: neighborhood,
      confirmados: cases.filter(c => normalizeStr(c.neighborhood) === normNeigh && c.status === CaseStatus.CONFIRMED).length,
      suspeitos: cases.filter(c => normalizeStr(c.neighborhood) === normNeigh && c.status === CaseStatus.SUSPECTED).length,
    };
  });

  const handleSaveCase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCaseForm.agente) {
      setCaseFormFeedback({ type: 'error', message: 'Selecione um agente responsável.' });
      return;
    }
    setIsSimulating(true);
    setCaseFormFeedback(null);
    const nocoData = {
      ...newCaseForm,
      data_registro: getSaoPauloDateString(new Date()),
      hora_registro: getSaoPauloTimeString(new Date()),
      status_operacional: 'registrado'
    };
    try {
      const response = await fetch('/api/nocodb/casos_dengue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(nocoData)
      });
      if (response.ok) {
        await onCasesUpdate();
        setCaseFormFeedback({ type: 'success', message: 'Caso registrado com sucesso.' });
        onNavigate('overview');
      } else {
        const errPayload = await response.json().catch(() => null);
        setCaseFormFeedback({
          type: 'error',
          message: errPayload?.error || 'Não foi possível registrar o caso no NocoDB.'
        });
      }
    } catch {
      setCaseFormFeedback({ type: 'error', message: 'Erro de conexão ao registrar o caso.' });
    } finally {
      setIsSimulating(false);
    }
  };

  const renderOverview = () => (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row justify-between items-start gap-4">
        <div>
          <p className="text-[20px] sm:text-[28px] font-bold text-[#00e5ff] tracking-wider leading-none">
            {now.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', timeZone: SAO_PAULO_TIMEZONE }).toUpperCase()}
          </p>
          <p className="text-[9px] sm:text-[11px] text-[#5a7080] uppercase tracking-wider mt-1">PAINEL DE VIGILÂNCIA · SECRETARIA MUNICIPAL DE SAÚDE</p>
        </div>
        <button 
          onClick={syncAll}
          disabled={isSyncing}
          className="w-full sm:w-auto bg-transparent border border-[#00e5ff] text-[#00e5ff] text-[12px] rounded-md px-4 py-2 flex items-center justify-center gap-2 hover:bg-[#00e5ff1a] transition-all disabled:opacity-50"
        >
          <Clock className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} /> ATUALIZAR AGORA
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
        <StatCard title="Total" value={cases.length} icon={<FileText className="w-3.5 h-3.5" />} themeColor="cyan" sublabel="Registros" />
        <StatCard title="Conf." value={confirmedCount} icon={<AlertTriangle className="w-3.5 h-3.5" />} themeColor="red" sublabel="Positivos" />
        <StatCard title="Susp." value={suspectedCount} icon={<Clock className="w-3.5 h-3.5" />} themeColor="amber" sublabel="Análise" />
        <StatCard title="Desc." value={discardedCount} icon={<CheckCircle2 className="w-3.5 h-3.5" />} themeColor="green" sublabel="Negativos" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div><BairroChart data={neighborhoodData} /></div>
        <div><StatusDistributionChart cases={cases} /></div>
      </div>

      <div className="grid grid-cols-1 gap-3">
        <TemporalTrendChart cases={cases} />
      </div>

      <NeighborhoodGrid data={neighborhoodData} cases={cases} agents={agents} />

      <div className="bg-[#111820] border border-[#1e2530] rounded-[10px] p-4">
        <div className="flex items-center justify-between mb-4 border-b border-[#1e2530] pb-2">
          <div className="text-[11px] text-[#5a7080] uppercase tracking-wider flex items-center gap-2">
            <Hash className="w-[15px] h-[15px] text-[#00e5ff]" /> LISTA DE REGISTROS
          </div>
          <div className="flex items-center gap-4">
            <span className="text-[9px] text-[#5a7080] uppercase tracking-widest font-bold">Tempo Real</span>
            <span className="flex h-2 w-2 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#00e5ff] opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#00e5ff]"></span>
            </span>
          </div>
        </div>
        
        {/* List Header */}
        <div className="hidden sm:grid grid-cols-12 gap-4 px-3 py-2 text-[9px] font-black text-[#5a7080] uppercase tracking-widest border-b border-[#1e2530] mb-2">
          <div className="col-span-7">Local / Agente</div>
          <div className="col-span-3 text-center">Classificação</div>
          <div className="col-span-2 text-right">Horário</div>
        </div>

        <div className="space-y-2 sm:space-y-1">
          {cases.slice().reverse().slice(0, displayCount).map((item) => (
            <div key={item.id} className="flex flex-col sm:grid sm:grid-cols-12 gap-2 sm:gap-4 p-3 border-b border-[#1e2530]/30 hover:bg-[#1a202c]/30 rounded-lg transition-all items-start sm:items-center group">
              <div className="w-full sm:col-span-7">
                <div className="flex items-center gap-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-cyber-cyan/50 shrink-0" />
                  <p className="text-[12px] text-[#ccd6e0] font-bold truncate tracking-tight">{item.address}</p>
                </div>
                <p className="text-[9px] text-[#5a7080] flex items-center gap-1.5 mt-0.5 ml-3.5 italic">
                  <User className="w-2.5 h-2.5 text-cyber-cyan/70" /> {item.agentName}
                </p>
              </div>
              
              <div className="flex sm:hidden w-full justify-between items-center bg-black/20 p-2 rounded border border-white/5">
                <span className={`text-[8px] px-2 py-0.5 rounded font-black border border-opacity-30 uppercase tracking-widest ${
                  item.status === 'confirmado' ? 'text-[#ef5350] border-[#ef5350]' : 
                  item.status === 'suspeito' ? 'text-[#ffb300] border-[#ffb300]' : 
                  'text-[#00e676] border-[#00e676]'
                }`}>
                  {item.status}
                </span>
                <div className="flex items-center gap-3">
                  <span className="text-[10px] text-white font-mono">{formatDateTimeBR(item.registrationDate, item.registrationTime)}</span>
                </div>
              </div>

              <div className="hidden sm:col-span-3 sm:flex justify-center">
                <span className={`text-[9px] px-2.5 py-1 rounded-[4px] font-black border border-opacity-30 uppercase tracking-widest transition-all ${
                  item.status === 'confirmado' ? 'bg-[#1a0505] text-[#ef5350] border-[#ef5350] shadow-[0_0_8px_rgba(239,83,80,0.15)]' : 
                  item.status === 'suspeito' ? 'bg-[#1a1200] text-[#ffb300] border-[#ffb300] shadow-[0_0_8px_rgba(255,179,0,0.15)]' : 
                  'bg-[#001a08] text-[#00e676] border-[#00e676] shadow-[0_0_8px_rgba(0,230,118,0.15)]'
                }`}>
                  {item.status}
                </span>
              </div>
              <div className="hidden sm:block sm:col-span-2 text-right">
                <p className="text-[12px] text-white font-black group-hover:text-cyber-cyan transition-colors">{formatDateTimeBR(item.registrationDate, item.registrationTime)}</p>
              </div>
            </div>
          ))}
        </div>
        {displayCount < cases.length && (
          <div className="flex justify-center mt-4">
            <button
              type="button"
              onClick={() => setDisplayCount(prev => prev + 10)}
              className="bg-transparent border border-cyber-cyan text-cyber-cyan text-[11px] font-black uppercase tracking-widest px-5 py-2 rounded-lg hover:bg-cyber-cyan/10 transition-all"
            >
              Ver mais 10 ({cases.length - displayCount} restantes)
            </button>
          </div>
        )}
      </div>
    </div>
  );

  const renderMapView = () => (
    <div className="h-[calc(100vh-160px)] bg-black rounded-xl overflow-hidden border border-[#1e2530]">
      <CaseMap cases={cases} />
    </div>
  );

  const handleSaveAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    const nomeLimpo = newAgentForm.nome.trim();
    const telefoneLimpo = newAgentForm.telefone.trim();

    if (!nomeLimpo) {
      setAgentFormFeedback({ type: 'error', message: 'Informe o nome do agente.' });
      return;
    }

    const normNome = normalizeStr(nomeLimpo);
    const digitsTelefone = telefoneLimpo.replace(/\D/g, '');
    const duplicated = agents.some(a => {
      if (normalizeStr(a.nome) === normNome) return true;
      if (digitsTelefone && String(a.telefone || '').replace(/\D/g, '') === digitsTelefone) return true;
      return false;
    });

    if (duplicated) {
      setAgentFormFeedback({ type: 'error', message: 'Já existe um agente cadastrado com esse nome ou telefone.' });
      return;
    }

    setIsSavingAgent(true);
    setAgentFormFeedback(null);
    try {
      const response = await fetch('/api/nocodb/agentes_saude', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nome: nomeLimpo,
          telefone: telefoneLimpo,
          ativo: newAgentForm.ativo
        })
      });

      if (!response.ok) {
        const errPayload = await response.json().catch(() => null);
        setAgentFormFeedback({
          type: 'error',
          message: errPayload?.error || 'Não foi possível cadastrar o agente no NocoDB.'
        });
        return;
      }

      await fetchAgents();
      setNewAgentForm({ nome: '', telefone: '', ativo: true });
      setShowNewAgentForm(false);
      setAgentFormFeedback({ type: 'success', message: `Agente "${nomeLimpo}" cadastrado com sucesso.` });
    } catch {
      setAgentFormFeedback({ type: 'error', message: 'Erro de conexão ao cadastrar agente.' });
    } finally {
      setIsSavingAgent(false);
    }
  };

  const handleToggleAgentActive = async (agent: any) => {
    if (!agent.hasPersistedId) {
      setAgentFormFeedback({ type: 'error', message: 'Registro sem ID válido no NocoDB.' });
      return;
    }

    const nextActive = agent.ativo === false;
    setBusyAgentId(agent.id);
    setAgentFormFeedback(null);
    try {
      const response = await fetch(`/api/nocodb/agentes_saude/${encodeURIComponent(agent.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ativo: nextActive })
      });

      if (!response.ok) {
        const errPayload = await response.json().catch(() => null);
        setAgentFormFeedback({
          type: 'error',
          message: errPayload?.error || 'Não foi possível atualizar o status do agente.'
        });
        return;
      }

      await fetchAgents();
      setAgentFormFeedback({
        type: 'success',
        message: `Agente "${agent.nome}" marcado como ${nextActive ? 'ativo' : 'inativo'}.`
      });
    } catch {
      setAgentFormFeedback({ type: 'error', message: 'Erro de conexão ao atualizar agente.' });
    } finally {
      setBusyAgentId(null);
    }
  };

  const handleDeleteAgent = async (agent: any) => {
    if (!agent.hasPersistedId) {
      setAgentFormFeedback({ type: 'error', message: 'Registro sem ID válido no NocoDB.' });
      return;
    }

    setBusyAgentId(agent.id);
    setAgentFormFeedback(null);
    try {
      const response = await fetch(`/api/nocodb/agentes_saude/${encodeURIComponent(agent.id)}`, {
        method: 'DELETE'
      });

      if (!response.ok) {
        const errPayload = await response.json().catch(() => null);
        setAgentFormFeedback({
          type: 'error',
          message: errPayload?.error || 'Não foi possível excluir o agente.'
        });
        return;
      }

      setConfirmDeleteAgentId(null);
      await fetchAgents();
      setAgentFormFeedback({
        type: 'success',
        message: `Agente "${agent.nome}" excluído com sucesso.`
      });
    } catch {
      setAgentFormFeedback({ type: 'error', message: 'Erro de conexão ao excluir agente.' });
    } finally {
      setBusyAgentId(null);
    }
  };

  const renderAgentsView = () => {
    const activeCount = agents.filter(a => a.ativo !== false).length;
    const inactiveCount = agents.filter(a => a.ativo === false).length;

    const filteredAgents = agents.filter(a => {
      const isActive = a.ativo !== false;
      const statusMatch =
        agentStatusFilter === 'all' ||
        (agentStatusFilter === 'active' && isActive) ||
        (agentStatusFilter === 'inactive' && !isActive);

      const search = agentFilter.toLowerCase();
      const textMatch =
        a.nome.toLowerCase().includes(search) ||
        (a.telefone || '').toLowerCase().includes(search) ||
        (a.bairro_atuacao || '').toLowerCase().includes(search);

      return statusMatch && textMatch;
    });

    return (
      <div className="space-y-6">
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-[#111820] border border-[#1e2530] p-6 rounded-2xl">
          <div>
            <h2 className="text-white text-xl font-bold uppercase tracking-wider flex items-center gap-3">
              <Users className="text-cyber-cyan w-6 h-6" /> Equipe de Vigilância
            </h2>
            <p className="text-[10px] text-slate-500 uppercase mt-1 font-bold tracking-widest">Agentes de saúde registrados no ecossistema</p>
          </div>
          
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full lg:w-auto">
            <div className="flex items-center bg-black/40 border border-[#1e2530] rounded-xl p-1 gap-1">
              <button
                type="button"
                onClick={() => setAgentStatusFilter('active')}
                className={`px-3 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-widest transition-all ${
                  agentStatusFilter === 'active'
                    ? 'bg-[#00e676]/15 text-[#00e676] border border-[#00e676]/40'
                    : 'text-slate-500 hover:text-white border border-transparent'
                }`}
              >
                Ativos ({activeCount})
              </button>
              <button
                type="button"
                onClick={() => setAgentStatusFilter('inactive')}
                className={`px-3 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-widest transition-all ${
                  agentStatusFilter === 'inactive'
                    ? 'bg-[#ef5350]/15 text-[#ef5350] border border-[#ef5350]/40'
                    : 'text-slate-500 hover:text-white border border-transparent'
                }`}
              >
                Inativos ({inactiveCount})
              </button>
              <button
                type="button"
                onClick={() => setAgentStatusFilter('all')}
                className={`px-3 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-widest transition-all ${
                  agentStatusFilter === 'all'
                    ? 'bg-cyber-cyan/15 text-cyber-cyan border border-cyber-cyan/40'
                    : 'text-slate-500 hover:text-white border border-transparent'
                }`}
              >
                Todos ({agents.length})
              </button>
            </div>

            <div className="relative w-full sm:w-56">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
              <input 
                type="text"
                placeholder="BUSCAR AGENTE..."
                value={agentFilter}
                onChange={(e) => setAgentFilter(e.target.value)}
                className="w-full bg-black/40 border border-[#1e2530] rounded-xl py-2 pl-10 pr-4 text-[10px] text-white focus:border-cyber-cyan outline-none transition-all uppercase font-bold tracking-widest"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                setShowNewAgentForm(prev => !prev);
                setAgentFormFeedback(null);
              }}
              className="bg-cyber-cyan text-black font-black uppercase text-[10px] tracking-widest px-4 py-2.5 rounded-xl flex items-center justify-center gap-2 hover:bg-white transition-all shadow-[0_0_15px_rgba(0,242,255,0.2)] whitespace-nowrap"
            >
              {showNewAgentForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              {showNewAgentForm ? 'Fechar' : 'Cadastrar Agente'}
            </button>
          </div>
        </div>

        {agentFormFeedback && (
          <div
            className={`px-4 py-3 rounded-xl border text-xs font-bold flex items-center justify-between ${
              agentFormFeedback.type === 'success'
                ? 'bg-[#001a08] border-[#00e676]/40 text-[#00e676]'
                : 'bg-[#1a0505] border-[#ef5350]/40 text-[#ef5350]'
            }`}
          >
            <span>{agentFormFeedback.message}</span>
            <button
              type="button"
              onClick={() => setAgentFormFeedback(null)}
              className="opacity-70 hover:opacity-100 ml-3"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {showNewAgentForm && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-[#111820] border border-cyber-cyan/30 rounded-2xl p-6 shadow-2xl"
          >
            <h3 className="text-sm font-bold text-white uppercase tracking-wider mb-4 flex items-center gap-2">
              <Plus className="w-4 h-4 text-cyber-cyan" /> Novo Agente de Saúde
            </h3>
            <form onSubmit={handleSaveAgent} className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
              <div className="space-y-2">
                <label className="text-[10px] uppercase font-bold text-[#5a7080] tracking-widest">Nome</label>
                <input
                  type="text"
                  required
                  value={newAgentForm.nome}
                  onChange={e => setNewAgentForm(prev => ({ ...prev, nome: e.target.value }))}
                  placeholder="Ex.: Maria Silva"
                  className="w-full bg-[#080c10] border border-[#1e2530] rounded-lg p-3 text-white text-xs focus:border-cyber-cyan outline-none"
                />
              </div>

              <div className="space-y-2">
                <label className="text-[10px] uppercase font-bold text-[#5a7080] tracking-widest">Telefone</label>
                <input
                  type="tel"
                  required
                  value={newAgentForm.telefone}
                  onChange={e => setNewAgentForm(prev => ({ ...prev, telefone: e.target.value }))}
                  placeholder="(18) 99999-9999"
                  className="w-full bg-[#080c10] border border-[#1e2530] rounded-lg p-3 text-white text-xs focus:border-cyber-cyan outline-none"
                />
              </div>

              <div className="space-y-2">
                <label className="text-[10px] uppercase font-bold text-[#5a7080] tracking-widest">Status</label>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setNewAgentForm(prev => ({ ...prev, ativo: !prev.ativo }))}
                    className={`flex-1 flex items-center justify-center gap-2 p-3 rounded-lg border text-xs font-black uppercase tracking-widest transition-all ${
                      newAgentForm.ativo
                        ? 'bg-[#001a08] border-[#00e676]/50 text-[#00e676]'
                        : 'bg-[#1a0505] border-[#ef5350]/50 text-[#ef5350]'
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full ${newAgentForm.ativo ? 'bg-[#00e676]' : 'bg-[#ef5350]'}`} />
                    {newAgentForm.ativo ? 'Ativo' : 'Inativo'}
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingAgent}
                    className="bg-cyber-cyan text-black font-black uppercase text-[10px] tracking-widest px-5 py-3.5 rounded-lg hover:bg-white transition-all disabled:opacity-50 whitespace-nowrap"
                  >
                    {isSavingAgent ? 'Salvando...' : 'Salvar'}
                  </button>
                </div>
              </div>
            </form>
          </motion.div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredAgents.length > 0 ? (
            filteredAgents.map(agent => {
              const isActive = agent.ativo !== false;
              const isBusy = busyAgentId === agent.id;
              const isConfirmingDelete = confirmDeleteAgentId === agent.id;
              return (
                <motion.div 
                  key={agent.id}
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="bg-[#111820] border border-[#1e2530] rounded-2xl p-6 flex flex-col gap-4 hover:border-cyber-cyan/30 hover:shadow-[0_0_20px_rgba(0,242,255,0.05)] transition-all group relative overflow-hidden"
                >
                  <div className="absolute top-0 right-0 w-24 h-24 bg-cyber-cyan/5 -rotate-45 translate-x-12 -translate-y-12 pointer-events-none" />

                  <div className="flex items-center gap-5">
                    <div className="w-16 h-16 rounded-full border-2 border-[#1e2530] group-hover:border-cyber-cyan p-0.5 transition-all bg-[#070b11] shrink-0 overflow-hidden">
                      <img 
                        src={agentEmblemImg} 
                        alt={`Emblema Agente - ${agent.nome}`} 
                        className="w-full h-full rounded-full object-cover scale-[1.16]"
                      />
                    </div>
                    
                    <div className="flex-1 min-w-0">
                      <h3 className="text-white font-black uppercase tracking-tight text-sm truncate">{agent.nome}</h3>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <Phone className="w-3 h-3 text-cyber-cyan/70 shrink-0" />
                        <p className="text-[10px] text-slate-400 font-mono truncate">
                          {agent.telefone || 'Telefone não informado'}
                        </p>
                      </div>
                      
                      <div className="mt-3 pt-2.5 border-t border-[#1e2530] flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className={`w-2 h-2 rounded-full ${
                            isActive
                              ? 'bg-[#00e676] animate-pulse shadow-[0_0_8px_rgba(0,230,118,0.4)]'
                              : 'bg-[#ef5350]'
                          }`} />
                          <span className={`text-[9px] font-black uppercase tracking-widest ${
                            isActive ? 'text-[#00e676]' : 'text-[#ef5350]'
                          }`}>
                            {isActive ? 'Ativo' : 'Inativo'}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 text-slate-400">
                          <Shield className="w-3 h-3" />
                          <span className="text-[9px] font-bold uppercase truncate max-w-[110px]">
                            {agent.bairro_atuacao || agent.cargo || 'Agente de Campo'}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#1e2530]/70 flex items-center justify-between gap-2">
                    {isConfirmingDelete ? (
                      <>
                        <span className="text-[9px] text-[#ef5350] font-black uppercase tracking-wider">
                          Confirmar exclusão?
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDeleteAgent(agent)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#ef5350] text-white text-[9px] font-black uppercase tracking-wider hover:bg-[#ff5252] transition-all disabled:opacity-50"
                          >
                            {isBusy ? 'Excluindo...' : 'Sim, Excluir'}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteAgentId(null)}
                            className="px-2.5 py-1.5 rounded-lg bg-black/40 border border-[#1e2530] text-slate-400 text-[9px] font-black uppercase tracking-wider hover:text-white transition-all"
                          >
                            Cancelar
                          </button>
                        </div>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleToggleAgentActive(agent)}
                          className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border text-[9px] font-black uppercase tracking-widest transition-all disabled:opacity-50 ${
                            isActive
                              ? 'bg-black/40 border-[#1e2530] text-amber-400 hover:border-amber-400/50 hover:bg-amber-500/10'
                              : 'bg-black/40 border-[#1e2530] text-[#00e676] hover:border-[#00e676]/50 hover:bg-[#00e676]/10'
                          }`}
                        >
                          <Power className="w-3 h-3" />
                          {isBusy ? 'Atualizando...' : isActive ? 'Desativar' : 'Reativar'}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteAgentId(agent.id)}
                          className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-black/40 border border-[#1e2530] text-slate-400 hover:text-[#ef5350] hover:border-[#ef5350]/50 hover:bg-[#ef5350]/10 text-[9px] font-black uppercase tracking-widest transition-all disabled:opacity-50"
                          title="Excluir agente"
                        >
                          <Trash2 className="w-3 h-3" />
                          Excluir
                        </button>
                      </>
                    )}
                  </div>
                </motion.div>
              );
            })
          ) : (
            <div className="col-span-full py-20 text-center border-2 border-dashed border-[#1e2530] rounded-3xl">
              <Users className="w-12 h-12 text-[#1e2530] mx-auto mb-4" />
              <p className="text-slate-600 font-black uppercase tracking-[0.2em]">
                {agentStatusFilter === 'active'
                  ? 'Nenhum agente ativo localizado'
                  : agentStatusFilter === 'inactive'
                    ? 'Nenhum agente inativo localizado'
                    : 'Nenhum agente localizado'}
              </p>
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderNewCaseView = () => (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="bg-[#111820] border border-[#1e2530] p-8 rounded-2xl shadow-2xl">
        <h2 className="text-xl font-bold text-white mb-6 uppercase tracking-wider flex items-center gap-3">
          <Plus className="text-cyber-cyan" /> NOVO REGISTRO DE CASO
        </h2>
        {caseFormFeedback && (
          <div
            className={`mb-4 px-4 py-3 rounded-xl border text-xs font-bold flex items-center justify-between ${
              caseFormFeedback.type === 'success'
                ? 'bg-[#001a08] border-[#00e676]/40 text-[#00e676]'
                : 'bg-[#1a0505] border-[#ef5350]/40 text-[#ef5350]'
            }`}
          >
            <span>{caseFormFeedback.message}</span>
            <button
              type="button"
              onClick={() => setCaseFormFeedback(null)}
              className="opacity-70 hover:opacity-100 ml-3"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
        <form onSubmit={handleSaveCase} className="space-y-6">
          <div className="space-y-2">
            <label className="text-[10px] uppercase font-bold text-[#5a7080] tracking-widest">Endereço Completo</label>
            <input 
              type="text" required value={newCaseForm.endereco}
              onChange={e => setNewCaseForm({...newCaseForm, endereco: e.target.value})}
              className="w-full bg-[#080c10] border border-[#1e2530] rounded-lg p-3 text-white focus:border-cyber-cyan outline-none"
              placeholder="Rua, Número, Bairro"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-[10px] uppercase font-bold text-[#5a7080] tracking-widest">Bairro</label>
              <select 
                value={newCaseForm.bairro} onChange={e => setNewCaseForm({...newCaseForm, bairro: e.target.value})}
                className="w-full bg-[#080c10] border border-[#1e2530] rounded-lg p-3 text-white appearance-none focus:border-cyber-cyan outline-none"
              >
                {(bairros.length > 0 ? bairros.map(b => b.nome) : (neighborhoodNames.length > 0 ? neighborhoodNames : ['Centro', 'Vila Sumaré', 'Vila Operária', 'Vila Nova'])).map((nome, idx) => (
                  <option key={`${nome}-${idx}`} value={nome}>{nome}</option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <label className="text-[10px] uppercase font-bold text-[#5a7080] tracking-widest">Agente Responsável</label>
              <select
                required
                value={newCaseForm.agente} onChange={e => setNewCaseForm({...newCaseForm, agente: e.target.value})}
                className="w-full bg-[#080c10] border border-[#1e2530] rounded-lg p-3 text-white appearance-none focus:border-cyber-cyan outline-none"
              >
                <option value="" disabled>Selecione um agente</option>
                {agents.filter(a => a.ativo !== false).map(a => (
                  <option key={a.id} value={a.nome}>{a.nome}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-[10px] uppercase font-bold text-[#5a7080] tracking-widest">Classificação</label>
            <select 
              value={newCaseForm.status} onChange={e => setNewCaseForm({...newCaseForm, status: e.target.value})}
              className="w-full bg-[#080c10] border border-[#1e2530] rounded-lg p-3 text-white appearance-none focus:border-cyber-cyan outline-none"
            >
              <option value="Suspeito">Suspeito</option>
              <option value="Confirmado">Confirmado</option>
              <option value="Descartado">Descartado</option>
            </select>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-[10px] uppercase font-bold text-[#5a7080] tracking-widest">Coordenadas Geográficas</label>
              <div className="flex gap-2">
                <button 
                  type="button"
                  onClick={getCurrentLocation}
                  className="flex items-center gap-1.5 text-[9px] font-black text-cyber-cyan hover:text-white transition-colors uppercase tracking-widest"
                >
                  <Locate className="w-3 h-3" /> Minha Localização
                </button>
                <button 
                  type="button"
                  onClick={() => setShowMapPicker(!showMapPicker)}
                  className="flex items-center gap-1.5 text-[9px] font-black text-cyber-cyan hover:text-white transition-colors uppercase tracking-widest"
                >
                  <MapIcon className="w-3 h-3" /> {showMapPicker ? 'Fechar Mapa' : 'Ajustar no Mapa'}
                </button>
              </div>
            </div>

            {showMapPicker && (
              <motion.div 
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 250 }}
                className="w-full overflow-hidden rounded-xl border border-cyber-cyan/30"
              >
                <CaseMap 
                  cases={[]} 
                  onMapClick={(lat, lng) => setNewCaseForm(prev => ({ ...prev, latitude: lat, longitude: lng }))}
                  pickerLocation={[newCaseForm.latitude, newCaseForm.longitude]}
                />
              </motion.div>
            )}

            <div className="grid grid-cols-2 gap-4">
              <div className="bg-[#080c10] border border-[#1e2530] rounded-lg p-3 flex flex-col">
                <span className="text-[8px] text-[#5a7080] uppercase font-bold mb-1">Latitude</span>
                <span className="text-xs text-white font-mono">{newCaseForm.latitude}</span>
              </div>
              <div className="bg-[#080c10] border border-[#1e2530] rounded-lg p-3 flex flex-col">
                <span className="text-[8px] text-[#5a7080] uppercase font-bold mb-1">Longitude</span>
                <span className="text-xs text-white font-mono">{newCaseForm.longitude}</span>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-[10px] uppercase font-bold text-[#5a7080] tracking-widest">Observações</label>
            <textarea 
              rows={3} value={newCaseForm.observacoes}
              onChange={e => setNewCaseForm({...newCaseForm, observacoes: e.target.value})}
              className="w-full bg-[#080c10] border border-[#1e2530] rounded-lg p-3 text-white focus:border-cyber-cyan outline-none resize-none"
              placeholder="Detalhes adicionais sobre o caso..."
            />
          </div>
          <button 
            disabled={isSimulating}
            type="submit" 
            className="w-full bg-cyber-cyan text-black font-black p-4 rounded-xl shadow-[0_0_20px_rgba(0,242,255,0.2)] hover:shadow-[0_0_30px_rgba(0,242,255,0.4)] transition-all disabled:opacity-50"
          >
            {isSimulating ? 'Sincronizando...' : 'FINALIZAR REGISTRO'}
          </button>
        </form>
      </div>
    </div>
  );

  return (
    <main className="flex-1 overflow-auto bg-[#080c10] p-4 sm:p-6 lg:p-10 pt-20 lg:pt-10">
      {currentView === 'overview' && renderOverview()}
      {currentView === 'map' && renderMapView()}
      {currentView === 'agents' && renderAgentsView()}
      {currentView === 'new_case' && renderNewCaseView()}
      {currentView === 'notifications' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-[#1e2530] pb-3">
            <div>
              <h2 className="text-white text-xl font-bold uppercase tracking-wider flex items-center gap-3">
                <Bell className="text-cyber-cyan w-6 h-6" /> Notificações Recentes
              </h2>
              <p className="text-[10px] text-slate-500 uppercase mt-1 font-bold tracking-widest">Últimos casos registrados no sistema</p>
            </div>
            <span className="text-[10px] text-cyber-cyan font-bold uppercase tracking-widest">
              {cases.length} registro{cases.length !== 1 ? 's' : ''}
            </span>
          </div>

          {cases.length === 0 ? (
            <div className="py-20 text-center border-2 border-dashed border-[#1e2530] rounded-3xl">
              <Bell className="w-12 h-12 text-[#1e2530] mx-auto mb-4" />
              <p className="text-slate-600 font-black uppercase tracking-[0.2em]">
                Nenhuma nova notificação detectada
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {cases.slice().reverse().slice(0, 20).map((c) => (
                <div
                  key={c.id}
                  className="bg-[#111820] border border-[#1e2530] rounded-lg p-4 hover:border-cyber-cyan/30 transition-all"
                >
                  <div className="flex justify-between items-start gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-[8px] font-black px-2 py-0.5 rounded border border-opacity-30 uppercase tracking-widest ${
                          c.status === CaseStatus.CONFIRMED ? 'bg-[#1a0505] text-[#ef5350] border-[#ef5350]' :
                          c.status === CaseStatus.SUSPECTED ? 'bg-[#1a1200] text-[#ffb300] border-[#ffb300]' :
                          'bg-[#001a08] text-[#00e676] border-[#00e676]'
                        }`}>
                          {c.status}
                        </span>
                        <span className="text-[9px] text-cyber-cyan font-bold uppercase tracking-widest">{c.neighborhood}</span>
                      </div>
                      <p className="text-[13px] text-white font-bold truncate">{c.address}</p>
                      <p className="text-[10px] text-slate-500 mt-1 flex items-center gap-1.5">
                        <User className="w-3 h-3" /> {c.agentName}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[11px] text-white font-mono">{formatDateTimeBR(c.registrationDate, c.registrationTime)}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </main>
  );
}
