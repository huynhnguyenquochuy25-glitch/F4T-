/* Standalone chat widget so it remains usable even if another page script fails. */
(function () {
    var form = document.getElementById('faqForm');
    var input = document.getElementById('faqInput');
    var messages = document.getElementById('faqMessages');
    var launcher = document.getElementById('faqLauncher');
    var panel = document.getElementById('faqChat');
    var close = document.getElementById('faqClose');
    if (!form || !input || !messages || !launcher || !panel || !close) return;

    function setOpen(open) {
        panel.hidden = !open;
        launcher.setAttribute('aria-expanded', String(open));
        if (open) input.focus();
    }
    launcher.addEventListener('click', function () { setOpen(panel.hidden); });
    close.addEventListener('click', function () { setOpen(false); launcher.focus(); });
    var navLink = document.getElementById('n-hd');
    if (navLink) navLink.addEventListener('click', function (event) { event.preventDefault(); setOpen(panel.hidden); });
    var footerChat = document.getElementById('footerAssistant');
    if (footerChat) footerChat.addEventListener('click', function () { setOpen(true); window.scrollTo({ top: 0, behavior: 'smooth' }); });
    var contactChat = document.getElementById('contactAssistant');
    if (contactChat) contactChat.addEventListener('click', function () { setOpen(true); });
    document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && !panel.hidden) { setOpen(false); launcher.focus(); }
    });

    function plain(value) {
        return value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
    }
    function addMessage(text, who) {
        var row = document.createElement('div');
        var bubble = document.createElement('span');
        row.className = 'faq-message ' + who;
        bubble.textContent = text;
        row.appendChild(bubble);
        messages.appendChild(row);
        messages.scrollTop = messages.scrollHeight;
    }
    function priceLine(service, name) {
        var items = service && service[name];
        if (!items) return '';
        return name + ': ' + items.map(function (item) {
            return item[0] + ' ' + Number(item[1]).toLocaleString('vi-VN') + ' đ';
        }).join(', ');
    }
    function answer(question) {
        var q = plain(question);
        var services = window.S || {};
        var name = Object.keys(services).find(function (label) {
            var key = plain(label);
            if (q.indexOf(key) >= 0) return true;
            var aliases = {
                'Thiết kế PowerPoint': ['powerpoint', 'slide'], 'Dựng video': ['video'],
                'Viết nội dung': ['bai viet', 'seo'], 'Dịch thuật': ['dich tai lieu'],
                'Rush Coursera': ['coursera']
            }[label] || [];
            return aliases.some(function (alias) { return q.indexOf(alias) >= 0; });
        });
        if (/gia|bao nhieu|bang gia|chi phi|gia tien/.test(q)) {
            if (name && services[name]) return 'Các gói hiện có: ' + priceLine(services, name) + '. Làm gấp phụ thu 30% nếu studio còn lịch.';
            if (name) return name + ' cần báo giá riêng. Bạn mô tả yêu cầu trong biểu mẫu đặt lịch để studio liên hệ.';
            return 'Giá tuỳ dịch vụ và gói. PowerPoint từ 50.000 đ, dịch thuật từ 200.000 đ, viết nội dung từ 250.000 đ, dựng video từ 400.000 đ. Bạn muốn xem giá dịch vụ nào?';
        }
        if (/dat lich|dat don|bat dau|quy trinh/.test(q)) return 'Chọn dịch vụ và gói, điền mô tả, thời gian cùng cách liên hệ rồi bấm Đặt lịch. Bạn có thể xem đơn trong Hồ sơ → Lịch sử.';
        if (/thanh toan|chuyen khoan|qr|tra tien/.test(q)) return 'Sau khi tạo đơn, mở Hồ sơ → Thanh toán để xem QR và nội dung chuyển khoản. Sau khi chuyển tiền, bấm “Tôi đã chuyển khoản” để gửi admin xác nhận.';
        if (/xac nhan|bao lau|thoi gian phan hoi/.test(q)) return 'Đơn sẽ hiện trạng thái chờ xác nhận. F4T Studio dự kiến liên hệ theo thông tin bạn để lại trong vòng 2 giờ làm việc.';
        if (/doi han|doi goi|chinh sua|sua them|so lan sua/.test(q)) return 'Số lần chỉnh sửa có ghi trong từng gói. Bạn cũng có thể chọn thêm 2 lần sửa. Hãy liên hệ studio trước khi bắt đầu nếu cần đổi hạn hoặc gói.';
        if (/lam gap|gap|rush|phu thu/.test(q)) return 'Chọn “Làm gấp” khi đặt lịch để được tính phụ thu 30%. Dịch vụ làm gấp còn tuỳ lịch trống của studio.';
        if (/file nguon|dinh dang|nhan san pham|ban giao/.test(q)) return 'Bạn có thể chọn “Giao file nguồn” trong phần tuỳ chọn. Định dạng bàn giao sẽ theo yêu cầu đã trao đổi với studio.';
        if (/lien he|ho tro|zalo|email/.test(q)) return 'Bạn để lại email hoặc Zalo trong mục Hỗ trợ và liên hệ ở biểu mẫu đặt lịch để studio phản hồi.';
        if (/xin chao|chao ban|hello|^hi\b/.test(q)) return 'Chào bạn! Bạn có thể hỏi về giá, đặt lịch, thanh toán QR, thời gian xử lý, làm gấp hoặc chỉnh sửa.';
        return 'Mình chưa tìm được câu trả lời. Bạn thử hỏi về giá, đặt lịch, thanh toán, xác nhận đơn, làm gấp hoặc chỉnh sửa nhé. Câu hỏi riêng có thể gửi qua mục Hỗ trợ và liên hệ.';
    }
    function ask(text) {
        var question = text.trim();
        if (!question) return;
        addMessage(question, 'user');
        input.value = '';
        var send = form.querySelector('button[type="submit"]');
        if (send) send.disabled = true;
        window.setTimeout(function () {
            addMessage(answer(question), 'bot');
            if (send) send.disabled = false;
            input.focus();
        }, 240);
    }
    form.addEventListener('submit', function (event) { event.preventDefault(); ask(input.value); });
    document.querySelectorAll('.faq-suggestions button').forEach(function (button) {
        button.addEventListener('click', function () { ask(button.textContent); });
    });
})();
