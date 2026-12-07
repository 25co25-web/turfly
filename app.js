const sb = supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY);
const $ = s => document.querySelector(s), $$ = s => document.querySelectorAll(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const qs = k => new URLSearchParams(location.search).get(k);
const SPORTS = ['Football','Cricket','Basketball','Badminton','Volleyball'];
const ICON = {Football:'⚽',Cricket:'🏏',Basketball:'🏀',Badminton:'🏸',Volleyball:'🏐'};
const hr = h => String(h % 24).padStart(2,'0') + ':00';
const today = () => new Date().toLocaleDateString('en-CA');
let me = null;

async function init(role) {
  const { data: { session } } = await sb.auth.getSession();
  if (session) { const { data } = await sb.from('profiles').select('*').eq('id', session.user.id).single(); me = data; }
  if (role && (!me || me.role !== role)) { location = 'login.html'; return false; }
  const links = me ? { customer:[['turfs.html','Explore'],['my-bookings.html','My Bookings']], owner:[['owner.html','Dashboard']], admin:[['admin.html','Admin']] }[me.role] : [['turfs.html','Explore']];
  $('#nav').innerHTML = `<a href="index.html" class="logo">⚽ TURFLY</a><div>${links.map(l => `<a href="${l[0]}">${l[1]}</a>`).join('')}${me ? `<a href="#" id="out">Logout (${esc(me.full_name)})</a>` : '<a href="login.html" class="btn">Login</a>'}</div>`;
  if (me) $('#out').onclick = async e => { e.preventDefault(); await sb.auth.signOut(); location = 'index.html'; };
  return true;
}
const card = t => `<div class="card"><div class="img" style="${t.image_url ? `background-image:url('${esc(t.image_url)}')` : ''}">${t.image_url ? '' : ICON[t.sport]}</div><div class="cb"><h3>${esc(t.name)}</h3><p>📍 ${esc(t.location)} · ${ICON[t.sport]} ${t.sport}</p><p><b>₹${t.price}</b>/hour · ${rate(t.id)}</p><a class="btn" href="turf-details.html?id=${t.id}">View Details</a></div></div>`;
const tabs = (ids, go) => { $$('[data-tab]').forEach(b => b.onclick = () => { ids.forEach(x => $('#' + x).hidden = x !== b.dataset.tab); go(b.dataset.tab); }); };
const btable = a => a.length ? `<div class="scroll"><table><tr><th>Turf</th><th>Customer</th><th>Date</th><th>Time</th><th>Amount</th><th>Status</th></tr>${a.map(b => `<tr><td>${esc(b.turfs?.name)}</td><td>${esc(b.customer_name)}<br><small>${esc(b.customer_phone)}</small></td><td>${b.booking_date}</td><td>${hr(b.start_hour)}–${hr(b.start_hour+1)}</td><td>₹${b.amount}</td><td><span class="tag ${b.status}">${b.status}</span></td></tr>`).join('')}</table></div>` : '<p>No bookings yet.</p>';
const stars = n => '★'.repeat(n) + '☆'.repeat(5 - n);
let RATE = {};
const rate = id => RATE[id] ? `<span class="star">★ ${RATE[id].avg}</span> (${RATE[id].n})` : '<small>No reviews yet</small>';
async function loadRatings() {
  const { data } = await sb.from('reviews').select('turf_id,rating'); RATE = {};
  (data || []).forEach(r => { const x = RATE[r.turf_id] || (RATE[r.turf_id] = { s: 0, n: 0 }); x.s += r.rating; x.n++; x.avg = (x.s / x.n).toFixed(1); });
}
const allBookings = () => sb.from('bookings').select('*,turfs(name)').order('created_at', { ascending: false });

const pages = {
  async home() {
    await init();
    $('#go').onclick = () => location = 'turfs.html?search=' + encodeURIComponent($('#s').value);
    $('#cats').innerHTML = SPORTS.map(s => `<a class="chip" href="turfs.html?sport=${s}">${ICON[s]} ${s}</a>`).join('');
    const { data } = await sb.from('turfs').select('*').eq('status','approved').eq('active',true).order('created_at',{ascending:false}).limit(6);
    await loadRatings();
    $('#pop').innerHTML = (data || []).map(card).join('') || '<p>No turfs listed yet.</p>';
  },
  async login() {
    await init();
    const sw = r => { $('#log').hidden = r; $('#reg').hidden = !r; $('#t1').className = r ? '' : 'on'; $('#t2').className = r ? 'on' : ''; };
    $('#t1').onclick = () => sw(false); $('#t2').onclick = () => sw(true);
    $('#reg').onsubmit = async e => {
      e.preventDefault();
      const { error } = await sb.auth.signUp({ email: $('#re').value, password: $('#rp').value, options: { data: { full_name: $('#rn').value, phone: $('#rph').value, role: $('#rr').value } } });
      if (error) return alert(error.message);
      alert('Registered! Please login.'); sw(false);
    };
    $('#log').onsubmit = async e => {
      e.preventDefault();
      const { data, error } = await sb.auth.signInWithPassword({ email: $('#le').value, password: $('#lp').value });
      if (error) return alert(error.message);
      const { data: p } = await sb.from('profiles').select('role').eq('id', data.user.id).single();
      location = { customer:'turfs.html', owner:'owner.html', admin:'admin.html' }[p.role];
    };
  },
  async turfs() {
    await init(); let all = [], sel = new Set();
    $('#sport').innerHTML = '<option value="">All sports</option>' + SPORTS.map(s => `<option>${s}</option>`).join('');
    $('#sport').value = qs('sport') || ''; $('#s').value = qs('search') || '';
    const facs = t => (t.facilities || '').split(',').map(x => x.trim()).filter(Boolean);
    const draw = () => {
      const k = $('#s').value.toLowerCase(), sp = $('#sport').value;
      const r = all.filter(t => (!sp || t.sport === sp) && (t.name + ' ' + t.location).toLowerCase().includes(k) && [...sel].every(f => facs(t).some(x => x.toLowerCase() === f)));
      $('#list').innerHTML = r.map(card).join('') || '<p>No turfs found.</p>';
    };
    $('#s').oninput = draw; $('#sport').onchange = draw;
    const { data } = await sb.from('turfs').select('*').eq('status','approved').eq('active',true);
    all = data || []; await loadRatings();
    const names = [...new Map(all.flatMap(facs).map(f => [f.toLowerCase(), f])).values()].sort();
    $('#fac').innerHTML = names.map(f => `<label class="chip"><input type="checkbox" value="${esc(f.toLowerCase())}">${esc(f)}</label>`).join('') || '<small>No facilities listed yet</small>';
    $$('#fac input').forEach(c => c.onchange = () => { c.checked ? sel.add(c.value) : sel.delete(c.value); draw(); });
    draw();
  },
  async details() {
    await init();
    const { data: t } = await sb.from('turfs').select('*').eq('id', qs('id')).single();
    if (!t) return $('#box').innerHTML = 'Turf not found.';
    await loadRatings();
    const place = encodeURIComponent([t.name, t.address, t.location].filter(Boolean).join(', '));
    const link = t.map_url || `https://www.google.com/maps/search/?api=1&query=${place}`;
    const tags = (t.facilities || '').split(',').map(x => x.trim()).filter(Boolean).map(f => `<span class="tag">${esc(f)}</span>`).join(' ') || '—';
    $('#box').innerHTML = `<div class="hero-img" style="${t.image_url ? `background-image:url('${esc(t.image_url)}')` : ''}">${t.image_url ? '' : ICON[t.sport]}</div><h1>${esc(t.name)}</h1><p>${rate(t.id)}</p><p>📍 ${esc(t.address)}, ${esc(t.location)}</p><p>${ICON[t.sport]} Sport: ${t.sport}</p><p>${esc(t.description)}</p><p><b>₹${t.price}</b> per hour · 🕒 ${hr(t.open_hour)} – ${hr(t.close_hour)}</p><p>Facilities: ${tags}</p><p id="avail" class="live">Checking today's availability…</p><a class="btn" href="booking.html?id=${t.id}">Book Now</a> <a class="btn" target="_blank" rel="noopener" href="${esc(link)}">📍 Open in Google Maps</a><iframe class="map" loading="lazy" src="https://maps.google.com/maps?q=${place}&output=embed"></iframe><h2>Ratings &amp; Reviews</h2><div id="rform"></div><div id="rlist"></div>`;
    const { data: tk } = await sb.rpc('taken_slots', { p_turf: t.id, p_date: today() });
    const taken = (tk || []).map(x => x.hour); let left = 0;
    for (let i = t.open_hour; i < t.close_hour; i++) if (i > new Date().getHours() && !taken.includes(i)) left++;
    $('#avail').innerHTML = left ? `<span class="dot"></span> ${left} slot${left > 1 ? 's' : ''} available today` : '🔴 No slots left today';
    if (me && me.role === 'customer') {
      $('#rform').innerHTML = `<select id="rr">${[5,4,3,2,1].map(n => `<option value="${n}">${stars(n)} (${n})</option>`).join('')}</select><textarea id="rc" maxlength="500" placeholder="Share your experience (optional)"></textarea><button class="btn" id="rs">Submit Review</button>`;
      $('#rs').onclick = async () => {
        const { error } = await sb.rpc('add_review', { p_turf: t.id, p_rating: +$('#rr').value, p_comment: $('#rc').value });
        if (error) return alert(error.message);
        alert('Thanks for your review!'); location.reload();
      };
    } else $('#rform').innerHTML = '<p><small>Login as a customer who has booked this turf to leave a review.</small></p>';
    const { data: rv } = await sb.from('reviews').select('*').eq('turf_id', t.id).order('created_at', { ascending: false });
    $('#rlist').innerHTML = (rv || []).map(r => `<div class="rev"><b>${esc(r.customer_name)}</b> <span class="star">${stars(r.rating)}</span><p>${esc(r.comment)}</p><small>${new Date(r.created_at).toLocaleDateString()}</small></div>`).join('') || '<p>No reviews yet.</p>';
  },
  async booking() {
    if (!await init('customer')) return;
    const { data: t } = await sb.from('turfs').select('*').eq('id', qs('id')).single();
    if (!t) return $('#info').innerHTML = 'Turf not found.';
    $('#info').innerHTML = `<h2>${esc(t.name)}</h2><p>₹${t.price}/hour · ${hr(t.open_hour)}–${hr(t.close_hour)} · Pay at Venue</p>`;
    let pick = null; const d = $('#date'); d.min = d.value = today();
    async function load() {
      const { data } = await sb.rpc('taken_slots', { p_turf: t.id, p_date: d.value });
      const taken = (data || []).map(x => x.hour); let h = '', free = 0;
      if (pick !== null && taken.includes(pick)) { pick = null; alert('Sorry, that slot was just booked by someone else. Please pick another.'); }
      for (let i = t.open_hour; i < t.close_hour; i++) {
        const off = taken.includes(i) || (d.value === today() && i <= new Date().getHours());
        if (!off) free++;
        h += `<button class="slot${i === pick ? ' on' : ''}" data-h="${i}" ${off ? 'disabled' : ''}>${hr(i)}–${hr(i+1)}${taken.includes(i) ? '<small>Booked</small>' : ''}</button>`;
      }
      $('#slots').innerHTML = h;
      $('#live').innerHTML = `<span class="dot"></span> Live · ${free} of ${t.close_hour - t.open_hour} slots available · updated ${new Date().toLocaleTimeString()}`;
      $('#total').textContent = pick === null ? '₹0' : '₹' + t.price;
      $$('.slot').forEach(b => b.onclick = () => { $$('.slot').forEach(x => x.classList.remove('on')); b.classList.add('on'); pick = +b.dataset.h; $('#total').textContent = '₹' + t.price; });
    }
    d.onchange = () => { pick = null; load(); }; load(); const timer = setInterval(load, 8000);
    $('#confirm').onclick = async () => {
      if (pick === null) return alert('Please select a time slot');
      const { data, error } = await sb.rpc('book_slot', { p_turf: t.id, p_date: d.value, p_hour: pick });
      if (error) { alert(error.message); load(); return; }
      clearInterval(timer);
      const code = 'TRF-' + String(data).slice(0, 8).toUpperCase();
      $('main').innerHTML = `<div class="ticket"><div class="th">✅ Booking Confirmed</div><h2>Booking Receipt</h2><div class="tg"><div><small>Booking ID</small><b>${code}</b></div><div><small>Turf</small><b>${esc(t.name)}</b></div><div><small>Date</small><b>${esc(d.value)}</b></div><div><small>Time</small><b>${hr(pick)}–${hr(pick + 1)}</b></div><div><small>Amount</small><b>₹${t.price}</b></div><div><small>Payment</small><b>Pay at Venue</b></div></div><p class="noprint"><a class="btn" href="ticket.html?id=${data}">🎟 View Ticket &amp; QR</a> <a class="btn sm" href="my-bookings.html">My Bookings</a> <button class="btn sm" onclick="window.print()">🖨 Print / Save PDF</button></p></div>`;
    };
  },
  async ticket() {
    if (!await init('customer')) return;
    const { data: b } = await sb.from('bookings').select('*,turfs(name,address,location,sport)').eq('id', qs('id')).single();
    if (!b) return $('#tk').innerHTML = '<p>Ticket not found.</p>';
    const code = 'TRF-' + b.id.slice(0, 8).toUpperCase(), t = b.turfs || {};
    $('#tk').innerHTML = `<div class="ticket"><div class="th">⚽ TURFLY <span class="tag ${b.status}">${b.status}</span></div><h2>${esc(t.name || 'Turf')}</h2><p>📍 ${esc(t.address)}, ${esc(t.location)}</p><p class="noprint"><a class="btn sm" target="_blank" rel="noopener" href="${esc(t.map_url || 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent([t.name, t.address, t.location].filter(Boolean).join(', ')))}">📍 Get Directions</a></p><div class="tg"><div><small>Date</small><b>${b.booking_date}</b></div><div><small>Time</small><b>${hr(b.start_hour)}–${hr(b.start_hour+1)}</b></div><div><small>Sport</small><b>${t.sport || '-'}</b></div><div><small>Amount</small><b>₹${b.amount}</b></div><div><small>Name</small><b>${esc(b.customer_name)}</b></div><div><small>Payment</small><b>Pay at Venue</b></div></div><div class="tcode"><div id="qr"></div><div><small>Booking ID</small><b>${code}</b><p><small>Show this ticket at the venue</small></p></div></div></div><p class="noprint"><button class="btn" onclick="window.print()">🖨 Print / Save as PDF</button> <a class="btn" href="my-bookings.html">My Bookings</a></p>`;
    try { const q = qrcode(0, 'M'); q.addData(code + '|' + b.id); q.make(); $('#qr').innerHTML = q.createSvgTag(4, 0); } catch (e) { $('#qr').textContent = 'QR unavailable'; }
  },
  async mybookings() {
    if (!await init('customer')) return;
    const load = async () => {
      const { data } = await sb.from('bookings').select('*,turfs(name)').order('booking_date',{ascending:false}).order('start_hour',{ascending:false});
      const cur = [], past = [];
      (data || []).forEach(b => (b.status === 'confirmed' && b.booking_date >= today() ? cur : past).push(b));
      const tbl = (a, c) => a.length ? `<table><tr><th>Turf</th><th>Date</th><th>Time</th><th>Amount</th><th>Status</th><th></th></tr>${a.map(b => `<tr><td>${esc(b.turfs?.name || 'Turf')}</td><td>${b.booking_date}</td><td>${hr(b.start_hour)}–${hr(b.start_hour+1)}</td><td>₹${b.amount}</td><td><span class="tag ${b.status}">${b.status}</span></td><td><a class="btn sm" href="ticket.html?id=${b.id}">Ticket</a> ${c ? `<button class="btn sm danger" data-id="${b.id}">Cancel</button>` : ''}</td></tr>`).join('')}</table>` : '<p>None.</p>';
      $('#cur').innerHTML = tbl(cur, 1); $('#past').innerHTML = tbl(past, 0);
      $$('[data-id]').forEach(b => b.onclick = async () => { if (!confirm('Cancel this booking?')) return; const { error } = await sb.rpc('cancel_booking', { p_id: b.dataset.id }); if (error) alert(error.message); load(); });
    };
    load();
  },
  async owner() {
    if (!await init('owner')) return;
    $('#sp').innerHTML = SPORTS.map(s => `<option>${s}</option>`).join(''); let mine = [];
    const ids = ['dash','add','turfs','book'];
    const go = t => { ids.forEach(x => $('#' + x).hidden = x !== t); if (t === 'dash') dash(); if (t === 'turfs') list(); if (t === 'book') bk(); };
    $$('[data-tab]').forEach(b => b.onclick = () => go(b.dataset.tab));
    const fetchMine = async () => { const { data } = await sb.from('turfs').select('*').eq('owner_id', me.id).order('created_at',{ascending:false}); mine = data || []; };
    async function dash() { await fetchMine(); const { data } = await allBookings(); const b = data || []; $('#dash').innerHTML = `<div class="stats"><div><b>${mine.length}</b>Listed turfs</div><div><b>${b.length}</b>Total bookings</div></div><h2>Recent bookings</h2>${btable(b.slice(0,5))}`; }
    async function bk() { const { data } = await allBookings(); $('#book').innerHTML = '<h2>Bookings for my turfs</h2>' + btable(data || []); }
    async function list() {
      await fetchMine();
      $('#turfs').innerHTML = mine.length ? `<div class="grid">${mine.map((t,i) => `<div class="card"><div class="cb"><h3>${esc(t.name)}</h3><p>${t.sport} · ₹${t.price}/h · ${hr(t.open_hour)}–${hr(t.close_hour)}</p><p><span class="tag ${t.status}">${t.status}</span> ${t.active ? '' : '<span class="tag cancelled">disabled</span>'}</p><button class="btn sm" data-e="${i}">Edit</button> <button class="btn sm" data-a="${i}">${t.active ? 'Disable' : 'Enable'}</button> <button class="btn sm" data-b="${i}">Block slot</button></div></div>`).join('')}</div>` : '<p>No turfs yet. Use Add Turf.</p>';
      $$('[data-e]').forEach(b => b.onclick = () => { const t = mine[b.dataset.e]; $('#eid').value = t.id; $('#name').value = t.name; $('#desc').value = t.description || ''; $('#addr').value = t.address || ''; $('#loc').value = t.location; $('#sp').value = t.sport; $('#price').value = t.price; $('#fac').value = t.facilities || ''; $('#mapurl').value = t.map_url || ''; $('#open').value = t.open_hour; $('#close').value = t.close_hour; $('#img').dataset.url = t.image_url || ''; go('add'); });
      $$('[data-a]').forEach(b => b.onclick = async () => { const t = mine[b.dataset.a]; const { error } = await sb.from('turfs').update({ active: !t.active }).eq('id', t.id); if (error) alert(error.message); list(); });
      $$('[data-b]').forEach(b => b.onclick = async () => {
        const t = mine[b.dataset.b], d = prompt('Date to block (YYYY-MM-DD)'), h = parseInt(prompt(`Start hour to block (${t.open_hour}-${t.close_hour - 1})`));
        if (!/^\d{4}-\d{2}-\d{2}$/.test(d || '') || isNaN(h)) return alert('Invalid date or hour');
        const { error } = await sb.from('blocked_slots').insert({ turf_id: t.id, slot_date: d, start_hour: h });
        alert(error ? error.message : 'Slot blocked');
      });
    }
    $('#tf').onsubmit = async e => {
      e.preventDefault();
      const o = +$('#open').value, c = +$('#close').value;
      if (c <= o) return alert('Closing time must be after opening time');
      let image_url = $('#img').dataset.url || null; const f = $('#img').files[0];
      if (f) {
        const path = `${me.id}/${Date.now()}_${f.name.replace(/[^\w.]/g, '_')}`;
        const { error } = await sb.storage.from('turf-images').upload(path, f);
        if (error) return alert('Image upload failed: ' + error.message);
        image_url = sb.storage.from('turf-images').getPublicUrl(path).data.publicUrl;
      }
      const row = { name: $('#name').value, description: $('#desc').value, address: $('#addr').value, location: $('#loc').value, sport: $('#sp').value, price: +$('#price').value, facilities: $('#fac').value, map_url: $('#mapurl').value.trim() || null, open_hour: o, close_hour: c, image_url };
      const id = $('#eid').value;
      const { error } = id ? await sb.from('turfs').update(row).eq('id', id) : await sb.from('turfs').insert({ ...row, owner_id: me.id });
      if (error) return alert(error.message);
      alert(id ? 'Turf updated' : 'Turf submitted for admin approval');
      $('#tf').reset(); $('#eid').value = ''; $('#img').dataset.url = ''; go('turfs');
    };
    go('dash');
  },
  async admin() {
    if (!await init('admin')) return;
    const go = t => { ['turfs','users','book'].forEach(x => $('#' + x).hidden = x !== t); ({ turfs, users, book })[t](); };
    $$('[data-tab]').forEach(b => b.onclick = () => go(b.dataset.tab));
    async function turfs() {
      const { data } = await sb.from('turfs').select('*,profiles(full_name)').order('created_at',{ascending:false});
      $('#turfs').innerHTML = `<div class="scroll"><table><tr><th>Turf</th><th>Owner</th><th>Sport</th><th>Location</th><th>Price</th><th>Status</th><th>Actions</th></tr>${(data || []).map(t => `<tr><td>${esc(t.name)}</td><td>${esc(t.profiles?.full_name)}</td><td>${t.sport}</td><td>${esc(t.location)}</td><td>₹${t.price}</td><td><span class="tag ${t.status}">${t.status}</span></td><td><button class="btn sm" data-s="approved" data-id="${t.id}">Approve</button> <button class="btn sm" data-s="rejected" data-id="${t.id}">Reject</button> <button class="btn sm danger" data-del="${t.id}">Delete</button></td></tr>`).join('')}</table></div>`;
      $$('[data-s]').forEach(b => b.onclick = async () => { const { error } = await sb.from('turfs').update({ status: b.dataset.s }).eq('id', b.dataset.id); if (error) alert(error.message); turfs(); });
      $$('[data-del]').forEach(b => b.onclick = async () => { if (!confirm('Delete this listing and its bookings?')) return; const { error } = await sb.from('turfs').delete().eq('id', b.dataset.del); if (error) alert(error.message); turfs(); });
    }
    async function users() {
      const { data } = await sb.from('profiles').select('*').order('role');
      $('#users').innerHTML = `<div class="scroll"><table><tr><th>Name</th><th>Email</th><th>Phone</th><th>Role</th></tr>${(data || []).map(u => `<tr><td>${esc(u.full_name)}</td><td>${esc(u.email)}</td><td>${esc(u.phone)}</td><td>${u.role}</td></tr>`).join('')}</table></div>`;
    }
    async function book() { const { data } = await allBookings(); $('#book').innerHTML = btable(data || []); }
    go('turfs');
  }
};
pages[document.body.dataset.page]();
