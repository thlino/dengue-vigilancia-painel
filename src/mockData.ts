import { CaseStatus, DengueCase } from './types';

export const mockCases: DengueCase[] = [
  {
    id: '1',
    address: 'Rua Das Palmeiras 55',
    neighborhood: 'Centro',
    latitude: -21.8876,
    longitude: -51.8421,
    operationalStatus: 'registrado',
    status: CaseStatus.CONFIRMED,
    registrationDate: '2026-05-13',
    registrationTime: '20:43',
    observations: 'Tem criadouros e mora sozinho',
    agentName: 'Maria Silva'
  },
  {
    id: '2',
    address: 'Olavio Bilac 451',
    neighborhood: 'Vila Sumaré',
    latitude: -21.8895,
    longitude: -51.8482,
    operationalStatus: 'registrado',
    status: CaseStatus.DISCARDED,
    registrationDate: '2026-05-13',
    registrationTime: '22:34',
    observations: 'Sem criadouros',
    agentName: 'Carlos Oliveira'
  },
  {
    id: '3',
    address: 'Rua Florianópolis 129',
    neighborhood: 'Vila Operária',
    latitude: -21.8837,
    longitude: -51.8434,
    operationalStatus: 'registrado',
    status: CaseStatus.SUSPECTED,
    registrationDate: '2026-05-13',
    registrationTime: '22:37',
    observations: 'Pequeno vaso com criadouros',
    agentName: 'Ana Costa'
  },
  {
    id: '4',
    address: 'Av. Brasil 1200',
    neighborhood: 'Centro',
    latitude: -21.8857,
    longitude: -51.8405,
    operationalStatus: 'registrado',
    status: CaseStatus.CONFIRMED,
    registrationDate: '2026-05-10',
    registrationTime: '10:15',
    observations: 'Vários focos no quintal',
    agentName: 'João Pereira'
  },
  {
    id: '5',
    address: 'Rua das Flores 33',
    neighborhood: 'Vila Nova',
    latitude: -21.8890,
    longitude: -51.8382,
    operationalStatus: 'registrado',
    status: CaseStatus.CONFIRMED,
    registrationDate: '2026-05-12',
    registrationTime: '15:20',
    observations: 'Caixa d\'água destampada',
    agentName: 'Mariana Santos'
  }
];

export const mockMonthlyTrends = [
  { name: 'Jan', cases: 45 },
  { name: 'Fev', cases: 52 },
  { name: 'Mar', cases: 88 },
  { name: 'Abr', cases: 67 },
  { name: 'Mai', cases: 94 },
  { name: 'Jun', cases: 30 },
];
