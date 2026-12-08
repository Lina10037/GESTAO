import { sb, q, esc, $, toast, erro } from '../core.js';

// Campos de destino e palavras que ajudam a reconhecer a coluna da planilha
const DESTINOS = {
  clientes: {
    nome: ['nome', 'cliente', 'razao', 'razão'], documento: ['cpf', 'cnpj', 'documento'], telefone: ['telefone', 'fone'],
    whatsapp: ['whats', 'celular'], email: ['email', 'e-mail'], endereco: ['endereco', 'endereço', 'logradouro', 'rua'],
    bairro: ['bairro'], cidade: ['cidade', 'municipio', 'município'], cep: ['cep'], ref_externa: ['codigo', 'código', 'id'],
  },
  pedidos: {
    ref_externa: ['pedido', 'numero', 'número', 'os', 'o.s', 'codigo', 'código'], cliente: ['cliente', 'nome'],
    titulo: ['produto', 'descricao', 'descrição', 'servico', 'serviço', 'item'], quantidade: ['quantidade', 'qtd', 'qtde'],
    valor: ['valor', 'total', 'preco', 'preço'], prazo: ['prazo', 'entrega', 'previsao', 'previsão'], descricao: ['obs', 'detalhe', 'acabamento'],
  },
};

function lerCSV(texto) {
  const linha1 = texto.split(/\r?\n/)[0] || '';
  const sep = (linha1.match(/;/g) || []).length >= (linha1.match(/,/g) || []).length ? ';' : (linha1.includes('\t') ? '\t' : ',');
  const linhas = [];
  let campo = '', linha = [], aspas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (aspas) {
      if (c === '"' && texto[i + 1] === '"') { campo += '"'; i++; }
      else if (c === '"') aspas = false;
      else campo += c;
    } else if (c === '"') aspas = true;
    else if (c === sep) { linha.push(campo.trim()); campo = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && texto[i + 1] === '\n') i++;
      linha.push(campo.trim()); campo = '';
      if (linha.some((x) => x !== '')) linhas.push(linha);
      linha = [];
    } else campo += c;
  }
  linha.push(campo.trim());
  if (linha.some((x) => x !== '')) linhas.push(linha);
  return linhas;
}

const numBR = (v) => {
  if (v == null || v === '') return null;
  const s = String(v).replace(/[R$\s]/g, '');
  const n = Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s);
  return Number.isFinite(n) ? n : null;
};
const dataBR = (v) => {
  const m = String(v || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (m) return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return /^\d{4}-\d{2}-\d{2}/.test(v || '') ? v.slice(0, 10) : null;
};

export default async function (el) {
  el.innerHTML = `
    <div class="cabecalho"><h2>⇪ Importar do Web Gráficas</h2></div>
    <div class="cartao">
      <p>Exporte do Web Gráficas a lista de <b>clientes</b> ou de <b>pedidos</b> em planilha (Excel → “Salvar como CSV”) e envie aqui.
      Registros com o mesmo código/nº não são duplicados.</p>
      <div class="form">
        <label><span>O que vai importar</span><select id="tipo"><option value="clientes">Clientes</option><option value="pedidos">Pedidos → Ordens de Serviço</option></select></label>
        <label><span>Arquivo CSV</span><input type="file" id="arq" accept=".csv,.txt,text/csv"></label>
      </div>
    </div>
    <div id="previa" style="margin-top:1rem"></div>`;

  let linhas = [];
  const previa = $('#previa', el);

  const montar = () => {
    if (linhas.length < 2) { previa.innerHTML = ''; return; }
    const tipo = $('#tipo', el).value;
    const cab = linhas[0];
    const dest = DESTINOS[tipo];
    const palpite = (campo) => {
      const i = cab.findIndex((h) => dest[campo].some((p) => h.toLowerCase().includes(p)));
      return i;
    };
    previa.innerHTML = `<div class="cartao">
      <h3>Ligue as colunas (${linhas.length - 1} linhas)</h3>
      <div class="form">${Object.keys(dest).map((campo) => {
        const g = palpite(campo);
        return `<label><span>${campo}</span><select data-campo="${campo}"><option value="-1">— ignorar —</option>
          ${cab.map((h, i) => `<option value="${i}" ${i === g ? 'selected' : ''}>${esc(h)}</option>`).join('')}</select></label>`;
      }).join('')}</div>
      <div class="tabela-wrap" style="margin:1rem 0"><table><thead><tr>${cab.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead>
        <tbody>${linhas.slice(1, 6).map((l) => `<tr>${l.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <button class="btn primario" id="importar">Importar ${linhas.length - 1} registros</button> <span id="prog" class="cinza"></span>
    </div>`;
    $('#importar', previa).onclick = () => importar(tipo);
  };

  async function importar(tipo) {
    const mapa = {};
    previa.querySelectorAll('[data-campo]').forEach((s) => { if (s.value !== '-1') mapa[s.dataset.campo] = Number(s.value); });
    const pega = (l, c) => (mapa[c] != null ? (l[mapa[c]] || '').trim() : '');
    const btn = $('#importar', previa);
    btn.disabled = true;
    const prog = $('#prog', previa);
    let ok = 0, pulados = 0;
    try {
      const clientes = await q(sb.from('clientes').select('id, nome, ref_externa').limit(10000));
      const porNome = new Map(clientes.map((c) => [c.nome.toLowerCase(), c.id]));
      const refsCli = new Set(clientes.map((c) => c.ref_externa).filter(Boolean));

      if (tipo === 'clientes') {
        if (mapa.nome == null) throw new Error('Escolha a coluna do nome.');
        const novos = [];
        for (const l of linhas.slice(1)) {
          const nome = pega(l, 'nome');
          const ref = pega(l, 'ref_externa');
          if (!nome || (ref && refsCli.has(ref)) || porNome.has(nome.toLowerCase())) { pulados++; continue; }
          const reg = { origem: 'webgraficas' };
          for (const c of Object.keys(DESTINOS.clientes)) { const v = pega(l, c); if (v) reg[c] = v; }
          novos.push(reg); porNome.set(nome.toLowerCase(), true);
        }
        for (let i = 0; i < novos.length; i += 200) {
          await q(sb.from('clientes').insert(novos.slice(i, i + 200)));
          ok += novos.slice(i, i + 200).length; prog.textContent = `${ok} importados…`;
        }
      } else {
        if (mapa.titulo == null) throw new Error('Escolha a coluna do produto/descrição.');
        const os = await q(sb.from('ordens_servico').select('ref_externa').not('ref_externa', 'is', null).limit(20000));
        const refsOS = new Set(os.map((o) => o.ref_externa));
        for (const l of linhas.slice(1)) {
          const ref = pega(l, 'ref_externa');
          const titulo = pega(l, 'titulo');
          if (!titulo || (ref && refsOS.has(ref))) { pulados++; continue; }
          const nomeCli = pega(l, 'cliente');
          let cliente_id = null;
          if (nomeCli) {
            cliente_id = porNome.get(nomeCli.toLowerCase());
            if (!cliente_id || cliente_id === true) {
              const c = await q(sb.from('clientes').insert({ nome: nomeCli, origem: 'webgraficas' }).select('id').single());
              cliente_id = c.id; porNome.set(nomeCli.toLowerCase(), c.id);
            }
          }
          await q(sb.from('ordens_servico').insert({
            titulo: titulo.slice(0, 200), cliente_id, ref_externa: ref || null, origem: 'webgraficas',
            quantidade: numBR(pega(l, 'quantidade')) ?? 1, valor: numBR(pega(l, 'valor')) ?? 0,
            prazo: dataBR(pega(l, 'prazo')), descricao: pega(l, 'descricao') || null,
          }));
          if (ref) refsOS.add(ref);
          ok++; if (ok % 10 === 0) prog.textContent = `${ok} importados…`;
        }
      }
      prog.textContent = `✅ ${ok} importados, ${pulados} pulados (repetidos ou vazios).`;
      toast('Importação concluída');
    } catch (e) { erro(e); prog.textContent = `Parou em ${ok} importados.`; }
    btn.disabled = false;
  }

  $('#arq', el).onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    const buf = await f.arrayBuffer();
    let texto = new TextDecoder('utf-8').decode(buf);
    if (texto.includes('�')) texto = new TextDecoder('windows-1252').decode(buf); // planilhas antigas do Excel
    linhas = lerCSV(texto.replace(/^﻿/, ''));
    montar();
  };
  $('#tipo', el).onchange = montar;
}
