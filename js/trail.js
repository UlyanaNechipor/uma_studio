/* UMA · trail
   Перенесено из блока Тильды rec4044167501.
   Физика как на khasiyev.com: ленивый FPS-независимый lerp (~0.11), инерция
   скорости, мягкий длинный шлейф; на hover/click — сильнее след.
   Только fine-pointer; на таче выключен. Холст — половинное разрешение + blur. */

document.addEventListener('DOMContentLoaded', function () {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

  var canvas = document.createElement('canvas');
  canvas.id = 'trail-canvas';
  document.body.appendChild(canvas);
  var ctx = canvas.getContext('2d');

  var RES = 0.5;
  var ACC = (function () {
    var v = getComputedStyle(document.documentElement).getPropertyValue('--uma-accent').trim() || '#d94f30';
    var m = v.match(/^#([0-9a-f]{6})$/i);
    if (!m) return '217, 79, 48';
    var n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, (n) & 255].join(', ');
  })();

  function lerpK(k, dtMs) {
    return 1 - Math.pow(1 - k, 60 * Math.min(64, Math.max(0, dtMs)) / 1000);
  }

  function resizeCanvas() {
    canvas.width = Math.ceil(window.innerWidth * RES);
    canvas.height = Math.ceil(window.innerHeight * RES);
    ctx.setTransform(RES, 0, 0, RES, 0, 0);
  }
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);

  var mouseX = -1000, mouseY = -1000;
  var smoothedX = -1000, smoothedY = -1000;
  var vx = 0, vy = 0, spd = 0;
  var points = [];
  var maxPoints = 70;
  var boost = 1, pulse = 0, hot = false;
  var running = false, last = 0;

  function input(x, y) {
    if (smoothedX !== -1000) {
      spd = Math.min(1, spd + Math.hypot(x - mouseX, y - mouseY) / 90);
    }
    mouseX = x; mouseY = y;
    if (smoothedX === -1000) { smoothedX = x; smoothedY = y; }
    wake();
  }

  window.addEventListener('mousemove', function (e) {
    input(e.clientX, e.clientY);
  }, { passive: true });

  document.addEventListener('mouseleave', function () {
    mouseX = mouseY = -1000; hot = false; boost = 1;
  });
  document.addEventListener('mouseenter', function (e) {
    if (e && e.clientX != null) input(e.clientX, e.clientY);
  });

  function isHit(el) {
    return !!(el && el.closest && el.closest('a, button, [role="button"], .prow, .hd__theme, .btn, .t-btn'));
  }
  window.addEventListener('pointerover', function (e) {
    if (isHit(e.target)) { hot = true; boost = 1.45; }
  }, { passive: true });
  window.addEventListener('pointerout', function (e) {
    if (isHit(e.target) && !isHit(e.relatedTarget)) { hot = false; boost = 1; }
  }, { passive: true });
  window.addEventListener('pointerdown', function (e) {
    if (e.pointerType && e.pointerType !== 'mouse') return;
    pulse = 1.4;
    if (e.clientX != null) {
      mouseX = e.clientX; mouseY = e.clientY;
      smoothedX = mouseX; smoothedY = mouseY;
    }
    points.unshift({
      x: smoothedX === -1000 ? mouseX : smoothedX,
      y: smoothedY === -1000 ? mouseY : smoothedY,
      alpha: 0.84 * boost
    });
    if (points.length > maxPoints) points.length = maxPoints;
    wake();
  }, { passive: true });

  function wake() {
    if (running) return;
    running = true;
    last = performance.now();
    canvas.style.visibility = 'visible';
    requestAnimationFrame(animate);
  }

  function animate(now) {
    var dtMs = Math.min(64, Math.max(0, now - last)); last = now;
    var follow = lerpK(0.11, dtMs);
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

    spd *= Math.pow(0.86, (dtMs / 1000) * 60);
    pulse *= Math.pow(0.8, (dtMs / 1000) * 60);

    if (mouseX !== -1000) {
      var ox = smoothedX, oy = smoothedY;
      smoothedX += (mouseX - smoothedX) * follow;
      smoothedY += (mouseY - smoothedY) * follow;
      vx = smoothedX - ox; vy = smoothedY - oy;

      var p0 = points[0];
      var dist = p0 ? Math.hypot(smoothedX - p0.x, smoothedY - p0.y) : 0;
      var heat = (0.28 * spd + 0.6 * pulse + 0.35 * (hot ? 1 : 0) + 0.22) * boost;
      if (!p0) {
        points.unshift({ x: smoothedX, y: smoothedY, alpha: heat });
      } else if (dist > 2) {
        var ns = Math.min(24, Math.ceil(dist / 4));
        for (var k = 1; k <= ns; k++) {
          points.unshift({
            x: p0.x + (smoothedX - p0.x) * k / ns,
            y: p0.y + (smoothedY - p0.y) * k / ns,
            alpha: heat * (0.65 + 0.35 * spd)
          });
        }
        if (points.length > maxPoints) points.length = maxPoints;
      } else {
        p0.alpha = Math.min(1.2, p0.alpha + (dtMs / 1000) * (0.9 + pulse));
      }
    } else {
      smoothedX = smoothedY = -1000;
    }

    var fade = 0.014 + 0.008 * (1 - Math.min(1, spd)); // медленнее остывание → длиннее шлейф
    for (var i = 0; i < points.length; i++) points[i].alpha -= fade * (dtMs / 16.67);
    points = points.filter(function (p) { return p.alpha > 0; });

    if (points.length > 1) {
      for (var j = 0; j < points.length - 1; j++) {
        var p1 = points[j], p2 = points[j + 1];
        var xc = (p1.x + p2.x) / 2, yc = (p1.y + p2.y) / 2;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.quadraticCurveTo(p1.x, p1.y, xc, yc);

        var progress = (maxPoints - j) / maxPoints;
        var stretch = 1 + Math.min(0.45, Math.hypot(vx, vy) * 0.04);
        ctx.lineWidth = 90 * Math.pow(progress, 1.25) * stretch;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        var currentAlpha = Math.max(0, p1.alpha * progress);
        var gradient = ctx.createRadialGradient(p1.x, p1.y, 0, p1.x, p1.y, ctx.lineWidth);
        gradient.addColorStop(0, 'rgba(255, 240, 215, ' + (0.85 * currentAlpha) + ')');
        gradient.addColorStop(0.25, 'rgba(' + ACC + ', ' + (0.55 * currentAlpha) + ')');
        gradient.addColorStop(0.65, 'rgba(170, 55, 30, ' + (0.12 * currentAlpha) + ')');
        gradient.addColorStop(1, 'rgba(17, 18, 17, 0)');
        ctx.strokeStyle = gradient;
        ctx.stroke();
      }
    }

    var settled = mouseX === -1000 || (Math.abs(mouseX - smoothedX) < 1 && Math.abs(mouseY - smoothedY) < 1);
    if (!points.length && settled && pulse < 0.02) {
      running = false;
      canvas.style.visibility = 'hidden';
      return;
    }
    requestAnimationFrame(animate);
  }

  canvas.style.visibility = 'hidden';
});
