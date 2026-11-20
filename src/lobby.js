import './lobby.css';
const $ = id => document.getElementById(id);
export class Lobby {
  constructor(send) {
    this.send = send; this.name = null; this.seat = null; this.note = '';
    this.rows = Array.from({ length: 5 }, (_, i) => {
      const row = document.createElement('div'); row.className = 'lobby';
      const n = document.createElement('span'), vs = document.createElement('i'); n.textContent = 1001 + i; vs.textContent = 'vs';
      const b = ['red', 'blue'].map((c, side) => {
        const x = document.createElement('button'); x.className = c;
        x.onclick = () => x.classList.contains('mine') ? this.leave() : this.send({ t: 'sit', lobby: i, side }); return x;
      });
      row.append(n, b[0], vs, b[1]); $('lobbies').append(row); return b;
    });
    if (window.top !== window.self) $('signin').target = '_blank'; // cookies need a first-party tab
    this.ready = this._login();
  }
  async _login() {
    const { name, pic } = await fetch('/me').then(r => r.json());
    if (!name && window.top === window.self) { // sign in without a click, once per tab
      let tried = true; try { tried = sessionStorage.hzTried; sessionStorage.hzTried = 1; } catch {}
      if (!tried) { location.replace('/login'); return new Promise(() => {}); }
    }
    if (!name) { $('login').hidden = false; $('lobbies').hidden = true; this._sub('Sign in to enter the sky.'); return new Promise(() => {}); }
    this.name = name; try { delete sessionStorage.hzTried; } catch {}
    this._player(name, pic); $('login').hidden = true; this._sub(`Welcome, ${name}. Pick a side.`); return name;
  }
  _player(name, pic) {
    const el = $('player'), img = el.querySelector('img'), em = el.querySelector('em');
    em.textContent = name[0].toUpperCase(); el.querySelector('strong').textContent = name; el.hidden = false;
    img.hidden = true; img.onload = () => { img.hidden = false; }; if (pic) img.src = pic;
  }
  _sub(t) { $('sub').textContent = t; }
  _menu() { $('menu').hidden = false; $('versus').hidden = true; $('after').hidden = true; $('lobbies').hidden = false; }
  leave() { this.send({ t: 'leave' }); this._menu(); this._sub(`Welcome, ${this.name}. Pick a side.`); }
  closed() { $('menu').hidden = false; $('lobbies').hidden = true; $('after').hidden = true; $('versus').hidden = true; this._sub('Connection lost. Reload to rejoin.'); }
  handle(m) {
    if (m.t === 'me') { this.name = m.name; this._menu(); }
    else if (m.t === 'lobbies') {
      let seat = null;
      m.l.forEach((l, i) => [l.red, l.blue].forEach((who, side) => {
        const b = this.rows[i][side], mine = who === this.name; if (mine) seat = { i, side };
        b.textContent = who || `Join ${side ? 'blue' : 'red'}`; b.disabled = !!who && !mine; b.classList.toggle('mine', mine);
        b.title = mine ? 'Click to leave this seat' : who ? (l.live ? 'Duel in progress' : 'Waiting for a rival') : '';
      }));
      if (seat && !m.l[seat.i].live) this._sub(`Lobby ${1001 + seat.i}: waiting for a rival.`);
      else if (!seat && this.seat) this._sub(`Welcome, ${this.name}. Pick a side.`);
      this.seat = seat;
    }
    else if (m.t === 'start') {
      const v = $('versus'); v.querySelector('.red').textContent = m.red; v.querySelector('.blue').textContent = m.blue;
      v.hidden = false; $('menu').hidden = true; $('after').hidden = true;
    }
    else if (m.t === 'end') { $('menu').hidden = false; $('lobbies').hidden = true; }
    else if (m.t === 'err') this._sub(m.msg);
  }
}
