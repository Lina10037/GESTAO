import { sb, q, esc, $, num, moeda, data, abrirForm, toast, erro } from '../core.js';
import { crud, opcoes } from './crud.js';

const ST_REQ = { aberta: ['Aberta', '#2563eb'], cotacao: ['Em cotação', '#9333ea'], aprovada: ['Aprovada', '#0d9488'],
  comprada: ['Comprada', '#f59e0b'], recebida: ['Recebida', '#16a34a'], cancelada: ['Cancelada', '#94a3b8'] };
const ST_PED = { emitido: ['Emitido', '#2563eb'], recebido: ['Recebido', '#16a34a'], cancelado: ['Cancelado', '#94a3b8'] };
const tag = (m, s) => `<span class="etiqueta" style="--cor:${m[s][1]}">${m[s][0]}</span>`;

export default async function (el) {
  el.innerHTML = `
    <div class="abas" style="max-width:420px">
      <button data-aba="req" class="ativo">Requisições</button><button data-aba="ped">Pedidos de compra</button>
    </div><div id="aba"></div>`;
  const abas = el.querySelectorAll('.abas button');
  const abrir = (qual) => {
    abas.forEach((b) => b.classList.toggle('ativo', b.dataset.aba === qual));
    (qual === 'req' ? requisicoes : pedidos)($('#aba', el));
  };
  abas.forEach((b) => b.onclick = () => abrir(b.dataset.aba));
  abrir('req');
}

async function novoPedido(prefill, depois) {
  const [forn, itens] = await Promise.all([opcoes('fornecedores'), opcoes('almox_itens')]);
  abrirForm('Pedido de compra', [
    { nome: 'fornecedor_id', rotulo: 'Fornecedor', tipo: 'select', opcoes: forn, obrig: true, largura: 'inteiro' },
    { nome: 'item_id', rotulo: 'Item do estoque (entra no almoxarifado ao receber)', tipo: 'select', opcoes: itens, largura: 'inteiro' },
    { nome: 'descricao', rotulo: 'Descrição', obrig: true, largura: 'inteiro' },
    { nome: 'quantidade', rotulo: 'Quantidade', tipo: 'number', obrig: true },
    { nome: 'valor_unit', rotulo: 'Valor unitário (R$)', tipo: 'number', obrig: true },
    { nome: 'previsao', rotulo: 'Previsão de entrega', tipo: 'date' },
  ], prefill, async (d) => {
    await q(sb.from('compras_pedidos').insert({ ...d, requisicao_id: prefill.requisicao_id || null }));
    if (prefill.requisicao_id) await q(sb.from('compras_requisicoes').update({ status: 'comprada' }).eq('id', prefill.requisicao_id));
    toast('Pedido emitido');
    if (depois) depois();
  });
}

function requisicoes(box) {
  crud(box, {
    titulo: '🛒 Requisições de compra',
    tabela: 'compras_requisicoes',
    select: '*, almox_itens(nome, unidade), perfis(nome)',
    campos: async () => [
      { nome: 'item_id', rotulo: 'Item do estoque', tipo: 'select', opcoes: await opcoes('almox_itens'), largura: 'inteiro' },
      { nome: 'descricao', rotulo: 'O que precisa', obrig: true, largura: 'inteiro' },
      { nome: 'quantidade', rotulo: 'Quantidade', tipo: 'number', obrig: true },
      { nome: 'status', rotulo: 'Status', tipo: 'select', vazio: false, opcoes: Object.entries(ST_REQ).map(([k, v]) => [k, v[0]]), padrao: 'aberta' },
    ],
    busca: (r) => `${r.numero} ${r.descricao} ${r.almox_itens?.nome}`,
    colunas: [
      { rotulo: 'Nº', v: (r) => `<b>${r.numero}</b>` },
      { rotulo: 'Descrição', v: (r) => `${esc(r.descricao)}${r.almox_itens ? `<br><small class="cinza">${esc(r.almox_itens.nome)}</small>` : ''}` },
      { rotulo: 'Qtd', v: (r) => `${num(r.quantidade)} ${esc(r.almox_itens?.unidade || '')}` },
      { rotulo: 'Solicitante', v: (r) => esc(r.perfis?.nome || '') },
      { rotulo: 'Data', v: (r) => data(r.criado_em) },
      { rotulo: 'Status', v: (r) => tag(ST_REQ, r.status) },
    ],
    acoes: [{
      rotulo: '→ Gerar pedido', classe: 'primario', se: (r) => ['aberta', 'cotacao', 'aprovada'].includes(r.status),
      fn: (r, rec) => novoPedido({ requisicao_id: r.id, item_id: r.item_id, descricao: r.descricao, quantidade: r.quantidade }, rec),
    }],
  });
}

function pedidos(box) {
  crud(box, {
    titulo: '📑 Pedidos de compra',
    tabela: 'compras_pedidos',
    select: '*, fornecedores(nome), almox_itens(nome, unidade)',
    editar: false,
    topo: [{ rotulo: '+ Novo pedido', classe: 'primario', fn: (rec) => novoPedido({}, rec) }],
    busca: (r) => `${r.numero} ${r.descricao} ${r.fornecedores?.nome}`,
    colunas: [
      { rotulo: 'Nº', v: (r) => `<b>${r.numero}</b>` },
      { rotulo: 'Fornecedor', v: (r) => esc(r.fornecedores?.nome || '—') },
      { rotulo: 'Descrição', v: (r) => esc(r.descricao) },
      { rotulo: 'Qtd', v: (r) => `${num(r.quantidade)} ${esc(r.almox_itens?.unidade || '')}` },
      { rotulo: 'Total', v: (r) => moeda(r.quantidade * r.valor_unit) },
      { rotulo: 'Previsão', v: (r) => data(r.previsao) },
      { rotulo: 'Status', v: (r) => tag(ST_PED, r.status) },
    ],
    acoes: [
      { rotulo: '📥 Receber', classe: 'ok', se: (r) => r.status === 'emitido', fn: async (r, rec) => {
        if (!confirm('Confirmar recebimento? O item entra no estoque e gera conta a pagar.')) return;
        await q(sb.rpc('receber_pedido', { p_id: r.id })); toast('Recebido e lançado no estoque'); rec();
      } },
      { rotulo: 'Cancelar', se: (r) => r.status === 'emitido', fn: async (r, rec) => {
        if (!confirm('Cancelar pedido?')) return;
        try { await q(sb.from('compras_pedidos').update({ status: 'cancelado' }).eq('id', r.id)); rec(); } catch (e) { erro(e); }
      } },
    ],
  });
}
