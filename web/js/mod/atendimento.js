import { sb, q, esc, $, dataHora, abrirForm, toast, soNumeros } from '../core.js';
import { opcoes } from './crud.js';

export default async function (el) {
  el.innerHTML = `
    <div class="cabecalho"><h2>💬 Atendimento</h2><button class="btn primario" id="novo">+ Registrar atendimento</button></div>
    <div class="cartao" style="margin-bottom:1rem;border-left:5px solid var(--alerta)">
      <b>WhatsApp único com vários atendentes — etapa 2.</b>
      <p class="cinza" style="margin:.3rem 0 0">Aqui vai ficar a caixa de entrada compartilhada (todos os atendentes num número só, com fila,
      transferência entre setores e histórico no cliente). Ela precisa de um conector de WhatsApp ligado 24h
      (API oficial da Meta ou Evolution API). Enquanto isso, registre os atendimentos abaixo — eles já ficam na ficha do cliente.</p>
    </div>
    <div class="tabela-wrap"><table><thead><tr><th>Quando</th><th>Cliente</th><th>Canal</th><th>Resumo</th><th>Atendente</th><th></th></tr></thead>
    <tbody id="lista"><tr><td class="vazio" colspan="6">Carregando…</td></tr></tbody></table></div>`;

  const carregar = async () => {
    const d = await q(sb.from('crm_interacoes').select('*, clientes(nome, whatsapp, telefone), perfis(nome)').order('criado_em', { ascending: false }).limit(100));
    $('#lista', el).innerHTML = d.length ? d.map((i) => {
      const w = soNumeros(i.clientes?.whatsapp || i.clientes?.telefone);
      return `<tr><td>${dataHora(i.criado_em)}</td><td>${esc(i.clientes?.nome || '')}</td><td>${esc(i.tipo)}</td>
        <td style="white-space:normal">${esc(i.descricao)}</td><td>${esc(i.perfis?.nome || '')}</td>
        <td>${w ? `<a class="btn peq ok" target="_blank" href="https://wa.me/${w.length <= 11 ? '55' + w : w}">WhatsApp</a>` : ''}</td></tr>`;
    }).join('') : '<tr><td class="vazio" colspan="6">Nenhum atendimento registrado.</td></tr>';
  };

  $('#novo', el).onclick = async () => abrirForm('Registrar atendimento', [
    { nome: 'cliente_id', rotulo: 'Cliente já cadastrado', tipo: 'select', opcoes: await opcoes('clientes'), largura: 'inteiro' },
    { nome: 'novo_nome', rotulo: '…ou nome de cliente novo' },
    { nome: 'novo_whats', rotulo: 'WhatsApp do cliente novo', tipo: 'tel' },
    { nome: 'tipo', rotulo: 'Canal', tipo: 'select', vazio: false, padrao: 'whatsapp',
      opcoes: [['whatsapp', 'WhatsApp'], ['ligacao', 'Ligação'], ['email', 'E-mail'], ['visita', 'Balcão / visita'], ['nota', 'Nota']] },
    { nome: 'descricao', rotulo: 'Resumo do atendimento', tipo: 'textarea', obrig: true },
  ], {}, async (d) => {
    let cliente = d.cliente_id;
    if (!cliente) {
      if (!d.novo_nome) throw new Error('Escolha um cliente ou digite o nome do novo.');
      cliente = (await q(sb.from('clientes').insert({ nome: d.novo_nome, whatsapp: d.novo_whats, origem: 'whatsapp' }).select('id').single())).id;
    }
    await q(sb.from('crm_interacoes').insert({ cliente_id: cliente, tipo: d.tipo, descricao: d.descricao }));
    toast('Atendimento registrado'); carregar();
  });

  await carregar();
}
