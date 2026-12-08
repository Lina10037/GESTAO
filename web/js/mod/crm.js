import { sb, q, esc, $, $$, moeda, data, ETAPAS_CRM, abrirForm, toast, erro } from '../core.js';
import { opcoes } from './crud.js';

const CORES = { lead: '#64748b', contato: '#2563eb', orcamento: '#9333ea', negociacao: '#f59e0b', ganho: '#16a34a', perdido: '#dc2626' };

async function campos() {
  const [clientes, equipe] = await Promise.all([
    opcoes('clientes'),
    opcoes('perfis', 'nome', (c) => c.in('papel', ['admin', 'gerente', 'operador'])),
  ]);
  return [
    { nome: 'titulo', rotulo: 'Oportunidade', obrig: true, largura: 'inteiro', placeholder: 'Ex.: 5.000 panfletos para inauguração' },
    { nome: 'cliente_id', rotulo: 'Cliente', tipo: 'select', opcoes: clientes },
    { nome: 'valor', rotulo: 'Valor estimado (R$)', tipo: 'number' },
    { nome: 'etapa', rotulo: 'Etapa', tipo: 'select', vazio: false, opcoes: Object.entries(ETAPAS_CRM), padrao: 'lead' },
    { nome: 'responsavel', rotulo: 'Responsável', tipo: 'select', opcoes: equipe },
    { nome: 'previsao', rotulo: 'Previsão de fechamento', tipo: 'date' },
    { nome: 'observacoes', rotulo: 'Observações', tipo: 'textarea' },
  ];
}

export default async function (el, { perfil }) {
  el.innerHTML = `
    <div class="cabecalho"><h2>🎯 Funil de vendas (CRM)</h2><span class="cinza" id="total"></span>
      <button class="btn primario" id="nova">+ Oportunidade</button></div>
    <div class="kanban" id="kanban"></div>`;
  let lista = [];
  const kanban = $('#kanban', el);

  const carregar = async () => {
    try {
      lista = await q(sb.from('crm_oportunidades').select('*, clientes(nome), perfis(nome)').order('criado_em', { ascending: false }));
      desenhar();
    } catch (e) { erro(e); }
  };

  const desenhar = () => {
    const abertas = lista.filter((o) => !['ganho', 'perdido'].includes(o.etapa));
    $('#total', el).textContent = `${abertas.length} abertas · ${moeda(abertas.reduce((s, o) => s + Number(o.valor || 0), 0))} em negociação`;
    kanban.innerHTML = Object.entries(ETAPAS_CRM).map(([k, nome]) => {
      const itens = lista.filter((o) => o.etapa === k);
      return `<div class="coluna" data-etapa="${k}"><h4><span style="color:${CORES[k]}">● ${nome}</span><span>${moeda(itens.reduce((s, o) => s + Number(o.valor || 0), 0))}</span></h4>
        ${itens.map((o) => `<div class="card-os" draggable="true" data-id="${o.id}" style="--cor:${CORES[k]}">
          <div class="tit" style="text-transform:none;font-size:.95rem"><b>${esc(o.titulo)}</b></div>
          <div class="cli">${esc(o.clientes?.nome || '')}</div>
          <div class="rod"><span>${moeda(o.valor)}</span><span>${esc(o.perfis?.nome?.split(' ')[0] || '')} ${o.previsao ? '· ' + data(o.previsao) : ''}</span></div>
        </div>`).join('')}</div>`;
    }).join('');
  };

  const salvar = (id) => async (d) => {
    if (id) await q(sb.from('crm_oportunidades').update(d).eq('id', id));
    else await q(sb.from('crm_oportunidades').insert({ responsavel: perfil.id, ...d }));
    toast('Salvo'); carregar();
  };

  kanban.addEventListener('dragstart', (e) => { const c = e.target.closest('.card-os'); if (c) e.dataTransfer.setData('text/plain', c.dataset.id); });
  kanban.addEventListener('dragover', (e) => { if (e.target.closest('.coluna')) e.preventDefault(); });
  kanban.addEventListener('drop', async (e) => {
    const col = e.target.closest('.coluna'); if (!col) return;
    e.preventDefault();
    const o = lista.find((x) => x.id === e.dataTransfer.getData('text/plain'));
    if (!o || o.etapa === col.dataset.etapa) return;
    o.etapa = col.dataset.etapa; desenhar();
    try { await q(sb.from('crm_oportunidades').update({ etapa: o.etapa }).eq('id', o.id)); } catch (er) { erro(er); carregar(); }
  });
  kanban.addEventListener('click', async (e) => {
    const c = e.target.closest('.card-os'); if (!c) return;
    const o = lista.find((x) => x.id === c.dataset.id);
    abrirForm('Oportunidade', await campos(), o, salvar(o.id));
  });
  $('#nova', el).onclick = async () => abrirForm('Nova oportunidade', await campos(), {}, salvar(null));
  await carregar();
}
