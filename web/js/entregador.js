import { sb, configurado, q, esc, $, toast, erro, perfilAtual, sair, STATUS_ENTREGA, dataHora, soNumeros, telaNaoConfigurado } from './core.js';

let perfil;
let entregas = [];
let watchId = null;
let ultimoEnvio = { t: 0, lat: 0, lng: 0 };
let minhaPos = null;
let wakeLock = null;

const mapa = { obj: null, camada: null, eu: null, centrado: false };

function distM(a, b, c, d) {
  const R = 6371000, r = Math.PI / 180;
  const x = (c - a) * r, y = (d - b) * r * Math.cos(((a + c) / 2) * r);
  return Math.sqrt(x * x + y * y) * R;
}

async function iniciar() {
  if (!configurado) return telaNaoConfigurado();
  perfil = await perfilAtual();
  if (!perfil) { location.href = 'index.html'; return; }
  if (perfil.papel !== 'entregador') { location.href = 'app.html'; return; }
  if (!perfil.ativo) { await sair(); return; }
  $('#nome').textContent = perfil.nome;
  $('#sair').onclick = async () => { pararGPS(false); await sair(); };
  $('#atualizar').onclick = carregar;

  mapa.obj = L.map('mapa', { zoomControl: false }).setView([-15.78, -47.93], 4);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(mapa.obj);
  mapa.camada = L.layerGroup().addTo(mapa.obj);

  $('#gps-chave').onchange = (e) => (e.target.checked ? ligarGPS() : pararGPS(true));

  $('#form-codigo').onsubmit = async (e) => {
    e.preventDefault();
    const codigo = e.target.codigo.value.trim().toUpperCase();
    try {
      const ent = await q(sb.rpc('iniciar_entrega', { p_codigo: codigo }));
      toast(`Entrega ${ent.codigo} em curso para ${ent.destinatario}`);
      e.target.reset();
      if (!watchId) { $('#gps-chave').checked = true; await ligarGPS(); }
      await carregar();
    } catch (er) { erro(er); }
  };

  $('#listas').addEventListener('click', acoes);

  await carregar();
  if (localStorage.getItem('gestao-gps') === '1' && entregas.some((x) => x.status === 'em_curso')) {
    $('#gps-chave').checked = true; ligarGPS();
  }

  // operador criou/atribuiu O.S. => aparece na hora
  sb.channel('minhas-entregas')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'entregas', filter: `entregador_id=eq.${perfil.id}` }, () => carregar())
    .subscribe();
  setInterval(carregar, 60000);
}

async function carregar() {
  try {
    const inicioDia = new Date(); inicioDia.setHours(0, 0, 0, 0);
    entregas = await q(sb.from('entregas').select('*')
      .eq('entregador_id', perfil.id)
      .or(`status.in.(atribuida,em_curso,falhou),finalizada_em.gte.${inicioDia.toISOString()}`)
      .order('criado_em'));
    desenhar();
  } catch (e) { erro(e); }
}

function cartao(e) {
  const tel = soNumeros(e.telefone);
  const destino = e.dest_lat ? `${e.dest_lat},${e.dest_lng}` : encodeURIComponent(e.endereco);
  return `<div class="entrega" style="--cor:${STATUS_ENTREGA[e.status].cor}" data-codigo="${esc(e.codigo)}">
    <div class="linha"><span class="cod">${esc(e.codigo)}</span>
      <span class="etiqueta" style="--cor:${STATUS_ENTREGA[e.status].cor}">${STATUS_ENTREGA[e.status].nome}</span></div>
    <div class="end"><b>${esc(e.destinatario)}</b><br>${esc(e.endereco)}</div>
    ${e.observacoes ? `<small class="cinza">${esc(e.observacoes)}</small>` : ''}
    ${e.finalizada_em ? `<small class="cinza">Finalizada ${dataHora(e.finalizada_em)}${e.recebedor ? ' · ' + esc(e.recebedor) : ''}</small>` : ''}
    <div class="botoes">
      ${e.status === 'atribuida' || e.status === 'falhou' ? '<button class="btn primario" data-a="iniciar">▶ Iniciar</button>' : ''}
      ${e.status === 'em_curso' ? `
        <a class="btn" target="_blank" href="https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${minhaPos ? minhaPos.lat + ',' + minhaPos.lng : ''}%3B${destino}">🧭 Rota</a>
        <a class="btn" href="geo:0,0?q=${destino}">📍 Abrir no GPS</a>
        ${tel ? `<a class="btn" href="tel:${tel}">📞</a>` : ''}
        <button class="btn ok" data-a="ok">✔ Entregue</button>
        <button class="btn perigo" data-a="falha">✖ Não entregue</button>` : ''}
    </div></div>`;
}

function desenhar() {
  const emCurso = entregas.filter((e) => e.status === 'em_curso');
  const pendentes = entregas.filter((e) => ['atribuida', 'falhou'].includes(e.status));
  const finalizadas = entregas.filter((e) => ['entregue', 'cancelada'].includes(e.status));
  const blocos = {};
  pendentes.forEach((e) => { (blocos[e.bloco || 'Geral'] ||= []).push(e); });

  $('#listas').innerHTML = `
    <h3>🚀 Em entrega (${emCurso.length})</h3>${emCurso.map(cartao).join('') || '<p class="cinza">Nenhuma em curso.</p>'}
    ${Object.entries(blocos).map(([b, l]) => `<h3>📦 ${esc(b)} (${l.length})</h3>${l.map(cartao).join('')}`).join('')
      || '<h3>📦 A entregar</h3><p class="cinza">Nenhuma O.S. atribuída a você.</p>'}
    <h3>✅ Finalizadas hoje (${finalizadas.length})</h3>${finalizadas.map(cartao).join('') || '<p class="cinza">—</p>'}`;

  // mapa
  mapa.camada.clearLayers();
  const pts = [];
  for (const e of [...emCurso, ...pendentes]) {
    if (!e.dest_lat) continue;
    L.marker([e.dest_lat, e.dest_lng], { icon: L.divIcon({ className: '', html: '<div class="pin-casa">🏠</div>', iconSize: [26, 26] }) })
      .bindPopup(`<b>${esc(e.codigo)}</b><br>${esc(e.destinatario)}`).addTo(mapa.camada);
    pts.push([e.dest_lat, e.dest_lng]);
  }
  if (minhaPos) pts.push([minhaPos.lat, minhaPos.lng]);
  if (pts.length && !mapa.centrado) { mapa.obj.fitBounds(pts, { padding: [30, 30], maxZoom: 15 }); mapa.centrado = true; }

  if (!emCurso.length && watchId) {
    pararGPS(true);
    $('#gps-chave').checked = false;
  }
}

async function acoes(ev) {
  const b = ev.target.closest('[data-a]'); if (!b) return;
  const codigo = b.closest('[data-codigo]').dataset.codigo;
  try {
    if (b.dataset.a === 'iniciar') {
      await q(sb.rpc('iniciar_entrega', { p_codigo: codigo }));
      if (!watchId) { $('#gps-chave').checked = true; await ligarGPS(); }
    } else if (b.dataset.a === 'ok') {
      const quem = prompt('Nome de quem recebeu:');
      if (quem === null) return;
      await q(sb.rpc('finalizar_entrega', { p_codigo: codigo, p_ok: true, p_recebedor: quem || null }));
      toast('Entrega finalizada ✅');
    } else if (b.dataset.a === 'falha') {
      const motivo = prompt('Motivo (ex.: ninguém em casa, endereço não encontrado):');
      if (motivo === null) return;
      await q(sb.rpc('finalizar_entrega', { p_codigo: codigo, p_ok: false, p_motivo: motivo || 'Não informado' }));
      toast('Registrado como não entregue');
    }
    await carregar();
  } catch (er) { erro(er); }
}

// ------------------------------------------------------------------ GPS
async function ligarGPS() {
  if (!('geolocation' in navigator)) { toast('Este aparelho não tem GPS disponível', 'erro'); $('#gps-chave').checked = false; return; }
  try { await q(sb.rpc('definir_rastreio', { p_ativo: true })); } catch (e) { erro(e); }
  localStorage.setItem('gestao-gps', '1');
  $('#gps').classList.add('ligado');
  $('#gps-tit').textContent = 'Localização ligada';
  $('#gps-info').textContent = 'Procurando sinal de GPS…';
  try { wakeLock = await navigator.wakeLock?.request('screen'); } catch { /* sem suporte */ }

  watchId = navigator.geolocation.watchPosition(async (p) => {
    const { latitude: lat, longitude: lng, accuracy } = p.coords;
    minhaPos = { lat, lng };
    if (!mapa.eu) {
      mapa.eu = L.marker([lat, lng], { icon: L.divIcon({ className: '', html: '<div class="pin-moto">🛵</div>', iconSize: [28, 28] }) }).addTo(mapa.obj);
      mapa.obj.setView([lat, lng], 15);
    } else mapa.eu.setLatLng([lat, lng]);

    const agora = Date.now();
    const andou = distM(lat, lng, ultimoEnvio.lat, ultimoEnvio.lng);
    if (agora - ultimoEnvio.t > 8000 || andou > 30) {
      ultimoEnvio = { t: agora, lat, lng };
      try {
        const n = await q(sb.rpc('enviar_posicao', { p_lat: lat, p_lng: lng, p_precisao: accuracy }));
        $('#gps-info').textContent = `Enviando para ${n} entrega(s) · precisão ${Math.round(accuracy)} m · ${new Date().toLocaleTimeString('pt-BR')}`;
      } catch (e) { $('#gps-info').textContent = 'Sem internet — tentando de novo…'; }
    }
  }, (e) => {
    $('#gps-info').textContent = e.code === 1 ? 'Permissão de localização negada. Libere nas configurações do celular.' : 'Sem sinal de GPS…';
    if (e.code === 1) { pararGPS(true); $('#gps-chave').checked = false; }
  }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
}

async function pararGPS(avisarServidor) {
  if (watchId !== null) navigator.geolocation.clearWatch(watchId);
  watchId = null;
  localStorage.setItem('gestao-gps', '0');
  try { await wakeLock?.release(); } catch { /* */ }
  wakeLock = null;
  $('#gps').classList.remove('ligado');
  $('#gps-tit').textContent = 'Localização desligada';
  $('#gps-info').textContent = 'Ligue para o cliente acompanhar a entrega em tempo real.';
  if (avisarServidor) { try { await sb.rpc('definir_rastreio', { p_ativo: false }); } catch { /* */ } }
}

document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState === 'visible' && watchId && !wakeLock) {
    try { wakeLock = await navigator.wakeLock?.request('screen'); } catch { /* */ }
  }
});

iniciar();
