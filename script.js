var S = window.F4T_PRICING;
/* Tạo OAuth 2.0 Web client trong Google Cloud và dán Web Client ID vào đây. */
window.F4T_GOOGLE_CLIENT_ID = window.F4T_GOOGLE_CLIENT_ID || '';
window.F4T_MAX_FILE_SIZE_MB = window.F4T_MAX_FILE_SIZE_MB || 50;
var MQ = ["Slide thuyết trình", "Banner và poster", "Dịch tài liệu", "Bài viết chuẩn SEO", "Video quảng cáo", "Infographic", "Logo và nhận diện", "Phụ đề video", "Biểu đồ và báo cáo", "Ảnh bìa mạng xã hội"];
/* Điền thông tin tài khoản studio để tạo QR VietQR trước khi dùng thanh toán thật. */
window.F4T_PAYMENT = window.F4T_PAYMENT || { bankId: '', accountNo: '', accountName: '' };
function getApiBase() {
    return (location.hostname === 'localhost' || location.hostname === '127.0.0.1') && location.port && location.port !== '3002'
        ? 'http://' + location.hostname + ':3002' : '';
}
var $ = function (i) { return document.getElementById(i) }, job = "Thiết kế PowerPoint", sel = 1;
var serviceRadios = {};
function money(n) {
    var amount = Number(n);
    return (Number.isFinite(amount) ? amount : 0).toLocaleString('vi-VN', { maximumFractionDigits: 0 }) + ' ₫';
}
function formatFileSize(bytes) {
    var size = Number(bytes) || 0;
    if (size < 1024) return size + ' B';
    if (size < 1024 * 1024) return (size / 1024).toFixed(1) + ' KB';
    return (size / (1024 * 1024)).toFixed(2) + ' MB';
}
$('mq').innerHTML = (MQ.map(function (x) { return '<span>' + x + '</span>' }).join('')) + (MQ.map(function (x) { return '<span aria-hidden="true">' + x + '</span>' }).join(''));
Object.keys(S).forEach(function (k, i) {
    var l = document.createElement('label');
    l.innerHTML = '<input type="radio" name="j"' + (i == 0 ? ' checked' : '') + '><span>' + k + '</span>';
    var radio = l.querySelector('input');
    serviceRadios[k] = radio;
    radio.onchange = function () { job = k; sel = 1; draw(); upd() }; $('sv').appendChild(l)
});
function selectServiceByName(name) {
    if (!name || !Object.prototype.hasOwnProperty.call(S, name)) return;
    var radio = serviceRadios[name];
    if (radio) { radio.checked = true; job = name; sel = 1; draw(); upd() }
}
document.querySelectorAll('a[data-service]').forEach(function (link) {
    link.addEventListener('click', function () { selectServiceByName(link.getAttribute('data-service')) });
});
function draw() {
    var L = S[job], pk = $('pk'); pk.innerHTML = '';
    if (!L) { pk.style.display = 'none'; $('qt').style.display = 'block'; $('qt').textContent = 'Việc này cần báo giá riêng. Hãy mô tả yêu cầu bên dưới, F4T Studio sẽ gửi báo giá trong vòng 2 giờ.'; $('gd').textContent = 'Báo giá riêng cho ' + job.toLowerCase() + '.'; return }
    pk.style.display = 'block'; $('qt').style.display = 'none'; $('gd').textContent = 'Báo giá cho ' + job.toLowerCase() + '. Có thể đổi gói sau khi trao đổi chi tiết.';
    L.forEach(function (x, i) {
        var l = document.createElement('label');
        l.innerHTML = '<input type="radio" name="g"' + (i == sel ? ' checked' : '') + '><i></i><span><b>' + x[0] + '</b><small>' + x[2] + '</small></span><span class="pr">' + money(x[1]) + '</span>';
        l.querySelector('input').onchange = function () { sel = i; upd() }; pk.appendChild(l)
    })
}
var t = new Date(), iso = function (d) { return d.toISOString().slice(0, 10) }; $('d1').min = $('d2').min = iso(t);
function fmt(v) { return v ? v.split('-').reverse().slice(0, 2).join('/') : '—' }
function upd() {
    var L = S[job], rush = $('ch').querySelector('input[value="rush"]').checked;
    $('b').textContent = job;
    if (L) { $('tt').textContent = money(Math.round(L[sel][1] * (rush ? 1.3 : 1))); $('a').textContent = L[sel][0] }
    else { $('tt').textContent = 'Báo giá riêng'; $('a').textContent = 'Theo yêu cầu' }
    var a = $('d1').value, b = $('d2').value; $('s1').textContent = fmt(a); $('s2').textContent = fmt(b);
    if (a && b) { var n = Math.round((new Date(b) - new Date(a)) / 864e5); $('c').textContent = n >= 0 ? (n + 1) + ' ngày' : 'Hạn giao sai'; $('bar').style.width = Math.min(100, Math.max(8, (n + 1) * 10)) + '%' }
    else { $('c').textContent = 'Chưa chọn ngày'; $('bar').style.width = '0' }
}
document.querySelectorAll('#ch input,input[type=date],input[type=time]').forEach(function (e) { e.addEventListener('change', upd) });
$('d1').addEventListener('change', function () { $('d2').min = $('d1').value || iso(t) });
var pendingOrderFiles = [];
var orderInputFilesEl = $('orderInputFiles');
var orderSelectedFilesEl = $('orderSelectedFiles');
var orderUploadBoxEl = $('orderUploadBox');
var orderUploadDropzoneEl = $('orderUploadDropzone');
var orderUploadCountEl = $('orderUploadCount');
function renderPendingOrderFiles() {
    if (!orderSelectedFilesEl) return;
    orderSelectedFilesEl.innerHTML = '';
    pendingOrderFiles.forEach(function (file, index) {
        var chip = document.createElement('span');
        chip.className = 'order-selected-file';
        var label = document.createElement('span');
        label.textContent = file.name + ' (' + formatFileSize(file.size) + ')';
        var rmBtn = document.createElement('button');
        rmBtn.type = 'button';
        rmBtn.setAttribute('aria-label', 'Bỏ file ' + file.name);
        rmBtn.textContent = '×';
        rmBtn.addEventListener('click', function () {
            pendingOrderFiles.splice(index, 1);
            renderPendingOrderFiles();
        });
        chip.appendChild(label);
        chip.appendChild(rmBtn);
        orderSelectedFilesEl.appendChild(chip);
    });
    if (orderUploadCountEl) orderUploadCountEl.textContent = pendingOrderFiles.length
        ? pendingOrderFiles.length + ' tệp đã chọn'
        : 'Chưa có tệp nào';
}
function addPendingOrderFiles(files) {
    var maxMb = Number(window.F4T_MAX_FILE_SIZE_MB || 50);
    var maxBytes = maxMb * 1024 * 1024;
    var rejected = [];
    Array.prototype.forEach.call(files || [], function (file) {
        if (file.size <= 0 || file.size > maxBytes) { rejected.push(file.name); return; }
        var dup = pendingOrderFiles.some(function (f) { return f.name === file.name && f.size === file.size && f.lastModified === file.lastModified; });
        if (!dup) pendingOrderFiles.push(file);
    });
    if (rejected.length) $('er').textContent = 'File vượt quá ' + maxMb + ' MB hoặc rỗng: ' + rejected.join(', ');
    else $('er').textContent = '';
    renderPendingOrderFiles();
}
if (orderInputFilesEl) {
    orderInputFilesEl.addEventListener('change', function () {
        addPendingOrderFiles(orderInputFilesEl.files || []);
        orderInputFilesEl.value = '';
    });
}
if (orderUploadBoxEl && orderUploadDropzoneEl) {
    var orderDragDepth = 0;
    orderUploadBoxEl.addEventListener('dragenter', function (event) {
        event.preventDefault(); orderDragDepth++;
        orderUploadBoxEl.classList.add('is-dragging');
    });
    orderUploadBoxEl.addEventListener('dragover', function (event) { event.preventDefault(); });
    orderUploadBoxEl.addEventListener('dragleave', function (event) {
        event.preventDefault(); orderDragDepth = Math.max(0, orderDragDepth - 1);
        if (!orderDragDepth) orderUploadBoxEl.classList.remove('is-dragging');
    });
    orderUploadBoxEl.addEventListener('drop', function (event) {
        event.preventDefault(); orderDragDepth = 0;
        orderUploadBoxEl.classList.remove('is-dragging');
        addPendingOrderFiles(event.dataTransfer && event.dataTransfer.files);
    });
}
async function uploadOrderFileDirect(orderId, file, kind) {
    var presign = await window.F4TApi('/api/orders/' + encodeURIComponent(orderId) + '/files/presign', {
        method: 'POST',
        body: { kind: kind, fileName: file.name, fileSize: file.size, mimeType: file.type || 'application/octet-stream' }
    });
    var uploadTarget = presign.storageMode === 'pg' ? (getApiBase() + presign.uploadUrl) : presign.uploadUrl;
    var putOptions = {
        method: 'PUT',
        headers: { 'Content-Type': presign.mimeType || 'application/octet-stream' },
        body: file
    };
    if (presign.storageMode === 'pg') putOptions.credentials = 'include';
    var putResponse = await fetch(uploadTarget, putOptions);
    if (!putResponse.ok) {
        var errMsg = 'Không tải được file "' + file.name + '" lên kho lưu trữ (HTTP ' + putResponse.status + ').';
        try { var errJson = await putResponse.json(); if (errJson && errJson.error) errMsg = errJson.error; } catch (e) { }
        throw new Error(errMsg);
    }
    return await window.F4TApi('/api/orders/' + encodeURIComponent(orderId) + '/files/confirm', {
        method: 'POST',
        body: { kind: kind, storageKey: presign.storageKey, fileName: presign.fileName, fileSize: file.size, mimeType: presign.mimeType }
    });
}
window.F4TUploadOrderFile = uploadOrderFileDirect;

$('fm').onsubmit = async function (e) {
    e.preventDefault(); $('ok').style.display = 'none';
    if (window.F4TAuth && F4TAuth.ready) await F4TAuth.ready;
    if (!window.F4TAuth || !F4TAuth.user()) { $('er').textContent = ''; if (window.F4TAuth) F4TAuth.need('Bạn cần đăng nhập hoặc đăng ký trước khi đặt lịch.'); return }
    var a = $('d1').value, b = $('d2').value;
    var contactChannel = document.querySelector('input[name="contactChannel"]:checked').value, contactValue = $('em').value.trim();
    if (!$('ti').value.trim() || !a || !b || !contactValue) { $('er').textContent = 'Vui lòng điền tên công việc, thời gian và thông tin liên hệ.'; return }
    if (contactChannel === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactValue)) { $('er').textContent = 'Vui lòng nhập địa chỉ email hợp lệ.'; $('em').focus(); return }
    if (contactChannel === 'zalo' && (!/^[0-9+\s().-]{8,20}$/.test(contactValue) || contactValue.replace(/\D/g, '').length < 8)) { $('er').textContent = 'Vui lòng nhập số điện thoại hợp lệ để liên hệ qua Zalo.'; $('em').focus(); return }
    if (b + $('h2').value < a + $('h1').value) { $('er').textContent = 'Hạn giao phải sau thời điểm bắt đầu.'; return }
    var L = S[job], rush = $('ch').querySelector('input[value="rush"]').checked;
    var submitButton = $('fm').querySelector('aside button[type="submit"]');
    submitButton.disabled = true;
    var saved;
    try {
        saved = await F4TAuth.addOrder({
            title: $('ti').value.trim(), job: job, pkg: L ? L[sel][0] : 'Theo yêu cầu',
            price: L ? Math.round(L[sel][1] * (rush ? 1.3 : 1)) : null,
            opts: [].map.call($('ch').querySelectorAll('input:checked'), function (i) { return i.value }), desc: $('ds').value.trim(),
            d1: a, h1: $('h1').value, d2: b, h2: $('h2').value, contact: contactValue, contactChannel: contactChannel
        });
    } catch (error) {
        $('er').textContent = error.message || 'Không gửi được đơn. Hãy thử lại.'; submitButton.disabled = false; return;
    }
    F4TAuth.finishOrderRequest();
    var uploadErrors = [];
    if (saved && pendingOrderFiles.length) {
        $('er').textContent = '';
        $('ok').style.display = 'block';
        for (var fi = 0; fi < pendingOrderFiles.length; fi++) {
            $('ok').textContent = 'Đã tạo đơn ' + saved.id + '. Đang tải file đính kèm (' + (fi + 1) + '/' + pendingOrderFiles.length + ')…';
            try { await uploadOrderFileDirect(saved.id, pendingOrderFiles[fi], 'input'); }
            catch (upErr) { uploadErrors.push(pendingOrderFiles[fi].name + ': ' + (upErr.message || 'lỗi tải lên')); }
        }
        pendingOrderFiles = [];
        renderPendingOrderFiles();
    }
    submitButton.disabled = false;
    if (window.F4TRefreshAvailability) window.F4TRefreshAvailability();
    $('er').textContent = ''; $('ok').style.display = 'block';
    if (saved && saved.status === 'quote') {
        $('ok').textContent = 'Đã gửi yêu cầu báo giá “' + $('ti').value + '” (mã ' + saved.id + '). Theo dõi báo giá và trao đổi trong Hồ sơ → Lịch sử.' + (uploadErrors.length ? ' Lưu ý: một số file chưa tải lên được, bạn có thể tải lại trong Lịch sử.' : '');
        setTimeout(function () { F4TAuth.profile('history') }, 600);
    } else {
        $('ok').textContent = 'Đã tạo đơn “' + $('ti').value + '”' + (saved ? ' (mã ' + saved.id + ')' : '') + '. Tiếp tục tới Hồ sơ → Thanh toán để quét QR.' + (uploadErrors.length ? ' Lưu ý: một số file chưa tải lên được, bạn có thể tải lại trong Lịch sử.' : '');
        if (saved) setTimeout(function () { F4TAuth.profile('pay') }, 600);
    }
};
if (!document.documentElement.dataset.theme) document.documentElement.dataset.theme = matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light';
$('th').onclick = function () {
    var r = document.documentElement, n = r.dataset.theme === 'dark' ? 'light' : 'dark';
    function apply() { r.dataset.theme = n }
    if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) { apply(); return }
    var b = $('th').getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2, R = Math.ceil(Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)));
    document.startViewTransition(apply).ready.then(function () {
        r.animate({ clipPath: ['circle(0px at ' + x + 'px ' + y + 'px)', 'circle(' + R + 'px at ' + x + 'px ' + y + 'px)'] }, { duration: 750, easing: 'cubic-bezier(.4,0,.2,1)', pseudoElement: '::view-transition-new(root)' })
    })
};
var occupiedRanges = [];
function slotUtcMs(d, m) {
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), Math.floor(m / 60), m % 60) - 7 * 60 * 60 * 1000;
}
function selectedStartMs() {
    if (!$('d1').value || !$('h1').value) return null;
    var p = $('d1').value.split('-'), w = $('h1').value.split(':');
    return Date.UTC(+p[0], +p[1] - 1, +p[2], +w[0], +w[1]) - 7 * 60 * 60 * 1000;
}

/* Lucian UX/UI Prompt #279 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#279 */
function slotPicker(root, di, hi, title) {
    var rm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    var WD = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'], WDF = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
    var HOURS = []; for (var h = 8; h <= 20; h++)HOURS.push(h * 60);
    var LIM = 60, off = 0, cd = -1, days = [], done = false;
    root.innerHTML = '<div class="u279-hd"><i aria-hidden="true"></i><div><b></b><small></small></div><div class="u279-nvw"><button type="button" class="u279-nv" aria-label="Các ngày trước"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14.5 6-6 6 6 6"/></svg></button><button type="button" class="u279-nv" aria-label="Các ngày sau"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9.5 6 6 6-6 6"/></svg></button></div></div><div class="u279-ds" role="group" aria-label="Ngày"></div><div class="u279-ls" role="group" aria-label="Giờ"></div><div class="u279-dn" aria-live="polite" aria-hidden="true"><svg viewBox="0 0 62 62" aria-hidden="true"><circle cx="31" cy="31" r="29"/><path d="M20 32l7.5 7.5L43 24"/></svg><b></b><p class="u279-sm"></p><small>Bạn có thể đổi lại trước khi đặt lịch</small><button type="button" class="u279-rs" tabindex="-1">Chọn lại</button></div>';
    var q = function (s) { return root.querySelector(s) };
    var ds = q('.u279-ds'), ls = q('.u279-ls'), sm = q('.u279-sm'), dn = q('.u279-dn'), rs = q('.u279-rs'), nv = root.querySelectorAll('.u279-nv'), sub = q('.u279-hd small');
    q('.u279-hd b').textContent = title; dn.querySelector('b').textContent = 'Đã chọn ' + title.toLowerCase();
    function ymd(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2) }
    function hm(m) { return ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + m % 60).slice(-2) }
    function key(d) { return d.getFullYear() * 10000 + d.getMonth() * 100 + d.getDate() }
    function minInfo() {
        var n = new Date(), t0 = new Date(n.getFullYear(), n.getMonth(), n.getDate());
        if (di.id === 'd2' && $('d1').value && $('h1').value) { var p = $('d1').value.split('-'), w = $('h1').value.split(':'); return { date: new Date(+p[0], +p[1] - 1, +p[2]), mins: +w[0] * 60 + +w[1] } }
        return { date: t0, mins: n.getHours() * 60 + n.getMinutes() }
    }
    function isSlotBusy(d, m) {
        if (!occupiedRanges.length) return false;
        var slotMs = slotUtcMs(d, m);
        if (di.id === 'd1') {
            return occupiedRanges.some(function (r) { return slotMs >= r.startMs && slotMs < r.dueMs; });
        }
        var sMs = selectedStartMs();
        if (sMs != null) {
            return occupiedRanges.some(function (r) { return r.startMs < slotMs && r.dueMs > sMs; });
        }
        return occupiedRanges.some(function (r) { return slotMs > r.startMs && slotMs <= r.dueMs; });
    }
    function slots(d) { if (d.getDay() === 0) return []; var mn = minInfo(), r = HOURS; if (key(d) === key(mn.date)) r = r.filter(function (m) { return m > mn.mins }); return r }
    function render() {
        var mn = minInfo(), a, z; ds.innerHTML = ''; days = [];
        for (var i = 0; i < 5; i++) {
            var d = new Date(mn.date.getFullYear(), mn.date.getMonth(), mn.date.getDate() + off * 5 + i), s = slots(d);
            var avail = s.filter(function (m) { return !isSlotBusy(d, m); });
            var b = document.createElement('button'); b.type = 'button'; b.className = 'u279-dy'; b.setAttribute('aria-pressed', 'false');
            b.innerHTML = '<small></small><b>' + d.getDate() + '</b><i aria-hidden="true"></i>'; b.firstChild.textContent = WD[d.getDay()];
            b.setAttribute('aria-label', WDF[d.getDay()] + ' ' + d.getDate() + '/' + (d.getMonth() + 1) + (avail.length ? '' : ', kín lịch'));
            if (!avail.length) b.disabled = true;
            (function (k) { b.addEventListener('click', function () { day(k) }) })(i);
            ds.appendChild(b); days.push({ b: b, d: d, s: s, avail: avail }); if (i === 0) a = d; z = d
        }
        sub.textContent = 'Tháng ' + (a.getMonth() + 1) + (z.getMonth() !== a.getMonth() ? ' – Tháng ' + (z.getMonth() + 1) : '');
        nv[0].disabled = off === 0; nv[1].disabled = off * 5 + 5 >= LIM;
        ls.innerHTML = ''; cd = -1;
        for (var k = 0; k < 5; k++) { if (days[k].avail.length) { day(k); break } }
        if (cd === -1) { for (var k2 = 0; k2 < 5; k2++) { if (days[k2].s.length) { day(k2); break } } }
    }
    function day(i) {
        if (i === cd) return; cd = i; days.forEach(function (x, k) { x.b.setAttribute('aria-pressed', k === i) }); ls.innerHTML = '';
        days[i].s.forEach(function (m, k) {
            var busy = isSlotBusy(days[i].d, m);
            var r = document.createElement('div'); r.className = 'u279-rw' + (busy ? ' is-busy' : ''); r.style.animationDelay = k * 0.05 + 's';
            r.innerHTML = '<button type="button" class="u279-tm"></button><button type="button" class="u279-ok" tabindex="-1">Xác nhận</button>';
            var tm = r.firstChild, ok = r.lastChild;
            if (busy) {
                tm.textContent = hm(m) + ' · Bận';
                tm.disabled = true;
                tm.title = 'Khung giờ này đã có lịch đặt';
            } else {
                tm.textContent = hm(m);
                tm.addEventListener('click', function () { Array.prototype.forEach.call(ls.children, function (o) { o.classList.toggle('is-on', o === r); o.lastChild.tabIndex = o === r ? 0 : -1 }); setTimeout(function () { ok.focus({ preventScroll: true }) }, rm ? 0 : 300) });
                ok.addEventListener('click', function () { commit(days[i].d, m) });
            }
            ls.appendChild(r)
        })
    }
    function commit(d, m) {
        hi.value = hm(m); di.value = ymd(d); sm.textContent = WD[d.getDay()] + ', ' + d.getDate() + '/' + (d.getMonth() + 1) + ' · ' + hm(m);
        done = true; root.classList.add('is-done'); dn.setAttribute('aria-hidden', 'false'); rs.tabIndex = 0;
        di.dispatchEvent(new Event('change', { bubbles: true })); rs.focus({ preventScroll: true })
    }
    function reset() {
        done = false; root.classList.remove('is-done'); dn.setAttribute('aria-hidden', 'true'); rs.tabIndex = -1; hi.value = ''; di.value = ''; off = 0; render();
        di.dispatchEvent(new Event('change', { bubbles: true }))
    }
    rs.addEventListener('click', function () { reset(); var f = ds.querySelector('.u279-dy:not(:disabled)'); if (f) f.focus({ preventScroll: true }) });
    nv[0].addEventListener('click', function () { if (off > 0) { off--; render() } });
    nv[1].addEventListener('click', function () { if (off * 5 + 5 < LIM) { off++; render() } });
    function refresh() {
        var mn = minInfo();
        if (done && di.value) {
            var p = di.value.split('-'), w = hi.value.split(':'), d = new Date(+p[0], +p[1] - 1, +p[2]), t = +w[0] * 60 + +w[1];
            var ok = (key(d) > key(mn.date) || (key(d) === key(mn.date) && t > mn.mins)) && !isSlotBusy(d, t);
            if (!ok) reset();
            return;
        }
        render();
    }
    render();
    return { refresh: refresh }
}
var sp1 = slotPicker(document.querySelector('[data-for="1"]'), $('d1'), $('h1'), 'Ngày bắt đầu');
var sp2 = slotPicker(document.querySelector('[data-for="2"]'), $('d2'), $('h2'), 'Hạn giao');
$('d1').addEventListener('change', function () { sp2.refresh() });
async function refreshAvailability() {
    try {
        var res = await fetch(getApiBase() + '/api/availability', { credentials: 'include' });
        if (!res.ok) return;
        var data = await res.json();
        occupiedRanges = Array.isArray(data.ranges) ? data.ranges : [];
        sp1.refresh(); sp2.refresh();
    } catch (e) { }
}
window.F4TRefreshAvailability = refreshAvailability;
refreshAvailability();

draw(); upd();

/* Menu thông báo động & chào mừng */
(function () {
    var wrap = document.getElementById('notificationWrap');
    if (!wrap) return;
    var button = document.getElementById('notificationButton'), panel = document.getElementById('notificationPanel');
    var listEl = document.getElementById('notificationList'), welcomeEl = document.getElementById('notificationWelcome');
    var badgeEl = document.getElementById('notificationBadge'), dotEl = document.getElementById('notificationDot');
    var markAllBtn = document.getElementById('notificationMarkAllRead');
    var date = document.getElementById('notificationDate');
    date.textContent = new Date().toLocaleDateString('vi-VN');
    var activeNotifTab = 'all';
    var cachedNotifs = [];

    function renderNotifications(notifications, unreadCount) {
        cachedNotifs = Array.isArray(notifications) ? notifications : [];
        var unread = Number(unreadCount || 0);
        if (badgeEl) {
            badgeEl.hidden = unread <= 0;
            badgeEl.textContent = unread > 99 ? '99+' : String(unread);
        }
        if (dotEl) dotEl.hidden = unread <= 0;
        if (markAllBtn) markAllBtn.hidden = unread <= 0;
        if (!listEl) return;
        listEl.innerHTML = '';
        listEl.hidden = activeNotifTab === 'system';
        if (welcomeEl) welcomeEl.hidden = false;
        if (activeNotifTab === 'system') return;
        cachedNotifs.forEach(function (item) {
            var art = document.createElement('article');
            art.className = 'notification-item' + (item.is_read ? '' : ' is-unread') + (item.order_id ? ' is-clickable' : '');
            var icon = document.createElement('span');
            icon.className = 'notification-icon';
            icon.setAttribute('aria-hidden', 'true');
            icon.innerHTML = '<svg viewBox="0 0 24 24"><path d="M6 9a6 6 0 1112 0c0 6 2 7 2 7H4s2-1 2-7zM10 20a2 2 0 004 0"/></svg>';
            var copy = document.createElement('div');
            copy.className = 'notification-copy';
            var head = document.createElement('div');
            var tag = document.createElement('span');
            tag.className = 'notification-tag' + (item.order_id ? ' is-order' : '');
            tag.textContent = item.order_id || 'THÔNG BÁO';
            var titleEl = document.createElement('b');
            titleEl.textContent = item.title;
            head.appendChild(tag); head.appendChild(titleEl);
            var bodyEl = document.createElement('p');
            bodyEl.textContent = item.body;
            var timeEl = document.createElement('time');
            timeEl.textContent = new Date(item.created_at).toLocaleString('vi-VN');
            copy.appendChild(head); copy.appendChild(bodyEl); copy.appendChild(timeEl);
            art.appendChild(icon); art.appendChild(copy);
            art.addEventListener('click', async function () {
                if (!item.is_read && window.F4TApi) {
                    try { await window.F4TApi('/api/notifications/read', { method: 'POST', body: { id: item.id } }); } catch (e) { }
                    refreshNotifications();
                }
                if (item.order_id && window.F4TAuth) {
                    panel.hidden = true;
                    button.setAttribute('aria-expanded', 'false');
                    if (window.F4TOpenOrderWorkspace) window.F4TOpenOrderWorkspace(item.order_id);
                    var goPay = /thanh toán|báo giá/i.test(item.title || '');
                    window.F4TAuth.profile(goPay ? 'pay' : 'history');
                }
            });
            listEl.appendChild(art);
        });
    }

    async function refreshNotifications() {
        if (!window.F4TAuth || !window.F4TAuth.user() || !window.F4TApi) {
            renderNotifications([], 0);
            return;
        }
        try {
            var data = await window.F4TApi('/api/notifications');
            renderNotifications(data.notifications || [], data.unreadCount || 0);
        } catch (e) { }
    }
    window.F4TRefreshNotifications = refreshNotifications;

    if (markAllBtn) {
        markAllBtn.addEventListener('click', async function () {
            if (!window.F4TApi) return;
            markAllBtn.disabled = true;
            try { await window.F4TApi('/api/notifications/read', { method: 'POST', body: {} }); } catch (e) { }
            markAllBtn.disabled = false;
            refreshNotifications();
        });
    }
    button.addEventListener('click', function () {
        panel.hidden = !panel.hidden;
        button.setAttribute('aria-expanded', String(!panel.hidden));
        if (!panel.hidden) refreshNotifications();
    });
    [].forEach.call(panel.querySelectorAll('.notification-tab'), function (tab) {
        tab.addEventListener('click', function () {
            activeNotifTab = tab.getAttribute('data-notif-tab') || 'all';
            panel.querySelectorAll('.notification-tab').forEach(function (item) {
                var active = item === tab;
                item.classList.toggle('active', active); item.setAttribute('aria-selected', String(active));
            });
            renderNotifications(cachedNotifs, Number(badgeEl && !badgeEl.hidden ? badgeEl.textContent : 0));
        });
    });
    document.addEventListener('pointerdown', function (e) {
        if (!panel.hidden && !wrap.contains(e.target)) { panel.hidden = true; button.setAttribute('aria-expanded', 'false') }
    });
    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && !panel.hidden) { panel.hidden = true; button.setAttribute('aria-expanded', 'false'); button.focus() }
    });
})();

(function () {
    var root = document.querySelector('.u408'); if (!root) return;
    var av = root.querySelector('.u408-av'), m = root.querySelector('.u408-m'), w = root.querySelector('.u408-w');
    var its = [].slice.call(root.querySelectorAll('.u408-it'));
    var uid = 'u408' + Math.random().toString(36).slice(2, 7);
    m.id = uid; av.setAttribute('aria-controls', uid);
    function isOpen() { return root.classList.contains('is-open') }
    function open(at) { root.classList.add('is-open'); av.setAttribute('aria-expanded', 'true'); if (at != null) its[(at + its.length) % its.length].focus({ preventScroll: true }) }
    function close(back) { if (!isOpen()) return; root.classList.remove('is-open'); av.setAttribute('aria-expanded', 'false'); if (back) av.focus({ preventScroll: true }) }
    av.addEventListener('click', function () { if (isOpen()) close(); else open() });
    av.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); open(e.key === 'ArrowDown' ? 0 : -1) }
        else if (e.key === 'Escape' && isOpen()) { e.stopPropagation(); close() }
    });
    m.addEventListener('keydown', function (e) {
        var i = its.indexOf(document.activeElement);
        if (e.key === 'ArrowDown') { e.preventDefault(); its[(i + 1) % its.length].focus() }
        else if (e.key === 'ArrowUp') { e.preventDefault(); its[(i - 1 + its.length) % its.length].focus() }
        else if (e.key === 'Home') { e.preventDefault(); its[0].focus() }
        else if (e.key === 'End') { e.preventDefault(); its[its.length - 1].focus() }
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true) }
        else if (e.key === 'Tab') close()
    });
    its.forEach(function (it) { it.addEventListener('click', function () { close(true) }) });
    document.addEventListener('pointerdown', function (e) { if (isOpen() && !w.contains(e.target)) close() }, true);
})();
(function () {
    var root = document.documentElement, bs = [].slice.call(document.querySelectorAll('.cp button')), ids = ['violet', 'mint', 'sky'];
    function set(c, save) {
        root.dataset.accent = c; bs.forEach(function (b) { var on = b.dataset.c === c; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1 });
        if (save) { try { localStorage.setItem('f4t-accent', c) } catch (e) { } }
    }
    var s = null; try { s = localStorage.getItem('f4t-accent') } catch (e) { }
    set(ids.indexOf(s) > -1 ? s : 'violet', false);
    bs.forEach(function (b, i) {
        b.addEventListener('click', function () { set(b.dataset.c, true) });
        b.addEventListener('keydown', function (e) {
            var k = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
            if (!k) return; e.preventDefault(); var n = bs[(i + k + bs.length) % bs.length]; set(n.dataset.c, true); n.focus()
        })
    })
})();


/* ===== AUTH MODAL CONTROLLER (u403 login + u404 signup) ===== */
(function () {
    var rm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var overlay = document.getElementById('authOverlay');
    var tabLogin = document.getElementById('tabLogin');
    var tabSignup = document.getElementById('tabSignup');
    var panelLogin = document.getElementById('panelLogin');
    var panelSignup = document.getElementById('panelSignup');
    var panelSuccess = document.getElementById('panelSuccess');
    var panelForgot = document.getElementById('panelForgot');
    var panelReset = document.getElementById('panelReset');

    /* Local Live Server uses the localhost backend; sessions stay in HttpOnly cookies. */
    var API_BASE = (location.hostname === 'localhost' || location.hostname === '127.0.0.1') && location.port && location.port !== '3002'
        ? 'http://' + location.hostname + ':3002' : '';
    async function apiRequest(path, options) {
        options = options || {};
        var response;
        try { response = await fetch(API_BASE + path, {
            method: options.method || 'GET', credentials: 'include',
            headers: Object.assign({}, options.body ? { 'Content-Type': 'application/json' } : {}, options.headers || {}),
            body: options.body ? JSON.stringify(options.body) : undefined
        }); } catch (error) {
            if (error && error.name === 'TypeError') throw new Error('Không kết nối được máy chủ F4T Studio. Hãy khởi động backend bằng lệnh npm start.');
            throw error;
        }
        var result = {};
        try { result = await response.json() } catch (e) { }
        if (!response.ok) {
            var requestError = new Error(result.error || 'Không thể kết nối máy chủ.');
            requestError.status = response.status; requestError.code = result.code || '';
            throw requestError;
        }
        return result
    }
    window.F4TApi = apiRequest;
    var currentUser = null;
    function curUser() { return currentUser }
    function setCurrentUser(user) {
        currentUser = user || null;
        if (currentUser && currentUser.role === 'admin' && knownAdminOrderIds === null) apiRequest('/api/admin/orders').then(function (data) { trackAdminOrders(data.orders || []) }).catch(function () {});
        if (typeof refreshUI === 'function') refreshUI();
        if (window.F4TRefreshNotifications) window.F4TRefreshNotifications();
        return currentUser
    }

    /* ── Open / Close ── */
    function openModal(tab) {
        overlay.hidden = false; if (window.F4TAuth) document.getElementById('authNotice').hidden = true;
        document.body.style.overflow = 'hidden';
        switchTab(tab || 'login');
        setTimeout(function () {
            var inp = overlay.querySelector('.auth-panel:not([hidden]) input');
            if (inp) inp.focus();
        }, 60);
    }

    function closeModal() {
        overlay.hidden = true;
        document.body.style.overflow = '';
        resetLogin();
        resetSignup();
        panelSuccess.hidden = true;
    }

    document.getElementById('openLogin').addEventListener('click', function () { openModal('login') });
    document.getElementById('openSignup').addEventListener('click', function () { openModal('signup') });
    document.getElementById('authClose').addEventListener('click', closeModal);
    document.getElementById('successClose').addEventListener('click', closeModal);
    overlay.addEventListener('click', function (e) { if (e.target === overlay) closeModal() });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !overlay.hidden) closeModal() });

    /* ── Tab switching ── */
    function switchTab(tab) {
        var isLogin = tab === 'login';
        tabLogin.classList.toggle('active', isLogin);
        tabSignup.classList.toggle('active', !isLogin);
        tabLogin.setAttribute('aria-selected', isLogin);
        tabSignup.setAttribute('aria-selected', !isLogin);
        panelLogin.hidden = !isLogin;
        panelSignup.hidden = isLogin;
        panelSuccess.hidden = true;
        panelForgot.hidden = true;
        panelReset.hidden = true;
    }

    tabLogin.addEventListener('click', function () { switchTab('login') });
    tabSignup.addEventListener('click', function () { switchTab('signup') });
    document.getElementById('switchToSignup').addEventListener('click', function () { switchTab('signup') });
    document.getElementById('switchToLogin').addEventListener('click', function () { switchTab('login') });
    document.getElementById('forgotBack').addEventListener('click', function () { switchTab('login') });

    /* ── Success screen ── */
    function showSuccess(title, sub) {
        panelLogin.hidden = true;
        panelSignup.hidden = true;
        panelForgot.hidden = true;
        panelReset.hidden = true;
        document.getElementById('successTitle').textContent = title;
        document.getElementById('successSub').textContent = sub;
        panelSuccess.hidden = false;
    }

    function googleStatus(message) {
        ['googleLoginStatus', 'googleSignupStatus'].forEach(function (id) {
            var n = document.getElementById(id); if (n) n.textContent = message || '';
        });
    }
    function handleGoogleCredential(response) {
        apiRequest('/api/auth/google', { method: 'POST', body: { credential: response.credential } }).then(function (result) {
            setCurrentUser(result.user); googleStatus('');
            showSuccess('Đăng nhập Google thành công', 'Bạn đã đăng nhập vào F4T Studio.');
        }).catch(function (error) { googleStatus(error.message || 'Không thể đăng nhập Google. Hãy thử lại.'); });
    }
    function initGoogleButtons() {
        var clientId = String(window.F4T_GOOGLE_CLIENT_ID || '').trim();
        var loginHost = document.getElementById('googleLoginBtn'), signupHost = document.getElementById('googleSignupBtn');
        if (!clientId) {
            googleStatus('Cần cấu hình Google Web Client ID để bật đăng nhập.'); return;
        }
        if (location.protocol === 'file:') {
            googleStatus('Hãy chạy website qua localhost hoặc tên miền đã đăng ký trong Google Cloud.'); return;
        }
        if (!window.google || !google.accounts || !google.accounts.id) {
            googleStatus('Đang kết nối Google…'); return;
        }
        if (loginHost.dataset.ready === 'true') return;
        google.accounts.id.initialize({ client_id: clientId, callback: handleGoogleCredential, auto_select: false, context: 'signin' });
        [loginHost, signupHost].forEach(function (host, index) {
            host.innerHTML = '';
            google.accounts.id.renderButton(host, { type: 'standard', theme: 'outline', size: 'large', shape: 'rectangular', text: index ? 'signup_with' : 'signin_with', width: 340, logo_alignment: 'left', locale: 'vi' });
            host.dataset.ready = 'true';
        });
        googleStatus('');
    }
    window.F4TInitGoogleButtons = initGoogleButtons;
    initGoogleButtons();
    window.addEventListener('load', initGoogleButtons);
    setTimeout(initGoogleButtons, 1200);
    apiRequest('/api/config').then(function (config) {
        window.F4T_GOOGLE_CLIENT_ID = config.googleClientId || '';
        window.F4T_PAYMENT = config.payment || window.F4T_PAYMENT;
        if (config.maxFileSizeMb) {
            window.F4T_MAX_FILE_SIZE_MB = Number(config.maxFileSizeMb) || 15;
            var hint = document.getElementById('orderUploadHint');
            if (hint) hint.textContent = 'Chọn nhiều file tài liệu, đề bài, slide mẫu… (tối đa ' + window.F4T_MAX_FILE_SIZE_MB + ' MB / file). File sẽ được tải lên ngay khi bạn bấm Đặt lịch.';
        }
        initGoogleButtons();
    }).catch(function () { googleStatus('Nút Google đã sẵn sàng; hãy chạy backend để hoàn tất đăng nhập và tải cấu hình thanh toán.'); });

    /* ═══════════════════════════════════════════════
       LUCIAN #403 — Login form
    ═══════════════════════════════════════════════ */
    var lForm = document.getElementById('loginForm');
    var lEmail = document.getElementById('loginEmail');
    var lPass = document.getElementById('loginPass');
    var lEye = lForm.querySelector('.u403-eye');
    var lGo = lForm.querySelector('.u403-go');
    var lMsg = document.getElementById('loginErr');
    var lLive = document.getElementById('loginLive');
    var resendVerify = document.getElementById('resendVerify');
    var lFs = [].slice.call(lForm.querySelectorAll('.u403-f'));
    var lIns = [lEmail, lPass];
    var lGen = 0;

    var forgotEmail = document.getElementById('forgotEmail');
    var forgotMsg = document.getElementById('forgotMsg');
    var forgotSubmit = document.getElementById('forgotSubmit');
    document.getElementById('openForgot').addEventListener('click', function (event) {
        event.preventDefault();
        panelLogin.hidden = panelSignup.hidden = panelSuccess.hidden = panelReset.hidden = true;
        panelForgot.hidden = false;
        forgotEmail.value = lEmail.value.trim();
        forgotMsg.textContent = ''; forgotMsg.classList.remove('is-on');
        setTimeout(function () { forgotEmail.focus() }, 60);
    });
    document.getElementById('forgotForm').addEventListener('submit', async function (event) {
        event.preventDefault();
        if (!forgotEmail.value.trim()) { forgotEmail.focus(); return }
        forgotSubmit.disabled = true;
        try {
            var result = await apiRequest('/api/auth/forgot-password', { method: 'POST', body: { email: forgotEmail.value.trim() } });
            forgotMsg.textContent = result.message || 'Nếu email phù hợp, hướng dẫn sẽ được gửi đến hộp thư.';
            forgotMsg.classList.add('is-on');
        } catch (error) {
            forgotMsg.textContent = error.message || 'Chưa gửi được yêu cầu. Hãy thử lại sau.';
            forgotMsg.classList.add('is-on');
        } finally { forgotSubmit.disabled = false }
    });

    var resetToken = document.getElementById('resetToken');
    var resetPassword = document.getElementById('resetPassword');
    var resetPasswordConfirm = document.getElementById('resetPasswordConfirm');
    var resetMsg = document.getElementById('resetMsg');
    var resetSubmit = document.getElementById('resetSubmit');
    function openResetFromHash() {
        if (location.hash.indexOf('#reset') !== 0) return;
        var params = new URLSearchParams(location.hash.split('?')[1] || '');
        resetToken.value = params.get('token') || '';
        overlay.hidden = false; document.body.style.overflow = 'hidden';
        panelLogin.hidden = panelSignup.hidden = panelSuccess.hidden = panelForgot.hidden = true;
        panelReset.hidden = false;
        resetMsg.textContent = resetToken.value ? '' : 'Liên kết đặt lại mật khẩu không hợp lệ.';
        resetMsg.classList.toggle('is-on', !resetToken.value);
        resetSubmit.disabled = !resetToken.value;
        if (resetToken.value) setTimeout(function () { resetPassword.focus() }, 60);
    }
    window.addEventListener('hashchange', openResetFromHash);
    openResetFromHash();
    async function openEmailVerificationFromHash() {
        if (location.hash.indexOf('#verify-email') !== 0) return;
        var params = new URLSearchParams(location.hash.split('?')[1] || ''), token = params.get('token') || '';
        overlay.hidden = false; document.body.style.overflow = 'hidden';
        showSuccess('Đang xác minh email', 'Đang kiểm tra liên kết xác minh…');
        history.replaceState(null, '', location.pathname + location.search);
        if (!token) { showSuccess('Liên kết không hợp lệ', 'Hãy đăng nhập để yêu cầu gửi liên kết xác minh mới.'); return; }
        try {
            var result = await apiRequest('/api/auth/verify-email', { method: 'POST', body: { token: token } });
            showSuccess('Email đã được xác minh', result.message || 'Bây giờ bạn có thể đăng nhập bằng email và mật khẩu.');
        } catch (error) {
            showSuccess('Không xác minh được email', error.message || 'Liên kết không hợp lệ hoặc đã hết hạn. Hãy đăng nhập để gửi liên kết mới.');
        }
    }
    window.addEventListener('hashchange', openEmailVerificationFromHash);
    openEmailVerificationFromHash();
    document.getElementById('resetForm').addEventListener('submit', async function (event) {
        event.preventDefault();
        resetMsg.classList.remove('is-on');
        if (resetPassword.value !== resetPasswordConfirm.value) {
            resetMsg.textContent = 'Hai mật khẩu chưa trùng nhau.'; resetMsg.classList.add('is-on'); resetPasswordConfirm.focus(); return;
        }
        if (resetPassword.value.length < 8 || !/\d/.test(resetPassword.value) || !/[^A-Za-z0-9\s]/.test(resetPassword.value)) {
            resetMsg.textContent = 'Mật khẩu cần ít nhất 8 ký tự, có chữ số và ký tự đặc biệt.'; resetMsg.classList.add('is-on'); resetPassword.focus(); return;
        }
        resetSubmit.disabled = true;
        try {
            var result = await apiRequest('/api/auth/reset-password', { method: 'POST', body: { token: resetToken.value, password: resetPassword.value } });
            setCurrentUser(null);
            history.replaceState(null, '', location.pathname + location.search);
            showSuccess('Đã đổi mật khẩu', result.message || 'Hãy đăng nhập lại bằng mật khẩu mới.');
        } catch (error) {
            resetMsg.textContent = error.message || 'Không đổi được mật khẩu. Hãy yêu cầu một liên kết mới.';
            resetMsg.classList.add('is-on'); resetSubmit.disabled = false;
        }
    });

    var T403 = { busy: 'Đang kiểm tra', ok: 'Đăng nhập thành công', pw: 'Mật khẩu không đúng', em: 'Email không hợp lệ' };

    function lSync() {
        lFs.forEach(function (f, k) {
            f.classList.toggle('is-up', f.classList.contains('is-f') || !!lIns[k].value);
        });
    }

    panelLogin.addEventListener('pointerdown', function (e) {
        lFs.forEach(function (f) { f.classList.toggle('is-f', f.contains(e.target)) });
        lSync();
    });

    lIns.forEach(function (inp, k) {
        inp.addEventListener('focus', function () { lFs[k].classList.add('is-f'); lSync() });
        inp.addEventListener('blur', function () { lFs[k].classList.remove('is-f'); lSync() });
        inp.addEventListener('input', function () {
            if (lFs[k].classList.contains('is-err')) {
                lFs[k].classList.remove('is-err');
                lMsg.classList.remove('is-on');
                inp.removeAttribute('aria-invalid');
            }
            lSync();
        });
    });

    /* Eye animation */
    lEye.addEventListener('click', function () {
        var show = lEye.getAttribute('aria-pressed') !== 'true';
        lEye.setAttribute('aria-pressed', String(show));
        lPass.type = show ? 'text' : 'password';
    });

    function resetLogin() {
        lForm.reset();
        lFs.forEach(function (f) { f.classList.remove('is-f', 'is-up', 'is-err', 'is-shake') });
        lMsg.classList.remove('is-on'); lMsg.textContent = '';
        lPass.type = 'password'; lEye.setAttribute('aria-pressed', 'false');
        lGo.classList.remove('is-busy', 'is-ok');
        lGo.removeAttribute('aria-busy');
        resendVerify.hidden = true; lLive.textContent = '';
    }

    lForm.addEventListener('submit', async function (e) {
        e.preventDefault();
        if (lGo.classList.contains('is-busy') || lGo.classList.contains('is-ok')) return;
        lFs.forEach(function (f) { f.classList.remove('is-f') }); lSync();
        lGen += 1; lGo.classList.add('is-busy'); lGo.setAttribute('aria-busy', 'true'); lLive.textContent = T403.busy;
        try {
            var result = await apiRequest('/api/auth/login', { method: 'POST', body: { email: lEmail.value.trim(), password: lPass.value } });
            var u = setCurrentUser(result.user);
            lGo.classList.remove('is-busy'); lGo.removeAttribute('aria-busy'); lGo.classList.add('is-ok'); lLive.textContent = T403.ok;
            setTimeout(function () {
                lGo.classList.remove('is-ok');
                showSuccess('Đăng nhập thành công', 'Chào mừng bạn trở lại, ' + u.name + '.');
            }, rm ? 300 : 700);
        } catch (error) {
            lGo.classList.remove('is-busy'); lGo.removeAttribute('aria-busy');
            lMsg.textContent = error.message || 'Không thể đăng nhập. Hãy thử lại.';
            lMsg.classList.add('is-on');
            resendVerify.hidden = error.code !== 'EMAIL_NOT_VERIFIED';
            lFs.forEach(function (field) { field.classList.add('is-err') });
            lPass.focus({ preventScroll: true });
        }
    });
    lEmail.addEventListener('input', function () { resendVerify.hidden = true; lLive.textContent = ''; });
    resendVerify.addEventListener('click', async function () {
        var email = lEmail.value.trim();
        if (!/\S+@\S+\.\S+/.test(email)) { lMsg.textContent = 'Hãy nhập email tài khoản trước.'; lMsg.classList.add('is-on'); lEmail.focus(); return; }
        resendVerify.disabled = true; lLive.textContent = '';
        try {
            var result = await apiRequest('/api/auth/resend-verification', { method: 'POST', body: { email: email } });
            lMsg.classList.remove('is-on'); lLive.textContent = result.message || 'Nếu tài khoản cần xác minh, liên kết sẽ được gửi đến email đó.';
        } catch (error) {
            lMsg.textContent = error.message || 'Chưa gửi được yêu cầu. Hãy thử lại sau.'; lMsg.classList.add('is-on');
        } finally { resendVerify.disabled = false; }
    });


    /* ═══════════════════════════════════════════════
       LUCIAN #404 — Sign-up form
    ═══════════════════════════════════════════════ */
    var sForm = document.getElementById('signupForm');
    var sName = document.getElementById('signupName');
    var sEmail = document.getElementById('signupEmail');
    var sPass = document.getElementById('signupPass');
    var sEye = sForm.querySelector('.u404-eye');
    var sGo = document.getElementById('signupGo');
    var sMsg = document.getElementById('signupErr');
    var sLive = document.getElementById('signupLive');
    var sMeter = document.getElementById('signupMeter');
    var sLvl = document.getElementById('signupLvl');
    var sBars = [].slice.call(sMeter.querySelectorAll('i'));
    var sRules = [].slice.call(document.getElementById('signupRules').querySelectorAll('li'));
    var sAllFs = [].slice.call(sForm.querySelectorAll('.u404-f'));
    var sTextIns = [sName, sEmail]; /* plain text/email inputs */

    var LV = ['', 'Yếu', 'Trung bình', 'Mạnh', 'Rất mạnh'];
    var T404 = { ok: 'Sẵn sàng đăng ký', done: 'Kiểm tra email để xác minh' };
    var sReady = false;

    /* Floating label sync for all fields */
    function sFloatSync(f, inp) {
        f.classList.toggle('is-up', f.classList.contains('is-f') || !!inp.value);
    }

    panelSignup.addEventListener('pointerdown', function (e) {
        sAllFs.forEach(function (f) { f.classList.toggle('is-f', f.contains(e.target)) });
        sAllFs.forEach(function (f, k) {
            var inp = f.querySelector('input'); if (inp) sFloatSync(f, inp);
        });
    });

    sAllFs.forEach(function (f) {
        var inp = f.querySelector('input'); if (!inp) return;
        inp.addEventListener('focus', function () { f.classList.add('is-f'); sFloatSync(f, inp) });
        inp.addEventListener('blur', function () { f.classList.remove('is-f'); sFloatSync(f, inp) });
        inp.addEventListener('input', function () { sFloatSync(f, inp) });
    });

    /* Eye animation */
    sEye.addEventListener('click', function () {
        var show = sEye.getAttribute('aria-pressed') !== 'true';
        sEye.setAttribute('aria-pressed', String(show));
        sPass.type = show ? 'text' : 'password';
    });

    /* Password score */
    function sScore(v) {
        if (!v) return 0;
        return Math.max(1, (v.length >= 8 ? 1 : 0) + (/\d/.test(v) ? 1 : 0) + (/[^A-Za-z0-9\s]/.test(v) ? 1 : 0) + (v.length >= 12 || (/[a-z]/.test(v) && /[A-Z]/.test(v)) ? 1 : 0));
    }

    var sChecks = [
        function (v) { return v.length >= 8 },
        function (v) { return /\d/.test(v) },
        function (v) { return /[^A-Za-z0-9\s]/.test(v) }
    ];

    function sSync() {
        var v = sPass.value, lv = sScore(v), all = true;
        sChecks.forEach(function (chk, k) {
            var ok = chk(v);
            if (ok !== sRules[k].classList.contains('is-ok')) sRules[k].classList.toggle('is-ok', ok);
            all = all && ok;
        });
        sForm.setAttribute('data-lv', lv);
        sBars.forEach(function (b, k) { b.classList.toggle('is-on', k < lv) });
        sMeter.setAttribute('aria-valuenow', lv);
        sMeter.setAttribute('aria-valuetext', LV[lv] || '');
        sLvl.textContent = LV[lv] || '';
        if (all !== sReady) {
            sReady = all;
            sGo.classList.toggle('is-awake', all);
            sGo.setAttribute('aria-disabled', String(!all));
            if (all) sLive.textContent = T404.ok;
        }
    }

    sPass.addEventListener('input', sSync);

    /* Name / Email basic float for the two plain fields */
    sTextIns.forEach(function (inp) {
        inp.addEventListener('input', function () {
            var f = inp.closest('.u404-f');
            if (f) sFloatSync(f, inp);
        });
    });

    function resetSignup() {
        sForm.reset();
        sForm.removeAttribute('data-lv');
        sAllFs.forEach(function (f) { f.classList.remove('is-f', 'is-up') });
        sMsg.classList.remove('is-on'); sMsg.textContent = '';
        sPass.type = 'password'; sEye.setAttribute('aria-pressed', 'false');
        sRules.forEach(function (r) { r.classList.remove('is-ok') });
        sBars.forEach(function (b) { b.classList.remove('is-on') });
        sMeter.setAttribute('aria-valuenow', '0'); sLvl.textContent = '';
        sReady = false; sGo.classList.remove('is-awake', 'is-ok'); sGo.setAttribute('aria-disabled', 'true');
    }

    sForm.addEventListener('submit', async function (e) {
        e.preventDefault();
        if (!sReady || sGo.classList.contains('is-ok')) return;

        /* Basic name + email check */
        if (!sName.value.trim()) { sMsg.textContent = 'Vui lòng nhập họ và tên.'; sMsg.classList.add('is-on'); sName.focus(); return }
        if (!/\S+@\S+\.\S+/.test(sEmail.value)) { sMsg.textContent = 'Email không hợp lệ.'; sMsg.classList.add('is-on'); sEmail.focus(); return }

        sMsg.classList.remove('is-on'); sGo.setAttribute('aria-busy', 'true');
        try {
            var result = await apiRequest('/api/auth/register', { method: 'POST', body: { name: sName.value.trim(), email: sEmail.value.trim(), password: sPass.value } });
            sGo.removeAttribute('aria-busy'); sGo.classList.add('is-ok'); sLive.textContent = T404.done;
            setTimeout(function () {
                sGo.classList.remove('is-ok');
                showSuccess('Kiểm tra email của bạn', result.message || 'Mở liên kết xác minh trong email để kích hoạt tài khoản, sau đó đăng nhập để đặt lịch.');
            }, rm ? 500 : 900);
        } catch (error) {
            sGo.removeAttribute('aria-busy'); sMsg.textContent = error.message || 'Không thể tạo tài khoản. Hãy thử lại.'; sMsg.classList.add('is-on');
        }
    });


    /* ═══════════════════════════════════════════════
       PHIÊN ĐĂNG NHẬP · HỒ SƠ · LỊCH SỬ · THANH TOÁN · CHẶN KHI CHƯA ĐĂNG NHẬP
    ═══════════════════════════════════════════════ */
    var authBtns = document.getElementById('authBtns'), userMenu = document.getElementById('userMenu');
    var prefill = '';
    var contactInput = document.getElementById('em'), contactLabel = document.getElementById('contactLabel');
    function syncContactChannel(clearPrefill) {
        var channel = document.querySelector('input[name="contactChannel"]:checked').value, user = curUser();
        if (clearPrefill && prefill && contactInput.value === prefill && channel !== 'email') { contactInput.value = ''; prefill = '' }
        contactLabel.textContent = channel === 'email' ? 'Địa chỉ email' : 'Số điện thoại hoặc Zalo';
        contactInput.type = channel === 'email' ? 'email' : 'tel';
        contactInput.autocomplete = channel === 'email' ? 'email' : 'tel';
        contactInput.placeholder = channel === 'email' ? 'ten@email.com' : 'Ví dụ: 09xx xxx xxx';
        if (channel === 'email' && user && !contactInput.value) { contactInput.value = prefill = user.email }
    }
    document.querySelectorAll('input[name="contactChannel"]').forEach(function (radio) {
        radio.addEventListener('change', function () { syncContactChannel(true) });
    });

    async function logout() {
        try { await apiRequest('/api/auth/logout', { method: 'POST' }); }
        catch (e) { }
        setCurrentUser(null);
    }
    function refreshUI() {
        var u = curUser();
        authBtns.hidden = !!u; userMenu.hidden = !u;
        adminMode = !!(u && u.role === 'admin');
        document.getElementById('ptabAdmin').hidden = !adminMode;
        document.getElementById('menuAdmin').hidden = !adminMode;
        document.getElementById('menuUserName').textContent = u ? u.name : 'Khách';
        document.getElementById('menuUserEmail').textContent = u ? u.email : 'Chưa đăng nhập';
        var menuAvatar = document.getElementById('menuUserAvatar'), menuFallback = userMenu.querySelector('.u408-av-fallback');
        if (menuAvatar && menuFallback) {
            menuAvatar.hidden = !(u && u.picture); menuFallback.hidden = !!(u && u.picture);
            if (u && u.picture) { menuAvatar.src = u.picture; menuAvatar.onerror = function () { menuAvatar.hidden = true; menuFallback.hidden = false } }
        }
        if (u && !contactInput.value && document.querySelector('input[name="contactChannel"]:checked').value === 'email') { contactInput.value = prefill = u.email }
        else if (!u && prefill && contactInput.value === prefill) { contactInput.value = ''; prefill = '' }
        syncContactChannel(false)
    }

    /* Đơn đặt lịch */
    async function addOrder(order) {
        if (!pendingOrderIdempotencyKey) pendingOrderIdempotencyKey = (window.crypto && crypto.randomUUID) ? crypto.randomUUID().replace(/-/g, '') : Date.now().toString(36) + Math.random().toString(36).slice(2);
        var result;
        try { result = await apiRequest('/api/orders', { method: 'POST', body: order, headers: { 'Idempotency-Key': pendingOrderIdempotencyKey } }); }
        catch (error) { if (error.status && error.status < 500) pendingOrderIdempotencyKey = ''; throw error; }
        return result.order;
    }
    async function requestPaymentReview(id) {
        var result = await apiRequest('/api/orders/' + encodeURIComponent(id) + '/payment-submitted', { method: 'POST' });
        return result.order;
    }
    async function cancelCustomerOrder(id) {
        var result = await apiRequest('/api/orders/' + encodeURIComponent(id) + '/cancel', { method: 'POST' });
        return result.order;
    }
    async function adminTransition(id, next) {
        var result = await apiRequest('/api/admin/orders/' + encodeURIComponent(id) + '/transition', { method: 'POST', body: { status: next } });
        return result.order;
    }
    async function adminQuoteOrder(id, price, note) {
        var result = await apiRequest('/api/admin/orders/' + encodeURIComponent(id) + '/quote', { method: 'POST', body: { price: price, note: note } });
        return result.order;
    }
    async function adminCancelOrder(id, reason) {
        var result = await apiRequest('/api/admin/orders/' + encodeURIComponent(id) + '/cancel', { method: 'POST', body: { reason: reason } });
        return result.order;
    }

    /* Thông báo */
    var nt = document.getElementById('authNotice'), ntT;
    function showNotice(msg, withBtns) {
        document.getElementById('authNoticeMsg').textContent = msg;
        nt.querySelector('.auth-notice-btns').hidden = !withBtns;
        nt.hidden = false; nt.classList.remove('is-on'); void nt.offsetWidth; nt.classList.add('is-on');
        clearTimeout(ntT); ntT = setTimeout(hideNotice, withBtns ? 6000 : 2800)
    }
    function hideNotice() { nt.hidden = true; nt.classList.remove('is-on') }
    document.getElementById('noticeLogin').addEventListener('click', function () { hideNotice(); openModal('login') });
    document.getElementById('noticeSignup').addEventListener('click', function () { hideNotice(); openModal('signup') });

    /* Chặn thao tác khi chưa đăng nhập */
    var EXEMPT = '#authOverlay,#profileOverlay,#authNotice,#notificationWrap,#faqChat,#hd,#contactAssistant,.auth-btns,#userMenu,#th,.cp,.logo';
    var INTER = 'a,button,input,select,textarea,label,summary,[role="button"],.u279';
    var NEED = 'Bạn cần đăng nhập hoặc đăng ký để sử dụng tính năng này.';
    document.addEventListener('click', function (e) {
        if (curUser()) return;
        var t = e.target; if (!t || !t.closest || t.closest(EXEMPT) || !t.closest(INTER)) return;
        e.preventDefault(); e.stopPropagation(); showNotice(NEED, true)
    }, true);
    document.addEventListener('focusin', function (e) {
        if (curUser()) return;
        var t = e.target; if (!t || !t.matches || !t.matches('input,textarea,select') || t.closest(EXEMPT)) return;
        t.blur(); showNotice(NEED, true)
    }, true);

    /* Hồ sơ */
    var pOv = document.getElementById('profileOverlay');
    var pTabs = { info: ['ptabInfo', 'pInfo'], history: ['ptabHistory', 'pHistory'], pay: ['ptabPay', 'pPay'], admin: ['ptabAdmin', 'pAdmin'] };
    var adminMode = false;
    var adminFilter = 'all';
    var adminPage = 1;
    var adminRequestSequence = 0;
    var adminSearchTimer;
    var pendingOrderIdempotencyKey = '';
    var knownAdminOrderIds = null;
    document.getElementById('ptabAdmin').hidden = !adminMode;
    var fName = document.getElementById('profName'), fPhone = document.getElementById('profPhone');
    var eBtn = document.getElementById('profEditBtn'), sBtn = document.getElementById('profSaveBtn');

    function el(t, c, x) { var n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n }
    function vd(d, h) { return d ? d.split('-').reverse().join('/') + (h ? ' · ' + h : '') : '—' }
    function infoRows(rows) {
        var g = el('div', 'history-card-info');
        rows.forEach(function (r) { var d = el('div', null, r[0] + ': '); d.appendChild(el('span', null, r[1])); g.appendChild(d) });
        return g
    }
    function fillInfo() {
        var u = curUser(); if (!u) return;
        fName.value = u.name; fPhone.value = u.phone || '';
        var avatar = document.getElementById('profileGoogleAvatar'), fallback = document.querySelector('.profile-avatar svg');
        if (avatar && fallback) {
            var avatarBox = avatar.parentElement, hasPicture = !!String(u.picture || '').trim();
            avatar.hidden = !hasPicture;
            fallback.hidden = hasPicture;
            if (avatarBox) avatarBox.classList.toggle('has-google-avatar', hasPicture);
            if (hasPicture) {
                avatar.onerror = function () {
                    avatar.hidden = true;
                    fallback.hidden = false;
                    if (avatarBox) avatarBox.classList.remove('has-google-avatar');
                };
                avatar.src = String(u.picture).trim();
            } else {
                avatar.onerror = null;
                avatar.removeAttribute('src');
            }
        }
        document.getElementById('profEmail').value = u.email;
        document.getElementById('profDate').value = new Date(u.created).toLocaleDateString('vi-VN');
        document.getElementById('profMethod').value = u.method || 'Email'
    }
    function setEdit(on) {
        fName.disabled = fPhone.disabled = !on; eBtn.hidden = on; sBtn.hidden = !on;
        if (on) fName.focus()
    }
    eBtn.addEventListener('click', function () { setEdit(true) });
    sBtn.addEventListener('click', async function () {
        var u = curUser(), name = fName.value.trim(), phone = fPhone.value.trim();
        if (!name) { showNotice('Vui lòng nhập họ và tên.', false); return }
        if (phone && !/^[0-9+\s.\-]{8,15}$/.test(phone)) { showNotice('Số điện thoại không hợp lệ.', false); return }
        try {
            var result = await apiRequest('/api/auth/profile', { method: 'PATCH', body: { name: name, phone: phone } });
            setCurrentUser(result.user); setEdit(false); showNotice('Đã lưu thay đổi.', false)
        } catch (error) { showNotice(error.message || 'Không lưu được thông tin.', false) }
    });

    function statusInfo(o) {
        var m = { awaiting_payment: ['pending', 'Chờ thanh toán'], awaiting_review: ['pending', 'Chờ duyệt thanh toán'], ready: ['ready', 'Đã duyệt · chờ nhận đơn'], accepted: ['accepted', 'Đã nhận đơn'], in_progress: ['working', 'Đang thực hiện'], confirmed: ['ready', 'Đã xác nhận'], quote: ['pending', 'Chờ báo giá'], pending: ['pending', 'Chờ xác nhận'], done: ['done', 'Hoàn thành'], cancelled: ['cancelled', 'Đã hủy'] };
        return m[o.status] || m.pending
    }
    function orderTimeline(o) {
        var stages = ['Đã gửi yêu cầu', 'Đã xác nhận thanh toán', 'Đã nhận đơn', 'Đang thực hiện', 'Hoàn thành'];
        var rank = { quote: 0, awaiting_payment: 0, awaiting_review: 0, ready: 1, accepted: 2, in_progress: 3, done: 4, cancelled: -1 }[o.status];
        var list = el('ol', 'order-timeline');
        list.setAttribute('aria-label', 'Tiến độ đơn hàng');
        stages.forEach(function (label, index) {
            var item = el('li', index <= rank ? 'is-done' : '', label);
            if (index === rank) item.setAttribute('aria-current', 'step');
            list.appendChild(item);
        });
        if (o.status === 'cancelled') list.setAttribute('aria-label', 'Đơn đã hủy');
        return list;
    }
    var openOrderWorkspaces = new Set();
    var draftChatByOrder = {};
    var activeWorkspaceUploads = 0;
    window.F4TOpenOrderWorkspace = function (orderId) {
        if (orderId) openOrderWorkspaces.add(orderId);
    };
    function buildVietQrUrl(o) {
        var bank = window.F4T_PAYMENT || {};
        if (bank.bankId && bank.accountNo && o && o.price != null) {
            var qrUrl = 'https://img.vietqr.io/image/' + encodeURIComponent(bank.bankId) + '-' + encodeURIComponent(bank.accountNo) + '-compact2.png'
                + '?amount=' + encodeURIComponent(String(Math.round(Number(o.price))))
                + '&addInfo=' + encodeURIComponent(o.id);
            if (bank.accountName) qrUrl += '&accountName=' + encodeURIComponent(bank.accountName);
            return qrUrl;
        }
        return '/assets/bank-qr.png';
    }
    function isInteractingInsideList(containerId) {
        if (activeWorkspaceUploads > 0) return true;
        var container = document.getElementById(containerId);
        var active = document.activeElement;
        return Boolean(container && active && container.contains(active) && /^(INPUT|TEXTAREA|SELECT)$/i.test(active.tagName));
    }
    function createOrderWorkspace(o, isAdminView) {
        var wrap = el('div', 'order-workspace-wrap');
        var isOpen = openOrderWorkspaces.has(o.id);
        var toggleBtn = el('button', 'order-workspace-toggle', isOpen ? 'Thu gọn file & trao đổi' : 'File & Trao đổi');
        toggleBtn.type = 'button';
        toggleBtn.setAttribute('aria-expanded', String(isOpen));
        var panel = el('div', 'order-workspace');
        panel.hidden = !isOpen;

        var filesBox = el('div', 'order-files');
        filesBox.appendChild(el('h5', null, 'Tệp đính kèm & Bàn giao'));
        var filesContent = el('div', 'order-files-content');
        filesBox.appendChild(filesContent);

        if (o.status !== 'cancelled') {
            var uploadRow = el('div', 'order-file-upload-row');
            var kindSelect = null;
            if (isAdminView) {
                kindSelect = document.createElement('select');
                kindSelect.setAttribute('aria-label', 'Loại file tải lên');
                var optDraft = document.createElement('option'); optDraft.value = 'draft'; optDraft.textContent = 'Bản nháp';
                var optFinal = document.createElement('option'); optFinal.value = 'final'; optFinal.textContent = 'Thành phẩm';
                kindSelect.appendChild(optDraft); kindSelect.appendChild(optFinal);
                if (o.status === 'in_progress' || o.status === 'done') kindSelect.value = 'final';
                uploadRow.appendChild(kindSelect);
            }
            var hiddenPicker = document.createElement('input');
            hiddenPicker.type = 'file'; hiddenPicker.multiple = true; hiddenPicker.hidden = true;
            var uploadBtn = el('button', 'order-file-upload-btn', isAdminView ? '+ Tải file lên đơn' : '+ Gửi thêm tài liệu');
            uploadBtn.type = 'button';
            uploadBtn.addEventListener('click', function () { hiddenPicker.click(); });
            hiddenPicker.addEventListener('change', async function () {
                var selected = Array.prototype.slice.call(hiddenPicker.files || []);
                hiddenPicker.value = '';
                if (!selected.length) return;
                var kind = isAdminView && kindSelect ? kindSelect.value : 'input';
                var maxMb = Number(window.F4T_MAX_FILE_SIZE_MB || 50);
                var maxBytes = maxMb * 1024 * 1024;
                uploadBtn.disabled = true;
                activeWorkspaceUploads++;
                try {
                    for (var i = 0; i < selected.length; i++) {
                        if (selected[i].size <= 0 || selected[i].size > maxBytes) {
                            throw new Error('File "' + selected[i].name + '" vượt quá giới hạn ' + maxMb + ' MB hoặc rỗng.');
                        }
                        uploadBtn.textContent = 'Đang tải ' + (i + 1) + '/' + selected.length + '…';
                        await window.F4TUploadOrderFile(o.id, selected[i], kind);
                    }
                    showNotice('Đã tải lên ' + selected.length + ' file cho đơn ' + o.id + '.', false);
                    await loadFiles();
                } catch (error) {
                    showNotice(error.message || 'Không tải file lên được.', false);
                } finally {
                    activeWorkspaceUploads = Math.max(0, activeWorkspaceUploads - 1);
                    uploadBtn.disabled = false;
                    uploadBtn.textContent = isAdminView ? '+ Tải file lên đơn' : '+ Gửi thêm tài liệu';
                }
            });
            uploadRow.appendChild(hiddenPicker);
            uploadRow.appendChild(uploadBtn);
            filesBox.appendChild(uploadRow);
        }

        var chatBox = el('div', 'order-chat');
        chatBox.appendChild(el('h5', null, 'Trao đổi trực tiếp'));
        var chatList = el('div', 'order-chat-list');
        chatBox.appendChild(chatList);
        var chatForm = document.createElement('form');
        chatForm.className = 'order-chat-form';
        var chatInput = document.createElement('textarea');
        chatInput.rows = 1;
        chatInput.placeholder = 'Nhập tin nhắn trao đổi về đơn ' + o.id + '…';
        chatInput.value = draftChatByOrder[o.id] || '';
        chatInput.addEventListener('input', function () { draftChatByOrder[o.id] = chatInput.value; });
        var chatSend = el('button', null, 'Gửi');
        chatSend.type = 'submit';
        chatForm.appendChild(chatInput);
        chatForm.appendChild(chatSend);
        chatBox.appendChild(chatForm);

        panel.appendChild(filesBox);
        panel.appendChild(chatBox);
        wrap.appendChild(toggleBtn);
        wrap.appendChild(panel);

        function renderFileGroup(title, items) {
            var grp = el('div', 'order-file-group');
            grp.appendChild(el('div', 'order-file-group-label', title));
            if (!items.length) {
                grp.appendChild(el('p', 'order-chat-empty', 'Chưa có tệp nào.'));
                return grp;
            }
            items.forEach(function (f) {
                var row = el('div', 'order-file-row');
                var meta = el('div', 'order-file-meta');
                var nameEl = el('b', null, f.file_name);
                if (f.kind === 'draft' || f.kind === 'final') {
                    nameEl.appendChild(el('span', 'order-file-badge', f.kind === 'final' ? 'Thành phẩm' : 'Bản nháp'));
                }
                meta.appendChild(nameEl);
                meta.appendChild(el('small', null, formatFileSize(f.file_size) + ' · ' + (f.uploader_name || '') + ' · ' + new Date(f.created_at).toLocaleString('vi-VN')));
                row.appendChild(meta);
                if (f.downloadUrl) {
                    var dl = el('a', 'order-file-dl', 'Tải xuống');
                    dl.href = f.downloadUrl.indexOf('/api/') === 0 ? (getApiBase() + f.downloadUrl) : f.downloadUrl;
                    dl.target = '_blank';
                    dl.rel = 'noopener';
                    row.appendChild(dl);
                }
                grp.appendChild(row);
            });
            return grp;
        }

        async function loadFiles() {
            filesContent.innerHTML = '';
            filesContent.appendChild(el('p', 'order-chat-empty', 'Đang tải danh sách tệp…'));
            try {
                var data = await apiRequest('/api/orders/' + encodeURIComponent(o.id) + '/files');
                var list = data.files || [];
                filesContent.innerHTML = '';
                var inputs = list.filter(function (f) { return f.kind === 'input'; });
                var outputs = list.filter(function (f) { return f.kind === 'draft' || f.kind === 'final'; });
                filesContent.appendChild(renderFileGroup('Tài liệu khách gửi', inputs));
                filesContent.appendChild(renderFileGroup('Bản nháp & Thành phẩm từ Studio', outputs));
            } catch (error) {
                filesContent.innerHTML = '';
                filesContent.appendChild(el('p', 'order-chat-empty', error.message || 'Không tải được danh sách tệp.'));
            }
        }

        var lastRenderedMsgCount = -1;
        async function loadMessages(forceScroll) {
            try {
                var data = await apiRequest('/api/orders/' + encodeURIComponent(o.id) + '/messages');
                var msgs = data.messages || [];
                if (!forceScroll && msgs.length === lastRenderedMsgCount) return;
                lastRenderedMsgCount = msgs.length;
                chatList.innerHTML = '';
                if (!msgs.length) {
                    chatList.appendChild(el('p', 'order-chat-empty', 'Chưa có tin nhắn nào. Hãy nhắn để trao đổi chi tiết trực tiếp tại đây.'));
                    return;
                }
                msgs.forEach(function (m) {
                    var isMine = isAdminView ? m.sender_role === 'admin' : m.sender_role === 'customer';
                    var item = el('div', 'order-chat-msg' + (isMine ? ' is-mine' : ''));
                    var hd = el('div', 'order-chat-msg-head');
                    hd.appendChild(el('b', null, (m.sender_role === 'admin' ? 'F4T Studio · ' : '') + (m.sender_name || (m.sender_role === 'admin' ? 'Admin' : 'Khách'))));
                    hd.appendChild(el('span', null, new Date(m.created_at).toLocaleString('vi-VN')));
                    item.appendChild(hd);
                    item.appendChild(el('div', 'order-chat-msg-body', m.body));
                    chatList.appendChild(item);
                });
                chatList.scrollTop = chatList.scrollHeight;
            } catch (error) {
                if (lastRenderedMsgCount === -1) {
                    chatList.innerHTML = '';
                    chatList.appendChild(el('p', 'order-chat-empty', error.message || 'Không tải được hội thoại.'));
                }
            }
        }

        var chatPoll = null;
        function startChatPoll() {
            stopChatPoll();
            chatPoll = setInterval(function () {
                if (!document.body.contains(panel) || panel.hidden) { stopChatPoll(); return; }
                if (!document.hidden) loadMessages(false);
            }, 6000);
        }
        function stopChatPoll() {
            if (chatPoll) { clearInterval(chatPoll); chatPoll = null; }
        }

        chatForm.addEventListener('submit', async function (ev) {
            ev.preventDefault();
            var body = chatInput.value.trim();
            if (!body) return;
            chatSend.disabled = true;
            try {
                await apiRequest('/api/orders/' + encodeURIComponent(o.id) + '/messages', { method: 'POST', body: { body: body } });
                chatInput.value = '';
                delete draftChatByOrder[o.id];
                await loadMessages(true);
            } catch (error) {
                showNotice(error.message || 'Chưa gửi được tin nhắn.', false);
            } finally {
                chatSend.disabled = false;
            }
        });

        toggleBtn.addEventListener('click', function () {
            var nextOpen = panel.hidden;
            panel.hidden = !nextOpen;
            toggleBtn.setAttribute('aria-expanded', String(nextOpen));
            toggleBtn.textContent = nextOpen ? 'Thu gọn file & trao đổi' : 'File & Trao đổi';
            if (nextOpen) {
                openOrderWorkspaces.add(o.id);
                loadFiles();
                loadMessages(true);
                startChatPoll();
            } else {
                openOrderWorkspaces.delete(o.id);
                stopChatPoll();
            }
        });

        if (isOpen) {
            loadFiles();
            loadMessages(true);
            startChatPoll();
        }
        return { wrap: wrap, toggleBtn: toggleBtn };
    }

    async function renderHistory() {
        var box = document.getElementById('historyList'), empty = document.getElementById('historyEmpty'), list = [];
        box.innerHTML = '';
        try { list = (await apiRequest('/api/orders')).orders || [] }
        catch (error) { empty.hidden = false; empty.querySelector('p').textContent = 'Không tải được lịch sử đơn.'; empty.querySelector('span').textContent = error.message; return }
        empty.hidden = list.length > 0;
        list.forEach(function (o) {
            var c = el('div', 'history-card'), hd = el('div', 'history-card-head');
            hd.appendChild(el('b', null, o.title));
            var status = statusInfo(o); hd.appendChild(el('span', 'history-badge ' + status[0], status[1]));
            c.appendChild(hd);
            c.appendChild(orderTimeline(o));
            var rows = [['Mã đơn', o.id], ['Dịch vụ', o.job], ['Gói', o.pkg], ['Giá', o.price != null ? money(o.price) : 'Báo giá riêng'],
            ['Bắt đầu', vd(o.d1, o.h1)], ['Hạn giao', vd(o.d2, o.h2)], ['Thanh toán', o.paid ? 'Đã thanh toán' : 'Chưa thanh toán'],
            ['Đặt lúc', new Date(o.created).toLocaleString('vi-VN')]];
            if (o.opts && o.opts.length) rows.push(['Tuỳ chọn', o.opts.join(', ')]);
            if (o.quoteNote) rows.push(['Ghi chú báo giá', o.quoteNote]);
            if (o.cancelReason) rows.push(['Lý do hủy', o.cancelReason]);
            if (o.cancelledAt) rows.push(['Đã hủy lúc', new Date(o.cancelledAt).toLocaleString('vi-VN')]);
            c.appendChild(infoRows(rows));
            var actions = el('div', 'order-card-actions');
            var ws = createOrderWorkspace(o, false);
            actions.appendChild(ws.toggleBtn);
            if (o.status === 'quote' || o.status === 'awaiting_payment') {
                var cancelButton = el('button', 'cancel-order-btn', 'Hủy đơn'); cancelButton.type = 'button';
                cancelButton.style.marginTop = '0';
                cancelButton.addEventListener('click', async function () {
                    if (!window.confirm('Chỉ hủy nếu bạn chưa chuyển khoản. Nếu đã chuyển tiền, hãy liên hệ studio để được hỗ trợ. Bạn muốn hủy đơn này?')) return;
                    cancelButton.disabled = true;
                    try {
                        await cancelCustomerOrder(o.id);
                        if (window.F4TRefreshAvailability) window.F4TRefreshAvailability();
                        await renderHistory(); await renderPay();
                        showNotice('Đơn đã được hủy.', false);
                    } catch (error) {
                        cancelButton.disabled = false;
                        showNotice(error.message || 'Không hủy được đơn.', false);
                    }
                });
                actions.appendChild(cancelButton);
            }
            c.appendChild(actions);
            c.appendChild(ws.wrap);
            box.appendChild(c)
        })
    }
    async function renderPay() {
        var box = document.getElementById('payList'), list = [];
        var paid = 0, due = 0; box.innerHTML = '';
        try { list = (await apiRequest('/api/orders')).orders || [] }
        catch (error) { document.getElementById('payEmpty').hidden = false; document.getElementById('payEmpty').querySelector('p').textContent = 'Không tải được thanh toán.'; document.getElementById('payEmpty').querySelector('span').textContent = error.message; return }
        list = list.filter(function (o) { return o.status !== 'cancelled' });
        list.forEach(function (o) {
            if (o.paid) paid += Number(o.paid.amount) || 0;
            else if (o.price != null) due += Number(o.price) || 0;
        });
        document.getElementById('paySumPaid').textContent = money(paid);
        document.getElementById('paySumDue').textContent = money(due);
        document.getElementById('payEmpty').hidden = list.length > 0;
        list.forEach(function (o) {
            var c = el('div', 'history-card'), hd = el('div', 'history-card-head');
            hd.appendChild(el('b', null, o.title));
            var st = o.paid ? ['done', 'Đã xác nhận thanh toán'] : statusInfo(o);
            hd.appendChild(el('span', 'history-badge ' + st[0], st[1])); c.appendChild(hd);
            var rows = [['Mã đơn', o.id], ['Số tiền', o.price != null ? money(o.price) : 'Báo giá riêng']];
            if (o.quoteNote) rows.push(['Ghi chú báo giá', o.quoteNote]);
            if (o.paid) rows.push(['Phương thức', o.paid.method], ['Thời gian', new Date(o.paid.at).toLocaleString('vi-VN')]);
            c.appendChild(infoRows(rows));
            if (o.status === 'awaiting_payment' && o.price != null) {
                var bank = window.F4T_PAYMENT || {};
                var row = el('div', 'pay-row'), details = el('div', 'qr-payment');
                details.appendChild(el('b', null, 'Quét mã VietQR chuyển khoản'));
                details.appendChild(el('p', null, 'Mã QR đã điền sẵn số tiền và nội dung chuyển khoản. Bạn chỉ cần mở app ngân hàng và quét.'));
                var qr = document.createElement('img'); qr.className = 'payment-qr'; qr.alt = 'Mã QR VietQR chuyển khoản';
                qr.src = buildVietQrUrl(o);
                qr.onerror = function () { if (qr.src.indexOf('/assets/bank-qr.png') < 0) qr.src = '/assets/bank-qr.png'; };
                details.appendChild(qr);
                if (bank.bankId && bank.accountNo) {
                    details.appendChild(el('p', 'payment-bank-meta', 'Ngân hàng: ' + bank.bankId + ' · STK: ' + bank.accountNo + (bank.accountName ? ' (' + bank.accountName + ')' : '')));
                }
                details.appendChild(el('p', 'payment-amount', 'Số tiền cần chuyển: ' + money(o.price)));
                var refRow = el('div', 'payment-copy-row');
                refRow.appendChild(el('p', 'payment-reference', 'Nội dung chuyển khoản: ' + o.id));
                var copyBtn = el('button', 'payment-copy-btn', 'Sao chép mã'); copyBtn.type = 'button';
                copyBtn.addEventListener('click', function () {
                    if (navigator.clipboard && navigator.clipboard.writeText) {
                        navigator.clipboard.writeText(o.id).then(function () { showNotice('Đã sao chép nội dung: ' + o.id, false); }).catch(function () { });
                    }
                });
                refRow.appendChild(copyBtn);
                details.appendChild(refRow);
                details.appendChild(el('p', 'payment-auto-hint', 'Hệ thống tự động xác nhận sau vài giây khi bạn chuyển đúng số tiền và nội dung ' + o.id + '.'));
                details.appendChild(el('p', null, 'Nếu sau 1–2 phút chưa thấy tự duyệt hoặc chuyển nhầm nội dung, bấm nút bên dưới để admin kiểm tra thủ công.'));
                var bt = el('button', 'pay-btn', 'Tôi đã chuyển khoản'); bt.type = 'button';
                bt.addEventListener('click', async function () {
                    bt.disabled = true;
                    try { await requestPaymentReview(o.id); await renderPay(); showNotice('Đã gửi yêu cầu xác nhận. Đơn đang chờ admin kiểm tra.', false) }
                    catch (error) { bt.disabled = false; showNotice(error.message || 'Chưa gửi được yêu cầu xác nhận.', false) }
                });
                details.appendChild(bt); row.appendChild(details); c.appendChild(row)
            }
            box.appendChild(c)
        })
    }
    function trackAdminOrders(orders) {
        var latestIds = new Set(orders.map(function (order) { return order.id }));
        if (knownAdminOrderIds) {
            var added = orders.filter(function (order) { return !knownAdminOrderIds.has(order.id) });
            if (added.length) showNotice(added.length === 1 ? 'Có đơn đặt lịch mới từ khách hàng.' : 'Có ' + added.length + ' đơn đặt lịch mới từ khách hàng.', false);
        }
        knownAdminOrderIds = latestIds;
    }
    async function pollAdminOrders() {
        try { trackAdminOrders((await apiRequest('/api/admin/orders?page=1&pageSize=20')).orders || []); } catch (error) { }
    }
    async function renderAdmin() {
        var box = document.getElementById('adminList'), empty = document.getElementById('adminEmpty'), orders = [], result = {};
        var requestSequence = ++adminRequestSequence;
        box.innerHTML = '';
        empty.hidden = false; empty.querySelector('p').textContent = 'Đang tải đơn hàng…'; empty.querySelector('span').textContent = '';
        var query = (document.getElementById('adminSearch').value || '').trim();
        var due = document.getElementById('adminDueDate').value || '';
        try {
            result = await apiRequest('/api/admin/orders?status=' + encodeURIComponent(adminFilter === 'all' ? '' : adminFilter) + '&q=' + encodeURIComponent(query) + '&due=' + encodeURIComponent(due) + '&page=' + adminPage + '&pageSize=20');
            if (requestSequence !== adminRequestSequence) return;
            orders = result.orders || [];
        }
        catch (error) { if (requestSequence !== adminRequestSequence) return; empty.hidden = false; empty.querySelector('p').textContent = 'Không tải được đơn quản trị.'; empty.querySelector('span').textContent = error.message; return }
        var counts = result.statusCounts || {};
        document.getElementById('adminCountPayment').textContent = counts.awaiting_payment;
        document.getElementById('adminCountReview').textContent = counts.awaiting_review;
        document.getElementById('adminCountReady').textContent = counts.ready;
        document.getElementById('adminCountWorking').textContent = counts.in_progress;
        var shown = orders;
        box.innerHTML = ''; empty.hidden = shown.length > 0;
        empty.querySelector('p').textContent = orders.length ? 'Không tìm thấy đơn phù hợp.' : 'Chưa có đơn hàng.';
        empty.querySelector('span').textContent = orders.length ? 'Thử đổi bộ lọc hoặc từ khoá tìm kiếm.' : 'Đơn đặt mới sẽ hiện tại đây.';
        shown.forEach(function (o) {
            var c = el('article', 'history-card admin-order-card'), hd = el('div', 'history-card-head');
            var title = el('div', 'admin-order-title'); title.appendChild(el('b', null, o.title || 'Yêu cầu dịch vụ')); title.appendChild(el('small', null, o.id + ' · ' + new Date(o.created).toLocaleString('vi-VN')));
            var status = statusInfo(o); hd.appendChild(title); hd.appendChild(el('span', 'history-badge ' + status[0], status[1])); c.appendChild(hd);
            var rows = [['Khách hàng', o.customerName || 'Khách'], ['Email tài khoản', o.customerEmail], ['Dịch vụ / gói', o.job + ' · ' + o.pkg], ['Giá trị đơn', o.price != null ? money(o.price) : 'Chờ báo giá'], ['Thời gian làm', vd(o.d1, o.h1) + ' → ' + vd(o.d2, o.h2)], ['Kênh liên hệ', o.contactChannel === 'email' ? 'Email' : o.contactChannel === 'zalo' ? 'Zalo / điện thoại' : 'Email hoặc Zalo'], ['Thông tin liên hệ', o.contact || '—']];
            if (o.opts && o.opts.length) rows.push(['Tuỳ chọn thêm', o.opts.join(', ')]);
            if (o.desc) rows.push(['Mô tả', o.desc]);
            if (o.quoteNote) rows.push(['Ghi chú báo giá', o.quoteNote]);
            if (o.cancelReason) rows.push(['Lý do hủy', o.cancelReason]);
            if (o.paymentSubmittedAt) rows.push(['Khách báo đã chuyển', new Date(o.paymentSubmittedAt).toLocaleString('vi-VN')]);
            if (o.acceptedAt) rows.push(['Admin nhận đơn', new Date(o.acceptedAt).toLocaleString('vi-VN')]);
            if (o.startedAt) rows.push(['Bắt đầu làm', new Date(o.startedAt).toLocaleString('vi-VN')]);
            if (o.completedAt) rows.push(['Hoàn thành', new Date(o.completedAt).toLocaleString('vi-VN')]);
            c.appendChild(infoRows(rows));
            if (o.status === 'quote') {
                var quoteBox = el('div', 'admin-quote-box');
                quoteBox.appendChild(el('b', null, 'Gửi báo giá cho đơn “Việc khác”'));
                var qFields = el('div', 'admin-quote-fields');
                var priceInp = document.createElement('input'); priceInp.type = 'number'; priceInp.min = '1000'; priceInp.step = '1000'; priceInp.placeholder = 'Giá (VNĐ), vd: 150000';
                var noteInp = document.createElement('input'); noteInp.type = 'text'; noteInp.maxLength = 500; noteInp.placeholder = 'Ghi chú báo giá cho khách (tùy chọn)';
                var template = document.createElement('select'); template.setAttribute('aria-label', 'Mẫu ghi chú báo giá');
                ['', 'Giá bao gồm 2 lần chỉnh sửa.', 'Giá bao gồm file nguồn và 2 lần chỉnh sửa.', 'Vui lòng trao đổi thêm về phạm vi công việc.'].forEach(function (value) {
                    var option = document.createElement('option'); option.value = value; option.textContent = value || 'Chọn mẫu ghi chú'; template.appendChild(option);
                });
                template.addEventListener('change', function () { if (template.value) noteInp.value = template.value; });
                var quoteBtn = el('button', 'pay-btn', 'Gửi báo giá'); quoteBtn.type = 'button';
                quoteBtn.addEventListener('click', async function () {
                    var priceVal = Number(priceInp.value);
                    if (!Number.isSafeInteger(priceVal) || priceVal <= 0) { showNotice('Vui lòng nhập số tiền hợp lệ (số nguyên dương VNĐ).', false); priceInp.focus(); return; }
                    quoteBtn.disabled = true;
                    try {
                        await adminQuoteOrder(o.id, priceVal, noteInp.value.trim());
                        await renderAdmin();
                        showNotice('Đã gửi báo giá ' + money(priceVal) + ' cho đơn ' + o.id + '.', false);
                    } catch (error) {
                        quoteBtn.disabled = false;
                        showNotice(error.message || 'Không gửi được báo giá.', false);
                    }
                });
                qFields.appendChild(priceInp); qFields.appendChild(template); qFields.appendChild(noteInp); qFields.appendChild(quoteBtn);
                quoteBox.appendChild(qFields);
                c.appendChild(quoteBox);
            }
            var actions = el('div', 'admin-order-actions');
            var ws = createOrderWorkspace(o, true);
            var next = { awaiting_review: ['ready', 'Duyệt thanh toán'], ready: ['accepted', 'Nhận đơn'], accepted: ['in_progress', 'Bắt đầu làm'], in_progress: ['done', 'Đánh dấu hoàn thành'] }[o.status];
            if (next) {
                var bt = el('button', 'pay-btn admin-action-primary', next[1]); bt.type = 'button';
                bt.addEventListener('click', async function () {
                    bt.disabled = true;
                    try {
                        await adminTransition(o.id, next[0]);
                        if (next[0] === 'done' && window.F4TRefreshAvailability) window.F4TRefreshAvailability();
                        await renderAdmin();
                        showNotice('Đã cập nhật đơn ' + o.id + ': ' + next[1] + '.', false);
                    }
                    catch (error) { bt.disabled = false; showNotice(error.message || 'Không cập nhật được đơn.', false) }
                });
                actions.appendChild(bt);
                if (o.status === 'awaiting_review') actions.appendChild(el('small', 'admin-check-hint', 'Chỉ duyệt sau khi đã kiểm tra tiền vào tài khoản.'));
            }
            actions.appendChild(ws.toggleBtn);
            var auditButton = el('button', 'pay-btn', 'Lịch sử thao tác'); auditButton.type = 'button';
            var auditPanel = el('div', 'order-audit'); auditPanel.hidden = true;
            auditButton.addEventListener('click', async function () {
                if (!auditPanel.hidden) { auditPanel.hidden = true; return; }
                auditPanel.hidden = false; auditPanel.textContent = 'Đang tải lịch sử…';
                try {
                    var data = await apiRequest('/api/admin/orders/' + encodeURIComponent(o.id) + '/history');
                    auditPanel.replaceChildren();
                    if (!data.history.length) auditPanel.textContent = 'Chưa có lịch sử thao tác.';
                    data.history.forEach(function (event) {
                        auditPanel.appendChild(el('p', null, new Date(event.created_at).toLocaleString('vi-VN') + ' · ' + (event.actor_role === 'admin' ? 'Studio' : event.actor_role === 'customer' ? 'Khách' : 'Hệ thống') + ' · ' + statusInfo({ status: event.to_status })[1] + (event.note ? ' · ' + event.note : '')));
                    });
                } catch (error) { auditPanel.textContent = error.message || 'Không tải được lịch sử.'; }
            });
            actions.appendChild(auditButton);
            if (o.status !== 'done' && o.status !== 'cancelled') {
                var cancelAdminBtn = el('button', 'cancel-order-btn', 'Hủy đơn'); cancelAdminBtn.type = 'button';
                cancelAdminBtn.style.marginTop = '0';
                cancelAdminBtn.addEventListener('click', async function () {
                    var reason = window.prompt('Nhập lý do hủy đơn ' + o.id + ' (khách sẽ nhìn thấy lý do này):', '');
                    if (reason === null) return;
                    cancelAdminBtn.disabled = true;
                    try {
                        await adminCancelOrder(o.id, reason.trim());
                        if (window.F4TRefreshAvailability) window.F4TRefreshAvailability();
                        await renderAdmin();
                        showNotice('Đã hủy đơn ' + o.id + '.', false);
                    } catch (error) {
                        cancelAdminBtn.disabled = false;
                        showNotice(error.message || 'Không hủy được đơn.', false);
                    }
                });
                actions.appendChild(cancelAdminBtn);
            }
            c.appendChild(actions);
            c.appendChild(auditPanel);
            c.appendChild(ws.wrap);
            box.appendChild(c)
        });
        document.getElementById('adminPageLabel').textContent = 'Trang ' + (result.page || 1) + ' / ' + Math.max(1, result.pageCount || 0) + ' · ' + (result.total || 0) + ' đơn';
        document.getElementById('adminPrevPage').disabled = adminPage <= 1;
        document.getElementById('adminNextPage').disabled = adminPage >= (result.pageCount || 1);
    }
    var adminPushToggle = document.getElementById('adminPushToggle');
    var adminPushStatus = document.getElementById('adminPushStatus');
    var adminDeliveryStatus = document.getElementById('adminDeliveryStatus');
    function pushKeyBytes(value) {
        var padded = value + '='.repeat((4 - value.length % 4) % 4);
        var raw = atob(padded.replace(/-/g, '+').replace(/_/g, '/'));
        var bytes = new Uint8Array(raw.length);
        for (var i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
        return bytes;
    }
    async function refreshAdminPushStatus() {
        if (!adminPushToggle || !adminPushStatus) return;
        if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
            adminPushToggle.disabled = true; adminPushToggle.textContent = 'Trình duyệt không hỗ trợ';
            adminPushStatus.textContent = 'Hãy mở trang bằng Chrome hoặc Edge trên localhost/HTTPS.'; return;
        }
        try {
            var config = await apiRequest('/api/push/config');
            if (!config.enabled || !config.publicKey) {
                adminPushToggle.disabled = true; adminPushToggle.textContent = 'Chưa cấu hình';
                adminPushStatus.textContent = 'Máy chủ chưa cấu hình khóa VAPID.'; return;
            }
            adminPushToggle.disabled = false;
            if (Notification.permission === 'denied') {
                adminPushToggle.textContent = 'Quyền thông báo đang bị chặn'; adminPushToggle.disabled = true;
                adminPushStatus.textContent = 'Cho phép thông báo cho website trong cài đặt trình duyệt để bật lại.'; return;
            }
            var registration = await navigator.serviceWorker.getRegistration(location.origin + '/');
            var subscription = registration && registration.pushManager ? await registration.pushManager.getSubscription() : null;
            adminPushToggle.dataset.subscribed = subscription ? 'true' : 'false';
            adminPushToggle.textContent = subscription ? 'Tắt thông báo đẩy' : 'Bật thông báo đẩy';
            adminPushStatus.textContent = subscription ? 'Thiết bị này đã đăng ký nhận báo đơn mới.' : 'Bật để nhận thông báo đơn mới trên thiết bị/trình duyệt này.';
        } catch (error) {
            adminPushToggle.disabled = false; adminPushStatus.textContent = error.message || 'Chưa kiểm tra được thông báo đẩy.';
        }
    }
    async function refreshAdminDeliveryStatus() {
        if (!adminDeliveryStatus || !adminMode) return;
        try {
            var data = await apiRequest('/api/admin/notifications/status');
            var pending = Number(data.email_pending || 0), retrying = Number(data.email_retrying || 0);
            var parts = [];
            if (!data.emailConfigured) parts.push('SMTP chưa cấu hình; email sẽ được giữ trong hàng đợi.');
            else if (pending) parts.push('Email đang chờ/gửi lại: ' + pending + (retrying ? ' (' + retrying + ' đang chờ lần thử tiếp theo)' : '') + '.');
            else parts.push('Không có email đang chờ gửi.');
            if (data.email_last_failure) parts.push('Lần lỗi gần nhất: ' + new Date(data.email_last_failure).toLocaleString('vi-VN') + '.');
            parts.push('Thiết bị admin nhận push: ' + Number(data.admin_push_subscriptions || 0) + '.');
            if (Number(data.push_pending || 0)) parts.push('Thông báo đẩy đang chờ thử gửi lại: ' + Number(data.push_pending) + '.');
            adminDeliveryStatus.textContent = parts.join(' ');
            adminDeliveryStatus.classList.toggle('is-warning', !data.emailConfigured || pending > 0 || !!data.email_last_failure);
            var diagnostics = await apiRequest('/api/admin/diagnostics');
            document.getElementById('adminDiagnostics').textContent = 'Lưu trữ: ' + diagnostics.storage + ' · Webhook: ' + (diagnostics.webhookConfigured ? 'đã cấu hình' : 'chưa cấu hình') + ' · Giao dịch cần kiểm tra trong 24 giờ: ' + diagnostics.unmatched_payments_24h;
        } catch (error) {
            adminDeliveryStatus.textContent = 'Không tải được trạng thái gửi thông báo: ' + (error.message || 'lỗi máy chủ.');
            adminDeliveryStatus.classList.add('is-warning');
        }
    }
    document.getElementById('adminRetryDelivery').addEventListener('click', async function () {
        var button = this; button.disabled = true;
        try {
            var result = await apiRequest('/api/admin/notifications/retry', { method: 'POST' });
            showNotice('Đã đưa ' + result.email + ' email và ' + result.push + ' thông báo vào lượt thử lại.', false);
            await refreshAdminDeliveryStatus();
        } catch (error) { showNotice(error.message || 'Không thể thử lại thông báo.', false); }
        finally { button.disabled = false; }
    });
    adminPushToggle.addEventListener('click', async function () {
        adminPushToggle.disabled = true;
        try {
            if (adminPushToggle.dataset.subscribed !== 'true' && Notification.permission !== 'granted') {
                var allowed = await Notification.requestPermission();
                if (allowed !== 'granted') throw new Error('Bạn chưa cho phép trình duyệt gửi thông báo.');
            }
            var config = await apiRequest('/api/push/config');
            if (!config.enabled || !config.publicKey) throw new Error('Máy chủ chưa cấu hình khóa VAPID.');
            var registration = await navigator.serviceWorker.register('/service-worker.js', { updateViaCache: 'none' });
            var subscription = await registration.pushManager.getSubscription();
            if (subscription) {
                await apiRequest('/api/admin/push-subscriptions/remove', { method: 'POST', body: { endpoint: subscription.endpoint } });
                await subscription.unsubscribe();
                adminPushStatus.textContent = 'Đã tắt thông báo đẩy trên thiết bị này.';
            } else {
                subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: pushKeyBytes(config.publicKey) });
                try { await apiRequest('/api/admin/push-subscriptions', { method: 'POST', body: { subscription: subscription.toJSON() } }); }
                catch (error) { await subscription.unsubscribe(); throw error; }
                adminPushStatus.textContent = 'Đã bật thông báo. Đơn mới sẽ được gửi đến thiết bị này.';
            }
        } catch (error) { adminPushStatus.textContent = error.message || 'Không thiết lập được thông báo đẩy.'; }
        await refreshAdminPushStatus(); await refreshAdminDeliveryStatus();
    });
    document.querySelectorAll('#adminFilters [data-admin-filter]').forEach(function (button) {
        button.addEventListener('click', function () {
            adminFilter = button.dataset.adminFilter; adminPage = 1;
            document.querySelectorAll('#adminFilters [data-admin-filter]').forEach(function (item) {
                var active = item === button; item.classList.toggle('active', active); item.setAttribute('aria-pressed', String(active));
            });
            renderAdmin()
        })
    });
    document.getElementById('adminSearch').addEventListener('input', function () { adminPage = 1; clearTimeout(adminSearchTimer); adminSearchTimer = setTimeout(renderAdmin, 250); });
    document.getElementById('adminDueDate').addEventListener('change', function () { adminPage = 1; renderAdmin(); });
    document.getElementById('adminClearDue').addEventListener('click', function () { document.getElementById('adminDueDate').value = ''; adminPage = 1; renderAdmin(); });
    document.getElementById('adminPrevPage').addEventListener('click', function () { if (adminPage > 1) { adminPage--; renderAdmin(); } });
    document.getElementById('adminNextPage').addEventListener('click', function () { adminPage++; renderAdmin(); });
    document.getElementById('adminRefresh').addEventListener('click', async function () {
        var button = this; button.disabled = true; button.textContent = 'Đang tải…';
        await renderAdmin(); button.disabled = false; button.textContent = 'Làm mới đơn';
    });
    setInterval(async function () {
        if (document.hidden) return;
        if (curUser() && window.F4TRefreshNotifications) window.F4TRefreshNotifications();
        var activeTab = !pOv.hidden ? (new URLSearchParams(location.hash.split('?')[1] || '').get('tab') || 'info') : '';
        if (adminMode) {
            pollAdminOrders();
            if (activeTab === 'admin') {
                if (!isInteractingInsideList('adminList')) { renderAdmin(); refreshAdminDeliveryStatus(); }
            }
        }
        if (activeTab === 'history' && !isInteractingInsideList('historyList')) renderHistory();
        else if (activeTab === 'pay') renderPay();
    }, 15000);
    function showTab(t) {
        if (t === 'admin' && !adminMode) {
            t = 'info';
            showNotice('Chỉ thành viên studio đã được cấp quyền mới xem được bảng quản trị.', true);
        }
        Object.keys(pTabs).forEach(function (k) {
            var on = k === t, tb = document.getElementById(pTabs[k][0]);
            tb.classList.toggle('active', on); tb.setAttribute('aria-selected', on);
            document.getElementById(pTabs[k][1]).hidden = !on
        });
        var headings = { info: 'Hồ sơ khách hàng', history: 'Lịch sử giao dịch', pay: 'Thanh toán', admin: 'Quản trị đơn hàng' };
        document.getElementById('profileHeading').textContent = headings[t] || headings.info;
        if (t === 'info') fillInfo(); else setEdit(false);
        if (t === 'history') renderHistory();
        if (t === 'pay') renderPay();
        if (t === 'admin' && adminMode) { renderAdmin(); refreshAdminPushStatus(); refreshAdminDeliveryStatus() }
    }
    function syncProfilePage() {
        var on = location.hash.indexOf('#profile') === 0;
        document.body.classList.toggle('profile-page', on);
        pOv.hidden = !on;
        if (on) {
            var tab = new URLSearchParams(location.hash.split('?')[1] || '').get('tab') || 'info';
            if (tab === 'admin' && !adminMode) { showTab('info'); showNotice('Đăng nhập tài khoản quản trị để xem bảng đơn.', true); return }
            showTab(pTabs[tab] ? tab : 'info');
            document.body.style.overflow = '';
        } else document.body.style.overflow = ''
    }
    function openProfile(t) {
        if (!curUser()) { showNotice(NEED, true); return }
        if (t === 'admin' && !adminMode) { showNotice('Tài khoản này không có quyền quản trị.', false); return }
        hideNotice();
        var hash = '#profile' + (t && t !== 'info' ? '?tab=' + encodeURIComponent(t) : '');
        if (location.hash === hash) syncProfilePage(); else location.hash = hash
    }
    function closeProfile() { setEdit(false); if (location.hash.indexOf('#profile') === 0) history.back(); else syncProfilePage() }
    window.addEventListener('hashchange', syncProfilePage);
    window.addEventListener('popstate', syncProfilePage);
    Object.keys(pTabs).forEach(function (k) {
        document.getElementById(pTabs[k][0]).addEventListener('click', function () {
            showTab(k);
            var nextHash = '#profile' + (k === 'info' ? '' : '?tab=' + encodeURIComponent(k));
            if (location.hash !== nextHash) history.replaceState(null, '', nextHash);
        });
    });
    document.getElementById('profileClose').addEventListener('click', closeProfile);
    pOv.addEventListener('click', function (e) { if (e.target === pOv) closeProfile() });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !pOv.hidden) closeProfile() });

    document.getElementById('menuProfile').addEventListener('click', function () { openProfile('info') });
    document.getElementById('menuHistory').addEventListener('click', function () { openProfile('history') });
    document.getElementById('menuPay').addEventListener('click', function () { openProfile('pay') });
    document.getElementById('menuAdmin').addEventListener('click', function () { openProfile('admin') });
    document.getElementById('menuSupport').addEventListener('click', function () { document.getElementById('lh').scrollIntoView({ behavior: 'smooth' }) });
    document.getElementById('menuLogout').addEventListener('click', function () { closeProfile(); logout(); showNotice('Bạn đã đăng xuất.', false) });
    if (location.hash.indexOf('#profile') === 0 && location.hash.indexOf('tab=admin') < 0) syncProfilePage();

    /* API cho phần còn lại của trang / backend */
    window.F4TAuth = {
        finishOrderRequest: function () { pendingOrderIdempotencyKey = ''; },
        user: curUser, open: openModal, need: function (m) { showNotice(m || NEED, true) }, addOrder: addOrder,
        profile: openProfile, ready: null,
        loginWith: async function (p) {
            var result = await apiRequest('/api/auth/google', { method: 'POST', body: { credential: p && p.credential } });
            setCurrentUser(result.user); return result.user
        }
    };
    refreshUI();
    var footerYear = document.getElementById('footerYear');
    if (footerYear) footerYear.textContent = new Date().getFullYear();
    window.F4TAuth.ready = apiRequest('/api/auth/me').then(function (result) {
        setCurrentUser(result.user);
        if (location.hash.indexOf('#profile') === 0) syncProfilePage();
    }).catch(function () { setCurrentUser(null); });

    /* Kick off strength sync on page load */
    sSync();
})();
