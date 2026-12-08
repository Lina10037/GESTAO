import { sb, q, esc, moeda, data, toast } from '../core.js';
import { crud, opcoes } from './crud.js';

export default async function (el) {
  const hoje = new Date().toISOString().slice(0, 10);
  await crud(el, {
    titulo: '💰 Financeiro',
    tabela: 'financeiro',
    select: '*, clientes(nome), fornecedores(nome)',
    ordem: ['vencimento', true],
    antesTabela: '<div class="kpis" id="resumo"></div>',
    campos: async () => [
      { nome: 'tipo', rotulo: 'Tipo', tipo: 'select', vazio: false, opcoes: [['receber', 'A receber'], ['pagar', 'A pagar']], padrao: 'receber' },
      { nome: 'valor', rotulo: 'Valor (R$)', tipo: 'number', obrig: true },
      { nome: 'descricao', rotulo: 'Descrição', obrig: true, largura: 'inteiro' },
      { nome: 'vencimento', rotulo: 'Vencimento', tipo: 'date' },
      { nome: 'cliente_id', rotulo: 'Cliente', tipo: 'select', opcoes: await opcoes('clientes') },
      { nome: 'fornecedor_id', rotulo: 'Fornecedor', tipo: 'select', opcoes: await opcoes('fornecedores') },
      { nome: 'pago', rotulo: 'Pago / recebido', tipo: 'checkbox' },
    ],
    busca: (r) => `${r.descricao} ${r.clientes?.nome} ${r.fornecedores?.nome}`,
    colunas: [
      { rotulo: 'Tipo', v: (r) => r.tipo === 'receber' ? '<span class="etiqueta" style="--cor:#16a34a">Receber</span>' : '<span class="etiqueta" style="--cor:#dc2626">Pagar</span>' },
      { rotulo: 'Descrição', v: (r) => esc(r.descricao) },
      { rotulo: 'Cliente / fornecedor', v: (r) => esc(r.clientes?.nome || r.fornecedores?.nome || '—') },
      { rotulo: 'Vencimento', v: (r) => `<span style="color:${!r.pago && r.vencimento && r.vencimento < hoje ? 'var(--perigo)' : 'inherit'}">${data(r.vencimento)}</span>` },
      { rotulo: 'Valor', v: (r) => `<b>${moeda(r.valor)}</b>` },
      { rotulo: 'Situação', v: (r) => r.pago ? '✅ Quitado' : '⏳ Em aberto' },
    ],
    acoes: [{
      rotulo: 'Baixar', classe: 'ok', se: (r) => !r.pago,
      fn: async (r, recarregar) => { await q(sb.from('financeiro').update({ pago: true }).eq('id', r.id)); toast('Baixado'); recarregar(); resumo(); },
    }],
  });

  async function resumo() {
    const d = await q(sb.from('financeiro').select('tipo, valor, pago, vencimento'));
    const soma = (f) => d.filter(f).reduce((s, r) => s + Number(r.valor), 0);
    el.querySelector('#resumo').innerHTML = [
      ['A receber', soma((r) => r.tipo === 'receber' && !r.pago), '#16a34a'],
      ['A pagar', soma((r) => r.tipo === 'pagar' && !r.pago), '#dc2626'],
      ['Vencidos (receber)', soma((r) => r.tipo === 'receber' && !r.pago && r.vencimento && r.vencimento < hoje), '#f59e0b'],
      ['Saldo previsto', soma((r) => r.tipo === 'receber' && !r.pago) - soma((r) => r.tipo === 'pagar' && !r.pago), '#0e5f76'],
    ].map(([t, v, c]) => `<div class="kpi" style="--cor:${c}"><b>${moeda(v)}</b><span>${esc(t)}</span></div>`).join('');
  }
  resumo();

}
