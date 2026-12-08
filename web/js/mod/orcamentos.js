import { sb, q, esc, moeda, data, toast } from '../core.js';
import { crud, opcoes } from './crud.js';

const ST = { aberto: ['Aberto', '#2563eb'], aprovado: ['Aprovado', '#16a34a'], recusado: ['Recusado', '#dc2626'] };

export default async function (el) {
  await crud(el, {
    titulo: '🧾 Orçamentos',
    tabela: 'orcamentos',
    select: '*, clientes(nome)',
    campos: async () => [
      { nome: 'cliente_id', rotulo: 'Cliente', tipo: 'select', opcoes: await opcoes('clientes'), largura: 'inteiro' },
      { nome: 'descricao', rotulo: 'Descrição do serviço', tipo: 'textarea', obrig: true },
      { nome: 'quantidade', rotulo: 'Quantidade', tipo: 'number', padrao: 1 },
      { nome: 'total', rotulo: 'Total (R$)', tipo: 'number' },
      { nome: 'validade', rotulo: 'Válido até', tipo: 'date' },
      { nome: 'status', rotulo: 'Status', tipo: 'select', vazio: false, opcoes: Object.entries(ST).map(([k, v]) => [k, v[0]]), padrao: 'aberto' },
    ],
    antes: (d) => { delete d.clientes; return d; },
    busca: (r) => `${r.numero} ${r.descricao} ${r.clientes?.nome}`,
    colunas: [
      { rotulo: 'Nº', v: (r) => `<b>${r.numero}</b>` },
      { rotulo: 'Cliente', v: (r) => esc(r.clientes?.nome || '—') },
      { rotulo: 'Descrição', v: (r) => esc((r.descricao || '').slice(0, 50)) },
      { rotulo: 'Total', v: (r) => moeda(r.total) },
      { rotulo: 'Validade', v: (r) => data(r.validade) },
      { rotulo: 'Status', v: (r) => `<span class="etiqueta" style="--cor:${ST[r.status][1]}">${ST[r.status][0]}</span>` },
    ],
    acoes: [{
      rotulo: '✅ Aprovar → gerar O.S.', classe: 'ok', se: (r) => r.status === 'aberto',
      fn: async (r, recarregar) => {
        if (!confirm(`Aprovar o orçamento ${r.numero} e criar a O.S.?`)) return;
        await q(sb.from('orcamentos').update({ status: 'aprovado' }).eq('id', r.id));
        const os = await q(sb.from('ordens_servico').insert({
          orcamento_id: r.id, cliente_id: r.cliente_id, titulo: r.descricao.split('\n')[0].slice(0, 120),
          descricao: r.descricao, quantidade: r.quantidade, valor: r.total, status: 'arte',
        }).select('numero').single());
        await sb.from('financeiro').insert({ tipo: 'receber', descricao: `O.S. ${os.numero} — orçamento ${r.numero}`, valor: r.total, cliente_id: r.cliente_id });
        toast(`O.S. ${os.numero} criada na produção`);
        recarregar();
      },
    }],
  });
}
