import { sb, esc, moeda, podeSetor, EMPRESA } from '../core.js';
import { ROTAS, podeRota } from '../rotas.js';

async function contar(tabela, filtro) {
  let c = sb.from(tabela).select('id', { count: 'exact', head: true });
  if (filtro) c = filtro(c);
  const { count } = await c;
  return count ?? 0;
}

export default async function (el, { perfil }) {
  const hora = new Date().getHours();
  const saud = hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite';
  const blocos = ROTAS.filter((r) => r.id !== 'inicio' && podeRota(perfil, r));

  el.innerHTML = `
    <div class="boas-vindas">
      <h2>${saud}, ${esc(perfil.nome.split(' ')[0])}!</h2>
      <p>${esc(EMPRESA.nome)} — escolha um módulo para começar.</p>
    </div>
    <div class="kpis" id="kpis"></div>
    <div class="blocos">${blocos.map((r) => `
      <a class="bloco" href="#/${r.id}" style="--cor:${r.cor}">
        <span class="ic">${r.icone}</span><b>${esc(r.nome)}</b><small>${esc(r.grupo)}</small>
      </a>`).join('')}</div>`;

  const kpis = [];
  const hoje = new Date().toISOString().slice(0, 10);
  if (podeSetor(perfil, 'producao')) {
    kpis.push(['O.S. em produção', contar('ordens_servico', (c) => c.not('status', 'in', '(entregue,cancelado)')), '#2563eb']);
    kpis.push(['O.S. atrasadas', contar('ordens_servico', (c) => c.lt('prazo', hoje).not('status', 'in', '(entregue,cancelado)')), '#dc2626']);
  }
  if (podeSetor(perfil, 'expedicao')) kpis.push(['Entregas em curso', contar('entregas', (c) => c.eq('status', 'em_curso')), '#0d9488']);
  if (podeSetor(perfil, 'vendas')) kpis.push(['Oportunidades abertas', contar('crm_oportunidades', (c) => c.not('etapa', 'in', '(ganho,perdido)')), '#7c3aed']);
  if (podeSetor(perfil, 'almoxarifado')) {
    kpis.push(['Itens abaixo do mínimo', sb.from('almox_itens').select('estoque_atual, estoque_minimo')
      .then(({ data }) => (data || []).filter((i) => Number(i.estoque_atual) < Number(i.estoque_minimo)).length), '#f59e0b']);
  }
  if (podeSetor(perfil, 'compras')) kpis.push(['Requisições abertas', contar('compras_requisicoes', (c) => c.in('status', ['aberta', 'cotacao', 'aprovada'])), '#ea580c']);
  if (podeSetor(perfil, 'financeiro')) {
    kpis.push(['A receber (em aberto)', sb.from('financeiro').select('valor').eq('tipo', 'receber').eq('pago', false)
      .then(({ data }) => moeda((data || []).reduce((s, r) => s + Number(r.valor), 0))), '#15803d']);
  }

  const box = el.querySelector('#kpis');
  box.innerHTML = kpis.map(([rot, , cor], i) => `<div class="kpi" style="--cor:${cor}"><b id="k${i}">…</b><span>${esc(rot)}</span></div>`).join('');
  kpis.forEach(([, p], i) => Promise.resolve(p).then((v) => { const b = el.querySelector('#k' + i); if (b) b.textContent = v; }).catch(() => {}));
}
