/* Shared display and server-side pricing table. Update here to change both. */
(function (root) {
    var pricing = {
        "Thiết kế PowerPoint": [["Cơ bản", 50000, "Đến 10 slide, 1 lần chỉnh sửa, giao trong 3 ngày."], ["Tiêu chuẩn", 100000, "Đến 30 slide, 2 lần chỉnh sửa, theo nhận diện của bạn."], ["Cao cấp", 150000, "Đến 60 slide, 5 lần chỉnh sửa, kèm biểu đồ và hiệu ứng."]],
        "Rush Coursera": [["Cơ bản", 60000, "các môn còn lại."], ["Tiêu chuẩn", 110000, "AID301c, APO201c, BDI302c, ITE302c, ITE303c, MSM201c, NLP301c, WDU203c, WED201c."], ["Cao cấp", 150000, "AIH301m, ASR301c, DMA301m, DPL302m, DSR301m, DWP301c, EAL202c, PRC392c."]],
        "Dịch thuật": [["Cơ bản", 200000, "Đến 1.000 từ, giao trong 1 ngày."], ["Tiêu chuẩn", 500000, "Đến 3.000 từ, có hiệu đính thuật ngữ."], ["Cao cấp", 1200000, "Đến 8.000 từ, hiệu đính hai lượt."]],
        "Viết nội dung": [["Cơ bản", 250000, "1 bài khoảng 800 từ, 1 lần chỉnh sửa."], ["Tiêu chuẩn", 650000, "3 bài khoảng 800 từ, thống nhất giọng văn."], ["Cao cấp", 1500000, "8 bài kèm kế hoạch nội dung theo tuần."]],
        "Dựng video": [["Cơ bản", 400000, "Đến 1 phút, cắt ghép và nhạc nền."], ["Tiêu chuẩn", 1000000, "Đến 3 phút, phụ đề và chỉnh màu."], ["Cao cấp", 2500000, "Đến 8 phút, đồ họa chuyển động và âm thanh."]],
        "Việc khác": null
    };
    if (typeof module !== 'undefined' && module.exports) module.exports = pricing;
    if (root) root.F4T_PRICING = pricing;
})(typeof window !== 'undefined' ? window : null);
