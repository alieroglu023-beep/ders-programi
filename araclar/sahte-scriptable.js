// Minimal stand-in for Scriptable's widget API, drawing with HTML: lets widget/cizim.js draw the Android images in a browser.
var module = { exports: {} };
function Color(hex, a) { this.hex = hex; this.a = a === undefined ? 1 : a; }
Color.prototype.css = function () {
  var h = this.hex.replace('#', ''); var n = parseInt(h, 16);
  return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + this.a + ')';
};
function Size(w, h) { this.width = w; this.height = h; }
var FAM = '-apple-system,"SF Pro Text",Inter,"Segoe UI",system-ui,sans-serif';
var Font = {
  systemFont: function (s) { return { s: s, w: 400 }; }, boldSystemFont: function (s) { return { s: s, w: 700 }; },
  heavySystemFont: function (s) { return { s: s, w: 800 }; }, mediumSystemFont: function (s) { return { s: s, w: 500 }; },
};
function El(kind) {
  this.el = document.createElement('div');
  this.el.style.cssText = 'display:flex;flex-direction:row;flex-shrink:0;align-items:flex-start;box-sizing:border-box;min-width:0;min-height:0;max-width:100%';
}
function Stack() { El.call(this); this.el.className = 'stk'; }
Object.defineProperty(Stack.prototype, 'size', { set: function (v) { if (v.width > 0) this.el.style.width = v.width + 'px'; if (v.height > 0) this.el.style.height = v.height + 'px'; } });
Object.defineProperty(Stack.prototype, 'backgroundColor', { set: function (v) { this.el.style.background = v.css(); } });
Object.defineProperty(Stack.prototype, 'cornerRadius', { set: function (v) { this.el.style.borderRadius = v + 'px'; this.el.style.overflow = 'hidden'; } });
Object.defineProperty(Stack.prototype, 'borderWidth', { set: function (v) { this.bw = v; this.ring(); } });
Object.defineProperty(Stack.prototype, 'borderColor', { set: function (v) { this.bc = v; this.ring(); } });
Object.defineProperty(Stack.prototype, 'spacing', { set: function (v) { this.el.style.gap = v + 'px'; } });
Stack.prototype.ring = function () { if (this.bw && this.bc) { this.el.style.outline = this.bw + 'px solid ' + this.bc.css(); this.el.style.outlineOffset = (-this.bw) + 'px'; } };
Stack.prototype.layoutVertically = function () { this.el.style.flexDirection = 'column'; };
Stack.prototype.layoutHorizontally = function () { this.el.style.flexDirection = 'row'; };
Stack.prototype.centerAlignContent = function () { this.el.style.alignItems = this.el.style.flexDirection === 'column' ? 'flex-start' : 'center'; };
Stack.prototype.topAlignContent = function () { this.el.style.alignItems = 'flex-start'; };
Stack.prototype.bottomAlignContent = function () { this.el.style.alignItems = 'flex-end'; };
Stack.prototype.setPadding = function (t, l, b, r) { this.el.style.padding = t + 'px ' + r + 'px ' + b + 'px ' + l + 'px'; };
Stack.prototype.addStack = function () { var s = new Stack(); this.el.appendChild(s.el); return s; };
Stack.prototype.addSpacer = function (n) {
  var d = document.createElement('div');
  d.style.cssText = n === undefined || n === null ? 'flex:1 1 0;min-width:0;min-height:0' : 'flex:0 0 ' + n + 'px';
  this.el.appendChild(d); return d;
};
Stack.prototype.addText = function (s) { var t = new Txt(s); if (this.el.style.flexDirection === 'row') t.el.style.flexShrink = '1'; this.el.appendChild(t.el); return t; };
Stack.prototype.addImage = function () { return { centerAlignImage: function () { }, applyFittingContentMode: function () { } }; };
function Txt(s) {
  this.el = document.createElement('div'); this.el.className = 'txt'; this.el.textContent = s;
  this.el.style.cssText = 'font-family:' + FAM + ';line-height:1.2;letter-spacing:0;font-kerning:none;overflow:hidden;flex-shrink:0;overflow-wrap:break-word;white-space:pre-line';
}
Object.defineProperty(Txt.prototype, 'font', { set: function (f) { this.el.style.fontSize = f.s + 'px'; this.el.style.fontWeight = f.w; this.el.dataset.size = f.s; } });
Object.defineProperty(Txt.prototype, 'textColor', { set: function (c) { this.el.style.color = c.css(); } });
Object.defineProperty(Txt.prototype, 'textOpacity', { set: function (v) { this.el.style.opacity = v; } });
Object.defineProperty(Txt.prototype, 'lineLimit', { set: function (v) { if (v > 0) { this.el.style.display = '-webkit-box'; this.el.style.webkitBoxOrient = 'vertical'; this.el.style.webkitLineClamp = v; this.el.dataset.lines = v; } } });
Object.defineProperty(Txt.prototype, 'minimumScaleFactor', { set: function (v) { this.el.dataset.min = v; } });
Txt.prototype.centerAlignText = function () { this.el.style.textAlign = 'center'; };
Txt.prototype.rightAlignText = function () { this.el.style.textAlign = 'right'; };
function ListWidget() { Stack.call(this); this.el.style.flexDirection = 'column'; this.el.id = 'widget'; this.el.style.alignItems = 'center'; }
ListWidget.prototype = Object.create(Stack.prototype);
var Device = { screenSize: function () { return new Size(window.EKRAN[0], window.EKRAN[1]); } };
var config = { runsInWidget: false, widgetFamily: 'large' };

// after layout: shrink texts that do not fit (like minimumScaleFactor), then report what still overflows
// (per stack: every text in an overflowing stack shrinks together, down to its minimumScaleFactor)
function sigdir() {
  var tasan = [], kaplar = new Set();
  document.querySelectorAll('.txt').forEach(function (t) { kaplar.add(t.parentElement); });
  kaplar.forEach(function (k) {
    var tx = Array.prototype.filter.call(k.children, function (c) { return c.classList.contains('txt'); });
    var tasti = function () {
      return k.scrollHeight > k.clientHeight + 0.5 || tx.some(function (t) { return t.scrollHeight > t.clientHeight + 1 || t.scrollWidth > t.clientWidth + 1; });
    };
    for (var f = 1; tasti() && f > 0.3; f -= 0.04) {
      tx.forEach(function (t) { var s = +t.dataset.size, min = +(t.dataset.min || 1); t.style.fontSize = Math.max(s * min, s * f) + 'px'; });
    }
    if (tasti()) tx.forEach(function (t) { tasan.push(t.textContent); });
  });
  return tasan;
}
