import { sb, q, esc, num, moeda, dataHora, abrirForm, modal, toast } from '../core.js';
import { crud } from './crud.js';

const CATEGORIAS = ['Papel', 'Tinta / toner', 'Lona', 'Vinil / adesivo', 'Acabamento', 'Embalagem', 'Chapa / matriz', 'Outros'].map((c) => [c, c]);

export default async function (el) {
  await crud(el, {
    titulo: '📦 Almoxarifado',
    tabela: 'almox_itens',
    ordem: ['nome', true],
    campos: [
      { nome: 'codigo', rotulo: 'Código' },
      { nome: 'nome', rotulo: 'Item', obrig: true },
      { nome: 'categoria', rotulo: 'Categoria', tipo: 'select', opcoes: CATEGORIAS },
      { nome: 'unidade', rotulo: 'Unidade', tipo: 'select', vazio: false, padrao: 'un',
        opcoes: [['un', 'Unidade'], ['fl', 'Folha'], ['rs', 'Resma'], ['cx', 'Caixa'], ['m', 'Metro'], ['m2', 'm²'], ['kg', 'Kg'], ['l', 'Litro'], ['rl', 'Rolo']] },
      { nome: 'estoque_minimo', rotulo: 'Estoque mínimo', tipo: 'number', padrao: 0 },
      { nome: 'localizacao', rotulo: 'Localização (prateleira)' },
    ],
    busca: (r) => `${r.codigo} ${r.nome} ${r.categoria} ${r.localizacao}`,
    colunas: [
      { rotulo: 'Código', v: (r) => esc(r.codigo || '') },
      { rotulo: 'Item', v: (r) => `<b>${esc(r.nome)}</b><br><small class="cinza">${esc(r.categoria || '')}</small>` },
      { rotulo: 'Saldo', v: (r) => {
        const baixo = Number(r.estoque_atual) < Number(r.estoque_minimo);
        return `<b style="color:${baixo ? 'var(--perigo)' : 'inherit'}">${num(r.estoque_atual)} ${esc(r.unidade)}</b>${baixo ? ' ⚠️' : ''}`;
      } },
      { rotulo: 'Mínimo', v: (r) => num(r.estoque_minimo) },
      { rotulo: 'Custo médio', v: (r) => moeda(r.custo_medio) },
      { rotulo: 'Local', v: (r) => esc(r.localizacao || '') },
    ],
    acoes: [
      { rotulo: '⬇ Entrada', fn: (r, rec) => mov(r, 'entrada', rec) },
      { rotulo: '⬆ Saída', fn: (r, rec) => mov(r, 'saida', rec) },
      { rotulo: 'Ajuste', fn: (r, rec) => mov(r, 'ajuste', rec) },
      { rotulo: 'Histórico', fn: (r) => historico(r) },
      { rotulo: '🛒 Pedir', se: (r) => Number(r.estoque_atual) < Number(r.estoque_minimo), fn: async (r) => {
        const falta = Number(r.estoque_minimo) - Number(r.estoque_atual);
        await q(sb.from('compras_requisicoes').insert({ item_id: r.id, descricao: `Repor estoque: ${r.nome}`, quantidade: Math.ceil(falta * 2) }));
        toast('Requisição de compra criada');
      } },
    ],
  });

  function mov(item, tipo, recarregar) {
    const nomes = { entrada: 'Entrada de', saida: 'Saída de', ajuste: 'Ajuste de saldo —' };
    const campos = [
      { nome: 'quantidade', rotulo: tipo === 'ajuste' ? 'Novo saldo contado' : 'Quantidade', tipo: 'number', obrig: true },
      ...(tipo === 'entrada' ? [{ nome: 'custo_unit', rotulo: 'Custo unitário (R$)', tipo: 'number' }] : []),
      { nome: 'motivo', rotulo: 'Motivo / observação', largura: 'inteiro' },
    ];
    abrirForm(`${nomes[tipo]} ${item.nome}`, campos, {}, async (d) => {
      await q(sb.from('almox_movimentos').insert({ ...d, item_id: item.id, tipo }));
      toast('Movimento registrado'); recarregar();
    });
  }

  async function historico(item) {
    const movs = await q(sb.from('almox_movimentos').select('*, perfis(nome), ordens_servico(numero)').eq('item_id', item.id).order('criado_em', { ascending: false }).limit(100));
    modal('Histórico — ' + item.nome, movs.length ? `<table><thead><tr><th>Data</th><th>Tipo</th><th>Qtd</th><th>O.S.</th><th>Quem</th><th>Motivo</th></tr></thead><tbody>
      ${movs.map((m) => `<tr><td>${dataHora(m.criado_em)}</td><td>${m.tipo}</td><td>${num(m.quantidade)}</td><td>${m.ordens_servico?.numero || ''}</td><td>${esc(m.perfis?.nome || '')}</td><td>${esc(m.motivo || '')}</td></tr>`).join('')}
      </tbody></table>` : '<p class="cinza">Sem movimentos.</p>', { largo: true });
  }
}
