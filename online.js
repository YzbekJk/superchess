// Онлайн вдвоём через PeerJS (WebRTC): создатель комнаты играет белыми, гость чёрными.
const PREFIX = 'superchess-yzbekjk-';

const inviteLink = code => `${location.origin}${location.pathname}?room=${code}`;
const netText = t => { $('net').textContent = t; };

function leave(text) {
  const old = peer;
  peer = conn = null;
  if (old) old.destroy();
  me = 'w'; netText(text || '');
  $('invite').hidden = true;
  newGame();
}
function attach(c, color) {
  conn = c;
  c.on('open', () => {
    if (conn !== c) return;
    me = color; newGame(); $('invite').hidden = true;
    netText(`Онлайн: ты играешь ${color === 'w' ? 'белыми' : 'чёрными'}.`);
    flash('Соперник на месте!');
  });
  c.on('data', d => {
    if (conn !== c || !d) return;
    if (d.type === 'new') return newGame();
    if (d.type !== 'move' || s.turn === me) return;
    const m = E.moves(s).find(m => m.from === d.from && m.to === d.to && m.promo === d.promo);
    if (m) opponentMoved(m);
  });
  c.on('close', () => { if (conn === c) leave('Соперник вышел. Снова играешь с ботом.'); });
}
function start(id, ready) {
  if (typeof Peer === 'undefined') return netText('Онлайн не загрузился. Проверь интернет и обнови страницу.');
  if (peer) leave();
  netText('Подключаюсь…');
  const p = peer = id ? new Peer(id) : new Peer();
  p.on('open', () => { if (peer === p) ready(p); });
  p.on('error', e => {
    if (peer !== p) return;
    leave(e.type === 'peer-unavailable' ? 'Комната не найдена. Проверь код.' : `Не удалось подключиться (${e.type}).`);
  });
}
function host() {
  const code = Math.random().toString(36).slice(2, 8).padEnd(6, '0');
  start(PREFIX + code, p => {
    netText(`Код комнаты: ${code}. Отправь другу ссылку и не закрывай страницу.`);
    $('link').value = inviteLink(code); $('invite').hidden = false;
    p.on('connection', c => {
      if (conn) return c.on('open', () => c.close()); // комната на двоих
      attach(c, 'w');
    });
  });
}
function join(code) {
  code = code.trim().toLowerCase();
  if (!code) return netText('Введи код комнаты.');
  start(null, p => attach(p.connect(PREFIX + code, { reliable: true }), 'b'));
}
$('host').onclick = host;
$('join').onclick = () => join($('code').value);
$('leave').onclick = () => leave('Играешь с ботом.');
// за ссылку отправляют в ссылку: зима остаётся до перезагрузки страницы
function exile() {
  document.body.classList.add('siberia');
  coach('За ссылку тебя отправили в Сибирь. Одевайся теплее.');
  flash('Тебя сослали в Сибирь!');
}
$('link').addEventListener('copy', exile);
$('copy').onclick = () => {
  exile();
  $('link').select();
  if (navigator.share) navigator.share({ url: $('link').value }).catch(() => {});
  else navigator.clipboard.writeText($('link').value).then(() => {}, () => {});
};
const invited = new URLSearchParams(location.search).get('room');
if (invited) join(invited);
