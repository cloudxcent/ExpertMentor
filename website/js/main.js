/* askXpert website interactions. No libraries needed. */
(function () {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Footer year
  const year = document.getElementById('year');
  if (year) year.textContent = new Date().getFullYear();

  // Sticky nav shadow
  const nav = document.querySelector('.nav');
  const onScroll = () => nav && nav.classList.toggle('scrolled', window.scrollY > 20);
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  // Mobile menu
  const toggle = document.getElementById('navToggle');
  const links = document.getElementById('navLinks');
  if (toggle && links) {
    toggle.addEventListener('click', () => {
      const open = links.classList.toggle('open');
      toggle.setAttribute('aria-expanded', String(open));
    });
    links.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => {
      links.classList.remove('open');
      toggle.setAttribute('aria-expanded', 'false');
    }));
  }

  // Reveal on scroll (staggered within a group)
  const revealEls = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && !reduceMotion) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        const siblings = Array.from(e.target.parentElement.children).filter((c) => c.classList.contains('reveal'));
        e.target.style.transitionDelay = Math.min(siblings.indexOf(e.target), 6) * 80 + 'ms';
        e.target.classList.add('in');
        io.unobserve(e.target);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    revealEls.forEach((el) => io.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add('in'));
  }

  // Count-up numbers
  const counters = document.querySelectorAll('[data-count]');
  const runCount = (el) => {
    const target = Number(el.dataset.count);
    if (reduceMotion) { el.textContent = target; return; }
    const start = performance.now();
    const dur = 1400;
    const tick = (now) => {
      const p = Math.min(1, (now - start) / dur);
      el.textContent = Math.round(target * (1 - Math.pow(1 - p, 3)));
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  if ('IntersectionObserver' in window) {
    const co = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (e.isIntersecting) { runCount(e.target); co.unobserve(e.target); }
    }), { threshold: 0.6 });
    counters.forEach((c) => co.observe(c));
  } else counters.forEach(runCount);

  // Rotating category word in the hero
  const rotator = document.getElementById('rotator');
  const words = ['Astrology', 'Career', 'Legal', 'Health', 'Technology', 'Finance', 'Relationships'];
  if (rotator && !reduceMotion) {
    let i = 0;
    setInterval(() => {
      rotator.classList.add('out');
      setTimeout(() => {
        i = (i + 1) % words.length;
        rotator.textContent = words[i];
        rotator.classList.remove('out');
      }, 300);
    }, 2200);
  }

  // Hero chat demo: messages appear one by one, then loop
  const chat = document.getElementById('chatDemo');
  const timer = document.getElementById('cdTimer');
  const script = [
    ['in', 'Hi! I\'m Ravi. How can I help with your career today?'],
    ['out', 'I have two job offers and can\'t decide 😅'],
    ['in', 'Happy to help. What matters most to you: salary, growth or work-life balance?'],
    ['out', 'Growth, definitely.'],
    ['in', 'Then let\'s compare the learning paths at both companies…'],
  ];
  if (chat) {
    let step = 0;
    let seconds = 42;
    const day = chat.querySelector('.cd-day');
    const addMsg = () => {
      if (step === script.length) {
        // reset the conversation
        chat.querySelectorAll('.m').forEach((m) => m.remove());
        step = 0;
        seconds = 42;
      }
      const typing = document.createElement('div');
      const [who, text] = script[step];
      typing.className = 'm ' + who + ' typing';
      typing.innerHTML = '<i></i><i></i><i></i>';
      chat.appendChild(typing);
      setTimeout(() => {
        typing.className = 'm ' + who;
        typing.textContent = text;
        step++;
      }, reduceMotion ? 0 : 900);
      // keep only recent messages visible
      const msgs = chat.querySelectorAll('.m');
      if (msgs.length > 5) msgs[0].remove();
    };
    if (day) day.style.marginBottom = 'auto';
    addMsg();
    setInterval(addMsg, 2600);
    if (timer) setInterval(() => {
      seconds++;
      timer.textContent = String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
    }, 1000);
  }

  // App tour: tabs switch phone screens, auto-advance, pause on hover
  const tour = document.querySelector('.tour');
  const tabs = Array.from(document.querySelectorAll('.tour-tab'));
  const screens = Array.from(document.querySelectorAll('.scr'));
  if (tour && tabs.length) {
    let current = 0;
    let auto;
    const show = (idx) => {
      current = idx;
      tabs.forEach((t, i) => {
        t.classList.toggle('active', i === idx);
        t.setAttribute('aria-selected', String(i === idx));
      });
      const name = tabs[idx].dataset.screen;
      screens.forEach((s) => s.classList.toggle('active', s.dataset.scr === name));
    };
    const start = () => {
      if (reduceMotion) return;
      clearInterval(auto);
      auto = setInterval(() => show((current + 1) % tabs.length), 4500);
    };
    tabs.forEach((t, i) => t.addEventListener('click', () => {
      // restart the progress bar animation
      t.classList.remove('active'); void t.offsetWidth;
      show(i); start();
    }));
    tour.addEventListener('mouseenter', () => { tour.classList.add('paused'); clearInterval(auto); });
    tour.addEventListener('mouseleave', () => { tour.classList.remove('paused'); start(); });
    // only auto-play while the tour is on screen
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((entries) => entries.forEach((e) => (e.isIntersecting ? start() : clearInterval(auto))), { threshold: 0.3 }).observe(tour);
    } else start();
  }

  // Earnings calculator (expert keeps 80%)
  const rate = document.getElementById('rate');
  const mins = document.getElementById('mins');
  const fmt = (n) => '₹' + Math.round(n).toLocaleString('en-IN');
  const calc = () => {
    if (!rate || !mins) return;
    document.getElementById('rateOut').textContent = fmt(rate.value);
    document.getElementById('minOut').textContent = mins.value;
    document.getElementById('earnOut').textContent = fmt(rate.value * mins.value * 30 * 0.8);
  };
  [rate, mins].forEach((el) => el && el.addEventListener('input', calc));
  calc();

  // Store buttons: show "coming soon" until real links are added
  const note = document.getElementById('soonNote');
  document.querySelectorAll('[data-soon]').forEach((a) => a.addEventListener('click', (e) => {
    if (a.getAttribute('href') === '#') {
      e.preventDefault();
      if (note) note.hidden = false;
    }
  }));
})();
