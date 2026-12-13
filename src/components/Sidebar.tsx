import React from 'react';
import { 
  LayoutDashboard, 
  Map as MapIcon, 
  Users, 
  Settings, 
  Bell, 
  HelpCircle,
  Menu,
  X,
  Plus,
  MapPin,
  AlertTriangle
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { View } from '../App';
import { CaseStatus, DengueCase } from '../types';
import { calcularNivelRiscoBairro } from '../utils/risco';
import { SAO_PAULO_TIMEZONE } from '../utils/date';

interface SidebarProps {
  currentView: View;
  onNavigate: (view: View) => void;
  newNotificationsCount: number;
  onSync: () => Promise<void>;
  cases: DengueCase[];
}

export default function Sidebar({ currentView, onNavigate, newNotificationsCount, onSync, cases }: SidebarProps) {
  const [isOpen, setIsOpen] = React.useState(typeof window !== 'undefined' ? window.innerWidth >= 1024 : true);
  const [syncSeconds, setSyncSeconds] = React.useState(30);
  const [time, setTime] = React.useState(new Date());
  const onSyncRef = React.useRef(onSync);

  React.useEffect(() => {
    onSyncRef.current = onSync;
  }, [onSync]);

  React.useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 1024) setIsOpen(true);
      else setIsOpen(false);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  React.useEffect(() => {
    let remaining = 30;
    const timer = setInterval(() => {
      setTime(new Date());
      remaining -= 1;
      if (remaining <= 0) {
        remaining = 30;
        void onSyncRef.current();
      }
      setSyncSeconds(remaining);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const riskSummary = React.useMemo(() => {
    const counts = new Map<string, { name: string; total: number }>();

    cases.forEach((c) => {
      if (c.status !== CaseStatus.CONFIRMED && c.status !== CaseStatus.SUSPECTED) return;
      const rawName = (c.neighborhood || '').trim();
      if (!rawName) return;
      const key = rawName.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      const existing = counts.get(key);
      if (existing) {
        existing.total += 1;
      } else {
        counts.set(key, { name: rawName, total: 1 });
      }
    });

    const highRisk: string[] = [];
    const mediumRisk: string[] = [];

    counts.forEach(({ name, total }) => {
      const nivel = calcularNivelRiscoBairro(total);
      if (nivel === 'ALTA') highRisk.push(name);
      else if (nivel === 'MÉDIA') mediumRisk.push(name);
    });

    return { highRisk, mediumRisk };
  }, [cases]);

  const formatNeighborhoodList = (names: string[]) => {
    if (names.length <= 1) return names[0] || '';
    if (names.length === 2) return `${names[0]} e ${names[1]}`;
    return `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`;
  };

  const menuItems: { icon: React.ReactNode; label: string; view: View }[] = [
    { icon: <LayoutDashboard className="w-4 h-4" />, label: 'Painel Geral', view: 'overview' },
    { icon: <MapPin className="w-4 h-4" />, label: 'Mapa Completo', view: 'map' },
    { icon: <Users className="w-4 h-4" />, label: 'Agentes / Equipes', view: 'agents' },
    { icon: <Bell className="w-4 h-4" />, label: 'Notificações', view: 'notifications' },
  ];

  const handleNavigation = (view: View) => {
    onNavigate(view);
    if (window.innerWidth < 1024) setIsOpen(false);
  };

  return (
    <>
      <button 
        onClick={() => setIsOpen(!isOpen)}
        className="fixed top-4 left-4 z-50 p-2 bg-[#0a0e14]/80 backdrop-blur-md rounded-lg border border-[#1e2530] lg:hidden text-cyber-cyan shadow-lg active:scale-95 transition-transform"
      >
        {isOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
      </button>

      <AnimatePresence>
        {isOpen && (
          <>
            {/* Mobile Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsOpen(false)}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-30 lg:hidden"
            />
            
            <motion.aside 
              initial={{ x: -210 }}
              animate={{ x: 0 }}
              exit={{ x: -210 }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="w-[210px] bg-[#0a0e14] border-r border-[#1e2530] h-screen flex flex-col fixed lg:static z-40 overflow-y-auto noscrollbar"
            >
              <div className="p-6 flex flex-col items-center gap-4">
                <div 
                  className="w-16 h-16 rounded-full border-2 border-cyber-cyan flex items-center justify-center cursor-pointer group hover:bg-cyber-cyan/10 transition-all"
                  onClick={() => handleNavigation('overview')}
                >
                  <motion.div animate={{ rotate: [0, 10, -10, 0] }} transition={{ duration: 4, repeat: Infinity }}>
                    <LayoutDashboard className="w-7 h-7 text-cyber-cyan" />
                  </motion.div>
                </div>
                <div className="text-center">
                  <h2 className="text-[15px] font-semibold text-white tracking-[0.1em] uppercase leading-tight">
                    DENGUE<br />
                    <span className="text-cyber-cyan text-[13px] tracking-[0.2em]">VIGILÂNCIA</span>
                  </h2>
                </div>
              </div>

              <div className="px-4 space-y-4 mb-8">
                <div className="bg-[#111820] border border-[#1e2530] rounded-lg p-3 text-center">
                  <p className="text-[10px] text-[#5a7080] uppercase tracking-wider mb-1">PRÓXIMA SINCRONIZAÇÃO</p>
                  <div className="flex flex-col items-center">
                    <span className="text-2xl font-bold text-cyber-cyan tabular-nums">{syncSeconds}</span>
                    <span className="text-[11px] text-cyber-cyan uppercase font-bold tracking-tighter">segundos</span>
                  </div>
                  <div className="h-[3px] bg-[#1e2530] rounded-full mt-2 overflow-hidden">
                    <motion.div 
                      initial={{ width: '100%' }}
                      animate={{ width: `${(syncSeconds / 30) * 100}%` }}
                      transition={{ duration: 1, ease: 'linear' }}
                      className="h-full bg-cyber-cyan"
                    />
                  </div>
                </div>

                <div className="bg-[#111820] border border-[#1e2530] rounded-lg p-3 text-center">
                  <p className="text-[10px] text-[#5a7080] uppercase tracking-wider mb-1">HORÁRIO LOCAL</p>
                  <span className="text-[18px] font-bold text-cyber-cyan tracking-[0.1em] tabular-nums">
                    {time.toLocaleTimeString('pt-BR', { hour12: false, timeZone: SAO_PAULO_TIMEZONE })}
                  </span>
                  <div className="flex items-center justify-center gap-2 mt-1">
                    <div className="w-1.5 h-1.5 rounded-full bg-[#00e676] animate-pulse shadow-[0_0_8px_#00e676]" />
                    <span className="text-[10px] text-[#00e676] font-bold uppercase tracking-widest">Sincronizado</span>
                  </div>
                </div>

                {riskSummary.highRisk.length > 0 ? (
                  <div className="bg-[#1a0808] border border-[#e5353599] rounded-lg p-3">
                    <div className="flex items-center gap-2 text-[#ef5350] font-bold text-[12px] mb-1">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      Alerta Crítico
                    </div>
                    <p className="text-[10px] text-[#a04040] leading-relaxed">
                      Altos índices registrados em {formatNeighborhoodList(riskSummary.highRisk)}. Vigilância recomendada.
                    </p>
                  </div>
                ) : riskSummary.mediumRisk.length > 0 ? (
                  <div className="bg-[#1a1200] border border-[#ffb30099] rounded-lg p-3">
                    <div className="flex items-center gap-2 text-[#ffb300] font-bold text-[12px] mb-1">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      Atenção
                    </div>
                    <p className="text-[10px] text-[#b3862d] leading-relaxed">
                      Índices moderados registrados em {formatNeighborhoodList(riskSummary.mediumRisk)}. Monitoramento recomendado.
                    </p>
                  </div>
                ) : (
                  <div className="bg-[#111820] border border-[#1e2530] rounded-lg p-3">
                    <div className="flex items-center gap-2 text-[#8899aa] font-bold text-[12px] mb-1">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      Sem Alertas
                    </div>
                    <p className="text-[10px] text-[#5a7080] leading-relaxed">
                      Nenhum alerta, todos os bairros em nível baixo.
                    </p>
                  </div>
                )}
              </div>

              <nav className="flex-1 px-2 space-y-1">
                {menuItems.map((item) => (
                  <button 
                    key={item.label}
                    onClick={() => handleNavigation(item.view)}
                    className={`w-full flex items-center justify-between p-3 rounded-md transition-all uppercase text-[11px] font-bold tracking-widest ${
                      currentView === item.view 
                        ? 'bg-cyber-cyan/10 text-cyber-cyan border-l-2 border-cyber-cyan' 
                        : 'text-[#5a7080] hover:bg-[#111820] hover:text-[#ccd6e0]'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className={`relative ${currentView === item.view ? 'text-cyber-cyan' : 'text-[#5a7080]'}`}>
                        {item.icon}
                        {item.view === 'notifications' && newNotificationsCount > 0 && (
                          <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyber-red opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-cyber-red border border-black"></span>
                          </span>
                        )}
                      </span>
                      {item.label}
                    </div>
                    {item.view === 'notifications' && newNotificationsCount > 0 && (
                      <span className="bg-cyber-red text-white text-[9px] px-1.5 py-0.5 rounded-full font-black min-w-[18px] text-center shadow-[0_0_8px_rgba(239,83,80,0.4)]">
                        {newNotificationsCount}
                      </span>
                    )}
                  </button>
                ))}
                
                <button 
                  onClick={() => handleNavigation('new_case')}
                  className={`w-full flex items-center gap-3 p-3 rounded-md transition-all uppercase text-[11px] font-bold tracking-widest ${
                    currentView === 'new_case' 
                      ? 'bg-cyber-cyan/10 text-cyber-cyan border-l-2 border-cyber-cyan' 
                      : 'text-[#5a7080] hover:bg-[#111820] hover:text-[#ccd6e0]'
                  }`}
                >
                  <Plus className="w-4 h-4" />
                  Novo Registro
                </button>
              </nav>

            <div className="p-4 border-t border-[#1e2530] mt-auto">
              <div className="flex items-center justify-between text-[11px] text-[#3a5060]">
                <span>Dengue Vigilância</span>
                <span>v1.0</span>
              </div>
            </div>
          </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
