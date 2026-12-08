import { sb, q, esc, $, dataHora, STATUS_ENTREGA, abrirForm, modal, toast, erro, geocodificar, linkRastreio, soNumeros, EMPRESA } from '../core.js';
import { opcoes } from './crud.js';

async function camposEntrega() {
  const entregadores = await opcoes('perfis', 'nome', (c) => c.eq('papel', 'entregador').eq('ativo', true));
  const clientes = await opcoes('clientes');
  return [
    { nome: 'destinatario', rotulo: 'Destinatário', obrig: true },
    { nome: 'telefone', rotulo: 'Telefone / WhatsApp', tipo: 'tel' },
    { nome: 'endereco', rotulo: 'Endereço completo (rua, nº, bairro, cidade)', obrig: true, largura: 'inteiro' },
    { nome: 'cliente_id', rotulo: 'Cliente', tipo: 'select', opcoes: clientes },
    { nome: 'entregador_id', rotulo: 'Entregador', tipo: 'select', opcoes: entregadores },
    { nome: 'bloco', rotulo: 'Bloco / rota (agrupa no canal do entregador)', padrao: 'Geral', placeholder: 'Ex.: Manhã, Zona Sul, Rota 1' },
    { nome: 'observacoes', rotulo: 'Observações', tipo: 'textarea' },
  ];
}

export function mensagemRastreio(e) {
  return `Olá ${e.destinatario.split(' ')[0]}! Sua encomenda${EMPRESA.nome ? ' da ' + EMPRESA.nome : ''} tem o código de rastreio *${e.codigo}*.\n`
    + `Acompanhe em tempo real: ${linkRastreio(e.codigo)}`;
}

export function mostrarCodigo(e) {
  const tel = soNumeros(e.telefone);
  const wa = `https://wa.me/${tel ? (tel.length <= 11 ? '55' + tel : tel) : ''}?text=${encodeURIComponent(mensagemRastreio(e))}`;
  const m = modal('Entrega criada ✅', `
    <p class="cinza">Código de rastreio (o entregador digita este código para iniciar):</p>
    <p style="font-size:2rem;font-weight:800;letter-spacing:3px;font-family:ui-monospace,monospace;text-align:center;margin:.5rem 0">${esc(e.codigo)}</p>
    <p class="cinza" style="word-break:break-all;text-align:center">${esc(linkRastreio(e.codigo))}</p>
    <div style="display:flex;gap:.5rem;flex-wrap:wrap;justify-content:center;margin-top:1rem">
      <button class="btn" id="copiar">📋 Copiar mensagem</button>
      <a class="btn ok" target="_blank" href="${wa}">💬 Enviar no WhatsApp</a>
    </div>`);
  $('#copiar', m.el).onclick = async () => { await navigator.clipboard.writeText(mensagemRastreio(e)); toast('Copiado!'); };
}

/** Abre o formulário de nova entrega (usado também pela tela de O.S.) */
export async function novaEntrega(prefill = {}, depois) {
  abrirForm('Nova entrega (O.S. de entrega)', await camposEntrega(), prefill, async (d) => {
    const geo = await geocodificar(d.endereco).catch(() => null);
    if (!geo) toast('Endereço não localizado no mapa — a entrega será criada sem o ponto de destino.', 'erro');
    const nova = await q(sb.from('entregas').insert({
      ...d, os_id: prefill.os_id || null, dest_lat: geo?.lat ?? null, dest_lng: geo?.lng ?? null,
    }).select().single());
    mostrarCodigo(nova);
    if (depois) await depois(nova);
  });
}

export default async function (el) {
  el.innerHTML = `
    <div class="cabecalho">
      <h2>🚚 Expedição / Entregas</h2>
      <select id="filtro" style="max-width:200px">
        <option value="ativas">Ativas</option><option value="em_curso">Em entrega</option>
        <option value="finalizadas">Finalizadas</option><option value="todas">Todas</option>
      </select>
      <input class="busca" placeholder="Código, destinatário…">
      <button class="btn primario" id="nova">+ Nova entrega</button>
    </div>
    <div class="grade c2">
      <div><div id="mapa" class="mapa"></div><p class="cinza" id="info-mapa">Entregadores com rastreio ligado aparecem no mapa em tempo real.</p></div>
      <div class="tabela-wrap"><table><thead><tr><th>Código</th><th>Status</th><th>Destinatário</th><th>Entregador</th><th>Bloco</th><th></th></tr></thead>
      <tbody id="lista"></tbody></table></div>
    </div>`;

  // mapa OpenStreetMap
  const mapa = L.map($('#mapa', el)).setView([-15.78, -47.93], 4);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, attribution: '&copy; OpenStreetMap',
  }).addTo(mapa);
  const camada = L.layerGroup().addTo(mapa);
  let primeiraVez = true;

  let lista = [];
  const filtrar = () => {
    const f = $('#filtro', el).value;
    const termo = $('.busca', el).value.trim().toLowerCase();
    return lista.filter((e) => (f === 'todas'
      || (f === 'ativas' && ['criada', 'atribuida', 'em_curso'].includes(e.status))
      || (f === 'em_curso' && e.status === 'em_curso')
      || (f === 'finalizadas' && ['entregue', 'falhou', 'cancelada'].includes(e.status)))
      && (!termo || `${e.codigo} ${e.destinatario} ${e.endereco}`.toLowerCase().includes(termo)));
  };

  const desenhar = () => {
    const vis = filtrar();
    $('#lista', el).innerHTML = vis.length ? vis.map((e) => `<tr data-id="${e.id}">
      <td><b style="font-family:ui-monospace,monospace">${esc(e.codigo)}</b></td>
      <td><span class="etiqueta" style="--cor:${STATUS_ENTREGA[e.status].cor}">${STATUS_ENTREGA[e.status].nome}</span>
        ${e.status === 'em_curso' && e.rastreio_ativo ? ' 📡' : ''}</td>
      <td>${esc(e.destinatario)}<br><small class="cinza">${esc(e.endereco.slice(0, 40))}</small></td>
      <td>${esc(e.perfis?.nome || '—')}</td><td>${esc(e.bloco || '')}</td>
      <td class="acoes"><button class="btn peq" data-ver>Abrir</button></td></tr>`).join('')
      : '<tr><td class="vazio" colspan="6">Nenhuma entrega.</td></tr>';

    camada.clearLayers();
    const pontos = [];
    for (const e of lista.filter((x) => x.status === 'em_curso')) {
      if (e.dest_lat) {
        L.marker([e.dest_lat, e.dest_lng], { icon: L.divIcon({ className: '', html: '<div class="pin-casa">🏠</div>', iconSize: [26, 26] }) })
          .bindPopup(`<b>${esc(e.codigo)}</b><br>${esc(e.destinatario)}`).addTo(camada);
        pontos.push([e.dest_lat, e.dest_lng]);
      }
      if (e.ultima_lat && e.rastreio_ativo) {
        L.marker([e.ultima_lat, e.ultima_lng], { icon: L.divIcon({ className: '', html: '<div class="pin-moto">🛵</div>', iconSize: [28, 28] }) })
          .bindPopup(`<b>${esc(e.perfis?.nome || '')}</b><br>${esc(e.codigo)}<br>${dataHora(e.ultima_atualizacao)}`).addTo(camada);
        pontos.push([e.ultima_lat, e.ultima_lng]);
      }
    }
    if (pontos.length && primeiraVez) { mapa.fitBounds(pontos, { padding: [40, 40], maxZoom: 15 }); primeiraVez = false; }
  };

  const carregar = async () => {
    try {
      lista = await q(sb.from('entregas').select('*, perfis!entregas_entregador_id_fkey(nome)')
        .order('criado_em', { ascending: false }).limit(500));
      desenhar();
    } catch (e) { erro(e); }
  };

  $('#lista', el).addEventListener('click', (ev) => {
    const tr = ev.target.closest('tr[data-id]'); if (!tr) return;
    abrir(lista.find((x) => x.id === tr.dataset.id));
  });

  async function abrir(e) {
    const m = modal(`Entrega ${e.codigo}`, `
      <p><span class="etiqueta" style="--cor:${STATUS_ENTREGA[e.status].cor}">${STATUS_ENTREGA[e.status].nome}</span></p>
      <p><b>${esc(e.destinatario)}</b> ${e.telefone ? '· ' + esc(e.telefone) : ''}<br>${esc(e.endereco)}</p>
      <p class="cinza">${esc(e.observacoes || '')}</p>
      <p class="cinza">Criada ${dataHora(e.criado_em)} · Saiu ${dataHora(e.iniciada_em)} · Finalizada ${dataHora(e.finalizada_em)}
      ${e.recebedor ? '<br>Recebido por: ' + esc(e.recebedor) : ''}${e.motivo_falha ? '<br>Motivo: ' + esc(e.motivo_falha) : ''}</p>
      <div style="display:flex;gap:.5rem;flex-wrap:wrap">
        <button class="btn" id="cod">🔗 Código / WhatsApp</button>
        <a class="btn" target="_blank" href="${linkRastreio(e.codigo)}">📍 Ver rastreio</a>
        ${['criada', 'atribuida', 'falhou'].includes(e.status) ? '<button class="btn" id="edit">✏️ Editar / trocar entregador</button>' : ''}
        ${!['entregue', 'cancelada'].includes(e.status) ? '<button class="btn perigo" id="canc">Cancelar</button>' : ''}
      </div>`);
    $('#cod', m.el).onclick = () => { m.fechar(); mostrarCodigo(e); };
    $('#canc', m.el)?.addEventListener('click', async () => {
      if (!confirm('Cancelar esta entrega?')) return;
      try { await q(sb.from('entregas').update({ status: 'cancelada', rastreio_ativo: false }).eq('id', e.id)); m.fechar(); carregar(); } catch (er) { erro(er); }
    });
    $('#edit', m.el)?.addEventListener('click', async () => {
      m.fechar();
      abrirForm('Editar entrega ' + e.codigo, await camposEntrega(), e, async (d) => {
        const extra = {};
        if (d.endereco !== e.endereco) {
          const g = await geocodificar(d.endereco).catch(() => null);
          extra.dest_lat = g?.lat ?? null; extra.dest_lng = g?.lng ?? null;
        }
        if (e.status === 'falhou') extra.status = d.entregador_id ? 'atribuida' : 'criada';
        await q(sb.from('entregas').update({ ...d, ...extra }).eq('id', e.id));
        toast('Salvo'); carregar();
      });
    });
  }

  $('#filtro', el).onchange = desenhar;
  $('.busca', el).oninput = desenhar;
  $('#nova', el).onclick = () => novaEntrega({}, carregar);

  await carregar();
  // tempo real (Supabase Realtime) + reserva a cada 15s
  const canal = sb.channel('entregas-painel')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'entregas' }, () => carregar())
    .subscribe();
  const t = setInterval(carregar, 15000);
  return () => { clearInterval(t); sb.removeChannel(canal); mapa.remove(); };
}
