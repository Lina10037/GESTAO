import { sb, q, esc, $, $$, abrirForm, erro, toast } from '../core.js';

/**
 * Lista + busca + novo/editar/excluir para uma tabela.
 * cfg = { titulo, tabela, select, ordem:[col, asc], colunas:[{rotulo, v(row)}], campos, editar(bool),
 *         busca(row)->texto, antes(dados)->dados, acoes:[{rotulo, classe, fn(row, recarregar)}], topo:[{rotulo, classe, fn}] }
 */
export async function crud(el, cfg) {
  el.innerHTML = `
    <div class="cabecalho">
      <h2>${esc(cfg.titulo)}</h2>
      <input class="busca" placeholder="Buscar…">
      ${(cfg.topo || []).map((b, i) => `<button class="btn ${b.classe || ''}" data-topo="${i}">${b.rotulo}</button>`).join('')}
      ${cfg.editar !== false ? '<button class="btn primario" data-novo>+ Novo</button>' : ''}
    </div>
    ${cfg.antesTabela || ''}
    <div class="tabela-wrap"><table><thead><tr>${cfg.colunas.map((c) => `<th>${esc(c.rotulo)}</th>`).join('')}<th></th></tr></thead>
    <tbody><tr><td class="vazio" colspan="99">Carregando…</td></tr></tbody></table></div>`;

  let linhas = [];
  const tbody = $('tbody', el);
  const busca = $('.busca', el);

  const desenhar = () => {
    const termo = busca.value.trim().toLowerCase();
    const vis = termo ? linhas.filter((r) => (cfg.busca ? cfg.busca(r) : JSON.stringify(r)).toLowerCase().includes(termo)) : linhas;
    if (!vis.length) { tbody.innerHTML = '<tr><td class="vazio" colspan="99">Nada por aqui ainda.</td></tr>'; return; }
    tbody.innerHTML = vis.map((r) => `<tr data-id="${r.id}">${cfg.colunas.map((c) => `<td>${c.v(r)}</td>`).join('')}
      <td class="acoes">${(cfg.acoes || []).filter((a) => !a.se || a.se(r)).map((a) =>
        `<button class="btn peq ${a.classe || ''}" data-acao="${cfg.acoes.indexOf(a)}">${a.rotulo}</button>`).join(' ')}
      ${cfg.editar !== false ? '<button class="btn peq" data-editar>Editar</button> <button class="btn peq" data-excluir title="Excluir">🗑</button>' : ''}</td></tr>`).join('');
  };

  const recarregar = async () => {
    try {
      let consulta = sb.from(cfg.tabela).select(cfg.select || '*');
      if (cfg.filtro) consulta = cfg.filtro(consulta);
      const [col, asc] = cfg.ordem || ['criado_em', false];
      linhas = await q(consulta.order(col, { ascending: asc }).limit(cfg.limite || 1000));
      desenhar();
    } catch (e) { erro(e); }
  };

  const camposF = () => (typeof cfg.campos === 'function' ? cfg.campos() : cfg.campos);

  const salvar = (id) => async (dados) => {
    if (cfg.antes) dados = await cfg.antes(dados, id);
    if (id) await q(sb.from(cfg.tabela).update(dados).eq('id', id));
    else await q(sb.from(cfg.tabela).insert(dados));
    toast('Salvo!');
    recarregar();
  };

  busca.oninput = desenhar;
  $('[data-novo]', el)?.addEventListener('click', async () => abrirForm(`Novo — ${cfg.titulo}`, await camposF(), cfg.padrao || {}, salvar(null)));
  $$('[data-topo]', el).forEach((b) => b.onclick = () => cfg.topo[b.dataset.topo].fn(recarregar));

  tbody.addEventListener('click', async (e) => {
    const tr = e.target.closest('tr[data-id]');
    if (!tr) return;
    const row = linhas.find((r) => r.id === tr.dataset.id);
    if (e.target.closest('[data-editar]')) {
      abrirForm(`Editar — ${cfg.titulo}`, await camposF(), row, salvar(row.id));
    } else if (e.target.closest('[data-excluir]')) {
      if (!confirm('Excluir este registro? Não dá para desfazer.')) return;
      try { await q(sb.from(cfg.tabela).delete().eq('id', row.id)); toast('Excluído'); recarregar(); } catch (er) { erro(er); }
    } else if (e.target.closest('[data-acao]')) {
      try { await cfg.acoes[e.target.closest('[data-acao]').dataset.acao].fn(row, recarregar); } catch (er) { erro(er); }
    }
  });

  await recarregar();
  return { recarregar };
}

/** opções [id, nome] de uma tabela, para selects */
export async function opcoes(tabela, rotulo = 'nome', filtro) {
  let c = sb.from(tabela).select(`id, ${rotulo}`).order(rotulo).limit(2000);
  if (filtro) c = filtro(c);
  const d = await q(c);
  return d.map((r) => [r.id, r[rotulo]]);
}
