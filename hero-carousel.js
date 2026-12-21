(() => {
    const carousel = document.getElementById('heroCarousel');
    if (!carousel) return;

    const slides = Array.from(carousel.querySelectorAll('.hero-banner'));
    const dots = Array.from(carousel.querySelectorAll('.hero-dots button'));
    const previous = carousel.querySelector('.hero-prev');
    const next = carousel.querySelector('.hero-next');
    if (slides.length < 2 || dots.length !== slides.length) return;

    let current = 0;
    let timer;
    let paused = false;

    const show = (index) => {
        current = (index + slides.length) % slides.length;
        slides.forEach((slide, i) => {
            slide.classList.toggle('is-active', i === current);
            slide.setAttribute('aria-hidden', String(i !== current));
        });
        dots.forEach((dot, i) => dot.setAttribute('aria-pressed', String(i === current)));
    };
    const stop = () => { window.clearInterval(timer); };
    const start = () => {
        stop();
        if (!paused && !document.hidden) timer = window.setInterval(() => show(current + 1), 6000);
    };

    previous.addEventListener('click', () => { show(current - 1); start(); });
    next.addEventListener('click', () => { show(current + 1); start(); });
    dots.forEach((dot, index) => dot.addEventListener('click', () => { show(index); start(); }));
    carousel.addEventListener('pointerenter', () => { paused = true; stop(); });
    carousel.addEventListener('pointerleave', () => { paused = false; start(); });
    carousel.addEventListener('focusin', () => { paused = true; stop(); });
    carousel.addEventListener('focusout', (event) => {
        if (!carousel.contains(event.relatedTarget)) { paused = false; start(); }
    });
    document.addEventListener('visibilitychange', start);
    show(0);
    start();
})();
