import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { SUPABASE_URL, SUPABASE_ANON_KEY, DOMINIO_USUARIO, EMPRESA, SITE_PUBLICO } from './config.js';

export { EMPRESA };
export const configurado = !SUPABASE_URL.startsWith('COLE_');

export const sb = configurado
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true } })
  : null;

// cliente separado (sem sessão) para o admin cadastrar usuários sem sair da própria conta
export const sbCadastro = () => createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: false, autoRefreshToken: false, storageKey: 'gestao-cadastro' },
});

export const emailDeUsuario = (u) => `${u.trim().toLowerCase()}@${DOMINIO_USUARIO}`;

// ---------------------------------------------------------------- setores
export const SETORES = {
  vendas:       { nome: 'Vendas / CRM',  icone: '🤝' },
  atendimento:  { nome: 'Atendimento',   icone: '💬' },
  producao:     { nome: 'Produção',      icone: '🖨️' },
  expedicao:    { nome: 'Expedição',     icone: '🚚' },
  almoxarifado: { nome: 'Almoxarifado',  icone: '📦' },
  compras:      { nome: 'Compras',       icone: '🛒' },
  financeiro:   { nome: 'Financeiro',    icone: '💰' },
};

export const PAPEIS = {
  admin: 'Administrador', gerente: 'Gerente', operador: 'Operador (por setor)',
  entregador: 'Entregador', pendente: 'Pendente (sem acesso)',
};

export const STATUS_OS = {
  arte:       { nome: 'Arte / Criação',     cor: '#7c3aed' },
  aprovacao:  { nome: 'Aprovação cliente',  cor: '#16a34a' },
  impressao:  { nome: 'Impressão',          cor: '#2563eb' },
  acabamento: { nome: 'Acabamento',         cor: '#f59e0b' },
  pronto:     { nome: 'Pronto',             cor: '#0d9488' },
  expedicao:  { nome: 'Expedição',          cor: '#dc2626' },
  entregue:   { nome: 'Entregue',           cor: '#64748b' },
  cancelado:  { nome: 'Cancelado',          cor: '#94a3b8' },
};

export const STATUS_ENTREGA = {
  criada:    { nome: 'Criada',          cor: '#64748b' },
  atribuida: { nome: 'Atribuída',       cor: '#7c3aed' },
  em_curso:  { nome: 'Em entrega',      cor: '#2563eb' },
  entregue:  { nome: 'Entregue',        cor: '#16a34a' },
  falhou:    { nome: 'Não entregue',    cor: '#dc2626' },
  cancelada: { nome: 'Cancelada',       cor: '#94a3b8' },
};

export const ETAPAS_CRM = {
  lead: 'Lead', contato: 'Contato', orcamento: 'Orçamento',
  negociacao: 'Negociação', ganho: 'Ganho', perdido: 'Perdido',
};

// ---------------------------------------------------------------- formatos
export const moeda = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const num = (v) => Number(v || 0).toLocaleString('pt-BR', { maximumFractionDigits: 3 });
export const data = (v) => v ? new Date(v.length === 10 ? v + 'T12:00:00' : v).toLocaleDateString('pt-BR') : '—';
export const dataHora = (v) => v ? new Date(v).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—';
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const soNumeros = (s) => String(s || '').replace(/\D/g, '');

// ---------------------------------------------------------------- DOM
export const $ = (sel, el = document) => el.querySelector(sel);
export const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

export function toast(msg, tipo = 'ok') {
  let box = $('#toasts');
  if (!box) { box = document.createElement('div'); box.id = 'toasts'; document.body.append(box); }
  const t = document.createElement('div');
  t.className = `toast ${tipo}`;
  t.textContent = msg;
  box.append(t);
  setTimeout(() => t.remove(), 4200);
}

export function erro(e) {
  console.error(e);
  toast(e?.message || String(e), 'erro');
}

/** Abre um modal. `corpo` é HTML. Retorna {el, fechar}. */
export function modal(titulo, corpo, { largo = false } = {}) {
  const fundo = document.createElement('div');
  fundo.className = 'modal-fundo';
  fundo.innerHTML = `<div class="modal ${largo ? 'largo' : ''}">
      <div class="modal-topo"><h3>${esc(titulo)}</h3><button class="x" aria-label="Fechar">✕</button></div>
      <div class="modal-corpo">${corpo}</div></div>`;
  const fechar = () => fundo.remove();
  fundo.addEventListener('click', (e) => { if (e.target === fundo) fechar(); });
  $('.x', fundo).onclick = fechar;
  document.body.append(fundo);
  return { el: fundo, fechar };
}

/**
 * Formulário genérico.
 * campos: [{nome, rotulo, tipo:'text'|'number'|'date'|'select'|'textarea'|'checkbox'|'email'|'tel', opcoes:[[valor,rotulo]], obrig}]
 */
export function formHTML(campos, valores = {}) {
  return `<form class="form">${campos.map((c) => {
    const v = valores[c.nome] ?? c.padrao ?? '';
    const req = c.obrig ? 'required' : '';
    let input;
    if (c.tipo === 'select') {
      input = `<select name="${c.nome}" ${req}>${c.vazio !== false ? '<option value="">—</option>' : ''}${(c.opcoes || [])
        .map(([val, rot]) => `<option value="${esc(val)}" ${String(val) === String(v) ? 'selected' : ''}>${esc(rot)}</option>`).join('')}</select>`;
    } else if (c.tipo === 'textarea') {
      input = `<textarea name="${c.nome}" rows="3" ${req}>${esc(v)}</textarea>`;
    } else if (c.tipo === 'checkbox') {
      return `<label class="check"><input type="checkbox" name="${c.nome}" ${v ? 'checked' : ''}> ${esc(c.rotulo)}</label>`;
    } else if (c.tipo === 'multi') {
      const sel = Array.isArray(v) ? v : [];
      return `<fieldset class="multi"><legend>${esc(c.rotulo)}</legend>${c.opcoes.map(([val, rot]) =>
        `<label class="check"><input type="checkbox" name="${c.nome}" value="${esc(val)}" ${sel.includes(val) ? 'checked' : ''}> ${esc(rot)}</label>`).join('')}</fieldset>`;
    } else {
      input = `<input name="${c.nome}" type="${c.tipo || 'text'}" value="${esc(v)}" ${c.tipo === 'number' ? 'step="any"' : ''} ${req} ${c.placeholder ? `placeholder="${esc(c.placeholder)}"` : ''}>`;
    }
    return `<label class="${c.largura || ''}"><span>${esc(c.rotulo)}${c.obrig ? ' *' : ''}</span>${input}</label>`;
  }).join('')}<div class="form-acoes"><button class="btn primario" type="submit">Salvar</button></div></form>`;
}

export function lerForm(form, campos) {
  const fd = new FormData(form);
  const o = {};
  for (const c of campos) {
    if (c.tipo === 'checkbox') o[c.nome] = fd.get(c.nome) === 'on';
    else if (c.tipo === 'multi') o[c.nome] = fd.getAll(c.nome);
    else {
      let v = fd.get(c.nome);
      if (v === '' || v === null) v = null;
      else if (c.tipo === 'number') v = Number(v);
      o[c.nome] = v;
    }
  }
  return o;
}

/** Abre um formulário num modal e chama salvar(dados). */
export function abrirForm(titulo, campos, valores, salvar) {
  const m = modal(titulo, formHTML(campos, valores));
  const f = $('form', m.el);
  f.onsubmit = async (e) => {
    e.preventDefault();
    const btn = $('button[type=submit]', f);
    btn.disabled = true;
    try { await salvar(lerForm(f, campos)); m.fechar(); }
    catch (er) { erro(er); btn.disabled = false; }
  };
  return m;
}

/** Converte resposta {data,error} do supabase */
export async function q(promessa) {
  const { data: d, error } = await promessa;
  if (error) throw error;
  return d;
}

// ---------------------------------------------------------------- sessão
export async function perfilAtual() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return null;
  const { data: p } = await sb.from('perfis').select('*').eq('id', session.user.id).single();
  return p;
}

export function podeSetor(perfil, setor) {
  if (!perfil) return false;
  if (['admin', 'gerente'].includes(perfil.papel)) return true;
  return perfil.papel === 'operador' && (perfil.setores || []).includes(setor);
}

export async function sair() {
  await sb.auth.signOut();
  location.href = 'index.html';
}

/** Geocodifica endereço com OpenStreetMap (Nominatim). */
export async function geocodificar(endereco) {
  const url = 'https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&q=' + encodeURIComponent(endereco);
  const r = await fetch(url, { headers: { 'Accept-Language': 'pt-BR' } });
  const j = await r.json();
  return j[0] ? { lat: Number(j[0].lat), lng: Number(j[0].lon) } : null;
}

export function linkRastreio(codigo) {
  // sempre usa o site público (funciona também quando o link é gerado dentro do app Android)
  const base = SITE_PUBLICO || location.href.replace(/[^/]*$/, '');
  return `${base.replace(/\/?$/, '/')}rastreio.html?c=${codigo}`;
}

export function telaNaoConfigurado() {
  document.body.innerHTML = `<div class="centro"><div class="cartao" style="max-width:520px">
    <h2>⚙️ Falta configurar o Supabase</h2>
    <p>Abra o arquivo <code>web/js/config.js</code> no GitHub e cole a <b>Project URL</b> e a <b>anon key</b>
    do seu projeto Supabase (Project Settings → API). Depois rode o arquivo <code>supabase/schema.sql</code>
    no SQL Editor do Supabase.</p></div></div>`;
}
