import { podeSetor } from './core.js';

// Rotas do canal administrativo. `setor` = quem pode ver (admin/gerente veem tudo).
export const ROTAS = [
  { id: 'inicio',       nome: 'Início',          icone: '🏠', grupo: 'Geral' },
  { id: 'os',           nome: 'Ordens de Serviço', icone: '🖨️', grupo: 'Produção', setor: 'producao', cor: '#2563eb' },
  { id: 'clientes',     nome: 'Clientes',        icone: '👥', grupo: 'Comercial', setor: ['vendas', 'atendimento'], cor: '#0d9488' },
  { id: 'crm',          nome: 'Funil CRM',       icone: '🎯', grupo: 'Comercial', setor: 'vendas', cor: '#7c3aed' },
  { id: 'orcamentos',   nome: 'Orçamentos',      icone: '🧾', grupo: 'Comercial', setor: 'vendas', cor: '#9333ea' },
  { id: 'atendimento',  nome: 'Atendimento WhatsApp', icone: '💬', grupo: 'Comercial', setor: 'atendimento', cor: '#16a34a' },
  { id: 'expedicao',    nome: 'Expedição / Entregas', icone: '🚚', grupo: 'Logística', setor: 'expedicao', cor: '#dc2626' },
  { id: 'almoxarifado', nome: 'Almoxarifado',    icone: '📦', grupo: 'Suprimentos', setor: 'almoxarifado', cor: '#f59e0b' },
  { id: 'compras',      nome: 'Compras',         icone: '🛒', grupo: 'Suprimentos', setor: 'compras', cor: '#ea580c' },
  { id: 'fornecedores', nome: 'Fornecedores',    icone: '🏭', grupo: 'Suprimentos', setor: 'compras', cor: '#a16207' },
  { id: 'financeiro',   nome: 'Financeiro',      icone: '💰', grupo: 'Financeiro', setor: 'financeiro', cor: '#15803d' },
  { id: 'usuarios',     nome: 'Usuários e acessos', icone: '🔐', grupo: 'Administração', admin: true, cor: '#334155' },
  { id: 'importar',     nome: 'Importar Web Gráficas', icone: '⇪', grupo: 'Administração', admin: true, cor: '#0e5f76' },
];

export function podeRota(perfil, r) {
  if (r.admin) return perfil.papel === 'admin';
  if (!r.setor) return true;
  const s = Array.isArray(r.setor) ? r.setor : [r.setor];
  return s.some((x) => podeSetor(perfil, x));
}

