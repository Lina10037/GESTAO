import { sb, configurado, esc, $, dataHora, STATUS_ENTREGA, EMPRESA, telaNaoConfigurado } from './core.js';

let timer = null;
let mapa = null, moto = null, casa = null, linha = null;
let codigoAtual = '';

function tempoDesde(iso) {
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return `há ${s}s`;
  if (s < 3600) return `há ${Math.round(s / 60)} min`;
  return dataHora(iso);
}

function distKm(a, b) {
  const R = 6371, r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

async function buscar(codigo, silencioso = false) {
  const box = $('#resultado');
  if (!silencioso) box.innerHTML = '<div class="cartao vazio">Buscando…</div>';
  const { data: r, error } = await sb.rpc('rastrear', { p_codigo: codigo });
  if (error) { box.innerHTML = `<div class="cartao vazio">Erro: ${esc(error.message)}</div>`; return; }
  if (!r) {
    clearInterval(timer);
    box.innerHTML = '<div class="cartao vazio">❌ Código não encontrado. Confira se digitou certo — o código só vale para entregas da nossa equipe.</div>';
    return;
  }

  const st = STATUS_ENTREGA[r.status];
  const dist = r.posicao && r.destino ? distKm(r.posicao, r.destino) : null;

  if (!silencioso || !$('#mapa-r')) {
    if (mapa) { mapa.remove(); mapa = null; }
    box.innerHTML = `
      <div class="cartao">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:.5rem;flex-wrap:wrap">
          <div><small class="cinza">Código</small><br><b style="font-family:ui-monospace,monospace;font-size:1.2rem;letter-spacing:2px">${esc(r.codigo)}</b></div>
          <span class="etiqueta" style="--cor:${st.cor};font-size:.95rem;padding:.35rem .8rem" id="st">${st.nome}</span>
        </div>
        <p style="margin:.8rem 0 0">Para <b>${esc(r.destinatario)}</b><br><span class="cinza">${esc(r.endereco)}</span></p>
        <p id="vivo" style="margin:.6rem 0 0"></p>
      </div>
      <div id="mapa-r" class="mapa" style="margin-top:1rem;height:380px"></div>
      <div class="cartao" style="margin-top:1rem"><b>Histórico</b><ul class="linha-tempo" id="eventos"></ul></div>`;
    mapa = L.map('mapa-r').setView(r.destino ? [r.destino.lat, r.destino.lng] : [-15.78, -47.93], r.destino ? 14 : 4);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(mapa);
    moto = casa = linha = null;
    if (r.destino) casa = L.marker([r.destino.lat, r.destino.lng], { icon: L.divIcon({ className: '', html: '<div class="pin-casa">🏠</div>', iconSize: [26, 26] }) }).addTo(mapa).bindPopup('Destino');
  }

  $('#st').textContent = st.nome;
  $('#st').style.setProperty('--cor', st.cor);
  $('#eventos').innerHTML = r.eventos.slice().reverse().map((e) => `<li><b>${esc(e.descricao || STATUS_ENTREGA[e.status]?.nome)}</b><small>${dataHora(e.em)}</small></li>`).join('');

  if (r.ao_vivo) {
    $('#vivo').innerHTML = `<span class="ao-vivo">AO VIVO</span> ${r.entregador ? esc(r.entregador) + ' está' : 'Entregador'} a caminho
      ${dist != null ? `· aprox. <b>${dist < 1 ? Math.round(dist * 1000) + ' m' : dist.toFixed(1) + ' km'}</b> do destino` : ''}
      <br><small class="cinza">Atualizado ${tempoDesde(r.posicao.em)}</small>`;
    const p = [r.posicao.lat, r.posicao.lng];
    if (!moto) {
      moto = L.marker(p, { icon: L.divIcon({ className: '', html: '<div class="pin-moto">🛵</div>', iconSize: [28, 28] }) }).addTo(mapa);
      if (casa) mapa.fitBounds([p, casa.getLatLng()], { padding: [50, 50], maxZoom: 16 }); else mapa.setView(p, 15);
    } else moto.setLatLng(p);
    if (casa) {
      if (linha) linha.setLatLngs([p, casa.getLatLng()]);
      else linha = L.polyline([p, casa.getLatLng()], { dashArray: '6 8', color: '#0e5f76' }).addTo(mapa);
    }
  } else {
    if (moto) { moto.remove(); moto = null; }
    if (linha) { linha.remove(); linha = null; }
    $('#vivo').innerHTML = r.status === 'em_curso'
      ? '🛵 Saiu para entrega. A localização aparece aqui quando o entregador ativar o rastreio.'
      : r.status === 'entregue' ? '✅ Encomenda entregue.' : '';
  }

  // para de atualizar quando terminou
  if (['entregue', 'cancelada'].includes(r.status)) clearInterval(timer);
}

function iniciar() {
  if (!configurado) return telaNaoConfigurado();
  $('#empresa').textContent = EMPRESA.nome;
  const params = new URLSearchParams(location.search);
  const form = $('#form');
  const comecar = (c) => {
    codigoAtual = c.trim().toUpperCase();
    if (!codigoAtual) return;
    form.codigo.value = codigoAtual;
    history.replaceState(null, '', `?c=${codigoAtual}`);
    clearInterval(timer);
    buscar(codigoAtual);
    timer = setInterval(() => buscar(codigoAtual, true), 5000); // tempo real: a cada 5 segundos
  };
  form.onsubmit = (e) => { e.preventDefault(); comecar(form.codigo.value); };
  if (params.get('c')) comecar(params.get('c'));
}

iniciar();
