// Church of Santa Claus: home page
(function () {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // --------------------------------------------------
  // COUNTDOWN
  // --------------------------------------------------
  // Lift-off is 21:00 UTC on December 24th. From then until December 26th
  // He is in the air; after that we count down to next year.
  function liftOff(now) {
    const year = now.getUTCFullYear();
    const thisYear = Date.UTC(year, 11, 24, 21, 0, 0);
    const afterChristmas = Date.UTC(year, 11, 26, 0, 0, 0);
    return now.getTime() >= afterChristmas ? Date.UTC(year + 1, 11, 24, 21, 0, 0) : thisYear;
  }

  // A split-flap digit: the top half shows the new value, the bottom the old,
  // and two folding halves animate between them
  function makeFlap() {
    const flap = document.createElement('div');
    flap.className = 'flap';
    flap.innerHTML = '<div class="half top"><span></span></div><div class="half bottom"><span></span></div>';
    return flap;
  }

  function setDigit(flap, digit, animate) {
    const old = flap.dataset.value;
    if (old === digit) return;
    flap.dataset.value = digit;
    const top = flap.querySelector('.top span');
    const bottom = flap.querySelector('.bottom span');
    top.textContent = digit;
    if (!animate || old === undefined) {
      bottom.textContent = digit;
      return;
    }
    const foldTop = document.createElement('div');
    foldTop.className = 'half top fold-top';
    foldTop.innerHTML = '<span>' + old + '</span>';
    const foldBottom = document.createElement('div');
    foldBottom.className = 'half bottom fold-bottom';
    foldBottom.innerHTML = '<span>' + digit + '</span>';
    flap.append(foldTop, foldBottom);
    setTimeout(function () {
      bottom.textContent = digit;
      foldTop.remove();
      foldBottom.remove();
    }, 520);
  }

  function setUnit(unit, text, animate) {
    const flaps = unit.querySelector('.flaps');
    // Days can run to three digits; rebuild if the width changes
    if (flaps.children.length !== text.length) {
      flaps.innerHTML = '';
      for (let i = 0; i < text.length; i++) flaps.appendChild(makeFlap());
    }
    Array.from(flaps.children).forEach(function (flap, i) {
      setDigit(flap, text.charAt(i), animate);
    });
  }

  const board = document.querySelector('.board');
  const countdownText = document.getElementById('countdown-text');
  if (board) {
    const units = {};
    board.querySelectorAll('.board-unit').forEach(function (unit) {
      units[unit.dataset.unit] = unit;
    });

    // The board is decorative; this is what screen readers hear
    const spoken = document.createElement('p');
    spoken.className = 'visually-hidden';
    board.after(spoken);

    let launched = false;
    let first = true;
    const tick = function () {
      const now = new Date();
      let left = Math.max(0, liftOff(now) - now.getTime());
      const days = Math.floor(left / 86400000);
      const hours = Math.floor(left / 3600000) % 24;
      const minutes = Math.floor(left / 60000) % 60;
      const seconds = Math.floor(left / 1000) % 60;
      const two = function (n) {
        return String(n).padStart(2, '0');
      };
      const animate = !first && !reduceMotion;
      setUnit(units.days, two(days), animate);
      setUnit(units.hours, two(hours), animate);
      setUnit(units.minutes, two(minutes), animate);
      setUnit(units.seconds, two(seconds), animate);
      first = false;

      if (left === 0 && !launched) {
        launched = true;
        const status = document.getElementById('board-status');
        status.textContent = 'Departed';
        status.classList.add('departed');
        countdownText.innerHTML =
          'He has left His home in the far north. <a href="pages/tracker.html">Follow His sleigh on the tracker &rarr;</a>';
        spoken.textContent = 'Santa has taken off.';
      } else if (!launched && (seconds === 0 || spoken.textContent === '')) {
        spoken.textContent = days + ' days, ' + hours + ' hours and ' + minutes + ' minutes until lift-off.';
      }
    };
    // Lift-off and the station clock, in the reader's own time
    const departs = new Date(liftOff(new Date()));
    const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
    const dateFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
    document.querySelectorAll('.local-departure').forEach(function (el) {
      el.textContent = timeFormat.format(departs) + ', ' + dateFormat.format(departs);
    });
    document.querySelectorAll('.local-departure-time').forEach(function (el) {
      el.textContent = timeFormat.format(departs) + ' your time';
    });
    const clock = document.getElementById('board-clock');
    const tickClock = function () {
      if (clock) clock.textContent = timeFormat.format(new Date());
    };
    tickClock();
    setInterval(tickClock, 15000);

    tick();
    // Tick just after each second turns over
    setTimeout(function () {
      tick();
      setInterval(tick, 1000);
    }, 1000 - (Date.now() % 1000) + 20);
  }

  // --------------------------------------------------
  // NEWSLETTER
  // --------------------------------------------------
  const form = document.getElementById('subscribe');
  if (form) {
    const input = document.getElementById('email-input');
    const button = document.getElementById('submit');
    const status = document.getElementById('subscribe-status');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      const email = input.value.trim();
      // Let the browser show its own "please enter an email" bubble
      if (email === '' || !input.checkValidity()) {
        input.reportValidity();
        return;
      }
      button.disabled = true;
      status.textContent = '';
      const controller = new AbortController();
      const timer = setTimeout(function () {
        controller.abort();
      }, 20000);
      fetch('https://clovereartquakedog.pythonanywhere.com/santa/email/sub', {
        method: 'POST',
        body: new URLSearchParams({ email: email }),
        signal: controller.signal,
      })
        .then(function (response) {
          if (!response.ok) throw new Error('Subscribe failed: ' + response.status);
          input.value = '';
          status.textContent = "Thank you! You're on the list. We'll check it twice.";
        })
        .catch(function () {
          status.textContent = 'Something went wrong. Please try again.';
        })
        .finally(function () {
          clearTimeout(timer);
          button.disabled = false;
        });
    });
  }

  // --------------------------------------------------
  // FOOTER
  // --------------------------------------------------
  const year = document.getElementById('year');
  if (year) year.textContent = new Date().getFullYear();
})();
