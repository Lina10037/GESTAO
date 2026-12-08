import { sb, q, esc, $, $$, moeda, num, data, dataHora, STATUS_OS, abrirForm, modal, toast, erro, podeSetor } from '../core.js';
import { opcoes } from './crud.js';
import { novaEntrega } from './expedicao.js';

const COLUNAS = ['arte', 'aprovacao', 'impressao', 'acabamento', 'pronto', 'expedicao', 'entregue'];

export async function camposOS() {
  const clientes = await opcoes('clientes');
  return [
    { nome: 'titulo', rotulo: 'Produto / serviço', obrig: true, largura: 'inteiro', placeholder: 'Ex.: Cartão de visita 4x4 couché 300g' },
    { nome: 'cliente_id', rotulo: 'Cliente', tipo: 'select', opcoes: clientes },
    { nome: 'quantidade', rotulo: 'Quantidade', tipo: 'number', padrao: 1 },
    { nome: 'valor', rotulo: 'Valor (R$)', tipo: 'number' },
    { nome: 'prazo', rotulo: 'Prazo', tipo: 'date' },
    { nome: 'status', rotulo: 'Etapa', tipo: 'select', vazio: false, opcoes: Object.entries(STATUS_OS).map(([k, v]) => [k, v.nome]), padrao: 'arte' },
    { nome: 'prioridade', rotulo: 'Prioridade', tipo: 'select', vazio: false, opcoes: [['baixa', 'Baixa'], ['normal', 'Normal'], ['alta', 'Alta'], ['urgente', 'Urgente']], padrao: 'normal' },
    { nome: 'ref_externa', rotulo: 'Nº no Web Gráficas', placeholder: 'opcional' },
    { nome: 'descricao', rotulo: 'Detalhes / acabamento', tipo: 'textarea' },
  ];
}

export default async function (el, { perfil }) {
  el.innerHTML = `
    <div class="cabecalho">
      <h2>🖨️ Ordens de Serviço</h2>
      <input class="busca" placeholder="Buscar nº, cliente, produto…">
      <label class="check"><input type="checkbox" id="ver-entregues"> mostrar entregues</label>
      <button class="btn primario" id="nova">+ Nova O.S.</button>
    </div>
    <div class="kanban" id="kanban"></div>
    <p class="cinza" style="margin-top:.6rem">Arraste os cartões entre as colunas (no computador) ou toque no cartão para mudar a etapa.</p>`;

  let lista = [];
  const kanban = $('#kanban', el);

  const carregar = async () => {
    try {
      lista = await q(sb.from('ordens_servico').select('*, clientes(nome, telefone, whatsapp, endereco, bairro, cidade)')
        .neq('status', 'cancelado').order('prazo', { ascending: true, nullsFirst: false }).limit(800));
      desenhar();
    } catch (e) { erro(e); }
  };

  const desenhar = () => {
    const termo = $('.busca', el).value.trim().toLowerCase();
    const verEnt = $('#ver-entregues', el).checked;
    const hoje = new Date().toISOString().slice(0, 10);
    const cols = verEnt ? COLUNAS : COLUNAS.filter((c) => c !== 'entregue');
    kanban.innerHTML = cols.map((st) => {
      const itens = lista.filter((o) => o.status === st && (!termo ||
        `${o.numero} ${o.titulo} ${o.clientes?.nome || ''} ${o.ref_externa || ''}`.toLowerCase().includes(termo)));
      return `<div class="coluna" data-status="${st}">
        <h4><span style="color:${STATUS_OS[st].cor}">● ${STATUS_OS[st].nome}</span><span>${itens.length}</span></h4>
        ${itens.map((o) => `<div class="card-os ${o.prazo && o.prazo < hoje && st !== 'entregue' ? 'atrasada' : ''}" draggable="true" data-id="${o.id}" style="--cor:${STATUS_OS[st].cor}">
          <div class="num">${o.numero}${o.prioridade === 'urgente' ? ' 🔥' : o.prioridade === 'alta' ? ' ⚡' : ''}</div>
          <div class="tit">${esc(o.titulo)}</div>
          <div class="cli">${esc(o.clientes?.nome || 'Sem cliente')}</div>
          <div class="rod"><span>${o.prazo ? '📅 ' + data(o.prazo) : ''}</span><span>${o.quantidade ? num(o.quantidade) + ' un' : ''}</span></div>
        </div>`).join('')}
      </div>`;
    }).join('');
  };

  const mover = async (id, status) => {
    const o = lista.find((x) => x.id === id);
    if (!o || o.status === status) return;
    const antes = o.status;
    o.status = status; desenhar();
    try { await q(sb.from('ordens_servico').update({ status }).eq('id', id)); }
    catch (e) { o.status = antes; desenhar(); erro(e); }
  };

  // arrastar e soltar
  kanban.addEventListener('dragstart', (e) => { const c = e.target.closest('.card-os'); if (c) e.dataTransfer.setData('text/plain', c.dataset.id); });
  kanban.addEventListener('dragover', (e) => { const col = e.target.closest('.coluna'); if (col) { e.preventDefault(); $$('.coluna', kanban).forEach((x) => x.classList.toggle('alvo', x === col)); } });
  kanban.addEventListener('drop', (e) => {
    const col = e.target.closest('.coluna'); if (!col) return;
    e.preventDefault(); $$('.coluna', kanban).forEach((x) => x.classList.remove('alvo'));
    mover(e.dataTransfer.getData('text/plain'), col.dataset.status);
  });

  kanban.addEventListener('click', (e) => {
    const c = e.target.closest('.card-os'); if (!c) return;
    detalhe(lista.find((o) => o.id === c.dataset.id));
  });

  function detalhe(o) {
    const m = modal(`O.S. ${o.numero}`, `
      <p><b>${esc(o.titulo)}</b><br><span class="cinza">${esc(o.clientes?.nome || 'Sem cliente')}</span></p>
      <p>${esc(o.descricao || '')}</p>
      <p class="cinza">Qtd: ${num(o.quantidade)} · Valor: ${moeda(o.valor)} · Prazo: ${data(o.prazo)} · Criada: ${dataHora(o.criado_em)}
      ${o.ref_externa ? ' · Web Gráficas: ' + esc(o.ref_externa) : ''}</p>
      <label class="form" style="display:block"><span class="cinza">Etapa</span>
        <select id="etapa">${Object.entries(STATUS_OS).map(([k, v]) => `<option value="${k}" ${k === o.status ? 'selected' : ''}>${v.nome}</option>`).join('')}</select></label>
      <div style="display:flex;gap:.5rem;flex-wrap:wrap;margin-top:1rem">
        <button class="btn" id="editar">✏️ Editar</button>
        ${podeSetor(perfil, 'producao') ? '<button class="btn" id="baixa">📦 Baixar insumo</button><button class="btn" id="req">🛒 Requisitar compra</button>' : ''}
        ${podeSetor(perfil, 'expedicao') ? '<button class="btn primario" id="entrega">🚚 Criar entrega</button>' : ''}
      </div>`);
    $('#etapa', m.el).onchange = (e) => { mover(o.id, e.target.value); m.fechar(); };
    $('#editar', m.el).onclick = async () => {
      m.fechar();
      abrirForm(`Editar O.S. ${o.numero}`, await camposOS(), o, async (d) => { await q(sb.from('ordens_servico').update(d).eq('id', o.id)); toast('Salvo'); carregar(); });
    };
    $('#baixa', m.el)?.addEventListener('click', async () => {
      m.fechar();
      const itens = await opcoes('almox_itens');
      abrirForm('Baixa de insumo na O.S. ' + o.numero, [
        { nome: 'item_id', rotulo: 'Item do almoxarifado', tipo: 'select', opcoes: itens, obrig: true, largura: 'inteiro' },
        { nome: 'quantidade', rotulo: 'Quantidade usada', tipo: 'number', obrig: true },
        { nome: 'motivo', rotulo: 'Observação' },
      ], {}, async (d) => { await q(sb.from('almox_movimentos').insert({ ...d, tipo: 'saida', os_id: o.id })); toast('Baixa registrada'); });
    });
    $('#req', m.el)?.addEventListener('click', async () => {
      m.fechar();
      const itens = await opcoes('almox_itens');
      abrirForm('Requisição de compra', [
        { nome: 'item_id', rotulo: 'Item (se for do estoque)', tipo: 'select', opcoes: itens, largura: 'inteiro' },
        { nome: 'descricao', rotulo: 'O que precisa', obrig: true, largura: 'inteiro', padrao: `Para O.S. ${o.numero}` },
        { nome: 'quantidade', rotulo: 'Quantidade', tipo: 'number', obrig: true },
      ], {}, async (d) => { await q(sb.from('compras_requisicoes').insert(d)); toast('Requisição enviada ao Compras'); });
    });
    $('#entrega', m.el)?.addEventListener('click', () => {
      m.fechar();
      const c = o.clientes || {};
      novaEntrega({
        os_id: o.id, cliente_id: o.cliente_id, destinatario: c.nome || '', telefone: c.whatsapp || c.telefone || '',
        endereco: [c.endereco, c.bairro, c.cidade].filter(Boolean).join(', '),
        observacoes: `O.S. ${o.numero} — ${o.titulo}`,
      }, async () => { await mover(o.id, 'expedicao'); });
    });
  }

  $('.busca', el).oninput = desenhar;
  $('#ver-entregues', el).onchange = desenhar;
  $('#nova', el).onclick = async () => abrirForm('Nova O.S.', await camposOS(), {}, async (d) => {
    await q(sb.from('ordens_servico').insert(d)); toast('O.S. criada'); carregar();
  });

  // atualiza sozinho a cada 30s
  await carregar();
  const t = setInterval(carregar, 30000);
  return () => clearInterval(t);
}
