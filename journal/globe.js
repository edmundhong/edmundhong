import * as d3 from 'd3-geo';
import { feature } from 'topojson-client';
import world from '@d3-maps/atlas/world/countries/countries-110m';

export function globe(root) {
  const countries = feature(world, world.objects.features).features;
  const q = (selector) => root.querySelector(selector);
  const canvas = q('canvas'),
    ctx = canvas.getContext('2d');
  const projection = d3.geoOrthographic().scale(444).translate([480, 480]).precision(0.45);
  const path = d3.geoPath(projection, ctx),
    net = d3.geoGraticule().step([15, 15])(),
    sphere = { type: 'Sphere' };
  let lon = 95,
    lat = 13,
    anim = 0,
    drag = null;
  const pins = [];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const colours = () => getComputedStyle(q('.markers'));
  function draw() {
    projection.rotate([-lon, -lat, 0]);
    const css = colours(),
      varOf = (k) =>
        css[
          {
            '--land': 'color',
            '--sea': 'backgroundColor',
            '--line': 'borderTopColor',
            '--faint': 'outlineColor',
          }[k]
        ];
    ctx.clearRect(0, 0, 960, 960);
    ctx.beginPath();
    path(sphere);
    ctx.fillStyle = varOf('--sea');
    ctx.fill();
    ctx.strokeStyle = varOf('--line');
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.fillStyle = varOf('--land');
    ctx.beginPath();
    for (const country of countries) path(country);
    ctx.fill();
    ctx.beginPath();
    path({ type: 'FeatureCollection', features: countries });
    ctx.strokeStyle = varOf('--sea');
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.beginPath();
    path(net);
    ctx.strokeStyle = varOf('--faint');
    ctx.lineWidth = 1.2;
    ctx.globalAlpha = 0.38;
    ctx.stroke();
    ctx.globalAlpha = 1;
    const shade = ctx.createRadialGradient(365, 294, 175, 480, 480, 448);
    shade.addColorStop(0, 'rgba(250,245,219,.04)');
    shade.addColorStop(0.76, 'rgba(100,92,81,.035)');
    shade.addColorStop(1, 'rgba(28,23,18,.21)');
    ctx.beginPath();
    path(sphere);
    ctx.fillStyle = shade;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(480, 480, 470, 0, Math.PI * 2);
    ctx.strokeStyle = varOf('--line');
    ctx.lineWidth = 1.5;
    ctx.stroke();
    for (let a = 0; a < 120; a++) {
      const theta = (a * Math.PI) / 60,
        r = a % 5 ? 464 : 453;
      ctx.beginPath();
      ctx.moveTo(480 + Math.cos(theta) * r, 480 + Math.sin(theta) * r);
      ctx.lineTo(480 + Math.cos(theta) * 469, 480 + Math.sin(theta) * 469);
      ctx.stroke();
    }
    for (const { btn, p } of pins) {
      const [x, y] = projection(p.point);
      btn.hidden = d3.geoDistance([lon, lat], p.point) > Math.PI / 2 - 0.015;
      btn.style.left = x / 9.6 + '%';
      btn.style.top = y / 9.6 + '%';
      btn.querySelector('span').style.transform =
        'translateX(' + (x < 220 ? '30%' : x > 740 ? '-30%' : '0') + ')';
    }
  }
  function move(pt, instant) {
    cancelAnimationFrame(anim);
    const start = performance.now(),
      a = lon,
      b = lat,
      dx = ((((pt[0] - 6 - a) % 360) + 540) % 360) - 180,
      dy = Math.min(85, pt[1] + 10) - b;
    function step(now) {
      const u = instant || reduced.matches ? 1 : Math.min(1, (now - start) / 800);
      const k = u * u * (3 - 2 * u);
      lon = a + dx * k;
      lat = b + dy * k;
      draw();
      if (u < 1) anim = requestAnimationFrame(step);
    }
    step(start);
  }
  canvas.onpointerdown = (e) => {
    cancelAnimationFrame(anim);
    drag = [e.clientX, e.clientY, lon, lat];
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    if (!drag) return;
    const s = 155 / canvas.clientWidth;
    lon = drag[2] - (e.clientX - drag[0]) * s;
    lat = Math.max(-80, Math.min(80, drag[3] + (e.clientY - drag[1]) * s));
    draw();
  };
  canvas.onlostpointercapture =
    canvas.onpointercancel =
    canvas.onpointerup =
      () => {
        drag = null;
      };
  draw();
  new MutationObserver(draw).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });
  return {
    add(p, visit) {
      const btn = document.createElement('button'),
        tag = document.createElement('span');
      btn.setAttribute('aria-label', 'Visit ' + p.name);
      tag.textContent = p.name;
      btn.append(tag);
      btn.onclick = visit;
      q('.markers').append(btn);
      pins.push({ btn, p });
    },
    focus(place, instant = false) {
      for (const { btn, p } of pins) {
        btn.setAttribute('aria-pressed', String(p === place));
        btn.firstChild.hidden = p !== place;
      }
      move(place.point, instant);
    },
  };
}
